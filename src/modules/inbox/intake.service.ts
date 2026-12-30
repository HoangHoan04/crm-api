import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { createHash } from 'crypto';
import { In, IsNull, LessThan, LessThanOrEqual, Not } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { normalizePhone } from '~/common/helpers';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import {
  ChannelEventEntity,
  EmployeeEntity,
  InboxAttachment,
  InboxChannelEntity,
  InboxConversationEntity,
} from '~/entities';
import {
  ChannelEventRepo,
  InboxChannelRepo,
  InboxConversationRepo,
  InboxMessageRepo,
} from '~/repositories';
import { CustomerService } from '../customer/customer.service';
import { nextRoundRobin } from '../lead/lead.rules';
import { LeadService } from '../lead/lead.service';
import { NotificationService } from '../notification/services/notification.service';
import { InboxChannelService } from './channel.service';
import { findPhone, InboundEvent, mapLeadFields, preview } from './inbox.rules';
import { facebook, ProviderError } from './providers/facebook';
import { zalo } from './providers/zalo';

/** Khóa cấp phiên của PostgreSQL: mỗi lúc chỉ một máy chủ xử lý hàng đợi, để giữ thứ tự tin. */
const LOCK = 7_310_052;
const BATCH = 50;
/** Tin nhắn bỏ sau khoảng 1 ngày thử lại; khách để lại thông tin thì giữ khoảng 1 tháng để kịp nối lại trang. */
const MAX_ATTEMPTS = { message: 12, lead: 130 };
const backoffMs = (attempts: number) => Math.min(6 * 3600, 15 * 2 ** attempts) * 1000;

export interface Incoming {
  direction: 'in' | 'out';
  text: string;
  attachments?: InboxAttachment[];
  externalId?: string;
  at: Date;
  senderName?: string;
}

/** Nhận tin và khách để lại thông tin từ các nền tảng. */
@Injectable()
export class InboxIntakeService {
  private readonly logger = new Logger(InboxIntakeService.name);
  private running = false;
  private again = false;

  constructor(
    private readonly events: ChannelEventRepo,
    private readonly channelRepo: InboxChannelRepo,
    private readonly convs: InboxConversationRepo,
    private readonly msgs: InboxMessageRepo,
    private readonly channels: InboxChannelService,
    private readonly customers: CustomerService,
    private readonly leads: LeadService,
    private readonly notices: NotificationService,
  ) {}

  /** Lưu sự kiện rồi trả lời nền tảng ngay; nền tảng gửi lại cùng sự kiện thì bỏ qua. */
  async enqueue(list: InboundEvent[]) {
    if (list.length)
      await this.events
        .createQueryBuilder()
        .insert()
        .values(
          list.map(e => ({
            channelType: e.channelType,
            dedupKey: e.key.length > 300 ? createHash('sha256').update(e.key).digest('hex') : e.key,
            payload: e as any,
            nextAttemptAt: new Date(),
            createdBy: SYSTEM_USER.id,
          })) as any,
        )
        .orIgnore()
        .execute();
    setImmediate(() => void this.drain());
  }

  @Cron('*/10 * * * * *')
  async drain() {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        await this.flush();
      } while (this.again);
    } catch (e: any) {
      this.logger.warn(`Xử lý tin từ các kênh: ${e?.message}`);
    } finally {
      this.running = false;
    }
  }

  @Cron('20 3 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async cleanup() {
    await this.events.delete({
      processedAt: Not(IsNull()),
      createdDate: LessThan(new Date(Date.now() - 30 * 86400_000)),
    } as any);
  }

  private async flush() {
    const lock = this.events.manager.connection.createQueryRunner();
    try {
      const [{ ok }] = await lock.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK]);
      if (!ok) return;
      try {
        for (;;) {
          const rows = await this.events.find({
            where: { processedAt: IsNull(), nextAttemptAt: LessThanOrEqual(new Date()) },
            order: { createdDate: 'ASC' },
            take: BATCH,
          });
          for (const r of rows) await this.run(r);
          if (rows.length < BATCH) return;
        }
      } finally {
        await lock.query(`SELECT pg_advisory_unlock($1)`, [LOCK]);
      }
    } finally {
      await lock.release();
    }
  }

  private async run(row: ChannelEventEntity) {
    const e = row.payload as InboundEvent;
    try {
      const c = await this.channels.findActive(e.channelType, e.accountId);
      const error = !c
        ? 'Kênh chưa nối vào CRM'
        : e.kind === 'lead'
          ? await this.lead(c, e)
          : await this.message(c, e);
      // Xong thì xóa nội dung, chỉ giữ khóa chống trùng.
      await this.events.update(row.id!, { processedAt: new Date(), payload: {}, error });
    } catch (x: any) {
      const attempts = row.attempts + 1;
      const over = attempts >= MAX_ATTEMPTS[e.kind];
      this.logger.warn(`Sự kiện ${row.dedupKey}: ${x?.message}`);
      await this.events.update(row.id!, {
        attempts,
        error: String(x?.message ?? x).slice(0, 500),
        nextAttemptAt: new Date(Date.now() + backoffMs(attempts)),
        ...(over && { processedAt: new Date(), payload: {} }),
      });
    }
  }

  // ---------- Tin nhắn ----------

  private async message(c: InboxChannelEntity, e: InboundEvent): Promise<string | null> {
    let conv = await this.convs.findOne({ where: { channelId: c.id, externalUserId: e.userId } });
    let who = { name: '', avatar: null as string | null };
    if (!conv)
      try {
        who = await this.channels.withToken(c, t =>
          c.channelType === 'zalo' ? zalo.profile(e.userId!, t) : facebook.profile(e.userId!, t),
        );
      } catch (x) {
        // Không lấy được tên thì vẫn nhận tin.
        if (!(x instanceof ProviderError)) throw x;
      }
    conv ??= await this.open(c, e.userId!, {
      displayName: who.name || (c.channelType === 'zalo' ? 'Khách Zalo' : 'Khách Facebook'),
      avatarUrl: who.avatar,
    });
    await this.receive(conv, {
      direction: e.direction!,
      text: e.text ?? '',
      attachments: e.attachments,
      externalId: e.messageId,
      at: new Date(e.at),
      senderName: e.direction === 'out' ? 'Trả lời ngoài CRM' : undefined,
    });
    return null;
  }

  /** Mở hội thoại mới và giao: chủ của khách trùng số điện thoại, không có thì chia xoay vòng. */
  @DefTransaction()
  async open(
    c: InboxChannelEntity,
    externalUserId: string,
    who: { displayName: string; avatarUrl?: string | null; phone?: string | null },
  ): Promise<InboxConversationEntity> {
    const id = uuidv4();
    await this.convs
      .createQueryBuilder()
      .insert()
      .values({
        id,
        channelId: c.id,
        externalUserId,
        displayName: who.displayName.slice(0, 255),
        avatarUrl: who.avatarUrl && who.avatarUrl.length <= 1000 ? who.avatarUrl : null,
        phone: who.phone ?? null,
        assigneeEmployeeId: (await this.ownerByPhone(who.phone)) ?? (await this.nextStaff(c.id!)),
        lastMessageAt: new Date(),
        createdBy: SYSTEM_USER.id,
      } as any)
      .orIgnore()
      .execute();
    return this.convs.findOneOrFail({ where: { channelId: c.id, externalUserId } });
  }

  private async activeStaff(ids: string[]) {
    if (!ids.length) return new Set<string>();
    const rows = await this.convs.manager.find(EmployeeEntity, {
      where: { id: In(ids), isDeleted: false, isActive: true },
      select: { id: true },
    });
    return new Set(rows.map(r => r.id!));
  }

  private async ownerByPhone(phone?: string | null): Promise<string | null> {
    const p = normalizePhone(phone);
    if (!p) return null;
    const rows: { id: string }[] = await this.convs.query(
      `SELECT DISTINCT "ownerEmployeeId" AS id FROM customers
        WHERE "phoneNormalized" = $1 AND "isDeleted" = false AND "ownerEmployeeId" IS NOT NULL`,
      [p],
    );
    if (rows.length !== 1) return null;
    return (await this.activeStaff([rows[0].id])).has(rows[0].id) ? rows[0].id : null;
  }

  private async nextStaff(channelId: string) {
    const [c] = await this.channelRepo.query(
      `SELECT "employeeIds", "lastEmployeeId" FROM inbox_channels WHERE id = $1 FOR UPDATE`,
      [channelId],
    );
    const ids: string[] = c?.employeeIds ?? [];
    const next = nextRoundRobin(ids, c?.lastEmployeeId, await this.activeStaff(ids));
    if (next) await this.channelRepo.update(channelId, { lastEmployeeId: next });
    return next;
  }

  /** Ghi một tin vào hội thoại. Trả về false khi tin đã có. */
  @DefTransaction()
  async receive(conv: InboxConversationEntity, m: Incoming): Promise<boolean> {
    const [cur] = await this.convs.query(
      `SELECT "unreadCount", "assigneeEmployeeId", phone, "lastMessageAt" FROM inbox_conversations WHERE id = $1 FOR UPDATE`,
      [conv.id],
    );
    if (m.externalId) {
      if (await this.msgs.exists({ where: { conversationId: conv.id, externalId: m.externalId } }))
        return false;
      if (m.direction === 'out') {
        // Nền tảng báo lại tin vừa gửi từ CRM trước khi CRM kịp ghi mã tin.
        const mine = await this.msgs.findOne({
          where: {
            conversationId: conv.id,
            direction: 'out',
            status: 'sending',
            text: m.text,
            externalId: IsNull(),
          },
          order: { sentAt: 'ASC' },
        });
        if (mine) {
          await this.msgs.update(mine.id!, { externalId: m.externalId, status: 'sent' });
          return false;
        }
      }
    }
    await this.msgs.insert({
      conversationId: conv.id,
      direction: m.direction,
      text: m.text,
      attachments: m.attachments ?? [],
      externalId: m.externalId ?? null,
      status: m.direction === 'in' ? 'received' : 'sent',
      senderName: m.senderName ?? null,
      sentAt: m.at,
      createdBy: SYSTEM_USER.id,
    } as any);
    const inbound = m.direction === 'in';
    const newest = !cur.lastMessageAt || m.at >= cur.lastMessageAt || !conv.lastMessageText;
    await this.convs.query(
      `UPDATE inbox_conversations SET
          "lastMessageAt" = GREATEST("lastMessageAt", $2),
          "lastMessageText" = CASE WHEN $3 THEN $4 ELSE "lastMessageText" END,
          "lastInboundAt" = CASE WHEN $5 THEN GREATEST(COALESCE("lastInboundAt", $2), $2) ELSE "lastInboundAt" END,
          "unreadCount" = CASE WHEN $5 THEN "unreadCount" + 1 ELSE 0 END,
          status = CASE WHEN $5 THEN 'open' ELSE status END,
          phone = COALESCE(phone, $6)
        WHERE id = $1`,
      [
        conv.id,
        m.at,
        newest,
        preview(m.text, m.attachments),
        inbound,
        inbound ? findPhone(m.text) : null,
      ],
    );
    // Chỉ báo ở tin chưa đọc đầu tiên, khách nhắn liền nhiều tin không làm phiền nhiều lần.
    if (inbound && cur.unreadCount === 0)
      await this.notices.toEmployees([cur.assigneeEmployeeId], {
        kind: 'message',
        title: `Tin nhắn mới: ${conv.displayName}`,
        body: preview(m.text, m.attachments),
        refType: 'inbox',
        refId: conv.id,
      });
    return true;
  }

  // ---------- Khách để lại thông tin trên quảng cáo Facebook (K-10) ----------

  private async lead(c: InboxChannelEntity, e: InboundEvent): Promise<string | null> {
    // Ném lỗi để sự kiện còn trong hàng đợi, chọn nguồn xong là chạy lại.
    if (!c.config.leadSourceId) throw new Error('Trang chưa chọn nguồn tiềm năng');
    const d = await this.channels.withToken(c, t => facebook.lead(e.leadId!, t));
    const formId = d.form_id ?? e.formId;
    const f = mapLeadFields(d.field_data ?? []);
    await this.leads.create(
      {
        ...f,
        leadSourceId: c.config.leadSourceId,
        campaignId:
          c.config.leadForms?.find(x => x.formId === formId)?.campaignId ??
          c.config.campaignId ??
          undefined,
        autoAssign: true,
      } as any,
      SYSTEM_USER,
    );
    return null;
  }

  /** Khách trùng số điện thoại trong hội thoại, để nhân viên bấm gắn. */
  async suggest(phone?: string | null) {
    return phone ? this.customers.findDuplicates({ phone } as any) : [];
  }
}
