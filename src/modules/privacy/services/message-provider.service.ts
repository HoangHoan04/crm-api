import { Injectable, Logger } from '@nestjs/common';
import axios from 'axios';
import * as nodemailer from 'nodemailer';
import { v4 as uuidv4 } from 'uuid';

export interface OutgoingMessage {
  /** Mã nhật ký tin, gửi kèm làm mã đối chiếu và khóa chống trùng ở nhà cung cấp. */
  id: string;
  address: string;
  subject?: string;
  body: string;
  unsubscribeUrl?: string;
}

const env = (k: string) => process.env[k]?.trim() || '';
const escapeHtml = (s: string) =>
  s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Chữ thường thành HTML đơn giản: giữ xuống dòng, đường dẫn bấm được. */
export const textToHtml = (s: string) =>
  escapeHtml(s)
    .replace(/https?:\/\/[^\s<]+/g, u => `<a href="${u}">${u}</a>`)
    .replace(/\n/g, '<br>');

/**
 * Nối nhà cung cấp gửi tin.
 * - email: SMTP (SMTP_HOST, EMAIL_VALIDATE_ACCOUNT, EMAIL_VALIDATE_PASSWORD).
 * - sms, zalo: cổng HTTP của nhà cung cấp (SMS_GATEWAY_URL/TOKEN, ZALO_GATEWAY_URL/TOKEN);
 *   nhận JSON { to, content, reference } và trả { id }.
 * - call: chỉ ghi nhận cuộc gọi, tổng đài thực hiện riêng.
 * Kênh chưa cấu hình thì tin được ghi với mã `local-…`, không gửi thật.
 */
@Injectable()
export class MessageProviderService {
  private readonly logger = new Logger(MessageProviderService.name);
  private mailer?: nodemailer.Transporter;

  configured(channel: string): boolean {
    if (channel === 'email')
      return !!(env('EMAIL_VALIDATE_ACCOUNT') && env('EMAIL_VALIDATE_PASSWORD'));
    if (channel === 'sms') return !!env('SMS_GATEWAY_URL');
    if (channel === 'zalo') return !!env('ZALO_GATEWAY_URL');
    return false;
  }

  /** Trả mã tin của nhà cung cấp; lỗi thì ném ra để nơi gọi ghi trạng thái. */
  async deliver(channel: string, m: OutgoingMessage): Promise<string> {
    if (!this.configured(channel)) return `local-${uuidv4()}`;
    if (channel === 'email') return this.email(m);
    const prefix = channel === 'zalo' ? 'ZALO' : 'SMS';
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = env(`${prefix}_GATEWAY_TOKEN`);
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await axios.post(
      env(`${prefix}_GATEWAY_URL`),
      { to: m.address, content: m.body, reference: m.id },
      { headers, timeout: 10_000 },
    );
    return String(res.data?.id ?? res.data?.messageId ?? m.id).slice(0, 100);
  }

  private async email(m: OutgoingMessage) {
    this.mailer ??= nodemailer.createTransport({
      host: env('SMTP_HOST') || 'smtp.gmail.com',
      port: Number(env('SMTP_PORT')) || 587,
      secure: Number(env('SMTP_PORT')) === 465,
      auth: { user: env('EMAIL_VALIDATE_ACCOUNT'), pass: env('EMAIL_VALIDATE_PASSWORD') },
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    const info = await this.mailer.sendMail({
      from: env('EMAIL_FROM') || env('EMAIL_VALIDATE_ACCOUNT'),
      to: m.address,
      subject: m.subject || 'Thông báo',
      text: m.body,
      html: textToHtml(m.body),
      headers: m.unsubscribeUrl
        ? {
            'List-Unsubscribe': `<${m.unsubscribeUrl}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          }
        : undefined,
    });
    return String(info.messageId ?? m.id).slice(0, 100);
  }
}
