import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { OpportunityRepo } from '~/repositories';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NotificationService } from '../notification/services/notification.service';

/** Lần cuối cơ hội có người chăm: tạo, đổi giai đoạn, hoạt động đã làm, báo giá. */
const LAST_TOUCH = `GREATEST(o."createdDate",
  (SELECT MAX(l."changedAt") FROM opportunity_stage_logs l WHERE l."opportunityId" = o.id),
  (SELECT MAX(COALESCE(a."completedAt", a."createdDate")) FROM activities a WHERE a."opportunityId" = o.id AND a."isDeleted" = false),
  (SELECT MAX(q."createdDate") FROM quotations q WHERE q."opportunityId" = o.id AND q."isDeleted" = false))`;

/** QT-26: 30 ngày không ai chăm thì nhắc; thêm 7 ngày vẫn không thì đưa vào bể chung để người khác nhận. */
@Injectable()
export class OpportunityPoolService {
  private readonly logger = new Logger(OpportunityPoolService.name);
  constructor(
    private readonly repo: OpportunityRepo,
    private readonly notices: NotificationService,
    private readonly actionLog: ActionLogService,
    private readonly i18n: I18nCustomService,
  ) {}

  private get staleDays() {
    return Number(process.env.OPPORTUNITY_STALE_DAYS || 30);
  }
  private get graceDays() {
    return Number(process.env.OPPORTUNITY_POOL_GRACE_DAYS || 7);
  }

  @Cron('0 7 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async scan() {
    // Được chăm lại sau khi nhắc thì xóa lời nhắc.
    await this.repo.query(
      `UPDATE opportunities o SET "staleNotifiedAt" = NULL
        WHERE o."staleNotifiedAt" IS NOT NULL AND o."pooledAt" IS NULL AND ${LAST_TOUCH} > o."staleNotifiedAt"`,
    );
    const stale: any[] = await this.repo.query(
      `SELECT o.id, o.code, o.name, o."ownerEmployeeId" FROM opportunities o
        WHERE o."isDeleted" = false AND o.status = 'open' AND o."pooledAt" IS NULL AND o."staleNotifiedAt" IS NULL
          AND ${LAST_TOUCH} < now() - make_interval(days => $1::int)`,
      [this.staleDays],
    );
    for (const o of stale) {
      const n = {
        kind: 'system' as const,
        title: `Cơ hội ${o.code} đã ${this.staleDays} ngày chưa được chăm`,
        body: `${o.name}. Sau ${this.graceDays} ngày nữa sẽ chuyển vào bể chung.`,
        refType: 'opportunity',
        refId: o.id,
      };
      await this.notices.toEmployees([o.ownerEmployeeId], n);
      await this.notices.toManagersOf(o.ownerEmployeeId, n);
      await this.repo.update(o.id, { staleNotifiedAt: new Date() });
    }
    const res = await this.repo.query(
      `UPDATE opportunities SET "pooledAt" = now()
        WHERE "isDeleted" = false AND status = 'open' AND "pooledAt" IS NULL
          AND "staleNotifiedAt" < now() - make_interval(days => $1::int)`,
      [this.graceDays],
    );
    const out = { notified: stale.length, pooled: Number(res?.[1] ?? 0) };
    if (out.notified || out.pooled)
      this.logger.log(`Cơ hội bị bỏ quên: nhắc ${out.notified}, vào bể ${out.pooled}`);
    return out;
  }

  /** Bể chung: ai cũng thấy, chỉ thông tin đủ để quyết định nhận. */
  async list() {
    const data = await this.repo.query(
      `SELECT o.id, o.code, o.name, o.amount, o."expectedCloseDate", o."pooledAt", c.name AS "customerName",
              s.name AS "stageName", e."fullName" AS "lastOwnerName"
         FROM opportunities o JOIN customers c ON c.id = o."customerId" JOIN sales_stages s ON s.id = o."salesStageId"
         LEFT JOIN employees e ON e.id = o."ownerEmployeeId"
        WHERE o."isDeleted" = false AND o.status = 'open' AND o."pooledAt" IS NOT NULL ORDER BY o."pooledAt"`,
    );
    return { data };
  }

  @DefTransaction()
  async claim(user: UserDto, id: string) {
    if (!user.employeeId)
      throw new BusinessException(this.i18n.commonTranslate('employee_account_required'));
    const o = await this.repo.findOne({
      where: { id, isDeleted: false },
      lock: { mode: 'pessimistic_write' },
    });
    if (!o) throw new NotFoundException(this.i18n.commonTranslate('opportunity_not_found'));
    if (o.status !== 'open' || !o.pooledAt)
      throw new BusinessException(this.i18n.commonTranslate('opportunity_not_in_pool'));
    await this.repo.update(id, {
      ownerEmployeeId: user.employeeId,
      pooledAt: null,
      // Tính lại từ lúc nhận, tránh vừa nhận đã bị nhắc.
      staleNotifiedAt: null,
      updatedBy: user.id,
    });
    await this.repo.query(
      `INSERT INTO opportunity_stage_logs ("opportunityId","fromStageId","toStageId","changedAt","changedBy",amount,probability,note,"createdBy")
       VALUES ($1,$2,$2,now(),$3,$4,$5,'Nhận từ bể chung',$3)`,
      [id, o.salesStageId, user.id, o.amount, o.probability],
    );
    await this.actionLog.create({
      entityId: id,
      entityType: 'OpportunityEntity',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `Nhận cơ hội từ bể chung: ${o.code}`,
      dataBefore: JSON.stringify({ ownerEmployeeId: o.ownerEmployeeId }),
      dataAfter: JSON.stringify({ ownerEmployeeId: user.employeeId }),
    } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
