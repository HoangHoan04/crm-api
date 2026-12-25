import { Injectable, NotFoundException } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { scopeOf } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { ActivityRepo, OpportunityRepo } from '~/repositories';
import { NotificationService } from '../../notification/services/notification.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { ActivityFilterDto, CompleteActivityDto, SaveActivityDto } from '../dto';

const vnTime = (d: string | Date) =>
  new Intl.DateTimeFormat('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(new Date(d));

export interface SystemTask {
  ownerEmployeeId: string;
  subject: string;
  description?: string;
  customerId?: string;
  leadId?: string;
  opportunityId?: string;
  dueAt?: Date;
  priority?: string;
  source: string;
  refType?: string;
  refId?: string;
  activityType?: string;
}

/** Hoạt động: bằng chứng của công việc (NV-08). */
@Injectable()
export class ActivityService {
  constructor(
    private readonly repo: ActivityRepo,
    private readonly opps: OpportunityRepo,
    private readonly i18n: I18nCustomService,
    private readonly notices: NotificationService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  async getOrFail(user: UserDto, id: string) {
    const a = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { ownerEmployee: true, customer: true },
    });
    if (!a) throw new NotFoundException(this.i18n.commonTranslate('activity_not_found'));
    const scope = await scopeOf(this.repo.manager, user);
    if (!scope.all && !scope.employeeIds.includes(a.ownerEmployeeId))
      throw new NotFoundException(this.i18n.commonTranslate('activity_not_found'));
    return a;
  }

  /** Việc do hệ thống sinh (nhắc nợ, RFM, gia hạn). Không tạo trùng khi việc cùng nguồn còn mở. */
  async createSystemTask(t: SystemTask) {
    if (t.refType && t.refId) {
      const open = await this.repo.count({
        where: {
          refType: t.refType,
          refId: t.refId,
          source: t.source,
          ownerEmployeeId: t.ownerEmployeeId,
          status: 'planned',
          isDeleted: false,
        },
      });
      if (open) return null;
    }
    const r = await this.repo.save(
      this.repo.create({
        activityType: t.activityType ?? 'task',
        priority: t.priority ?? 'normal',
        status: 'planned',
        ...t,
        createdBy: '00000000-0000-0000-0000-000000000000',
      }),
    );
    await this.notices.toEmployees([t.ownerEmployeeId], {
      kind: t.source === 'call' ? 'call' : 'task',
      title: t.subject,
      body: t.description,
      refType: 'activity',
      refId: r.id,
    });
    return r.id;
  }

  @DefTransaction()
  async create(user: UserDto, dto: SaveActivityDto) {
    const owner = dto.ownerEmployeeId ?? user.employeeId;
    if (!owner) this.err('employee_required');
    if (!dto.customerId && !dto.leadId && !dto.opportunityId && dto.activityType !== 'task')
      this.err('activity_needs_subject');
    if (dto.done && !dto.result?.trim()) this.err('activity_result_required');
    const { done, ...rest } = dto;
    const a = await this.repo.save(
      this.repo.create({
        ...rest,
        ownerEmployeeId: owner,
        dueAt: dto.dueAt ? new Date(dto.dueAt) : done ? new Date() : undefined,
        status: done ? 'done' : 'planned',
        completedAt: done ? new Date() : undefined,
        createdBy: user.id,
      }),
    );
    if (!done && owner !== user.employeeId)
      await this.notices.toEmployees([owner], {
        kind: 'task',
        title: `Việc mới: ${dto.subject}`,
        body: `${user.name ?? ''} giao${dto.dueAt ? `, hạn ${vnTime(dto.dueAt)}` : ''}`.trim(),
        refType: 'activity',
        refId: a.id,
      });
    if (done && dto.leadId) await this.markLeadContacted(dto.leadId);
    return { message: this.i18n.commonTranslate('create_success'), data: { id: a.id } };
  }

  async update(user: UserDto, id: string, dto: Partial<SaveActivityDto>) {
    const a = await this.getOrFail(user, id);
    if (a.status !== 'planned') this.err('activity_not_planned');
    const { done, ...rest } = dto;
    await this.repo.update(id, {
      ...rest,
      dueAt: dto.dueAt ? new Date(dto.dueAt) : a.dueAt,
      updatedBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Hoàn thành phải có kết quả; cơ hội còn mở thì phải có việc kế tiếp (QT-43). */
  @DefTransaction()
  async complete(user: UserDto, id: string, dto: CompleteActivityDto) {
    const a = await this.getOrFail(user, id);
    if (a.status !== 'planned') this.err('activity_not_planned');
    if (a.opportunityId) {
      const opp = await this.opps.findOne({ where: { id: a.opportunityId } });
      if (opp && opp.status === 'open') {
        const other = await this.repo
          .createQueryBuilder('x')
          .where(
            'x."opportunityId" = :o AND x.status = :st AND x.id <> :id AND x."isDeleted" = false',
            { o: a.opportunityId, st: 'planned', id },
          )
          .getCount();
        if (!other && !dto.nextActivity) this.err('next_activity_required');
      }
    }
    await this.repo.update(id, {
      status: 'done',
      completedAt: new Date(),
      result: dto.result,
      durationMinutes: dto.durationMinutes ?? a.durationMinutes,
      nextStep: dto.nextStep ?? a.nextStep,
      updatedBy: user.id,
    });
    if (dto.nextActivity)
      await this.repo.insert({
        ...dto.nextActivity,
        dueAt: new Date(dto.nextActivity.dueAt),
        customerId: a.customerId,
        leadId: a.leadId,
        opportunityId: a.opportunityId,
        ownerEmployeeId: a.ownerEmployeeId,
        status: 'planned',
        priority: 'normal',
        source: 'manual',
        createdBy: user.id,
      } as any);
    if (a.opportunityId && (dto.nextStep || dto.nextActivity))
      await this.opps.update(a.opportunityId, {
        nextStep: dto.nextStep ?? dto.nextActivity?.subject,
      });
    if (a.leadId) await this.markLeadContacted(a.leadId);
    return { message: this.i18n.commonTranslate('activity_completed') };
  }

  /** Liên hệ đầu tiên với tiềm năng (dùng cho chỉ số thời gian phản hồi đầu). */
  private async markLeadContacted(leadId: string) {
    await this.repo.manager
      .query(
        `UPDATE leads SET "firstContactedAt" = now() WHERE id = $1 AND "firstContactedAt" IS NULL`,
        [leadId],
      )
      .catch(() => undefined);
  }

  async cancel(user: UserDto, id: string, reason: string) {
    const a = await this.getOrFail(user, id);
    if (a.status !== 'planned') this.err('activity_not_planned');
    await this.repo.update(id, { status: 'cancelled', result: reason, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async findOne(user: UserDto, id: string) {
    return { data: await this.getOrFail(user, id) };
  }

  async pagination(user: UserDto, body: PaginationDto<ActivityFilterDto>) {
    const { skip = 0, take = 20, where = {} as ActivityFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('a')
      .leftJoinAndSelect('a.ownerEmployee', 'o')
      .leftJoinAndSelect('a.customer', 'c')
      .where('a."isDeleted" = false');
    const scope = await scopeOf(this.repo.manager, user);
    if (!scope.all) qb.andWhere('a."ownerEmployeeId" IN (:...me)', { me: scope.employeeIds });
    for (const k of [
      'ownerEmployeeId',
      'customerId',
      'leadId',
      'opportunityId',
      'status',
      'activityType',
      'source',
    ] as const)
      if (where[k]) qb.andWhere(`a."${k}" = :${k}`, { [k]: where[k] });
    if (where.due === 'overdue') qb.andWhere(`a.status = 'planned' AND a."dueAt" < now()`);
    if (where.due === 'today')
      qb.andWhere(
        `a.status = 'planned' AND (a."dueAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`,
      );
    if (where.due === 'upcoming') qb.andWhere(`a.status = 'planned' AND a."dueAt" >= now()`);
    const order = where.status === 'done' ? 'a.completedAt' : 'a.dueAt';
    const [data, total] = await qb
      .orderBy(order, where.status === 'done' ? 'DESC' : 'ASC', 'NULLS LAST')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  /** Cơ hội còn mở mà không có việc kế tiếp (QT-43). */
  async opportunitiesWithoutNext(user: UserDto) {
    const scope = await scopeOf(this.repo.manager, user);
    const rows = await this.repo.manager.query(
      `SELECT o.id, o.code, o.name, o."ownerEmployeeId", e."fullName" AS "ownerName", o."expectedCloseDate"
         FROM opportunities o JOIN employees e ON e.id = o."ownerEmployeeId"
        WHERE o."isDeleted" = false AND o.status = 'open'
          AND NOT EXISTS (SELECT 1 FROM activities a WHERE a."opportunityId" = o.id AND a.status = 'planned' AND a."isDeleted" = false)
          ${scope.all ? '' : 'AND o."ownerEmployeeId" = ANY($1)'}
        ORDER BY o."expectedCloseDate" NULLS LAST LIMIT 200`,
      scope.all ? [] : [scope.employeeIds],
    );
    return { data: rows };
  }

  async summaryMine(user: UserDto) {
    if (!user.employeeId) return { overdue: 0, today: 0 };
    const [r] = await this.repo.query(
      `SELECT COUNT(*) FILTER (WHERE "dueAt" < now())::int AS overdue,
              COUNT(*) FILTER (WHERE ("dueAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date)::int AS today
         FROM activities WHERE "isDeleted" = false AND status = 'planned' AND "ownerEmployeeId" = $1`,
      [user.employeeId],
    );
    return r;
  }
}
