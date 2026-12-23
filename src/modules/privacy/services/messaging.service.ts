import { Injectable } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { PaginationDto, UserDto } from '~/dto';
import { MessageLogRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { TicketService } from '../../support/services/ticket.service';
import { CheckSendDto, MessageFilterDto, SendMessageDto } from '../dto';
import { BlockReason, checkSend } from '../privacy.rules';
import { ConsentService } from './consent.service';
import { DncService } from './dnc.service';
import { SendingRuleService } from './sending-rule.service';
import { SubjectInfo, SubjectService } from './subject.service';

export interface SendResult {
  allowed: boolean;
  reason?: BlockReason;
  address: string | null;
  sentLast24h: number;
  maxPer24h?: number;
}

/**
 * Cổng gửi tin duy nhất: mọi tin (gửi lẻ hay chiến dịch) đều đi qua đây để
 * kiểm đồng ý, danh sách không quảng cáo, khiếu nại, khung giờ và số lần (QT-60), rồi ghi nhật ký.
 * Việc đẩy tin sang nhà cung cấp (SMS brandname, email, Zalo) nằm ở `deliver`; hiện ghi nhận là đã chuyển đi.
 */
@Injectable()
export class MessagingService {
  constructor(
    private readonly logs: MessageLogRepo,
    private readonly subjects: SubjectService,
    private readonly consents: ConsentService,
    private readonly dnc: DncService,
    private readonly rules: SendingRuleService,
    private readonly tickets: TicketService,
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

  /** Gửi một tin. Bị chặn vẫn ghi nhật ký kèm lý do. */
  async sendTo(
    user: UserDto,
    s: SubjectInfo,
    channel: string,
    purpose: string,
    body: string,
    campaignId?: string,
  ) {
    const now = new Date();
    const r = await this.evaluate(s, channel, purpose, now);
    const providerMessageId = r.allowed ? await this.deliver(channel, r.address!, body) : null;
    await this.logs.insert({
      channel,
      purpose,
      subjectType: s.type,
      subjectId: s.id,
      address: r.address,
      campaignId,
      body,
      sentAt: now,
      status: r.allowed ? 'sent' : 'blocked',
      blockReason: r.reason ?? null,
      providerMessageId,
      createdBy: user.id,
    } as any);
    return r;
  }

  async send(user: UserDto, dto: SendMessageDto) {
    const s = await this.subjects.get(dto.subjectType, dto.subjectId);
    const r = await this.sendTo(user, s, dto.channel, dto.purpose, dto.body);
    return {
      message: this.i18n.commonTranslate(
        r.allowed ? 'message_sent' : `message_blocked_${r.reason}`,
      ),
      data: r,
    };
  }

  /** Chỗ nối nhà cung cấp gửi tin. Trả về mã tin của nhà cung cấp. */
  protected async deliver(_channel: string, _address: string, _body: string): Promise<string> {
    return `local-${uuidv4()}`;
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
