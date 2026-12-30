import { Injectable, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { In, IsNull, LessThan } from 'typeorm';
import { SYSTEM_USER_ID } from '~/common/constants';
import { DefTransaction } from '~/common/core/decorator';
import { UserDto } from '~/dto';
import {
  CoreTicketEntity,
  EmployeeEntity,
  RoleEntity,
  UserEntity,
  UserRoleEntity,
  UserTokenEntity,
} from '~/entities';
import { ActionLogService } from '~/modules/action-log/action-log.service';
import { UserRepo } from '~/repositories';
import {
  CoreIdentity,
  lockChange,
  randomToken,
  roleChanges,
  s256,
} from '../../core-link/core.rules';
import { CoreUserDto } from '../dto';

const TICKET_MS = 60_000;
const revoked = () => ({ isDeleted: true, deletedAt: new Date(), deletedBy: SYSTEM_USER_ID });

/** Tài khoản và phiên do Core điều khiển. */
@Injectable()
export class CoreAccountService {
  constructor(
    private readonly users: UserRepo,
    private readonly actionLog: ActionLogService,
  ) {}

  private get em() {
    return this.users.manager;
  }

  /** Người chưa nối với Core, khớp đúng một email. Trùng nhiều thì không đoán. */
  private async byEmail(email?: string | null) {
    const e = email?.trim().toLowerCase();
    if (!e) return null;
    const rows = await this.users
      .createQueryBuilder('u')
      .innerJoinAndSelect('u.employee', 'e')
      .where('lower(e.email) = :e AND e."isDeleted" = false AND u."isDeleted" = false', { e })
      .andWhere('u."coreUserId" IS NULL')
      .take(2)
      .getMany();
    return rows.length === 1 ? rows[0] : null;
  }

  /** Tài khoản CRM của người vừa đăng nhập ở Core. Không tự tạo, vì có tài khoản nghĩa là có quyền vào. */
  async forLogin(id: CoreIdentity): Promise<UserEntity> {
    let user = await this.users.findOne({ where: { coreUserId: id.sub } });
    if (!user && id.email_verified === true) {
      user = await this.byEmail(id.email);
      if (user) {
        await this.users.update({ id: user.id, coreUserId: IsNull() }, { coreUserId: id.sub });
        await this.log(user, 'Nối tài khoản với Core khi đăng nhập');
      }
    }
    if (!user) throw new UnauthorizedException('Tài khoản chưa được cấp quyền vào phân hệ này');
    if (user.isDeleted || !user.isActive)
      throw new UnauthorizedException('Tài khoản đã bị khóa ở CRM');
    return user;
  }

  async issueTicket(userId: string, coreSid: string | null, challenge: string) {
    const ticket = randomToken();
    await this.em.delete(CoreTicketEntity, { expiresAt: LessThan(new Date()) });
    await this.em.insert(CoreTicketEntity, {
      id: s256(ticket),
      userId,
      coreSid,
      challenge,
      expiresAt: new Date(Date.now() + TICKET_MS),
    });
    return ticket;
  }

  /** Đổi vé, dùng một lần: xóa và đọc trong cùng một câu lệnh. */
  async redeemTicket(ticket: string, verifier: string) {
    const [rows] = await this.em.query(
      `DELETE FROM core_tickets WHERE id = $1 RETURNING "userId", "coreSid", challenge, "expiresAt"`,
      [s256(ticket)],
    );
    const t = rows?.[0];
    if (!t || new Date(t.expiresAt) < new Date() || t.challenge !== s256(verifier))
      throw new UnauthorizedException('Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại');
    return t as { userId: string; coreSid: string | null };
  }

  /** Người Core đang gọi thay mặt, có đủ thông tin như khi họ tự gọi. */
  async actingUser(coreUserId: string): Promise<UserDto | null> {
    const u: any = await this.users.findOne({
      where: { coreUserId, isDeleted: false, isActive: true },
      relations: { employee: true },
    });
    if (!u || u.employee?.isDeleted) return null;
    return {
      id: u.id,
      isAdmin: u.isAdmin,
      username: u.username,
      employeeId: u.employeeId,
      customerId: u.customerId ?? undefined,
      employeeCode: u.employee?.code,
      employeeName: u.employee?.fullName ?? u.username,
      code: u.employee?.code ?? u.username,
      name: u.employee?.fullName ?? u.username,
    };
  }

  /** Hủy phiên theo sid của Core; không có sid thì hủy mọi phiên của người đó. */
  async logout(coreUserId: string, sid?: string | null) {
    const u = await this.users.findOne({ where: { coreUserId } });
    if (!u) return { revoked: 0 };
    const r = await this.em.update(
      UserTokenEntity,
      { userId: u.id, isDeleted: false, ...(sid ? { coreSid: sid } : {}) },
      revoked(),
    );
    await this.em.delete(CoreTicketEntity, { userId: u.id, ...(sid ? { coreSid: sid } : {}) });
    return { revoked: r.affected ?? 0 };
  }

  async syncMany(list: CoreUserDto[]) {
    const results = [];
    for (const u of list) {
      try {
        const warning = await this.syncOne(u);
        results.push({ coreUserId: u.coreUserId, ok: true, ...(warning ? { warning } : {}) });
      } catch (e: any) {
        results.push({
          coreUserId: u.coreUserId,
          ok: false,
          warning: e?.driverError ? 'Dữ liệu trùng với tài khoản khác trong CRM' : e?.message,
        });
      }
    }
    return { results };
  }

  private async findForSync(d: CoreUserDto) {
    const linked = await this.users.findOne({
      where: { coreUserId: d.coreUserId },
      relations: { employee: true },
    });
    if (linked) return linked;
    if (d.employeeCode) {
      const byCode = await this.users.findOne({
        where: { employee: { code: d.employeeCode }, coreUserId: IsNull() },
        relations: { employee: true },
      });
      if (byCode) return byCode;
    }
    return this.byEmail(d.email);
  }

  @DefTransaction()
  async syncOne(d: CoreUserDto): Promise<string | null> {
    const warnings: string[] = [];
    let user = await this.findForSync(d);
    if (!user) {
      if (d.status !== 'ACTIVE') return null;
      user = await this.createUser(d);
    }
    if (user.isDeleted) {
      if (d.status === 'ACTIVE')
        warnings.push('Tài khoản đã ngừng hoạt động ở CRM, không tự mở lại');
    } else {
      const change = lockChange(d.status, user as { isActive: boolean; coreLocked: boolean });
      if (change === 'lock') {
        await this.users.update(user.id, {
          // Đã bị khóa ở CRM từ trước thì không nhận là của Core, để Core mở lại không mở nhầm.
          ...(user.isActive ? { coreLocked: true } : {}),
          isActive: false,
          updatedBy: SYSTEM_USER_ID,
        });
        await this.em.update(UserTokenEntity, { userId: user.id, isDeleted: false }, revoked());
        if (user.isActive) await this.log(user, 'Khóa tài khoản theo Core');
      } else if (change === 'unlock') {
        await this.users.update(user.id, {
          coreLocked: false,
          isActive: true,
          updatedBy: SYSTEM_USER_ID,
        });
        await this.log(user, 'Mở khóa tài khoản theo Core');
      } else if (d.status === 'ACTIVE' && !user.isActive)
        warnings.push('Tài khoản đang bị khóa ở CRM');
    }
    if (user.coreUserId !== d.coreUserId)
      await this.users.update(user.id, { coreUserId: d.coreUserId, updatedBy: SYSTEM_USER_ID });
    if (user.employeeId) {
      const e: any = await this.em.findOne(EmployeeEntity, { where: { id: user.employeeId } });
      const next: Partial<EmployeeEntity> = {};
      if (d.fullName && d.fullName !== e?.fullName) next.fullName = d.fullName;
      if (d.email && d.email !== e?.email) next.email = d.email;
      if (d.phone && d.phone !== e?.phone) next.phone = d.phone;
      if (Object.keys(next).length)
        await this.em.update(EmployeeEntity, user.employeeId, {
          ...next,
          updatedBy: SYSTEM_USER_ID,
        });
    }
    const unknown = await this.syncRoles(user, d.roles);
    if (unknown.length) warnings.push(`Không có vai trò ${unknown.join(', ')}`);
    return warnings.join('. ') || null;
  }

  private async createUser(d: CoreUserDto) {
    const code = (d.employeeCode || d.username).slice(0, 50);
    if (await this.em.findOne(EmployeeEntity, { where: { code } }))
      throw new Error(`Mã nhân viên ${code} đã có trong CRM nhưng gắn với người khác`);
    if (await this.users.findOne({ where: { username: d.username } }))
      throw new Error(`Tên đăng nhập ${d.username} đã có trong CRM nhưng gắn với người khác`);
    const emp = await this.em.save(
      this.em.create(EmployeeEntity, {
        code,
        fullName: d.fullName || d.username,
        gender: 'OTHER',
        phone: d.phone ?? '',
        email: d.email ?? undefined,
        description: d.jobTitle ?? undefined,
        createdBy: SYSTEM_USER_ID,
      }),
    );
    // Mật khẩu ngẫu nhiên không ai biết: người này chỉ vào qua Core, tới khi quản trị đặt lại.
    const user = await this.users.save(
      this.users.create({
        username: d.username,
        password: randomBytes(32).toString('base64url'),
        isAdmin: false,
        isActive: true,
        coreLocked: false,
        employeeId: emp.id,
        coreUserId: d.coreUserId,
        createdBy: SYSTEM_USER_ID,
      }),
    );
    await this.log(user, 'Tạo tài khoản theo Core');
    return user;
  }

  private async syncRoles(user: UserEntity, wanted: string[] | null | undefined) {
    if (!wanted) return [];
    const links = await this.em.find(UserRoleEntity, {
      where: { userId: user.id, isDeleted: false, isActive: true },
      relations: { role: true },
    });
    // Vai trò cổng nhà phân phối, cổng khách hàng không dành cho nhân viên.
    const roles = (await this.em.find(RoleEntity, { where: { isDeleted: false } })).filter(
      r => !['NPP_PORTAL', 'KH_PORTAL'].includes(r.code),
    );
    const codeOf = (l: UserRoleEntity) => (l.role ?? (l as any).__role__)?.code as string;
    const c = roleChanges(
      wanted,
      links.map(l => ({ code: codeOf(l), fromCore: l.fromCore })),
      roles.map(r => r.code),
    );
    const drop = links.filter(l => l.fromCore && c.remove.includes(codeOf(l)));
    if (drop.length) await this.em.delete(UserRoleEntity, { id: In(drop.map(l => l.id)) });
    for (const code of c.add)
      await this.em.insert(UserRoleEntity, {
        userId: user.id,
        roleId: roles.find(r => r.code === code)!.id,
        fromCore: true,
        isActive: true,
        description: 'Core gán',
        createdBy: SYSTEM_USER_ID,
      });
    if (c.add.length || drop.length)
      await this.log(
        user,
        `Core đổi vai trò (thêm: ${c.add.join(', ') || 'không'}; gỡ: ${c.remove.join(', ') || 'không'})`,
      );
    return c.unknown;
  }

  private log(user: UserEntity, description: string) {
    return this.actionLog.create({
      entityId: user.employeeId ?? user.id,
      entityType: 'EmployeeEntity',
      actionType: 'UPDATE',
      createdBy: SYSTEM_USER_ID,
      actorCode: 'CORE',
      actorName: 'Core Platform',
      description: `${description}: ${user.username}`,
      dataBefore: '{}',
      dataAfter: '{}',
    } as any);
  }
}
