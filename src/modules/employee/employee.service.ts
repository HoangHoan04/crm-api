import { Injectable, NotFoundException } from '@nestjs/common';
import { FindOptionsWhere, ILike, In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { SuccessResponse, transformKeys, vnDate } from '~/common/helpers';
import { buildXlsx } from '~/common/helpers/xlsx.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { EmployeeEntity, UserEntity, UserTokenEntity } from '~/entities/auth';
import { UserRoleEntity } from '~/entities/auth/user-roles.entity';
import { EmployeeRepo } from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { RoleRepo, UserRepo, UserRoleRepo } from '../../repositories/auth.repo';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import {
  ChangePasswordEmployeeDto,
  CreateEmployeeDto,
  FilterEmployeeDto,
  UpdateEmployeeDto,
} from './dto';
import { HandoverService } from './handover.service';

@Injectable()
export class EmployeeService {
  constructor(
    private readonly repo: EmployeeRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
    private readonly userRepo: UserRepo,
    private readonly roleRepo: RoleRepo,
    private readonly userRoleRepo: UserRoleRepo,
    private readonly handover: HandoverService,
  ) {}

  private async getEmployeeIdsByRole(roleId: string) {
    if (!roleId) return [];

    const userRoles = await this.userRoleRepo.find({
      where: { roleId, isActive: true },
    });

    if (userRoles.length === 0) return [];

    const userIds = [...new Set(userRoles.map(ur => ur.userId))];
    const users = await this.userRepo.find({ where: { id: In(userIds) } });
    return users.map(u => u.employeeId);
  }

  async findOne(id: string): Promise<{ message: string; data: any }> {
    const employee = await this.repo.findOne({
      where: { id },
      relations: {},
    });
    if (!employee) {
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found'));
    }

    const employeeUser = await this.userRepo.findOne({
      where: { employeeId: id },
    });

    let userRoles = [];
    let roles = [];

    if (employeeUser) {
      userRoles = await this.userRoleRepo.find({
        where: {
          userId: employeeUser.id,
          isActive: true,
        },
      });
      if (userRoles.length > 0) {
        const roleIds = userRoles.map(ur => ur.roleId);
        roles = await this.roleRepo.findBy({
          id: In(roleIds),
        });
        roles = roles.map(role => {
          const userRole = userRoles.find(ur => ur.roleId === role.id);
          return {
            ...role,
            assignedDate: userRole?.assignedDate,
            note: userRole?.note,
            isActive: userRole?.isActive,
          };
        });
      }
    }

    const result = {
      ...transformKeys(employee),
      user: employeeUser
        ? {
            id: employeeUser.id,
            username: employeeUser.username,
            isActive: employeeUser.isActive,
            isAdmin: employeeUser.isAdmin,
            isDeleted: employeeUser.isDeleted,
          }
        : null,
      roles: roles,
    };

    return {
      message: this.i18n.commonTranslate('find_success'),
      data: result,
    };
  }

  async selectBox() {
    const res: any[] = await this.repo.find({
      where: { isDeleted: false },
      select: { id: true, code: true, fullName: true },
    });
    for (let item of res) {
      item.label = item.fullName;
      item.value = item.id;
    }
    return res;
  }

  async pagination(body: PaginationDto<FilterEmployeeDto>) {
    const { skip = 0, take = 0, where } = body;

    const whereCon: FindOptionsWhere<EmployeeEntity> = {};
    if (where.code) whereCon.code = where.code;
    if (where.name) whereCon.fullName = UnaccentILike(`%${where.name}%`);
    if (where.gender) whereCon.gender = ILike(`%${where.gender}%`);
    if ([true, false].includes(where.isDeleted)) whereCon.isDeleted = where.isDeleted;

    let employeeIdsFilterByRole: string[] = [];
    if (where.roleId) {
      employeeIdsFilterByRole = await this.getEmployeeIdsByRole(where.roleId);

      if (employeeIdsFilterByRole.length === 0) return { data: [], total: 0 };
      whereCon.id = In(employeeIdsFilterByRole);
    }

    const [employees, total] = await this.repo.findAndCount({
      where: whereCon,
      skip,
      take,
      order: { createdDate: 'DESC' },
    });

    const employeeIds = employees.map(emp => emp.id);
    const users = await this.userRepo.find({ where: { employeeId: In(employeeIds) } });
    const userRoles = await this.userRoleRepo.find({
      where: { userId: In(users.map(u => u.id)), isActive: true },
    });
    const roleIds = [...new Set(userRoles.map(ur => ur.roleId))];
    const rolesData = await this.roleRepo.findBy({ id: In(roleIds) });
    const userMap = new Map(users.map(u => [u.employeeId, u]));
    const roleMap = new Map(rolesData.map(r => [r.id, r]));
    const userRoleMap = new Map<string, any[]>();
    userRoles.forEach(ur => {
      if (!userRoleMap.has(ur.userId)) userRoleMap.set(ur.userId, []);
      userRoleMap.get(ur.userId).push(ur);
    });

    const result = employees.map(emp => {
      const user = userMap.get(emp.id);
      const roles =
        user && userRoleMap.has(user.id)
          ? userRoleMap.get(user.id).map(ur => ({
              ...roleMap.get(ur.roleId),
              assignedDate: ur.assignedDate,
              note: ur.note,
              isActive: ur.isActive,
            }))
          : [];

      return {
        ...emp,
        user:
          user && user.id
            ? {
                id: user.id,
                username: user.username,
                isActive: user.isActive,
                isDeleted: user.isDeleted,
                isAdmin: user.isAdmin,
              }
            : null,
        roles,
      };
    });

    return { data: result, total };
  }

  @DefTransaction()
  async create(createDto: CreateEmployeeDto, user: UserDto): Promise<SuccessResponse> {
    const existingEmployee = await this.repo.findOne({
      where: { code: createDto.code },
    });
    if (existingEmployee) {
      throw new NotFoundException(this.i18n.commonTranslate('employee_existing'));
    }

    const existingUser = await this.userRepo.findOne({
      where: { username: createDto.code },
    });
    if (existingUser) {
      throw new NotFoundException(this.i18n.commonTranslate('username_existing'));
    }

    const roles = await this.roleRepo.findBy({
      id: In(createDto.roleIds),
    });
    if (roles.length !== createDto.roleIds.length) {
      throw new NotFoundException(this.i18n.commonTranslate('role_existing'));
    }

    const employee = new EmployeeEntity();
    employee.id = uuidv4();
    employee.code = createDto.code;
    employee.fullName = createDto.fullName;
    employee.phone = createDto.phone;
    employee.email = createDto.email;
    employee.gender = createDto.gender;
    employee.birthday = createDto.birthday;
    employee.description = createDto.description;
    employee.createdBy = user.id;
    employee.createdDate = new Date();

    await this.repo.insert(employee);

    const newUser = new UserEntity();
    newUser.id = uuidv4();
    newUser.username = createDto.code;
    // Mật khẩu ban đầu ngẫu nhiên, chỉ trả về một lần; bắt đổi ở lần đăng nhập đầu.
    const tempPassword = generateTempPassword();
    newUser.password = tempPassword;
    newUser.mustChangePassword = true;
    newUser.isActive = true;
    newUser.isAdmin = false;
    newUser.employeeId = employee.id;
    newUser.createdBy = user.id;
    newUser.createdDate = new Date();

    await this.userRepo.insert(newUser);

    const userRoles: UserRoleEntity[] = [];
    for (const roleId of createDto.roleIds) {
      const userRole = new UserRoleEntity();
      userRole.id = uuidv4();
      userRole.userId = newUser.id;
      userRole.roleId = roleId;
      userRole.isActive = true;
      userRole.assignedDate = new Date();
      userRole.description = `Gán vai trò cho nhân viên: ${createDto.code} thành công`;
      userRole.createdDate = new Date();
      userRole.createdBy = user.id;

      userRoles.push(userRole);
    }

    await this.userRoleRepo.insert(userRoles);

    await this.actionLogService.create({
      entityId: employee.id,
      entityType: 'Employee',
      actionType: BaseEnum.ACTION_LOG.CREATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: `Tạo mới nhân viên: ${employee.code} với ${createDto.roleIds.length} vai trò`,
      dataBefore: '{}',
      dataAfter: JSON.stringify({
        employee,
        user: { ...newUser, password: '***' },
        roleIds: createDto.roleIds,
      }),
    });

    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: employee.id, username: createDto.code, tempPassword },
    } as any;
  }

  @DefTransaction()
  async update(user: UserDto, id: string, updateDto: UpdateEmployeeDto): Promise<SuccessResponse> {
    const employee = await this.repo.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(this.i18n.commonTranslate('employee_not_found'));
    }

    const employeeUser = await this.userRepo.findOne({
      where: { employeeId: id },
    });
    if (!employeeUser) {
      throw new NotFoundException(this.i18n.commonTranslate('user_not_found'));
    }

    const codeExist = await this.repo.findOne({
      where: { code: updateDto.code },
    });
    if (codeExist && codeExist.id !== id) {
      throw new BusinessException('Mã nhân viên đã tồn tại');
    }

    const oldEmployeeData = JSON.stringify(employee);
    const oldUserData = JSON.stringify({ ...employeeUser, password: '***' });

    const employeeUpdateData: any = {
      updatedBy: user.id,
      updatedDate: new Date(),
    };
    if (updateDto.code) employeeUpdateData.code = updateDto.code;
    if (updateDto.fullName) employeeUpdateData.fullName = updateDto.fullName;
    if (updateDto.phone) employeeUpdateData.phone = updateDto.phone;
    if (updateDto.email !== undefined) employeeUpdateData.email = updateDto.email;
    if (updateDto.gender) employeeUpdateData.gender = updateDto.gender;
    if (updateDto.birthday !== undefined) employeeUpdateData.birthday = updateDto.birthday;
    if (updateDto.description !== undefined) employeeUpdateData.description = updateDto.description;

    await this.repo.update(id, employeeUpdateData);

    if (updateDto.roleIds && updateDto.roleIds.length > 0) {
      const roles = await this.roleRepo.findBy({
        id: In(updateDto.roleIds),
      });
      if (roles.length !== updateDto.roleIds.length) {
        throw new NotFoundException(this.i18n.commonTranslate('role_existing'));
      }

      await this.userRoleRepo.delete({ userId: employeeUser.id });

      const userRoles: UserRoleEntity[] = [];
      for (const roleId of updateDto.roleIds) {
        const userRole = new UserRoleEntity();
        userRole.id = uuidv4();
        userRole.userId = employeeUser.id;
        userRole.roleId = roleId;
        userRole.isActive = true;
        userRole.assignedDate = new Date();
        userRole.description = `Cập nhật vai trò cho nhân viên: ${updateDto.code || employee.code} thành công`;
        userRole.createdDate = new Date();
        userRole.createdBy = user.id;

        userRoles.push(userRole);
      }

      await this.userRoleRepo.insert(userRoles);
    }

    const updatedEmployee = await this.repo.findOne({ where: { id } });
    const updatedUser = await this.userRepo.findOne({ where: { id: employeeUser.id } });

    await this.actionLogService.create({
      entityId: employee.id,
      entityType: 'Employee',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: `Cập nhật nhân viên: ${updateDto.code || employee.code}${updateDto.roleIds ? ` với ${updateDto.roleIds.length} vai trò` : ''}`,
      dataBefore: JSON.stringify({ employee: oldEmployeeData, user: oldUserData }),
      dataAfter: JSON.stringify({
        employee: updatedEmployee,
        user: { ...updatedUser, password: '***' },
        roleIds: updateDto.roleIds,
      }),
    });

    return {
      message: this.i18n.commonTranslate('update_success'),
    };
  }

  @DefTransaction()
  async deactivate(user: UserDto, id: string): Promise<SuccessResponse> {
    const employee = await this.repo.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found'));
    }
    await this.handover.assertNothingHeld(id);
    const employeeUsers = await this.userRepo.find({ where: { employeeId: id } });
    const off = {
      isDeleted: true,
      isActive: false,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
    };
    await this.repo.update(id, off);
    if (employeeUsers.length) {
      await this.userRepo.update({ employeeId: id }, off);
      await this.userRepo.manager.update(
        UserTokenEntity,
        { userId: In(employeeUsers.map(u => u.id)), isDeleted: false },
        { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
      );
    }
    await this.actionLogService.create({
      entityId: employee.id,
      entityType: 'EmployeeEntity',
      actionType: BaseEnum.ACTION_LOG.DEACTIVATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: `Ngừng hoạt động nhân viên với code: ${employee.code}`,
      dataBefore: JSON.stringify(employee),
      dataAfter: JSON.stringify({
        ...employee,
        isDeleted: true,
        users: employeeUsers.map(u => ({
          id: u.id,
          isDeleted: true,
          isActive: false,
        })),
      }),
    });

    return {
      message: this.i18n.commonTranslate('remove_success'),
    };
  }

  @DefTransaction()
  async activate(user: UserDto, id: string): Promise<SuccessResponse> {
    const employee = await this.repo.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(this.i18n.commonTranslate('entity_not_found'));
    }
    const employeeUsers = await this.userRepo.find({ where: { employeeId: id } });
    const on = {
      isDeleted: false,
      isActive: true,
      deletedAt: null,
      deletedBy: null,
      updatedBy: user.id,
    };
    await this.repo.update(id, on);
    if (employeeUsers.length) {
      await this.userRepo.update({ employeeId: id }, on);
    }
    /** add log history */
    await this.actionLogService.create({
      entityId: employee.id,
      entityType: 'EmployeeEntity',
      actionType: BaseEnum.ACTION_LOG.ACTIVATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: `Kích hoạt nhân viên với code: ${employee.code}`,
      dataBefore: JSON.stringify(employee),
      dataAfter: JSON.stringify({
        ...employee,
        isDeleted: false,
        users: employeeUsers.map(u => ({
          id: u.id,
          isDeleted: false,
          isActive: true,
        })),
      }),
    });

    return {
      message: this.i18n.commonTranslate('active_success'),
    };
  }

  async findByCodes(codes: string[]): Promise<EmployeeEntity[]> {
    return await this.repo.find({
      where: {
        code: In(codes),
        isDeleted: false,
      },
    });
  }

  @DefTransaction()
  async changePassword(
    user: UserDto,
    id: string,
    changePasswordDto: ChangePasswordEmployeeDto,
  ): Promise<SuccessResponse> {
    if (changePasswordDto.newPassword !== changePasswordDto.confirmPassword) {
      throw new BusinessException(this.i18n.commonTranslate('password_confirmation_not_match'));
    }
    const employee = await this.repo.findOne({ where: { id } });
    if (!employee) {
      throw new NotFoundException(this.i18n.commonTranslate('employee_not_found'));
    }
    const employeeUser = await this.userRepo.findOne({
      where: { employeeId: id },
    });
    if (!employeeUser) {
      throw new NotFoundException(this.i18n.commonTranslate('user_not_found'));
    }

    const oldUserData = JSON.stringify({ ...employeeUser, password: '***' });
    employeeUser.password = changePasswordDto.newPassword;
    // Quản trị đặt lại mật khẩu cho người khác thì người đó phải đổi lại khi đăng nhập.
    employeeUser.mustChangePassword = employeeUser.id !== user.id;
    employeeUser.updatedBy = user.id;
    employeeUser.updatedDate = new Date();
    await this.userRepo.save(employeeUser);
    await this.actionLogService.create({
      entityId: employee.id,
      entityType: 'EmployeeEntity',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.id,
      actorName: user.username,
      description: `Thay đổi mật khẩu cho nhân viên: ${employee.code} thành công`,
      dataBefore: JSON.stringify({ employee, user: oldUserData }),
      dataAfter: JSON.stringify({
        employee,
        user: { ...employeeUser, password: '***' },
      }),
    });

    return {
      message: this.i18n.commonTranslate('change_password_success'),
    };
  }

  async exportToExcel() {
    const { data } = await this.pagination({
      skip: 0,
      take: 10_000,
      where: {} as FilterEmployeeDto,
    });
    const rows = (data as any[]).map(e => ({
      ...e,
      status: e.isDeleted ? 'Ngừng hoạt động' : 'Đang làm',
    }));
    const file = {
      filename: `nhan-vien-${vnDate()}.xlsx`,
      encoding: 'base64',
      content: await buildXlsx(
        'Nhân viên',
        [
          { header: 'Mã', key: 'code' },
          { header: 'Họ tên', key: 'fullName', width: 28 },
          { header: 'Điện thoại', key: 'phone', width: 16 },
          { header: 'Email', key: 'email', width: 28 },
          { header: 'Trạng thái', key: 'status', width: 18 },
        ],
        rows,
      ),
    };
    return { data: file };
  }
}

/** 10 ký tự, có chữ hoa, chữ thường, số; bỏ các ký tự dễ nhầm (0/O, 1/l/I). */
export function generateTempPassword(len = 10) {
  const { randomInt } = require('crypto') as typeof import('crypto');
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789'];
  const all = sets.join('');
  const out = sets.map(s => s[randomInt(s.length)]);
  while (out.length < len) out.push(all[randomInt(all.length)]);
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out.join('');
}
