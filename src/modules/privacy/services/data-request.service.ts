import { Injectable, NotFoundException } from '@nestjs/common';
import { BusinessException } from '~/common/systems/exceptions';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { PaginationDto, UserDto } from '~/dto';
import { DataSubjectRequestEntity } from '~/entities';
import {
  BusinessCalendarRepo,
  ConsentEventRepo,
  ConsentRepo,
  DataSubjectRequestRepo,
  MessageLogRepo,
  TicketRepo,
} from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { addBusinessMinutes } from '../../support/business-time';
import { CalendarService } from '../../support/services/calendar.service';
import { CreateDsrDto, DsrFilterDto, ExtendDsrDto, NoteDto } from '../dto';
import { DSR_ACK_WORKING_DAYS, dsrDueAt, dsrMaxExtensionDays } from '../privacy.rules';
import { ConsentService } from './consent.service';
import { SubjectService } from './subject.service';

const OPEN = ['new', 'acknowledged'];
const minutesOf = (ranges: [string, string][] = []) =>
  ranges.reduce(
    (s, [a, b]) =>
      s +
      (Number(b.slice(0, 2)) * 60 + Number(b.slice(3))) -
      (Number(a.slice(0, 2)) * 60 + Number(a.slice(3))),
    0,
  );

/** Yêu cầu của chủ thể dữ liệu: phản hồi trong 2 ngày làm việc, xong trong hạn theo loại (Nghị định 356/2025). */
@Injectable()
export class DataRequestService {
  constructor(
    private readonly repo: DataSubjectRequestRepo,
    private readonly calendars: BusinessCalendarRepo,
    private readonly calendarService: CalendarService,
    private readonly consentRepo: ConsentRepo,
    private readonly consentEvents: ConsentEventRepo,
    private readonly messages: MessageLogRepo,
    private readonly tickets: TicketRepo,
    private readonly subjects: SubjectService,
    private readonly consents: ConsentService,
    private readonly numberSeries: NumberSeriesService,
    private readonly actionLog: ActionLogService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  private async log(user: UserDto, r: DataSubjectRequestEntity, description: string) {
    await this.actionLog.create({
      entityId: r.id,
      entityType: 'DataSubjectRequestEntity',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `${description}: ${r.code}`,
      dataBefore: '{}',
      dataAfter: '{}',
    } as any);
  }

  private async getOrFail(id: string) {
    const r = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { handler: true },
    });
    if (!r) throw new NotFoundException(this.i18n.commonTranslate('dsr_not_found'));
    return r;
  }

  /** Hạn phản hồi = cộng 2 ngày làm việc theo lịch hành chính (hoặc lịch đang dùng đầu tiên). */
  async ackDue(receivedAt: Date) {
    const c =
      (await this.calendars.findOne({ where: { code: 'HANH_CHINH', isDeleted: false } })) ??
      (await this.calendars.findOne({
        where: { isDeleted: false, isActive: true },
        order: { createdDate: 'ASC' },
      }));
    if (!c) return new Date(receivedAt.getTime() + 2 * 86_400_000);
    const cal = await this.calendarService.load(c.id);
    const perDay = minutesOf(cal.weeklyHours['1']) || 480;
    return addBusinessMinutes(receivedAt, DSR_ACK_WORKING_DAYS * perDay, cal);
  }

  async create(user: UserDto, dto: CreateDsrDto) {
    const s = await this.subjects.get(dto.subjectType, dto.subjectId);
    const receivedAt = dto.receivedAt ? new Date(dto.receivedAt) : new Date();
    const involvesProcessor = !!dto.involvesProcessor;
    const code = await this.numberSeries.next('dataRequest', receivedAt);
    const r = await this.repo.save(
      this.repo.create({
        code,
        subjectType: s.type,
        subjectId: s.id,
        subjectName: s.name,
        requestType: dto.requestType,
        channel: dto.channel,
        detail: dto.detail,
        involvesProcessor,
        receivedAt,
        ackDueAt: await this.ackDue(receivedAt),
        dueAt: dsrDueAt(dto.requestType, receivedAt, involvesProcessor),
        status: 'new',
        handlerEmployeeId: dto.handlerEmployeeId ?? user.employeeId,
        createdBy: user.id,
      }),
    );
    // Rút đồng ý thì dừng gửi ngay từ lúc nhận, không chờ xử lý xong (QT-10).
    if (dto.requestType === 'withdraw' || dto.requestType === 'object')
      await this.consents.revokeAll(user, s.type, s.id, 'data_request', code);
    await this.log(user, r, 'Tiếp nhận yêu cầu dữ liệu');
    return { message: this.i18n.commonTranslate('create_success'), data: { id: r.id, code } };
  }

  async acknowledge(user: UserDto, id: string, dto: NoteDto) {
    const r = await this.getOrFail(id);
    if (r.status !== 'new') this.err('dsr_bad_status');
    await this.repo.update(id, {
      status: 'acknowledged',
      acknowledgedAt: new Date(),
      resultNote: dto.note,
      updatedBy: user.id,
    });
    await this.log(user, r, 'Đã phản hồi người yêu cầu');
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Gia hạn một lần, không quá mức của loại yêu cầu. */
  async extend(user: UserDto, id: string, dto: ExtendDsrDto) {
    const r = await this.getOrFail(id);
    if (!OPEN.includes(r.status)) this.err('dsr_bad_status');
    if (r.extendedDueAt) this.err('dsr_already_extended');
    const max = dsrMaxExtensionDays(r.requestType);
    if (dto.days > max)
      throw new BusinessException(this.i18n.commonTranslate('dsr_extension_too_long', { max }));
    const extendedDueAt = new Date(new Date(r.dueAt).getTime() + dto.days * 86_400_000);
    await this.repo.update(id, { extendedDueAt, extensionReason: dto.reason, updatedBy: user.id });
    await this.log(user, r, `Gia hạn ${dto.days} ngày`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Hoàn thành và thực hiện hệ quả theo loại yêu cầu. */
  @DefTransaction()
  async complete(user: UserDto, id: string, dto: NoteDto) {
    const r = await this.getOrFail(id);
    if (!OPEN.includes(r.status)) this.err('dsr_bad_status');
    const notes: string[] = [dto.note];
    if (['withdraw', 'object', 'restrict', 'delete'].includes(r.requestType)) {
      await this.consents.revokeAll(user, r.subjectType, r.subjectId, 'data_request', r.code);
      notes.push('Đã rút mọi đồng ý quảng cáo.');
    }
    if (r.requestType === 'delete') {
      const s = await this.subjects.get(r.subjectType, r.subjectId);
      if (s.type === 'customer' && s.customerType !== 'individual')
        notes.push('Khách là doanh nghiệp: chỉ ẩn danh người liên hệ.');
      const done = await this.subjects.anonymize(user, s);
      await this.messages.update(
        { subjectType: r.subjectType, subjectId: r.subjectId },
        { address: null as any, body: '[đã xóa]' },
      );
      notes.push(`Đã ẩn danh: ${done.join(', ') || 'không có dữ liệu cá nhân'}.`);
      await this.repo.update(id, { subjectName: 'Đã xóa theo yêu cầu' });
    }
    await this.repo.update(id, {
      status: 'completed',
      completedAt: new Date(),
      acknowledgedAt: r.acknowledgedAt ?? new Date(),
      resultNote: notes.join('\n'),
      updatedBy: user.id,
    });
    await this.log(user, r, 'Hoàn thành yêu cầu dữ liệu');
    return { message: this.i18n.commonTranslate('dsr_completed') };
  }

  async reject(user: UserDto, id: string, dto: NoteDto) {
    const r = await this.getOrFail(id);
    if (!OPEN.includes(r.status)) this.err('dsr_bad_status');
    await this.repo.update(id, {
      status: 'rejected',
      completedAt: new Date(),
      resultNote: dto.note,
      updatedBy: user.id,
    });
    await this.log(user, r, 'Từ chối yêu cầu dữ liệu');
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Bản sao dữ liệu đang lưu về người này (cho yêu cầu xem / nhận bản sao). */
  async export(user: UserDto, id: string) {
    const r = await this.getOrFail(id);
    const profile = await this.subjects.raw(r.subjectType, r.subjectId);
    const consents = await this.consentRepo.find({
      where: { subjectType: r.subjectType, subjectId: r.subjectId, isDeleted: false },
    });
    const events = consents.length
      ? await this.consentEvents
          .createQueryBuilder('e')
          .where('e."consentId" IN (:...ids)', { ids: consents.map(c => c.id) })
          .orderBy('e.occurredAt')
          .getMany()
      : [];
    const messages = await this.messages.find({
      where: { subjectType: r.subjectType, subjectId: r.subjectId },
      order: { sentAt: 'DESC' },
      take: 500,
    });
    const tickets =
      r.subjectType === 'customer'
        ? await this.tickets.find({
            where: { customerId: r.subjectId, isDeleted: false },
            select: { code: true, subject: true, status: true, createdDate: true },
          })
        : [];
    await this.log(user, r, 'Xuất bản sao dữ liệu');
    const strip = (o: any) => {
      if (!o) return o;
      const { createdBy, updatedBy, deletedBy, version, ...rest } = o;
      return rest;
    };
    return {
      data: {
        request: { code: r.code, requestType: r.requestType, receivedAt: r.receivedAt },
        exportedAt: new Date(),
        profile: strip(profile),
        consents: consents.map(strip),
        consentHistory: events.map(e => ({
          consentId: e.consentId,
          action: e.action,
          occurredAt: e.occurredAt,
          source: e.source,
          consentText: e.consentText,
          evidence: e.evidence,
        })),
        messages: messages.map(m => ({
          channel: m.channel,
          purpose: m.purpose,
          sentAt: m.sentAt,
          status: m.status,
          body: m.body,
        })),
        tickets,
      },
    };
  }

  private withClock(r: DataSubjectRequestEntity) {
    const now = Date.now();
    const due = new Date(r.extendedDueAt ?? r.dueAt).getTime();
    const open = OPEN.includes(r.status);
    return {
      ...r,
      effectiveDueAt: new Date(due),
      ackOverdue: r.status === 'new' && new Date(r.ackDueAt).getTime() < now,
      overdue: open && due < now,
      daysLeft: open ? Math.ceil((due - now) / 86_400_000) : null,
    };
  }

  async findOne(id: string) {
    return {
      message: this.i18n.commonTranslate('find_success'),
      data: this.withClock(await this.getOrFail(id)),
    };
  }

  async pagination(body: PaginationDto<DsrFilterDto>) {
    const { skip = 0, take = 20, where = {} as DsrFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.handler', 'h')
      .where('r."isDeleted" = false');
    if (where.status) qb.andWhere('r.status = :st', { st: where.status });
    if (where.requestType) qb.andWhere('r."requestType" = :t', { t: where.requestType });
    if (where.openOnly) qb.andWhere('r.status IN (:...open)', { open: OPEN });
    if (where.overdue)
      qb.andWhere('r.status IN (:...o2) AND COALESCE(r."extendedDueAt", r."dueAt") < now()', {
        o2: OPEN,
      });
    if (where.keyword)
      qb.andWhere('(r.code ILIKE :kw OR r."subjectName" ILIKE :kw)', { kw: `%${where.keyword}%` });
    const [rows, total] = await qb
      .orderBy('r.dueAt', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data: rows.map(r => this.withClock(r)), total };
  }

  async summary() {
    const [r] = await this.repo.query(
      `SELECT COUNT(*) FILTER (WHERE status IN ('new','acknowledged'))::int AS open,
              COUNT(*) FILTER (WHERE status = 'new' AND "ackDueAt" < now())::int AS "ackOverdue",
              COUNT(*) FILTER (WHERE status IN ('new','acknowledged') AND COALESCE("extendedDueAt","dueAt") < now())::int AS overdue
         FROM data_subject_requests WHERE "isDeleted" = false`,
    );
    return r;
  }
}
