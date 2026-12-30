import { HttpException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { normalizePhone } from '~/common/helpers';
import { InboxConversationRepo, InboxMessageRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { InboxChannelService } from './channel.service';
import { ChatStartDto, SendTextDto } from './dto';
import { InboxIntakeService } from './intake.service';

const PER_MINUTE = 20;
const hash = (token: string) => createHash('sha256').update(token).digest('hex');

/** Ô chat trên website (K-19). Khách giữ một mã ngẫu nhiên; CRM chỉ lưu bản băm của mã. */
@Injectable()
export class WebChatService {
  constructor(
    private readonly convs: InboxConversationRepo,
    private readonly msgs: InboxMessageRepo,
    private readonly channels: InboxChannelService,
    private readonly intake: InboxIntakeService,
    private readonly i18n: I18nCustomService,
  ) {}

  private async channel(key: string) {
    const c = await this.channels.findActive('web', key);
    if (!c) throw new NotFoundException(this.i18n.commonTranslate('inbox_channel_not_found'));
    return c;
  }

  async info(key: string) {
    const c = await this.channel(key);
    return {
      name: c.name,
      greeting: c.config.greeting ?? '',
      color: c.config.color ?? '#2563eb',
      askPhone: c.config.askPhone !== false,
    };
  }

  async start(key: string, dto: ChatStartDto) {
    const c = await this.channel(key);
    const token = randomBytes(24).toString('base64url');
    const conv = await this.intake.open(c, hash(token), {
      displayName: dto.name.trim() || 'Khách website',
      phone: normalizePhone(dto.phone),
    });
    await this.intake.receive(conv, { direction: 'in', text: dto.text.trim(), at: new Date() });
    return { token };
  }

  private async conversation(key: string, token?: string) {
    const c = await this.channel(key);
    const conv =
      token && token.length <= 100
        ? await this.convs.findOne({ where: { channelId: c.id, externalUserId: hash(token) } })
        : null;
    if (!conv)
      throw new NotFoundException(this.i18n.commonTranslate('inbox_conversation_not_found'));
    return conv;
  }

  async send(key: string, token: string, dto: SendTextDto) {
    const conv = await this.conversation(key, token);
    const [{ n }] = await this.msgs.query(
      `SELECT COUNT(*)::int AS n FROM inbox_messages
        WHERE "conversationId" = $1 AND direction = 'in' AND "sentAt" > now() - interval '1 minute'`,
      [conv.id],
    );
    if (n >= PER_MINUTE) throw new HttpException(this.i18n.commonTranslate('inbox_too_fast'), 429);
    await this.intake.receive(conv, { direction: 'in', text: dto.text.trim(), at: new Date() });
    return { ok: true };
  }

  /** Khách chỉ thấy tin hai chiều, không thấy ghi chú nội bộ và tên người trả lời. */
  async poll(key: string, token: string) {
    const conv = await this.conversation(key, token);
    const rows = await this.msgs
      .createQueryBuilder('m')
      .where(`m."conversationId" = :id AND m."isDeleted" = false AND m.direction IN ('in','out')`, {
        id: conv.id,
      })
      .orderBy('m.sentAt', 'DESC')
      .take(100)
      .getMany();
    return {
      messages: rows
        .reverse()
        .map(m => ({ id: m.id, mine: m.direction === 'in', text: m.text, at: m.sentAt })),
    };
  }
}
