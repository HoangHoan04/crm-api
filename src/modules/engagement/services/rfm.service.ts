import { Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { scopeOf } from '~/common/helpers/scope.helper';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerRfmRepo, RfmRunRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { RfmFilterDto, RunRfmDto } from '../dto';
import { overdueRhythm, quintileScores, segmentOf, SEGMENT_TASK } from '../engagement.rules';
import { ActivityService } from './activity.service';

const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
const SYSTEM = '00000000-0000-0000-0000-000000000000';

/**
 * Phân nhóm RFM hằng tháng (NV-10). Lần mua = đơn hàng đã giao (một phần trở lên) hoặc hóa đơn quầy có khách.
 * Tiền = giá trị trước thuế. Sinh việc chăm sóc cho người phụ trách khách.
 */
@Injectable()
export class RfmService {
  constructor(
    private readonly runs: RfmRunRepo,
    private readonly rows: CustomerRfmRepo,
    private readonly activities: ActivityService,
    private readonly i18n: I18nCustomService,
  ) {}

  async run(user: UserDto | null, dto: RunRfmDto = {}) {
    const months = dto.lookbackMonths ?? 12;
    const asOf = vnDate();
    const data: {
      customerId: string;
      ownerEmployeeId: string;
      customerName: string;
      dates: string[];
      amount: string;
    }[] = await this.runs.query(
      `WITH p AS (
         SELECT o."customerId", o."orderDate"::date AS d, o."netAmount" AS amt
           FROM sales_orders o
          WHERE o."isDeleted" = false AND o."deliveryStatus" IN ('partial','full') AND o.status <> 'cancelled'
            AND o."orderDate" >= ($1::date - make_interval(months => $2))
         UNION ALL
         SELECT s."customerId", (s."soldAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, s.subtotal - s."discountAmount"
           FROM pos_sales s JOIN pos_profiles pp ON pp.id = s."posProfileId"
          WHERE s."isDeleted" = false AND s.status = 'completed' AND s."customerId" <> pp."walkInCustomerId"
            AND s."soldAt" >= ($1::date - make_interval(months => $2))
       )
       SELECT p."customerId", c."ownerEmployeeId", c.name AS "customerName",
              array_agg(DISTINCT p.d::text ORDER BY p.d::text) AS dates, SUM(p.amt) AS amount
         FROM p JOIN customers c ON c.id = p."customerId" AND c."isDeleted" = false
        GROUP BY p."customerId", c."ownerEmployeeId", c.name`,
      [asOf, months],
    );
    const recency = data.map(d =>
      Math.round((Date.parse(asOf) - Date.parse(d.dates[d.dates.length - 1])) / 86_400_000),
    );
    const freq = data.map(d => d.dates.length);
    const money = data.map(d => Number(d.amount));
    const R = quintileScores(recency, false),
      F = quintileScores(freq),
      M = quintileScores(money);
    const run = await this.runs.save(
      this.runs.create({
        asOfDate: asOf,
        lookbackMonths: months,
        customerCount: data.length,
        createdBy: user?.id ?? SYSTEM,
      }),
    );
    const counts: Record<string, number> = {};
    let tasks = 0;
    for (const [i, d] of data.entries()) {
      const seg = segmentOf(R[i], F[i], M[i]);
      const gaps = d.dates
        .slice(1)
        .map((x, k) => (Date.parse(x) - Date.parse(d.dates[k])) / 86_400_000);
      const avg = gaps.length ? gaps.reduce((s, g) => s + g, 0) / gaps.length : null;
      const late = overdueRhythm(recency[i], avg);
      counts[seg] = (counts[seg] ?? 0) + 1;
      await this.rows.insert({
        runId: run.id,
        customerId: d.customerId,
        recencyDays: recency[i],
        frequency: freq[i],
        monetary: money[i],
        avgIntervalDays: avg ?? undefined,
        r: R[i],
        f: F[i],
        m: M[i],
        segment: seg,
        overdueRhythm: late,
        createdBy: run.createdBy,
      } as any);
      const todo = late && seg !== 'at_risk' ? SEGMENT_TASK.at_risk : SEGMENT_TASK[seg];
      if ((dto.createTasks ?? true) && todo && d.ownerEmployeeId) {
        const created = await this.activities.createSystemTask({
          ownerEmployeeId: d.ownerEmployeeId,
          customerId: d.customerId,
          subject: `${todo}: ${d.customerName}`,
          description: `RFM ${R[i]}-${F[i]}-${M[i]}; lần mua gần nhất cách ${recency[i]} ngày${avg ? `, nhịp mua bình quân ${Math.round(avg)} ngày` : ''}.`,
          dueAt: new Date(Date.now() + 7 * 86_400_000),
          priority: seg === 'at_risk' || late ? 'high' : 'normal',
          source: 'rfm',
          refType: 'customer',
          refId: d.customerId,
        });
        if (created) tasks++;
      }
    }
    await this.runs.update(run.id, { segmentCounts: counts, tasksCreated: tasks });
    return {
      message: this.i18n.commonTranslate('rfm_done'),
      data: { id: run.id, customerCount: data.length, segmentCounts: counts, tasksCreated: tasks },
    };
  }

  /** Chạy ngày 1 hằng tháng lúc 2:00. */
  @Cron('0 2 1 * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async monthly() {
    if (process.env.RFM_MONTHLY_DISABLED === 'true') return;
    await this.run(null, {});
  }

  async latestRun() {
    return this.runs.findOne({ where: { isDeleted: false }, order: { createdDate: 'DESC' } });
  }

  async listRuns() {
    return {
      data: await this.runs.find({
        where: { isDeleted: false },
        order: { createdDate: 'DESC' },
        take: 24,
      }),
    };
  }

  async customers(user: UserDto, body: PaginationDto<RfmFilterDto>) {
    const run = await this.latestRun();
    if (!run) return { data: [], total: 0, run: null };
    const { skip = 0, take = 20, where = {} as RfmFilterDto } = body;
    const qb = this.rows
      .createQueryBuilder('x')
      .leftJoinAndSelect('x.customer', 'c')
      .where('x."runId" = :r', { r: run.id });
    const scope = await scopeOf(this.rows.manager, user);
    if (!scope.all) qb.andWhere('c."ownerEmployeeId" IN (:...ids)', { ids: scope.employeeIds });
    if (where.segment) qb.andWhere('x.segment = :s', { s: where.segment });
    if (where.overdueRhythm) qb.andWhere('x."overdueRhythm" = true');
    if (where.ownerEmployeeId)
      qb.andWhere('c."ownerEmployeeId" = :o', { o: where.ownerEmployeeId });
    const [data, total] = await qb
      .orderBy('x.monetary', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total, run };
  }

  async forCustomer(customerId: string) {
    return {
      data: await this.rows.find({
        where: { customerId, isDeleted: false },
        order: { createdDate: 'DESC' },
        take: 12,
      }),
    };
  }
}
