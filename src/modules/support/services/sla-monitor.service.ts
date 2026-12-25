import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { EmailService } from '../../email/email.service';
import { NotificationService } from '../../notification/services/notification.service';
import { TicketService } from './ticket.service';

/**
 * QT-47: mỗi 5 phút quét phiếu đang mở.
 * Dùng ≥ warnAtPercent thời gian → cảnh báo người xử lý; quá hạn → báo quản lý (SUPPORT_MANAGER_EMAIL).
 * Mỗi mốc chỉ báo một lần (slaWarnedAt / slaBreachedAt). Không cấu hình SMTP thì chỉ ghi vào phiếu.
 */
@Injectable()
export class SlaMonitorService {
  private readonly logger = new Logger(SlaMonitorService.name);
  private running = false;

  constructor(
    private readonly tickets: TicketService,
    private readonly email: EmailService,
    private readonly notices: NotificationService,
  ) {}

  private get mailEnabled() {
    return Boolean(process.env.EMAIL_VALIDATE_ACCOUNT && process.env.EMAIL_VALIDATE_PASSWORD);
  }

  private async notify(to: string | undefined | null, subject: string, html: string) {
    if (!to || !this.mailEnabled) return;
    try {
      await this.email.send({ to, subject, html });
    } catch (e) {
      this.logger.warn(`Không gửi được email SLA tới ${to}: ${(e as Error).message}`);
    }
  }

  @Cron(CronExpression.EVERY_5_MINUTES)
  async scan() {
    if (this.running || process.env.SLA_MONITOR_DISABLED === 'true') return;
    this.running = true;
    let warned = 0;
    let breached = 0;
    try {
      for (const t of await this.tickets.openWithPolicy()) {
        const { sla } = await this.tickets.withSla(t, t.slaPolicy);
        const states = [sla.firstResponse.state, sla.resolution.state];
        if (states.includes('breached')) {
          await this.tickets.markAlert(t.id, 'slaBreachedAt', 'Quá hạn cam kết — đã báo quản lý');
          await this.notify(
            process.env.SUPPORT_MANAGER_EMAIL || process.env.ADMIN_EMAIL,
            `[CRM] Phiếu ${t.code} quá hạn cam kết`,
            `<p>Phiếu <b>${t.code}</b> – ${t.subject} (khách ${t.customer?.name}) đã quá hạn. Người xử lý: ${t.assignee?.fullName ?? 'chưa giao'}.</p>`,
          );
          const late = {
            kind: 'sla' as const,
            title: `Phiếu ${t.code} quá hạn cam kết`,
            body: t.subject,
            refType: 'ticket',
            refId: t.id,
          };
          await this.notices.toEmployees([t.assigneeEmployeeId], late);
          await this.notices.toRoles(['GIAM_DOC'], late);
          breached++;
        } else if (states.includes('warning') && !t.slaWarnedAt) {
          await this.tickets.markAlert(
            t.id,
            'slaWarnedAt',
            'Đã dùng phần lớn thời gian cam kết — đã cảnh báo người xử lý',
          );
          await this.notify(
            t.assignee?.email,
            `[CRM] Phiếu ${t.code} sắp quá hạn`,
            `<p>Phiếu <b>${t.code}</b> – ${t.subject} đã dùng hơn ${Number(t.slaPolicy?.warnAtPercent)}% thời gian cam kết.</p>`,
          );
          await this.notices.toEmployees([t.assigneeEmployeeId], {
            kind: 'sla',
            title: `Phiếu ${t.code} sắp quá hạn`,
            body: t.subject,
            refType: 'ticket',
            refId: t.id,
          });
          warned++;
        }
      }
      if (warned || breached) this.logger.log(`SLA: cảnh báo ${warned}, quá hạn ${breached}`);
    } catch (e) {
      this.logger.error(`Quét SLA lỗi: ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }
}
