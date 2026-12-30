import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import axios from 'axios';
import { DefTransaction } from '~/common/core/decorator';
import { normalizePhone, vnDate } from '~/common/helpers';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { applyScope, inScope } from '~/common/helpers/scope.helper';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CallEntity, LeadEntity, TicketEntity } from '~/entities';
import {
  CallAgentRepo,
  CallCenterSettingRepo,
  CallListItemRepo,
  CallRecordingLogRepo,
  CallRepo,
} from '~/repositories';
import { ActivityService } from '../../engagement/services/activity.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { LeadService } from '../../lead/lead.service';
import { NotificationService } from '../../notification/services/notification.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { ConsentService } from '../../privacy/services/consent.service';
import { MessagingService } from '../../privacy/services/messaging.service';
import { SubjectService } from '../../privacy/services/subject.service';
import { callKpis, PhoneMatch, resolveMatch, routeCall } from '../call.rules';
import {
  AttachDto,
  CallEventDto,
  CallFilterDto,
  DialDto,
  OutcomeDto,
  PresenceDto,
  SaveAgentDto,
  SaveCallSettingDto,
} from '../dto';

/** Vai trò được nghe lại ghi âm (QT-87). */
const LISTENERS = ['GIAM_DOC', 'GD_KINH_DOANH', 'TRUONG_NHOM', 'BAO_VE_DU_LIEU'];
const DEFAULT_GROUP = 'CSKH';
const DEFAULTS = {
  answerThresholdSeconds: 20,
  recordingRetentionDays: 180,
  callbackWithinMinutes: 30,
  recordingNotice: 'Cuộc gọi này được ghi âm để nâng cao chất lượng phục vụ.',
};

/** NV-15. Tổng đài: nhận diện người gọi, chuyển cuộc, gọi đi, kết quả, ghi âm, chỉ số. */
@Injectable()
export class CallService {
  private readonly logger = new Logger(CallService.name);

  constructor(
    private readonly repo: CallRepo,
    private readonly agents: CallAgentRepo,
    private readonly settings: CallCenterSettingRepo,
    private readonly recordingLogs: CallRecordingLogRepo,
    private readonly items: CallListItemRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly messaging: MessagingService,
    private readonly subjects: SubjectService,
    private readonly consents: ConsentService,
    private readonly activities: ActivityService,
    private readonly leads: LeadService,
    private readonly notices: NotificationService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  // ---------- Cấu hình ----------

  async setting() {
    return (await this.settings.findOne({ where: { isDeleted: false } })) ?? DEFAULTS;
  }

  async saveSetting(user: UserDto, dto: SaveCallSettingDto) {
    const s = await this.settings.findOne({ where: { isDeleted: false } });
    if (s) await this.settings.update(s.id!, { ...dto, updatedBy: user.id });
    else await this.settings.insert({ ...dto, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async listAgents() {
    return {
      data: await this.agents.find({
        where: { isDeleted: false },
        relations: { employee: true },
        order: { groupCode: 'ASC', extension: 'ASC' },
      }),
    };
  }

  async saveAgent(user: UserDto, dto: SaveAgentDto, id?: string) {
    const dup = await this.agents.findOne({
      where: [
        { employeeId: dto.employeeId, isDeleted: false },
        { extension: dto.extension, isDeleted: false },
      ],
    });
    if (dup && dup.id !== id) this.err('call_agent_duplicate');
    if (id) await this.agents.update({ id, isDeleted: false }, { ...dto, updatedBy: user.id });
    else await this.agents.insert({ ...dto, presence: 'offline', createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async removeAgent(user: UserDto, id: string) {
    await this.agents.update(
      { id, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  private myAgent(user: UserDto) {
    return user.employeeId
      ? this.agents.findOne({ where: { employeeId: user.employeeId, isDeleted: false } })
      : null;
  }

  async me(user: UserDto) {
    const s = await this.setting();
    return { data: { agent: await this.myAgent(user), recordingNotice: s.recordingNotice } };
  }

  async setPresence(user: UserDto, dto: PresenceDto) {
    const a = await this.myAgent(user);
    if (!a) this.err('call_agent_missing');
    await this.agents.update(a.id!, { presence: dto.presence, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Nhận diện ----------

  /** QT-84: chuẩn hóa số rồi mới tra, để 0912… và +84912… là một. */
  async matches(phone: string): Promise<PhoneMatch[]> {
    const p = normalizePhone(phone);
    if (!p) return [];
    return this.repo.query(
      `SELECT 'customer' AS "subjectType", id AS "subjectId", name, id AS "customerId", "ownerEmployeeId"
         FROM customers WHERE "phoneNormalized" = $1 AND "isDeleted" = false
       UNION ALL
       SELECT 'contact', k.id, k."fullName" || COALESCE(' (' || c.name || ')', ''), k."customerId", c."ownerEmployeeId"
         FROM contacts k LEFT JOIN customers c ON c.id = k."customerId" WHERE k."phoneNormalized" = $1 AND k."isDeleted" = false
       UNION ALL
       SELECT 'lead', id, "fullName", NULL, "ownerEmployeeId"
         FROM leads WHERE "phoneNormalized" = $1 AND "isDeleted" = false AND status <> 'converted' LIMIT 50`,
      [p],
    );
  }

  /** Hồ sơ hiện lên khi có cuộc gọi: đơn gần nhất, phiếu đang mở, nợ quá hạn. */
  async lookup(phone: string) {
    const list = await this.matches(phone);
    const ids = [...new Set(list.map(m => m.customerId).filter(Boolean))];
    const info: any[] = ids.length
      ? await this.repo.query(
          `SELECT c.id, c.code, c.name, e."fullName" AS "ownerName",
                  (SELECT json_build_object('id', o.id, 'code', o.code, 'orderDate', o."orderDate", 'status', o.status, 'grandTotal', o."grandTotal")
                     FROM sales_orders o WHERE o."customerId" = c.id AND o."isDeleted" = false ORDER BY o."createdDate" DESC LIMIT 1) AS "lastOrder",
                  (SELECT COALESCE(json_agg(json_build_object('id', t.id, 'code', t.code, 'subject', t.subject, 'status', t.status)), '[]')
                     FROM (SELECT * FROM tickets WHERE "customerId" = c.id AND "isDeleted" = false AND status IN ('new','in_progress','waiting_customer')
                            ORDER BY "createdDate" DESC LIMIT 5) t) AS "openTickets",
                  (SELECT COALESCE(SUM(total - "paidAmount" - "creditedAmount"),0)::float FROM invoices i
                    WHERE i."customerId" = c.id AND i.kind = 'invoice' AND i.status IN ('issued','partially_paid') AND i."dueDate" < $2 AND i."isDeleted" = false) AS overdue
             FROM customers c LEFT JOIN employees e ON e.id = c."ownerEmployeeId" WHERE c.id = ANY($1::uuid[])`,
          [ids, vnDate()],
        )
      : [];
    const by = new Map(info.map(i => [i.id, i]));
    return {
      phone: normalizePhone(phone) ?? phone,
      count: resolveMatch(list).count,
      matches: list.map(m => ({ ...m, customer: m.customerId ? by.get(m.customerId) : null })),
    };
  }

  // ---------- Sự kiện từ tổng đài ----------

  /**
   * Nhà cung cấp có thể gửi trùng hoặc sai thứ tự; khóa theo mã cuộc nên mỗi cuộc chỉ có một dòng
   * và trạng thái đã kết thúc không quay lại "đang đổ chuông".
   */
  @DefTransaction()
  async handleEvent(e: CallEventDto) {
    await this.repo.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [`call:${e.callId}`]);
    let c = await this.repo.findOne({ where: { providerCallId: e.callId, isDeleted: false } });
    const at = e.at ? new Date(e.at) : new Date();
    if (!c) {
      if (!e.phone) this.err('call_phone_required');
      c = await this.createCall({
        direction: e.direction ?? 'inbound',
        phone: e.phone,
        providerCallId: e.callId,
        startedAt: at,
        extension: e.extension,
      });
    }
    const upd: Partial<CallEntity> = {};
    if (e.extension && e.extension !== c.extension) {
      upd.extension = e.extension;
      const a = await this.agents.findOne({ where: { extension: e.extension, isDeleted: false } });
      if (a) upd.agentEmployeeId = a.employeeId;
    }
    // Sự kiện có thể tới sai thứ tự: chỉ nhận giờ nghe máy nếu nó xảy ra trước lúc kết thúc.
    if (e.event === 'answered' && !c.answeredAt && (!c.endedAt || at < c.endedAt)) {
      upd.answeredAt = at;
      upd.status = c.endedAt ? 'completed' : 'in_progress';
    }
    if (e.event === 'ended' && !c.endedAt) {
      upd.endedAt = at;
      upd.holdSeconds = e.holdSeconds ?? 0;
      upd.status = c.answeredAt ? 'completed' : c.direction === 'inbound' ? 'missed' : 'no_answer';
    }
    if (e.recordingUrl) {
      const s = await this.setting();
      upd.recordingUrl = e.recordingUrl;
      upd.hasRecording = true;
      upd.recordingExpiresAt = new Date(
        c.startedAt.getTime() + s.recordingRetentionDays * 86_400_000,
      );
    }
    if (Object.keys(upd).length) await this.repo.update(c.id!, upd);
    const now = { ...c, ...upd } as CallEntity;
    if (upd.status === 'missed') await this.scheduleCallback(now);
    if (now.agentEmployeeId && (upd.status === 'in_progress' || upd.endedAt))
      await this.agents.update(
        { employeeId: now.agentEmployeeId, isDeleted: false },
        { presence: upd.endedAt ? 'available' : 'busy' },
      );
    if (e.event !== 'ringing' || now.direction !== 'inbound') return { data: { id: c.id } };

    // QT-86: trả kèm lời báo ghi âm để tổng đài phát ngay đầu cuộc.
    const s = await this.setting();
    const owner = (await this.matches(now.phone)).find(m => m.ownerEmployeeId)?.ownerEmployeeId;
    const agents = await this.agents.find({ where: { isDeleted: false, isActive: true } });
    const route = routeCall(owner ?? null, agents, DEFAULT_GROUP);
    if (route.extensions.length === 1 && !now.agentEmployeeId) {
      const a = agents.find(x => x.extension === route.extensions[0])!;
      await this.repo.update(c.id!, { agentEmployeeId: a.employeeId, extension: a.extension });
    }
    return { data: { id: c.id, route, recordingNotice: s.recordingNotice } };
  }

  private async createCall(p: {
    direction: string;
    phone: string;
    startedAt?: Date;
    providerCallId?: string;
    extension?: string;
    agentEmployeeId?: string | null;
    purpose?: string;
  }): Promise<CallEntity> {
    const { count, auto } = resolveMatch(await this.matches(p.phone));
    const agent =
      !p.agentEmployeeId && p.extension
        ? await this.agents.findOne({ where: { extension: p.extension, isDeleted: false } })
        : null;
    return this.repo.save(
      this.repo.create({
        ...p,
        code: await this.numberSeries.next('call'),
        phoneNormalized: normalizePhone(p.phone),
        purpose: p.purpose ?? 'service',
        status: 'ringing',
        startedAt: p.startedAt ?? new Date(),
        matchCount: count,
        agentEmployeeId: p.agentEmployeeId ?? agent?.employeeId,
        subjectType: auto?.subjectType,
        subjectId: auto?.subjectId,
        subjectName: auto?.name,
        customerId: auto?.customerId ?? undefined,
        createdBy: SYSTEM_USER.id,
      } as Partial<CallEntity>),
    );
  }

  /** Cuộc nhỡ thì sinh việc gọi lại cho người phụ trách; khách lạ thì giao cho nhóm trực. */
  private async scheduleCallback(c: CallEntity) {
    const s = await this.setting();
    const found = await this.matches(c.phone);
    let owner = found.find(m => m.ownerEmployeeId)?.ownerEmployeeId ?? c.agentEmployeeId;
    if (!owner) {
      const [a] = await this.repo.query(
        `SELECT g."employeeId" FROM call_agents g WHERE g."isDeleted" = false AND g."groupCode" = $1
          ORDER BY (g.presence = 'offline'), (SELECT COUNT(*) FROM activities x WHERE x."ownerEmployeeId" = g."employeeId" AND x.source = 'call' AND x.status = 'planned') LIMIT 1`,
        [DEFAULT_GROUP],
      );
      owner = a?.employeeId;
    }
    const title = `Gọi lại ${c.subjectName ?? c.phone} (cuộc nhỡ ${c.code})`;
    if (!owner) {
      await this.notices.toRoles(['CSKH'], { kind: 'call', title, refType: 'call', refId: c.id });
      return;
    }
    const activityId = await this.activities.createSystemTask({
      ownerEmployeeId: owner,
      activityType: 'call',
      subject: title,
      description: `Số ${c.phone}`,
      customerId: c.customerId,
      leadId: c.subjectType === 'lead' ? c.subjectId : undefined,
      dueAt: new Date(Date.now() + s.callbackWithinMinutes * 60_000),
      priority: 'high',
      source: 'call',
      refType: 'call',
      refId: c.id,
    });
    if (activityId) await this.repo.update(c.id!, { callbackActivityId: activityId });
  }

  // ---------- Thao tác của nhân viên ----------

  /** Cuộc đang đổ chuông hoặc đang nói của tôi, để hiện hồ sơ khách. */
  async live(user: UserDto) {
    if (!user.employeeId) return { data: [] };
    const a = await this.myAgent(user);
    const rows = await this.repo
      .createQueryBuilder('c')
      .where(
        `c."isDeleted" = false AND c.status IN ('ringing','in_progress') AND c."startedAt" > now() - interval '2 hours'`,
      )
      .andWhere(
        a
          ? `(c."agentEmployeeId" = :me OR (c."agentEmployeeId" IS NULL AND c.direction = 'inbound' AND :g = '${DEFAULT_GROUP}'))`
          : 'c."agentEmployeeId" = :me',
        { me: user.employeeId, g: a?.groupCode },
      )
      .orderBy('c.startedAt', 'DESC')
      .take(5)
      .getMany();
    return {
      data: await Promise.all(rows.map(async c => ({ ...c, lookup: await this.lookup(c.phone) }))),
    };
  }

  private async getOrFail(id: string) {
    const c = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!c) throw new NotFoundException(this.i18n.commonTranslate('call_not_found'));
    return c;
  }

  /** Chưa nối tổng đài: nhân viên gõ số đang gọi đến để tra và ghi cuộc. */
  @DefTransaction()
  async manualInbound(user: UserDto, phone: string) {
    if (!user.employeeId) this.err('employee_account_required');
    const c = await this.createCall({
      direction: 'inbound',
      phone,
      agentEmployeeId: user.employeeId,
    });
    await this.repo.update(c.id!, { status: 'in_progress', answeredAt: c.startedAt });
    return { data: { id: c.id, code: c.code, ...(await this.lookup(phone)) } };
  }

  /** QT-85: nhân viên chọn đúng hồ sơ cho cuộc gọi. */
  async attach(user: UserDto, id: string, dto: AttachDto) {
    await this.getOrFail(id);
    const s = await this.subjects.get(dto.subjectType, dto.subjectId);
    await this.repo.update(id, {
      subjectType: s.type,
      subjectId: s.id,
      subjectName: s.name,
      customerId: s.customerId ?? undefined,
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** QT-88: cuộc bán hàng qua cổng kiểm đồng ý, khung giờ, số lần; cuộc chăm sóc thì không giới hạn. */
  async dial(user: UserDto, dto: DialDto) {
    if (!user.employeeId) this.err('employee_account_required');
    const s = await this.subjects.get(dto.subjectType, dto.subjectId);
    if (!s.phone) this.err('message_blocked_no_address');
    if (dto.callListItemId) {
      const item = await this.items.findOne({
        where: { id: dto.callListItemId, isDeleted: false },
      });
      if (!item || item.subjectId !== s.id) this.err('call_item_not_found');
      if (item.status !== 'pending') this.err('call_item_not_pending');
    }
    const r = await this.messaging.sendTo(
      user,
      s,
      'call',
      dto.purpose === 'sales' ? 'marketing' : 'service',
      `Gọi ${dto.purpose === 'sales' ? 'bán hàng' : 'chăm sóc'}`,
    );
    if (!r.allowed) this.err(`message_blocked_${r.reason}`);
    const agent = await this.myAgent(user);
    const c = await this.createCall({
      direction: 'outbound',
      phone: s.phone,
      purpose: dto.purpose,
      agentEmployeeId: user.employeeId,
      extension: agent?.extension,
    });
    const upd: Partial<CallEntity> = {
      subjectType: s.type,
      subjectId: s.id,
      subjectName: s.name,
      customerId: s.customerId ?? undefined,
      callListItemId: dto.callListItemId,
    };
    let mode = 'manual';
    if (process.env.CALL_GATEWAY_URL && agent) {
      try {
        const headers: Record<string, string> = {};
        if (process.env.CALL_GATEWAY_TOKEN)
          headers.Authorization = `Bearer ${process.env.CALL_GATEWAY_TOKEN}`;
        const res = await axios.post(
          process.env.CALL_GATEWAY_URL,
          { extension: agent.extension, to: s.phone, reference: c.id },
          { headers, timeout: 10_000 },
        );
        upd.providerCallId = String(res.data?.callId ?? res.data?.id ?? c.id).slice(0, 100);
        mode = 'provider';
      } catch (e) {
        this.logger.warn(`Tổng đài không nhận lệnh gọi: ${(e as Error).message}`);
      }
    }
    await this.repo.update(c.id!, upd);
    return { data: { id: c.id, code: c.code, phone: s.phone, name: s.name, mode } };
  }

  /** Kết thúc cuộc: ghi kết quả và bước tiếp theo. */
  @DefTransaction()
  async setOutcome(user: UserDto, id: string, dto: OutcomeDto) {
    const c = await this.getOrFail(id);
    if (c.outcome) this.err('call_outcome_recorded');
    if (dto.outcome === 'callback' && !dto.callbackAt) this.err('callback_time_required');
    const talked = ['reached', 'callback', 'refused'].includes(dto.outcome);
    const now = new Date();
    const upd: Partial<CallEntity> = {
      outcome: dto.outcome,
      note: dto.note,
      resolvedFirstCall: dto.resolvedFirstCall,
      wrapSeconds: dto.wrapSeconds ?? 0,
      agentEmployeeId: c.agentEmployeeId ?? user.employeeId,
      updatedBy: user.id,
    };
    if (dto.ticketId) {
      const t = await this.repo.manager.findOne(TicketEntity, {
        where: { id: dto.ticketId, isDeleted: false },
      });
      if (!t || (c.customerId && t.customerId !== c.customerId)) this.err('ticket_not_of_customer');
      upd.ticketId = dto.ticketId;
    }
    // Gọi bằng máy ngoài tổng đài: thời điểm lấy theo lúc nhân viên bấm gọi và bấm lưu.
    if (!c.endedAt && !c.providerCallId) {
      upd.endedAt = now;
      if (talked && !c.answeredAt) upd.answeredAt = c.startedAt;
      upd.status = talked || c.answeredAt ? 'completed' : 'no_answer';
    }
    await this.repo.update(id, upd);
    if (c.subjectType && c.subjectId)
      await this.applyOutcome(user, { ...c, ...upd } as CallEntity, dto);
    if (c.callListItemId) {
      const done = !['no_answer', 'callback'].includes(dto.outcome);
      await this.items.increment({ id: c.callListItemId }, 'attempts', 1);
      await this.items.update(c.callListItemId, {
        lastOutcome: dto.outcome,
        status: done ? 'done' : 'pending',
        nextAttemptAt: dto.callbackAt
          ? new Date(dto.callbackAt)
          : done
            ? undefined
            : new Date(now.getTime() + 4 * 3_600_000),
        updatedBy: user.id,
      });
    }
    return { message: this.i18n.commonTranslate('update_success') };
  }

  private async applyOutcome(user: UserDto, c: CallEntity, dto: OutcomeDto) {
    const isLead = c.subjectType === 'lead';
    const link = {
      customerId: c.customerId ?? undefined,
      leadId: isLead ? c.subjectId : undefined,
    };
    if (dto.outcome === 'refused')
      await this.consents.revokeAll(
        user,
        c.subjectType!,
        c.subjectId!,
        'phone',
        `Từ chối trong cuộc gọi ${c.code}`,
        'call',
      );
    if (dto.outcome === 'callback' && (c.agentEmployeeId ?? user.employeeId))
      await this.activities.createSystemTask({
        ...link,
        ownerEmployeeId: (c.agentEmployeeId ?? user.employeeId)!,
        activityType: 'call',
        subject: `Gọi lại ${c.subjectName} theo hẹn`,
        description: dto.note,
        dueAt: new Date(dto.callbackAt!),
        priority: 'high',
        source: 'call',
        refType: 'call',
        refId: c.id,
      });
    // Cuộc gọi là hoạt động đã làm trên hồ sơ khách.
    if (user.employeeId && (link.customerId || link.leadId))
      await this.repo.query(
        `INSERT INTO activities ("activityType", subject, "customerId", "leadId", "ownerEmployeeId", "dueAt", status, "completedAt", result, "callDirection", "durationMinutes", source, "refType", "refId", "createdBy")
         VALUES ('call', $1, $2, $3, $4, $5, 'done', now(), $6, $7, $8, 'call', 'call', $9, $10)`,
        [
          `Cuộc gọi ${c.code} với ${c.subjectName}`.slice(0, 255),
          link.customerId ?? null,
          link.leadId ?? null,
          c.agentEmployeeId ?? user.employeeId,
          c.startedAt,
          dto.note || OUTCOME_LABEL[dto.outcome],
          c.direction,
          c.answeredAt && c.endedAt
            ? Math.ceil((+new Date(c.endedAt) - +new Date(c.answeredAt)) / 60_000)
            : 0,
          c.id,
          user.id,
        ],
      );
    if (!isLead) return;
    const lead = await this.repo.manager.findOne(LeadEntity, {
      where: { id: c.subjectId, isDeleted: false },
    });
    if (!lead) return;
    if (['reached', 'callback', 'refused'].includes(dto.outcome) && lead.status === 'new')
      await this.leads.markContacted(user, lead.id!);
    if (dto.outcome === 'wrong_number')
      await this.leads.adjustScore(lead.id!, { addSignals: ['bad_contact'] });
    if (dto.outcome === 'no_answer') {
      const n = await this.repo.count({
        where: {
          subjectId: lead.id,
          direction: 'outbound',
          outcome: 'no_answer',
          isDeleted: false,
        },
      });
      if (n >= 3) await this.leads.adjustScore(lead.id!, { addSignals: ['no_response_3'] });
    }
    if (dto.outcome === 'reached')
      await this.leads.adjustScore(lead.id!, { removeSignals: ['no_response_3', 'bad_contact'] });
  }

  // ---------- Ghi âm ----------

  async listen(user: UserDto, id: string, reason: string) {
    if (!user.isAdmin) {
      const roles = await getRoleCodes(this.repo.manager, user.id);
      if (!LISTENERS.some(r => roles.has(r)))
        throw new ForbiddenException(this.i18n.commonTranslate('recording_forbidden'));
    }
    const c = await this.repo
      .createQueryBuilder('c')
      .addSelect('c.recordingUrl')
      .where('c.id = :id AND c."isDeleted" = false', { id })
      .getOne();
    if (c && !(await inScope(this.repo.manager, user, c.agentEmployeeId)))
      throw new ForbiddenException(this.i18n.commonTranslate('recording_forbidden'));
    if (!c?.recordingUrl || (c.recordingExpiresAt && c.recordingExpiresAt < new Date()))
      throw new NotFoundException(this.i18n.commonTranslate('recording_not_available'));
    await this.recordingLogs.insert({
      callId: id,
      listenerName: user.name ?? user.username,
      reason,
      createdBy: user.id,
    } as any);
    return { data: { url: c.recordingUrl } };
  }

  async listenLog(id: string) {
    return {
      data: await this.recordingLogs.find({
        where: { callId: id },
        order: { createdDate: 'DESC' },
      }),
    };
  }

  /** QT-87: hết hạn lưu thì bỏ liên kết tới bản ghi âm; tệp gốc xóa theo chính sách của nhà cung cấp. */
  @Cron('30 2 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async purgeRecordings() {
    const { recordingRetentionDays } = await this.setting();
    await this.repo.query(
      `UPDATE call_scores s SET transcript = NULL FROM calls c
        WHERE c.id = s."callId" AND s.transcript IS NOT NULL AND c."startedAt" < now() - $1 * interval '1 day'`,
      [recordingRetentionDays],
    );
    const r = await this.repo
      .createQueryBuilder()
      .update()
      .set({ recordingUrl: null as any, hasRecording: false })
      .where('"hasRecording" = true AND "recordingExpiresAt" < now()')
      .execute();
    return r.affected ?? 0;
  }

  // ---------- Danh sách và chỉ số ----------

  async pagination(user: UserDto, body: PaginationDto<CallFilterDto>) {
    const { skip = 0, take = 20, where = {} as CallFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.agent', 'a')
      .where('c."isDeleted" = false');
    await applyScope(qb, this.repo.manager, user, 'c."agentEmployeeId"');
    for (const k of ['direction', 'status', 'outcome', 'agentEmployeeId', 'customerId'] as const)
      if (where[k]) qb.andWhere(`c."${k}" = :${k}`, { [k]: where[k] });
    if (where.phone)
      qb.andWhere('c."phoneNormalized" LIKE :p', { p: `%${normalizePhone(where.phone)}%` });
    if (where.from)
      qb.andWhere(`(c."startedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date >= :f`, { f: where.from });
    if (where.to)
      qb.andWhere(`(c."startedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date <= :t`, { t: where.to });
    const [data, total] = await qb
      .orderBy('c.startedAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  async report(user: UserDto, from: string, to: string) {
    const s = await this.setting();
    const qb = this.repo
      .createQueryBuilder('c')
      .leftJoinAndSelect('c.agent', 'a')
      .where(`c."isDeleted" = false`)
      .andWhere(`(c."startedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN :from AND :to`, {
        from,
        to,
      });
    await applyScope(qb, this.repo.manager, user, 'c."agentEmployeeId"', true);
    const calls = await qb.getMany();
    const groups = new Map<string, CallEntity[]>();
    for (const c of calls) {
      if (!c.agentEmployeeId) continue;
      groups.set(c.agentEmployeeId, [...(groups.get(c.agentEmployeeId) ?? []), c]);
    }
    return {
      data: {
        answerThresholdSeconds: s.answerThresholdSeconds,
        total: callKpis(calls, s.answerThresholdSeconds),
        agents: [...groups].map(([employeeId, list]) => ({
          employeeId,
          name: list[0].agent?.fullName,
          ...callKpis(list, s.answerThresholdSeconds),
        })),
      },
    };
  }
}

const OUTCOME_LABEL: Record<string, string> = {
  reached: 'Gặp',
  no_answer: 'Không nghe',
  wrong_number: 'Sai số',
  callback: 'Hẹn gọi lại',
  refused: 'Từ chối',
};
