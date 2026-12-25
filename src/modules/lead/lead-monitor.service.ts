import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DefTransaction } from '~/common/core/decorator';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { LeadEntity } from '~/entities';
import { LeadRepo } from '~/repositories';
import { NotificationService } from '../notification/services/notification.service';
import { LeadRulesService } from './lead-rules.service';
import { LeadService } from './lead.service';

/**
 * QT-15: quá hạn liên hệ lần đầu thì báo quản lý; quá thêm LEAD_RECALL_HOURS (mặc định 24 giờ)
 * thì thu hồi và phân cho người khác theo quy tắc. QT-14: đến ngày hẹn nuôi dưỡng thì nhắc người phụ trách.
 */
@Injectable()
export class LeadMonitorService {
  private readonly logger = new Logger(LeadMonitorService.name);
  constructor(
    private readonly repo: LeadRepo,
    private readonly rules: LeadRulesService,
    private readonly leads: LeadService,
    private readonly notices: NotificationService,
  ) {}

  @Cron('*/10 * * * *')
  async scan() {
    if (process.env.LEAD_MONITOR_DISABLED === 'true') return { notified: 0, recalled: 0 };
    const recallHours = Number(process.env.LEAD_RECALL_HOURS || 24);
    const late = await this.repo
      .createQueryBuilder('l')
      .where(
        `l."isDeleted" = false AND l.status = 'new' AND l."firstContactedAt" IS NULL AND l."ownerEmployeeId" IS NOT NULL AND l."firstContactDueAt" < now()`,
      )
      .getMany();
    let notified = 0;
    let recalled = 0;
    for (const l of late) {
      try {
        const over = Date.now() - new Date(l.firstContactDueAt!).getTime();
        if (over >= recallHours * 3_600_000 && l.overdueNotifiedAt) {
          await this.recall(l);
          recalled++;
        } else if (!l.overdueNotifiedAt) {
          await this.repo.update(l.id!, { overdueNotifiedAt: new Date() });
          const n = {
            kind: 'lead' as const,
            title: `Tiềm năng ${l.code} quá hạn liên hệ`,
            body: l.fullName,
            refType: 'lead',
            refId: l.id,
          };
          await this.notices.toEmployees([l.ownerEmployeeId], n);
          await this.notices.toManagersOf(l.ownerEmployeeId, n);
          notified++;
        }
      } catch (e) {
        this.logger.error(`Tiềm năng ${l.code}: ${(e as Error).message}`);
      }
    }
    return { notified, recalled };
  }

  @DefTransaction()
  private async recall(l: LeadEntity) {
    const next = await this.rules.pick(l, [l.ownerEmployeeId!]);
    await this.leads.reassignOverdue(SYSTEM_USER, l, next);
    if (!next)
      await this.notices.toRoles(['GD_KINH_DOANH'], {
        kind: 'lead',
        title: `Tiềm năng ${l.code} đã thu hồi, chưa có người nhận`,
        body: 'Không có quy tắc phân người phù hợp; cần giao tay.',
        refType: 'lead',
        refId: l.id,
      });
  }

  @Cron('0 8 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async nurtureDue() {
    const rows = await this.repo
      .createQueryBuilder('l')
      .where(
        `l."isDeleted" = false AND l.status = 'nurturing' AND l."nurtureUntil" = (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`,
      )
      .getMany();
    for (const l of rows)
      await this.notices.toEmployees([l.ownerEmployeeId], {
        kind: 'lead',
        title: `Đến hẹn liên hệ lại ${l.fullName}`,
        body: `Tiềm năng ${l.code}`,
        refType: 'lead',
        refId: l.id,
      });
    return rows.length;
  }
}
