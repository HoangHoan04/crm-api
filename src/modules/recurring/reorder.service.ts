import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, Max, Min } from 'class-validator';
import { DefTransaction } from '~/common/core/decorator';
import { plainLike, plainSql } from '~/common/helpers/plain-text';
import { applyScope } from '~/common/helpers/scope.helper';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { vnDate } from '~/common/helpers/vn-date';
import { PaginationDto, UserDto } from '~/dto';
import { AppSettingRepo, PurchaseForecastRepo } from '~/repositories';
import { ActivityService } from '../engagement/services/activity.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { addDays, dueToCall, forecast } from './recurring.rules';

const KEY = 'REORDER_FORECAST';
const LOCK = 7_310_057;

export class ReorderConfigDto {
  @ApiProperty({ description: 'Tự tạo việc gọi khách' }) @IsBoolean() createTasks: boolean;
  @ApiProperty({ description: 'Gọi trước ngày dự đoán' })
  @IsInt()
  @Min(0)
  @Max(30)
  leadDays: number;
}
export class ForecastFilterDto {
  @ApiPropertyOptional() keyword?: string;
  @ApiPropertyOptional() confidence?: string;
  @ApiPropertyOptional() customerId?: string;
  @ApiPropertyOptional({ description: 'overdue | week | month' }) due?: string;
}
const DEFAULT: ReorderConfigDto = { createTasks: false, leadDays: 3 };

/** K-16: đoán ngày khách mua lại từng mặt hàng theo nhịp mua của chính họ, tới gần thì giao việc gọi. */
@Injectable()
export class ReorderService {
  private readonly logger = new Logger(ReorderService.name);

  constructor(
    private readonly repo: PurchaseForecastRepo,
    private readonly settings: AppSettingRepo,
    private readonly activities: ActivityService,
    private readonly i18n: I18nCustomService,
  ) {}

  async config(): Promise<ReorderConfigDto> {
    const s = await this.settings.findOne({ where: { settingKey: KEY, isDeleted: false } });
    return s?.value ? { ...DEFAULT, ...JSON.parse(s.value) } : DEFAULT;
  }
  async saveConfig(user: UserDto, d: ReorderConfigDto) {
    const value = JSON.stringify({ createTasks: d.createTasks, leadDays: d.leadDays });
    const s = await this.settings.findOne({ where: { settingKey: KEY } });
    if (s) await this.settings.update(s.id!, { value, isDeleted: false, updatedBy: user.id });
    else
      await this.settings.insert({
        settingKey: KEY,
        tab: 'engagement',
        fieldType: 'json',
        value,
        createdBy: user.id,
      } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async pagination(user: UserDto, body: PaginationDto<ForecastFilterDto>) {
    const { skip = 0, take = 20, where = {} as ForecastFilterDto } = body;
    const today = vnDate();
    const qb = this.repo
      .createQueryBuilder('f')
      .innerJoin('f.customer', 'c')
      .addSelect(['c.id', 'c.code', 'c.name', 'c.phone'])
      .innerJoin('f.product', 'p')
      .addSelect(['p.id', 'p.code', 'p.name', 'p.uomCode'])
      .where('f."isDeleted" = false AND c."isDeleted" = false');
    await applyScope(qb, this.repo.manager, user, 'c."ownerEmployeeId"');
    if (where.customerId) qb.andWhere('f."customerId" = :c', { c: where.customerId });
    if (where.confidence) qb.andWhere('f.confidence = :cf', { cf: where.confidence });
    if (where.due === 'overdue') qb.andWhere('f."nextDate" < :t', { t: today });
    if (where.due === 'week' || where.due === 'month')
      qb.andWhere('f."nextDate" BETWEEN :t AND :to', {
        t: today,
        to: addDays(today, where.due === 'week' ? 7 : 30),
      });
    if (where.keyword)
      qb.andWhere(
        `${plainSql(`c.name || ' ' || c.code || ' ' || p.name || ' ' || p.code`)} LIKE :k`,
        {
          k: plainLike(where.keyword),
        },
      );
    const [data, total] = await qb
      .orderBy('f.nextDate', 'ASC')
      .addOrderBy('f.id', 'ASC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  @Cron('0 2 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async nightly() {
    try {
      await this.run();
    } catch (e: any) {
      this.logger.error(`Dự đoán mua lại: ${e?.message}`);
    }
  }

  async runNow() {
    const r = await this.run();
    return { message: this.i18n.commonTranslate('reorder_done', r), data: r };
  }

  @DefTransaction()
  private async run() {
    await this.repo.query(`SELECT pg_advisory_xact_lock($1)`, [LOCK]);
    const today = vnDate();
    const cfg = await this.config();
    // Một ngày mua nhiều đơn thì tính là một lần mua. Hàng đã trả hết không tính.
    const rows: {
      customerId: string;
      productId: string;
      buys: { date: string; qty: number }[];
    }[] = await this.repo.query(
      `WITH b AS (
         SELECT o."customerId", l."productId", o."orderDate"::date AS d, l."deliveredQty" AS q
           FROM sales_orders o JOIN sales_order_lines l ON l."salesOrderId" = o.id AND l."isDeleted" = false
          WHERE o."isDeleted" = false AND o.status <> 'cancelled' AND l."deliveredQty" > 0
            AND o."orderDate" > $1::date - interval '24 months'
         UNION ALL
         SELECT s."customerId", l."productId", (s."soldAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, l.qty - l."returnedQty"
           FROM pos_sales s JOIN pos_sale_lines l ON l."saleId" = s.id AND l."isDeleted" = false
           JOIN pos_profiles pp ON pp.id = s."posProfileId"
          WHERE s."isDeleted" = false AND s.status = 'completed' AND s."saleType" = 'sale'
            AND s."customerId" <> pp."walkInCustomerId" AND l.qty > l."returnedQty"
            AND s."soldAt" > $1::date - interval '24 months'
       ), g AS (SELECT "customerId", "productId", d, SUM(q) AS q FROM b GROUP BY 1,2,3)
       SELECT g."customerId", g."productId", json_agg(json_build_object('date', g.d::text, 'qty', g.q) ORDER BY g.d) AS buys
         FROM g JOIN customers c ON c.id = g."customerId" AND c."isDeleted" = false AND c."isActive" = true
         JOIN products p ON p.id = g."productId" AND p."isDeleted" = false AND p."isActive" = true
        GROUP BY 1,2 HAVING COUNT(*) >= 3`,
      [today],
    );
    const old = new Map(
      (await this.repo.find({ where: { isDeleted: false } })).map(f => [
        `${f.customerId}:${f.productId}`,
        f.taskedFor,
      ]),
    );
    const items = rows.flatMap(r => {
      const f = forecast(r.buys.map(b => ({ date: b.date, qty: Number(b.qty) })));
      if (!f) return [];
      const lastDate = r.buys[r.buys.length - 1].date;
      return [
        {
          customerId: r.customerId,
          productId: r.productId,
          purchases: r.buys.length,
          lastDate,
          ...f,
          taskedFor: old.get(`${r.customerId}:${r.productId}`) ?? null,
          createdBy: SYSTEM_USER.id,
        },
      ];
    });
    let tasks = 0;
    if (cfg.createTasks) tasks = await this.makeTasks(items, today, cfg.leadDays);
    await this.repo.query(`DELETE FROM purchase_forecasts`);
    for (let i = 0; i < items.length; i += 500)
      await this.repo.insert(items.slice(i, i + 500) as any);
    return { n: items.length, tasks };
  }

  private async makeTasks(
    items: {
      customerId: string;
      productId: string;
      lastDate: string;
      nextDate: string;
      intervalDays: number;
      confidence: any;
      usualQty: number;
      taskedFor: string | null;
    }[],
    today: string,
    leadDays: number,
  ) {
    const due = items.filter(f => f.taskedFor !== f.lastDate && dueToCall(f, today, leadDays));
    if (!due.length) return 0;
    // Bỏ mặt hàng đang có đơn dở hoặc đã nằm trong đơn định kỳ.
    const covered: { k: string }[] = await this.repo.query(
      `SELECT o."customerId" || ':' || l."productId" AS k FROM sales_orders o JOIN sales_order_lines l ON l."salesOrderId" = o.id AND l."isDeleted" = false
        WHERE o."isDeleted" = false AND o.status IN ('draft','confirmed','in_progress','on_hold') AND l.qty > l."deliveredQty"
       UNION
       SELECT r."customerId" || ':' || (x->>'productId') FROM recurring_orders r, jsonb_array_elements(r.lines) x
        WHERE r."isDeleted" = false AND r.status = 'active'`,
    );
    const skip = new Set(covered.map(c => c.k));
    const byCustomer = new Map<string, typeof due>();
    for (const f of due)
      if (!skip.has(`${f.customerId}:${f.productId}`))
        byCustomer.set(f.customerId, [...(byCustomer.get(f.customerId) ?? []), f]);
    const names = new Map<string, string>(
      (
        await this.repo.query(
          `SELECT id, name, "uomCode" FROM products WHERE id = ANY($1::uuid[])`,
          [due.map(f => f.productId)],
        )
      ).map((p: any) => [p.id, p.name]),
    );
    const customers: { id: string; name: string; owner: string }[] = await this.repo.query(
      `SELECT id, name, "ownerEmployeeId" AS owner FROM customers WHERE id = ANY($1::uuid[])`,
      [[...byCustomer.keys()]],
    );
    let n = 0;
    for (const c of customers) {
      const list = byCustomer.get(c.id)!;
      const created = await this.activities.createSystemTask({
        ownerEmployeeId: c.owner,
        customerId: c.id,
        activityType: 'call',
        subject: `Hỏi mua lại: ${c.name}`.slice(0, 255),
        description: list
          .map(
            f =>
              `${names.get(f.productId)}: thường mua ${f.usualQty.toLocaleString('vi-VN')}, khoảng ${f.intervalDays} ngày một lần, lần cuối ${f.lastDate.split('-').reverse().join('/')}`,
          )
          .join('\n'),
        dueAt: new Date(Date.now() + 86_400_000),
        source: 'reorder',
        refType: 'reorder',
        refId: c.id,
      });
      if (created) n++;
      // Việc cũ còn mở thì cũng coi như đã nhắc cho lần mua này.
      for (const f of list) f.taskedFor = f.lastDate;
    }
    return n;
  }
}
