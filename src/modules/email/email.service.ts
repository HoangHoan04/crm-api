import { Injectable } from '@nestjs/common';
import * as dotenv from 'dotenv';
import * as nodemailer from 'nodemailer';
import { EmailQueueService } from './email-queue.service';

dotenv.config();

/**
 * Gửi email qua SMTP, đi qua hàng đợi để không vượt giới hạn của nhà cung cấp.
 * Nội dung theo từng nghiệp vụ (báo giá, nhắc nợ, phiếu chăm sóc...) do module gọi tự dựng.
 */
@Injectable()
export class EmailService {
  private readonly senderAddress: string;
  private readonly transporter: nodemailer.Transporter;

  constructor(private readonly emailQueue: EmailQueueService) {
    this.senderAddress = process.env.EMAIL_VALIDATE_ACCOUNT || '';
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: false,
      auth: {
        user: this.senderAddress,
        pass: process.env.EMAIL_VALIDATE_PASSWORD || '',
      },
    });
  }

  /** Đưa email vào hàng đợi gửi. */
  async send(data: { to: string | string[]; subject: string; html: string; cc?: string[] }) {
    return this.emailQueue.add(() =>
      this.transporter.sendMail({
        from: this.senderAddress,
        to: data.to,
        cc: data.cc,
        subject: data.subject,
        html: data.html,
      }),
    );
  }
}
