import { Injectable, NotFoundException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { customerInScope, inScope, scopeOf } from '~/common/helpers/scope.helper';
import { plainLike, plainSql } from '~/common/helpers/plain-text';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { EmployeeEntity, InboxConversationEntity, LeadEntity } from '~/entities';
import { InboxChannelRepo, InboxConversationRepo, InboxMessageRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { LeadService } from '../lead/lead.service';
import { NotificationService } from '../notification/services/notification.service';
import { InboxChannelService } from './channel.service';
import { AssignDto, ConversationFilterDto, LeadFromChatDto, LinkDto, SendTextDto } from './dto';
import { facebookWindow, preview } from './inbox.rules';
import { InboxIntakeService } from './intake.service';
import { facebook, ProviderError } from './providers/facebook';
import { zalo } from './providers/zalo';

const PAGE = 50;

/** Hộp thư chung cho nhân viên (K-05): xem, trả lời, giao người, gắn vào khách. */
@Injectable()
export class InboxService {
  constructor(
    private readonly convs: InboxConversationRepo,
    private readonly msgs: InboxMessageRepo,
    private readonly channelRepo: InboxChannelRepo,
    private readonly channels: InboxChannelService,
    private readonly intake: InboxIntakeService,
    private readonly leads: LeadService,
    private readonly notices: NotificationService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  /** Người có phạm vi giới hạn thấy hội thoại của mình, của nhóm và hội thoại chưa ai nhận. */
  private async getOrFail(user: UserDto, id: string): Promise<InboxConversationEntity> {
    const c = await this.convs.findOne({ where: { id, isDeleted: false } });
    if (
      !c ||
      (c.assigneeEmployeeId && !(await inScope(this.convs.manager, user, c.assigneeEmployeeId)))
    )
      throw new NotFoundException(this.i18n.commonTranslate('inbox_conversation_not_found'));
    return c;
  }

  private async base(user: UserDto) {
    const s = await scopeOf(this.convs.manager, user);
    const qb = this.convs.createQueryBuilder('c').where('c."isDeleted" = false');
    if (!s.all)
      qb.andWhere('(c."assigneeEmployeeId" IS NULL OR c."assigneeEmployeeId" IN (:...ids))', {
        ids: s.employeeIds,
      });
    return qb;
  }

  async list(user: UserDto, body: PaginationDto<ConversationFilterDto>) {
    const { skip = 0, take = 30, where = {} as ConversationFilterDto } = body;
    const qb = (await this.base(user))
      .leftJoin('c.channel', 'ch')
      .addSelect(['ch.id', 'ch.name', 'ch.channelType'])
      .leftJoin('c.customer', 'k')
      .addSelect(['k.id', 'k.code', 'k.name']);
    if (where.channelId) qb.andWhere('c."channelId" = :ch', { ch: where.channelId });
    if (where.status) qb.andWhere('c.status = :st', { st: where.status });
    if (where.unread) qb.andWhere('c."unreadCount" > 0');
    if (where.customerId)
      qb.andWhere('c."customerId" = :customerId', { customerId: where.customerId });
    if (where.assigned === 'none') qb.andWhere('c."assigneeEmployeeId" IS NULL');
    if (where.assigned === 'mine')
      qb.andWhere('c."assigneeEmployeeId" = :me', {
        me: user.employeeId || '00000000-0000-0000-0000-000000000000',
      });
    if (where.keyword)
      qb.andWhere(
        `(${plainSql('c."displayName"')} LIKE :kw OR c.phone LIKE :kw OR ${plainSql('k.name')} LIKE :kw)`,
        { kw: plainLike(where.keyword) },
      );
    const [data, total] = await qb
      .orderBy('c.lastMessageAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  /** Số hội thoại có tin chưa đọc: của tôi và chưa ai nhận. */
  async counts(user: UserDto) {
    const r = await (
      await this.base(user)
    )
      .andWhere(`c."unreadCount" > 0 AND c.status = 'open'`)
      .select('COUNT(*) FILTER (WHERE c."assigneeEmployeeId" = :me)::int', 'mine')
      .addSelect('COUNT(*) FILTER (WHERE c."assigneeEmployeeId" IS NULL)::int', 'none')
      .addSelect('COUNT(*)::int', 'all')
      .setParameter('me', user.employeeId || '00000000-0000-0000-0000-000000000000')
      .getRawOne();
    return { data: r };
  }

  async detail(user: UserDto, id: string) {
    const c = await this.getOrFail(user, id);
    const [extra] = await this.convs.query(
      `SELECT ch.name AS "channelName", ch."channelType", ch.status AS "channelStatus",
              ch."isActive" AND NOT ch."isDeleted" AS "channelActive",
              k.code AS "customerCode", k.name AS "customerName",
              l.code AS "leadCode", l."fullName" AS "leadName", l.status AS "leadStatus",
              e."fullName" AS "assigneeName"
         FROM inbox_conversations c JOIN inbox_channels ch ON ch.id = c."channelId"
         LEFT JOIN customers k ON k.id = c."customerId" LEFT JOIN leads l ON l.id = c."leadId"
         LEFT JOIN employees e ON e.id = c."assigneeEmployeeId" WHERE c.id = $1`,
      [id],
    );
    return {
      data: {
        ...c,
        ...extra,
        replyWindow: extra.channelType === 'facebook' ? facebookWindow(c.lastInboundAt) : 'open',
        suggestions: c.customerId || c.leadId ? [] : await this.intake.suggest(c.phone),
      },
    };
  }

  /** Tin mới nhất trước; kéo lên thì truyền mốc của tin cũ nhất đang có. */
  async messages(user: UserDto, id: string, before?: string) {
    await this.getOrFail(user, id);
    const qb = this.msgs
      .createQueryBuilder('m')
      .where('m."conversationId" = :id AND m."isDeleted" = false', { id });
    const at = before ? new Date(before) : null;
    if (at && !isNaN(at.getTime())) qb.andWhere('m."sentAt" < :at', { at });
    const rows = await qb
      .orderBy('m.sentAt', 'DESC')
      .addOrderBy('m.createdDate', 'DESC')
      .take(PAGE + 1)
      .getMany();
    return { data: rows.slice(0, PAGE).reverse(), hasMore: rows.length > PAGE };
  }

  async read(user: UserDto, id: string) {
    await this.getOrFail(user, id);
    await this.convs.update(id, { unreadCount: 0 });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Trả lời ----------

  @DefTransaction()
  private async prepare(user: UserDto, c: InboxConversationEntity, text: string, note: boolean) {
    const id = uuidv4();
    await this.msgs.insert({
      id,
      conversationId: c.id,
      direction: note ? 'note' : 'out',
      text,
      status: note ? 'sent' : 'sending',
      senderUserId: user.id,
      senderName: user.name,
      sentAt: new Date(),
      createdBy: user.id,
    } as any);
    if (!note)
      await this.convs.update(c.id!, {
        lastMessageAt: new Date(),
        lastMessageText: preview(text),
        unreadCount: 0,
        // Người trả lời đầu tiên nhận luôn hội thoại chưa ai phụ trách.
        ...(!c.assigneeEmployeeId && user.employeeId && { assigneeEmployeeId: user.employeeId }),
        updatedBy: user.id,
      });
    return id;
  }

  async note(user: UserDto, id: string, dto: SendTextDto) {
    const c = await this.getOrFail(user, id);
    await this.prepare(user, c, dto.text.trim(), true);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  /** Ghi tin rồi mới gọi nền tảng, ngoài giao dịch, để tin gửi lỗi vẫn hiện cho nhân viên biết. */
  async send(user: UserDto, id: string, dto: SendTextDto) {
    const c = await this.getOrFail(user, id);
    const text = dto.text.trim();
    if (!text) this.err('inbox_text_required');
    const ch = await this.channelRepo.findOneOrFail({ where: { id: c.channelId } });
    if (!ch.isActive || ch.isDeleted) this.err('inbox_channel_off');
    const window = ch.channelType === 'facebook' ? facebookWindow(c.lastInboundAt) : 'open';
    if (window === 'closed') this.err('inbox_window_closed');
    const msgId = await this.prepare(user, c, text, false);
    if (ch.channelType === 'web') {
      await this.msgs.update(msgId, { status: 'sent' });
      return { message: this.i18n.commonTranslate('inbox_sent'), data: { id: msgId } };
    }
    try {
      const externalId = await this.channels.withToken(ch, t =>
        ch.channelType === 'zalo'
          ? zalo.send(c.externalUserId, t, text)
          : facebook.send(ch.externalId, t, c.externalUserId, text, window === 'human_agent'),
      );
      await this.msgs.update(msgId, { status: 'sent', externalId });
    } catch (e: any) {
      const error = e instanceof ProviderError ? e.message : 'Lỗi khi gửi tin';
      await this.msgs.update(msgId, { status: 'failed', error: error.slice(0, 500) });
      throw new BusinessException(error);
    }
    return { message: this.i18n.commonTranslate('inbox_sent'), data: { id: msgId } };
  }

  // ---------- Giao, gắn, đóng ----------

  async assign(user: UserDto, id: string, dto: AssignDto) {
    const c = await this.getOrFail(user, id);
    const to = dto.employeeId || null;
    if (to) {
      if (!(await inScope(this.convs.manager, user, to))) this.err('inbox_assign_out_of_scope');
      const ok = await this.convs.manager.exists(EmployeeEntity, {
        where: { id: to, isDeleted: false, isActive: true },
      });
      if (!ok) this.err('employee_not_found');
    }
    await this.convs.update(id, { assigneeEmployeeId: to, updatedBy: user.id });
    if (to && to !== c.assigneeEmployeeId)
      await this.notices.toEmployees(
        [to],
        {
          kind: 'message',
          title: `Bạn được giao hội thoại: ${c.displayName}`,
          body: c.lastMessageText ?? '',
          refType: 'inbox',
          refId: id,
        },
        user.id,
      );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async link(user: UserDto, id: string, dto: LinkDto) {
    await this.getOrFail(user, id);
    const m = this.convs.manager;
    if (dto.id && dto.type === 'customer') {
      const [k] = await m.query(`SELECT 1 FROM customers WHERE id = $1 AND "isDeleted" = false`, [
        dto.id,
      ]);
      if (!k || !(await customerInScope(m, user, dto.id))) this.err('customer_not_found');
    }
    if (dto.id && dto.type === 'lead') {
      const l = await m.findOne(LeadEntity, { where: { id: dto.id, isDeleted: false } });
      if (!l || !(await inScope(m, user, l.ownerEmployeeId))) this.err('lead_not_found');
    }
    await this.convs.update(id, {
      [dto.type === 'customer' ? 'customerId' : 'leadId']: dto.id || null,
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Tạo tiềm năng từ hội thoại; người phụ trách là người đang giữ hội thoại. */
  @DefTransaction()
  async createLead(user: UserDto, id: string, dto: LeadFromChatDto) {
    const c = await this.getOrFail(user, id);
    if (c.leadId) this.err('inbox_has_lead');
    const r = await this.leads.create(
      {
        ...dto,
        phone: dto.phone || c.phone || undefined,
        ownerEmployeeId: c.assigneeEmployeeId || user.employeeId || undefined,
      } as any,
      user,
    );
    await this.convs.update(id, { leadId: r.data.id, updatedBy: user.id });
    return r;
  }

  async setStatus(user: UserDto, id: string, status: 'open' | 'closed') {
    await this.getOrFail(user, id);
    await this.convs.update(id, {
      status,
      ...(status === 'closed' && { unreadCount: 0 }),
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
