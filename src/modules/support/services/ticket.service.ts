import { Injectable, NotFoundException } from '@nestjs/common';
import { In, IsNull } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  ContactEntity,
  CustomerEntity,
  SalesOrderEntity,
  SlaPolicyEntity,
  TicketEntity,
} from '~/entities';
import { TicketCommentRepo, TicketPauseRepo, TicketRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NotificationService } from '../../notification/services/notification.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import {
  addBusinessMinutes,
  businessMinutesBetween,
  canReopen,
  REOPEN_DAYS,
  slaState,
  TICKET_FLOW,
} from '../business-time';
import {
  AssignTicketDto,
  CreateTicketDto,
  CsatDto,
  PriorityDto,
  ResolveDto,
  TicketFilterDto,
  UpdateTicketDto,
} from '../dto';
import { CalendarService } from './calendar.service';
import { SlaPolicyService } from './sla-policy.service';

const OPEN = ['new', 'in_progress', 'waiting_customer'];

@Injectable()
export class TicketService {
  constructor(
    private readonly repo: TicketRepo,
    private readonly pauseRepo: TicketPauseRepo,
    private readonly commentRepo: TicketCommentRepo,
    private readonly policies: SlaPolicyService,
    private readonly calendars: CalendarService,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
    private readonly actionLog: ActionLogService,
    private readonly notices: NotificationService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  private async log(
    user: UserDto,
    t: TicketEntity,
    action: keyof typeof BaseEnum.ACTION_LOG,
    description: string,
    before: unknown = {},
    after: unknown = {},
  ) {
    await this.actionLog.create({
      entityId: t.id,
      entityType: 'TicketEntity',
      actionType: BaseEnum.ACTION_LOG[action].code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `${description}: ${t.code}`,
      dataBefore: JSON.stringify(before),
      dataAfter: JSON.stringify(after),
    } as any);
  }

  private async system(user: UserDto | null, ticketId: string, body: string) {
    await this.commentRepo.insert(
      this.commentRepo.create({
        ticketId,
        kind: 'system',
        body,
        authorName: user?.name ?? 'Hệ thống',
        createdBy: user?.id ?? '00000000-0000-0000-0000-000000000000',
      }),
    );
  }

  private async noticeAssigned(user: UserDto, t: TicketEntity, employeeId?: string | null) {
    await this.notices.toEmployees(
      [employeeId],
      {
        kind: 'ticket',
        title: `Phiếu ${t.code} được giao cho bạn`,
        body: t.subject,
        refType: 'ticket',
        refId: t.id,
      },
      user.id,
    );
  }

  async getOrFail(id: string) {
    const t = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!t) throw new NotFoundException(this.i18n.commonTranslate('ticket_not_found'));
    return t;
  }

  private assertFlow(t: TicketEntity, to: string) {
    if (!(TICKET_FLOW[t.status] ?? []).includes(to)) this.err('ticket_invalid_transition');
  }

  /** Hạn theo chính sách: tính từ lúc nhận, cộng thêm số phút đã tạm dừng (QT-45). */
  private async dues(policy: SlaPolicyEntity, receivedAt: Date, pausedMinutes = 0) {
    const cal = await this.calendars.load(policy.businessCalendarId);
    return {
      firstResponseDueAt: addBusinessMinutes(receivedAt, policy.firstResponseMinutes, cal),
      resolutionDueAt: addBusinessMinutes(
        receivedAt,
        policy.resolutionMinutes + pausedMinutes,
        cal,
      ),
    };
  }

  @DefTransaction()
  async create(user: UserDto, dto: CreateTicketDto) {
    const customer = await this.repo.manager.findOne(CustomerEntity, {
      where: { id: dto.customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (dto.contactId) {
      const c = await this.repo.manager.findOne(ContactEntity, {
        where: { id: dto.contactId, customerId: dto.customerId, isDeleted: false },
      });
      if (!c) this.err('contact_not_of_customer');
    }
    if (dto.salesOrderId) {
      const o = await this.repo.manager.findOne(SalesOrderEntity, {
        where: { id: dto.salesOrderId, customerId: dto.customerId, isDeleted: false },
      });
      if (!o) this.err('order_not_of_customer');
    }
    if (dto.parentTicketId) await this.getOrFail(dto.parentTicketId);
    const receivedAt = dto.receivedAt ? new Date(dto.receivedAt) : new Date();
    if (receivedAt.getTime() > Date.now() + 60_000) this.err('received_in_future');
    const policy = await this.policies.forPriority(dto.priority);
    const t = this.repo.create({
      ...dto,
      id: uuidv4(),
      code: await this.numberSeries.next('ticket'),
      slaPolicyId: policy.id,
      status: 'new',
      ...(await this.dues(policy, receivedAt)),
      createdDate: receivedAt,
      createdBy: user.id,
    });
    await this.repo.insert(t);
    await this.system(
      user,
      t.id,
      `Tiếp nhận qua ${dto.channel}. Hạn phản hồi theo cam kết ${policy.name}.`,
    );
    await this.log(user, t, 'CREATE', 'Tạo phiếu yêu cầu');
    await this.noticeAssigned(user, t, t.assigneeEmployeeId);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: t.id, code: t.code },
    };
  }

  @DefTransaction()
  async update(user: UserDto, id: string, dto: UpdateTicketDto) {
    const t = await this.getOrFail(id);
    if (t.status === 'closed') this.err('ticket_closed');
    await this.repo.update(id, { ...dto, updatedBy: user.id });
    await this.log(user, t, 'UPDATE', 'Sửa phiếu', {}, dto);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async assign(user: UserDto, id: string, dto: AssignTicketDto) {
    const t = await this.getOrFail(id);
    if (t.status === 'closed') this.err('ticket_closed');
    await this.repo.update(id, {
      assigneeEmployeeId: dto.assigneeEmployeeId,
      slaWarnedAt: null,
      updatedBy: user.id,
    });
    await this.system(user, id, 'Giao phiếu cho người xử lý mới');
    await this.noticeAssigned(user, t, dto.assigneeEmployeeId);
    await this.log(
      user,
      t,
      'UPDATE',
      'Giao phiếu',
      { assigneeEmployeeId: t.assigneeEmployeeId },
      dto,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Đổi mức ưu tiên thì tính lại hạn theo cam kết mới, vẫn tính từ lúc nhận. */
  @DefTransaction()
  async changePriority(user: UserDto, id: string, dto: PriorityDto) {
    const t = await this.getOrFail(id);
    if (!OPEN.includes(t.status)) this.err('ticket_not_open');
    const policy = await this.policies.forPriority(dto.priority);
    const dues = await this.dues(policy, t.createdDate, t.pausedMinutes);
    await this.repo.update(id, {
      priority: dto.priority,
      slaPolicyId: policy.id,
      ...dues,
      slaWarnedAt: null,
      slaBreachedAt: null,
      updatedBy: user.id,
    });
    await this.system(user, id, `Đổi ưu tiên ${t.priority} → ${dto.priority}: ${dto.reason}`);
    await this.log(
      user,
      t,
      'UPDATE',
      'Đổi mức ưu tiên',
      { priority: t.priority },
      { priority: dto.priority, ...dues },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /**
   * Thêm trao đổi. Phản hồi đầu tiên = trả lời khách đầu tiên của nhân viên, không tính thư tự động (QT-46).
   * Khách trả lời khi phiếu đang chờ → tiếp tục đồng hồ.
   */
  @DefTransaction()
  async comment(user: UserDto, id: string, kind: string, body: string) {
    const t = await this.getOrFail(id);
    if (t.status === 'closed') this.err('ticket_closed');
    await this.commentRepo.insert(
      this.commentRepo.create({
        ticketId: id,
        kind,
        body,
        authorName: kind === 'customer' ? 'Khách hàng' : user.name,
        createdBy: user.id,
      }),
    );
    const patch: Partial<TicketEntity> = {};
    if (kind === 'reply') {
      if (!t.firstRespondedAt) patch.firstRespondedAt = new Date();
      if (t.status === 'new') patch.status = 'in_progress';
    }
    if (Object.keys(patch).length) await this.repo.update(id, { ...patch, updatedBy: user.id });
    if (kind === 'customer' && t.status === 'waiting_customer')
      await this.resume(user, id, 'Khách đã phản hồi');
    return { message: this.i18n.commonTranslate('create_success') };
  }

  /** QT-45: chờ khách phải ghi rõ chờ gì; đồng hồ giải quyết dừng. */
  @DefTransaction()
  async waitCustomer(user: UserDto, id: string, waitingFor: string) {
    const t = await this.getOrFail(id);
    this.assertFlow(t, 'waiting_customer');
    await this.pauseRepo.insert(
      this.pauseRepo.create({
        ticketId: id,
        pausedAt: new Date(),
        reason: waitingFor,
        createdBy: user.id,
      }),
    );
    await this.repo.update(id, { status: 'waiting_customer', waitingFor, updatedBy: user.id });
    await this.system(user, id, `Chờ khách: ${waitingFor}`);
    await this.log(
      user,
      t,
      'UPDATE',
      'Chờ khách',
      { status: t.status },
      { status: 'waiting_customer', waitingFor },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Đóng khoảng dừng đang mở, cộng phút làm việc đã dừng vào hạn giải quyết. */
  private async closePause(user: UserDto, t: TicketEntity) {
    const pause = await this.pauseRepo.findOne({
      where: { ticketId: t.id, resumedAt: IsNull(), isDeleted: false },
    });
    if (!pause) return t.pausedMinutes;
    const policy = await this.repo.manager.findOneOrFail(SlaPolicyEntity, {
      where: { id: t.slaPolicyId },
    });
    const cal = await this.calendars.load(policy.businessCalendarId);
    const now = new Date();
    const minutes = businessMinutesBetween(pause.pausedAt, now, cal);
    await this.pauseRepo.update(pause.id, {
      resumedAt: now,
      businessMinutes: minutes,
      updatedBy: user.id,
    });
    const pausedMinutes = t.pausedMinutes + minutes;
    await this.repo.update(t.id, {
      pausedMinutes,
      resolutionDueAt: addBusinessMinutes(
        t.createdDate,
        policy.resolutionMinutes + pausedMinutes,
        cal,
      ),
    });
    return pausedMinutes;
  }

  @DefTransaction()
  async resume(user: UserDto, id: string, note?: string) {
    const t = await this.getOrFail(id);
    if (t.status !== 'waiting_customer') this.err('ticket_not_waiting');
    const paused = await this.closePause(user, t);
    await this.repo.update(id, { status: 'in_progress', waitingFor: null, updatedBy: user.id });
    await this.system(
      user,
      id,
      `${note ?? 'Tiếp tục xử lý'} (đã dừng tổng ${paused} phút làm việc)`,
    );
    await this.log(user, t, 'UPDATE', 'Tiếp tục xử lý');
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async resolve(user: UserDto, id: string, dto: ResolveDto) {
    const t = await this.getOrFail(id);
    this.assertFlow(t, 'resolved');
    if (t.status === 'waiting_customer') await this.closePause(user, t);
    const now = new Date();
    await this.repo.update(id, {
      status: 'resolved',
      resolution: dto.resolution,
      rootCause: dto.rootCause,
      resolvedAt: now,
      waitingFor: null,
      firstRespondedAt: t.firstRespondedAt ?? now,
      updatedBy: user.id,
    });
    await this.system(user, id, `Đã giải quyết: ${dto.resolution}`);
    await this.log(
      user,
      t,
      'UPDATE',
      'Giải quyết phiếu',
      { status: t.status },
      { status: 'resolved' },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async close(user: UserDto, id: string) {
    const t = await this.getOrFail(id);
    this.assertFlow(t, 'closed');
    await this.repo.update(id, { status: 'closed', closedAt: new Date(), updatedBy: user.id });
    await this.system(user, id, 'Đóng phiếu');
    await this.log(user, t, 'UPDATE', 'Đóng phiếu');
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-48: khách quay lại trong hạn thì mở lại phiếu cũ; quá hạn thì phải tạo phiếu mới có liên kết. */
  @DefTransaction()
  async reopen(user: UserDto, id: string, reason: string) {
    const t = await this.getOrFail(id);
    if (!['resolved', 'closed'].includes(t.status)) this.err('ticket_not_resolved');
    if (!canReopen(t.resolvedAt)) {
      throw new BusinessException(
        this.i18n.commonTranslate('ticket_reopen_expired').replace('{days}', String(REOPEN_DAYS)),
      );
    }
    await this.repo.update(id, {
      status: 'in_progress',
      resolvedAt: null,
      closedAt: null,
      reopenCount: t.reopenCount + 1,
      csatScore: null,
      csatComment: null,
      updatedBy: user.id,
    });
    await this.system(user, id, `Mở lại: ${reason}`);
    await this.log(
      user,
      t,
      'UPDATE',
      'Mở lại phiếu',
      { status: t.status },
      { status: 'in_progress', reason },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async csat(user: UserDto, id: string, dto: CsatDto) {
    const t = await this.getOrFail(id);
    if (!['resolved', 'closed'].includes(t.status)) this.err('ticket_not_resolved');
    await this.repo.update(id, {
      csatScore: dto.score,
      csatComment: dto.comment,
      updatedBy: user.id,
    });
    await this.system(
      user,
      id,
      `Khách chấm ${dto.score}/5${dto.comment ? `: ${dto.comment}` : ''}`,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Trạng thái SLA của phản hồi đầu và giải quyết. */
  async withSla<T extends TicketEntity>(t: T, policy?: SlaPolicyEntity) {
    const p =
      policy ??
      (await this.repo.manager.findOneOrFail(SlaPolicyEntity, { where: { id: t.slaPolicyId } }));
    const cal = await this.calendars.load(p.businessCalendarId);
    const now = new Date();
    const warn = Number(p.warnAtPercent);
    return {
      ...t,
      sla: {
        firstResponse: slaState({
          now,
          startedAt: t.createdDate,
          dueAt: t.firstResponseDueAt,
          doneAt: t.firstRespondedAt,
          totalMinutes: p.firstResponseMinutes,
          warnAtPercent: warn,
          cal,
        }),
        resolution: slaState({
          now,
          startedAt: t.createdDate,
          dueAt: t.resolutionDueAt,
          doneAt: t.resolvedAt,
          totalMinutes: p.resolutionMinutes + t.pausedMinutes,
          warnAtPercent: warn,
          paused: t.status === 'waiting_customer',
          cal,
        }),
      },
    };
  }

  async findOne(id: string) {
    const t = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: {
        customer: true,
        contact: true,
        salesOrder: true,
        product: true,
        slaPolicy: true,
        assignee: true,
      },
    });
    if (!t) throw new NotFoundException(this.i18n.commonTranslate('ticket_not_found'));
    const [comments, pauses, children, parent] = await Promise.all([
      this.commentRepo.find({
        where: { ticketId: id, isDeleted: false },
        order: { createdDate: 'ASC' },
      }),
      this.pauseRepo.find({
        where: { ticketId: id, isDeleted: false },
        order: { pausedAt: 'ASC' },
      }),
      this.repo.find({
        where: { parentTicketId: id, isDeleted: false },
        select: { id: true, code: true, status: true, subject: true },
      }),
      t.parentTicketId
        ? this.repo.findOne({
            where: { id: t.parentTicketId },
            select: { id: true, code: true, status: true, subject: true },
          })
        : null,
    ]);
    return {
      message: this.i18n.commonTranslate('find_success'),
      data: {
        ...(await this.withSla(t, t.slaPolicy)),
        comments,
        pauses,
        children,
        parent,
        canReopen: canReopen(t.resolvedAt),
        reopenDays: REOPEN_DAYS,
      },
    };
  }

  async pagination(body: PaginationDto<TicketFilterDto>) {
    const { skip = 0, take = 20, where = {} as TicketFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.customer', 'c')
      .leftJoinAndSelect('t.assignee', 'a')
      .leftJoinAndSelect('t.slaPolicy', 'p')
      .where('t."isDeleted" = false');
    if (where.status) qb.andWhere('t.status = :st', { st: where.status });
    if (where.openOnly) qb.andWhere('t.status IN (:...open)', { open: OPEN });
    if (where.priority) qb.andWhere('t.priority = :pr', { pr: where.priority });
    if (where.ticketType) qb.andWhere('t."ticketType" = :tt', { tt: where.ticketType });
    if (where.customerId) qb.andWhere('t."customerId" = :cid', { cid: where.customerId });
    if (where.assigneeEmployeeId)
      qb.andWhere('t."assigneeEmployeeId" = :aid', { aid: where.assigneeEmployeeId });
    if (where.unassigned) qb.andWhere('t."assigneeEmployeeId" IS NULL');
    if (where.keyword)
      qb.andWhere('(t.code ILIKE :kw OR t.subject ILIKE :kw OR c.name ILIKE :kw)', {
        kw: `%${where.keyword}%`,
      });
    if (where.slaState === 'breached') {
      qb.andWhere(
        `((t."firstRespondedAt" IS NULL AND t."firstResponseDueAt" < now() AND t.status IN (:...open2))
          OR (t."resolvedAt" IS NULL AND t."resolutionDueAt" < now() AND t.status IN ('new','in_progress')))`,
        { open2: OPEN },
      );
    }
    if (where.slaState === 'warning')
      qb.andWhere(
        't."slaWarnedAt" IS NOT NULL AND t."slaBreachedAt" IS NULL AND t.status IN (:...open3)',
        { open3: OPEN },
      );
    const [rows, total] = await qb
      .orderBy('t.resolutionDueAt', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    const data = await Promise.all(rows.map(r => this.withSla(r, r.slaPolicy)));
    return { data, total };
  }

  /** Số liệu tổng hợp cho trang chủ chăm sóc khách hàng. */
  async summary(assigneeEmployeeId?: string) {
    const scope = assigneeEmployeeId ? 'AND "assigneeEmployeeId" = $1' : '';
    const params = assigneeEmployeeId ? [assigneeEmployeeId] : [];
    const [r] = await this.repo.manager.query(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('new','in_progress','waiting_customer')) AS open,
         COUNT(*) FILTER (WHERE status = 'new' AND "assigneeEmployeeId" IS NULL) AS unassigned,
         COUNT(*) FILTER (WHERE status = 'waiting_customer') AS waiting,
         COUNT(*) FILTER (WHERE ("resolvedAt" IS NULL AND status IN ('new','in_progress') AND "resolutionDueAt" < now())
                            OR ("firstRespondedAt" IS NULL AND status IN ('new','in_progress','waiting_customer') AND "firstResponseDueAt" < now())) AS breached,
         COUNT(*) FILTER (WHERE "resolvedAt" >= now() - interval '30 days') AS resolved30,
         COUNT(*) FILTER (WHERE "resolvedAt" >= now() - interval '30 days' AND "resolvedAt" <= "resolutionDueAt") AS resolved30OnTime,
         AVG("csatScore") FILTER (WHERE "resolvedAt" >= now() - interval '30 days') AS csat30
       FROM tickets WHERE "isDeleted" = false ${scope}`,
      params,
    );
    const resolved = Number(r.resolved30);
    return {
      open: Number(r.open),
      unassigned: Number(r.unassigned),
      waiting: Number(r.waiting),
      breached: Number(r.breached),
      resolved30: resolved,
      onTimePercent: resolved
        ? Math.round((Number(r.resolved30ontime) / resolved) * 1000) / 10
        : null,
      csat30: r.csat30 == null ? null : Math.round(Number(r.csat30) * 10) / 10,
    };
  }

  /** QT-49: khách còn khiếu nại chưa xong → tạm ngừng gửi tin bán hàng (CRM-07 dùng). */
  async hasOpenComplaint(customerId: string) {
    const n = await this.repo.count({
      where: { customerId, ticketType: 'complaint', status: In(OPEN), isDeleted: false },
    });
    return n > 0;
  }

  /** Phiếu cần cảnh báo / báo quá hạn (dùng cho bộ theo dõi SLA). */
  async openWithPolicy() {
    return this.repo.find({
      where: { status: In(['new', 'in_progress']), isDeleted: false, slaBreachedAt: IsNull() },
      relations: { slaPolicy: true, assignee: true, customer: true },
    });
  }

  async markAlert(id: string, field: 'slaWarnedAt' | 'slaBreachedAt', note: string) {
    await this.repo.update(id, { [field]: new Date() });
    await this.system(null, id, note);
  }
}
