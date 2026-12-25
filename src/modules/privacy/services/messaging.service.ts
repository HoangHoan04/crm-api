import { Injectable, Logger } from '@nestjs/common';
import { isUUID } from 'class-validator';
import { v4 as uuidv4 } from 'uuid';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { PaginationDto, UserDto } from '~/dto';
import { MessageLogRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { TicketService } from '../../support/services/ticket.service';
import { CheckSendDto, MessageFilterDto, SendMessageDto } from '../dto';
import { BlockReason, checkSend } from '../privacy.rules';
import { extractUrls, withTrackedLinks } from '../tracked-links';
import { ConsentService } from './consent.service';
import { DncService } from './dnc.service';
import { MessageProviderService } from './message-provider.service';
import { SendingRuleService } from './sending-rule.service';
import { SubjectInfo, SubjectService } from './subject.service';

export interface SendResult {
  allowed: boolean;
  reason?: BlockReason;
  address: string | null;
  sentLast24h: number;
  maxPer24h?: number;
  messageId?: string;
}

export interface SendOptions {
  subject?: string;
  campaignId?: string;
  enrollmentId?: string;
  abTestId?: string;
  variant?: string;
}

/**
 * Cổng gửi tin duy nhất: mọi tin (gửi lẻ hay chiến dịch) đều đi qua đây để
 * kiểm đồng ý, danh sách không quảng cáo, khiếu nại, khung giờ và số lần (QT-60), rồi ghi nhật ký.
 * Việc đẩy tin sang nhà cung cấp nằm ở MessageProviderService.
 */
@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);
  constructor(
    private readonly logs: MessageLogRepo,
    private readonly subjects: SubjectService,
    private readonly consents: ConsentService,
    private readonly dnc: DncService,
    private readonly rules: SendingRuleService,
    private readonly tickets: TicketService,
    private readonly provider: MessageProviderService,
    private readonly i18n: I18nCustomService,
  ) {}

  async evaluate(
    s: SubjectInfo,
    channel: string,
    purpose: string,
    now = new Date(),
  ): Promise<SendResult> {
    const address = this.subjects.addressOf(s, channel);
    const [consentStatus, onDoNotContact, openComplaint, rule, sentLast24h] = await Promise.all([
      this.consents.status(s.type, s.id, channel, purpose),
      purpose === 'marketing' ? this.dnc.isListed(channel, address) : Promise.resolve(false),
      purpose === 'marketing' && s.customerId
        ? this.tickets.hasOpenComplaint(s.customerId)
        : Promise.resolve(false),
      this.rules.active(channel),
      address ? this.countLast24h(channel, address, now) : Promise.resolve(0),
    ]);
    const r = checkSend({
      purpose,
      address,
      consentStatus,
      onDoNotContact,
      openComplaint,
      sentLast24h,
      rule,
      now,
    });
    return { ...r, address, sentLast24h, maxPer24h: rule?.maxPer24h };
  }

  /** Số tin quảng cáo đã gửi tới địa chỉ này trong 24 giờ, cộng mọi chiến dịch và kịch bản (QT-90). */
  async countLast24h(channel: string, address: string, now = new Date()) {
    return this.logs
      .createQueryBuilder('l')
      .where('l.channel = :ch AND l.address = :a AND l.status = :st AND l.purpose = :p', {
        ch: channel,
        a: address,
        st: 'sent',
        p: 'marketing',
      })
      .andWhere('l."sentAt" > :since', { since: new Date(now.getTime() - 86_400_000) })
      .getCount();
  }

  async check(dto: CheckSendDto) {
    const s = await this.subjects.get(dto.subjectType, dto.subjectId);
    return { data: { ...(await this.evaluate(s, dto.channel, dto.purpose)), subjectName: s.name } };
  }

  /** Gửi một tin. Bị chặn hay nhà cung cấp báo lỗi vẫn ghi nhật ký kèm lý do. */
  async sendTo(
    user: UserDto,
    s: SubjectInfo,
    channel: string,
    purpose: string,
    body: string,
    opts: SendOptions = {},
  ): Promise<SendResult> {
    const now = new Date();
    const r: SendResult = await this.evaluate(s, channel, purpose, now);
    const id = uuidv4();
    let providerMessageId: string | null = null;
    if (r.allowed) {
      const base = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
      const marketing = purpose === 'marketing' && channel !== 'call';
      const unsubscribeUrl = marketing && base ? `${base}/api/public/u/${id}` : undefined;
      let text = marketing ? withTrackedLinks(body, base, id) : body;
      // QT-10: tin quảng cáo nào cũng có đường từ chối.
      if (unsubscribeUrl) text += `\n\nTừ chối nhận tin: ${unsubscribeUrl}`;
      try {
        providerMessageId = await this.provider.deliver(channel, {
          id,
          address: r.address!,
          subject: opts.subject,
          body: text,
          unsubscribeUrl,
        });
      } catch (e) {
        this.logger.warn(`Gửi ${channel} lỗi: ${(e as Error).message}`);
        r.allowed = false;
        r.reason = 'provider_error';
      }
    }
    await this.logs.insert({
      ...opts,
      id,
      channel,
      purpose,
      subjectType: s.type,
      subjectId: s.id,
      address: r.address,
      body,
      sentAt: now,
      status: r.allowed ? 'sent' : r.reason === 'provider_error' ? 'failed' : 'blocked',
      blockReason: r.reason ?? null,
      providerMessageId,
      createdBy: user.id,
    } as any);
    return { ...r, messageId: id };
  }

  async send(user: UserDto, dto: SendMessageDto) {
    const s = await this.subjects.get(dto.subjectType, dto.subjectId);
    const r = await this.sendTo(user, s, dto.channel, dto.purpose, dto.body, {
      subject: dto.subject,
    });
    return {
      message: this.i18n.commonTranslate(
        r.allowed ? 'message_sent' : `message_blocked_${r.reason}`,
      ),
      data: r,
    };
  }

  /** Khách bấm đường dẫn thứ n trong tin: ghi lần bấm đầu và trả địa chỉ thật. */
  async click(messageId: string, index: number): Promise<string | null> {
    if (!isUUID(messageId)) return null;
    const m = await this.logs.findOne({ where: { id: messageId, status: 'sent' } });
    const url = m ? extractUrls(m.body ?? '')[index] : undefined;
    if (!m || !url) return null;
    if (!m.clickedAt) await this.logs.update(m.id!, { clickedAt: new Date() });
    return url;
  }

  /** Khách tự bấm từ chối trong tin: rút đồng ý đúng kênh đó ngay (QT-10). */
  async unsubscribe(messageId: string): Promise<boolean> {
    if (!isUUID(messageId)) return false;
    const m = await this.logs.findOne({ where: { id: messageId } });
    if (!m) return false;
    await this.consents.revokeAll(
      SYSTEM_USER,
      m.subjectType,
      m.subjectId,
      m.channel === 'email' ? 'email_reply' : 'web_form',
      `Bấm từ chối trong tin ${m.id}`,
      m.channel,
    );
    return true;
  }

  async pagination(body: PaginationDto<MessageFilterDto>) {
    const { skip = 0, take = 20, where = {} as MessageFilterDto } = body;
    const qb = this.logs.createQueryBuilder('l').where('l."isDeleted" = false');
    if (where.channel) qb.andWhere('l.channel = :ch', { ch: where.channel });
    if (where.status) qb.andWhere('l.status = :st', { st: where.status });
    if (where.subjectType) qb.andWhere('l."subjectType" = :t', { t: where.subjectType });
    if (where.subjectId) qb.andWhere('l."subjectId" = :sid', { sid: where.subjectId });
    if (where.campaignId) qb.andWhere('l."campaignId" = :cid', { cid: where.campaignId });
    const [data, total] = await qb
      .orderBy('l.sentAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
