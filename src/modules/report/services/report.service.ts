import { COUNTED_INVOICE } from '~/modules/finance/finance.rules';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { EntityManager } from 'typeorm';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { scopeOf } from '~/common/helpers/scope.helper';
import { buildXlsx } from '~/common/helpers/xlsx.helper';
import { BaseEnum } from '~/common/enums';
import { UserDto } from '~/dto';
import { ForecastSnapshotRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';

const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
const n = (v: any) => Number(v ?? 0);
export const EXPORT_ROLES = ['GIAM_DOC', 'GD_KINH_DOANH', 'MARKETING'];

/**
 * Báo cáo và chỉ số (mục 12 tài liệu). Mỗi chỉ số ghi rõ công thức trong `formula` để hai phòng không ra hai số.
 * Tiền đều là trước thuế. Phạm vi dữ liệu theo người xem (QT-58).
 */
@Injectable()
export class ReportService {
  constructor(
    private readonly snapshots: ForecastSnapshotRepo,
    private readonly actionLog: ActionLogService,
  ) {}

  private get m(): EntityManager {
    return this.snapshots.manager;
  }

  /** Điều kiện phạm vi theo cột người phụ trách; trả về [sql, params mới]. */
  private async scope(user: UserDto, col: string, params: any[]) {
    const s = await scopeOf(this.m, user);
    if (s.all) return { sql: '', params };
    return { sql: ` AND ${col} = ANY($${params.length + 1})`, params: [...params, s.employeeIds] };
  }

  /** Ba số tách riêng (QT-40) và lãi gộp. */
  async overview(user: UserDto, from: string, to: string) {
    const b = await this.scope(user, 'o."ownerEmployeeId"', [from, to]);
    const [booked] = await this.m.query(
      `SELECT COALESCE(SUM(o."netAmount"),0) AS v, COUNT(*)::int AS c FROM sales_orders o
        WHERE o."isDeleted" = false AND o."confirmedAt" IS NOT NULL AND o.status <> 'cancelled'
          AND (o."confirmedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2${b.sql}`,
      b.params,
    );
    const [rev] = await this.m.query(
      `SELECT COALESCE(SUM(CASE WHEN i.kind = 'invoice' THEN il."netAmount" ELSE -il."netAmount" END),0) AS revenue,
              COALESCE(SUM(CASE WHEN i.kind = 'invoice' THEN 1 ELSE -1 END * il.qty * COALESCE(ol."issuedCost" / NULLIF(ol."deliveredQty", 0), ol."unitCost", p."standardCost", 0)),0) AS cost,
              COALESCE(SUM(CASE WHEN i.kind = 'credit_note' THEN il."netAmount" ELSE 0 END),0) AS returns
         FROM invoices i JOIN invoice_lines il ON il."invoiceId" = i.id AND il."isDeleted" = false
         JOIN sales_orders o ON o.id = i."salesOrderId"
         LEFT JOIN sales_order_lines ol ON ol.id = il."salesOrderLineId"
         LEFT JOIN products p ON p.id = il."productId"
        WHERE i."isDeleted" = false AND ${COUNTED_INVOICE} AND i."deliveryDate" BETWEEN $1 AND $2${b.sql}`,
      b.params,
    );
    const [pos] = await this.m.query(
      `SELECT COALESCE(SUM(s.subtotal - s."discountAmount"),0) AS v FROM pos_sales s WHERE s."isDeleted" = false AND s.status = 'completed'
          AND (s."soldAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2`,
      [from, to],
    );
    const [col] = await this.m.query(
      `SELECT COALESCE(SUM(a.amount * i.subtotal / NULLIF(i.total,0)),0) AS pretax, COALESCE(SUM(a.amount),0) AS gross
         FROM payment_allocations a JOIN invoices i ON i.id = a."invoiceId" JOIN sales_orders o ON o.id = i."salesOrderId"
        WHERE a."isDeleted" = false AND a."allocatedDate" BETWEEN $1 AND $2${b.sql}`,
      b.params,
    );
    const revenue = n(rev.revenue);
    return {
      data: {
        from,
        to,
        booked: {
          value: n(booked.v),
          orders: booked.c,
          formula: 'Tổng tiền hàng trước thuế của đơn đã xác nhận trong kỳ',
        },
        revenue: {
          value: revenue,
          returns: n(rev.returns),
          formula: 'Tiền hàng đã giao (theo ngày giao) − hàng trả lại, trước thuế',
        },
        posRevenue: {
          value: n(pos.v),
          formula: 'Bán tại quầy trước thuế, đã trừ giảm giá và hóa đơn trả',
        },
        collection: {
          value: Math.round(n(col.pretax)),
          gross: n(col.gross),
          formula:
            'Tiền thu gắn vào hóa đơn trong kỳ; trước thuế = tiền thu × tiền hàng ÷ tổng tiền hóa đơn',
        },
        grossMargin: {
          value: revenue - n(rev.cost),
          percent: pct(revenue - n(rev.cost), revenue),
          formula: '(Doanh thu − giá vốn) ÷ doanh thu',
        },
      },
    };
  }

  /** Theo tháng trong năm. */
  async monthly(user: UserDto, year: number) {
    const out: any[] = [];
    for (let m = 1; m <= 12; m++) {
      const from = `${year}-${String(m).padStart(2, '0')}-01`;
      const to = new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
      const r = (await this.overview(user, from, to)).data;
      out.push({
        month: from.slice(0, 7),
        booked: r.booked.value,
        revenue: r.revenue.value,
        collection: r.collection.value,
        grossMargin: r.grossMargin.value,
      });
    }
    return { data: out };
  }

  /** Theo nhân viên: ba số, tỷ lệ thắng, chu kỳ bán. */
  async byEmployee(user: UserDto, from: string, to: string) {
    const s = await scopeOf(this.m, user);
    const rows: any[] = await this.m.query(
      `WITH e AS (SELECT id, code, "fullName" FROM employees WHERE "isDeleted" = false ${s.all ? '' : 'AND id = ANY($3)'}),
       b AS (SELECT "ownerEmployeeId" AS id, SUM("netAmount") AS v, COUNT(*) AS c FROM sales_orders WHERE "isDeleted" = false AND "confirmedAt" IS NOT NULL AND status <> 'cancelled'
               AND ("confirmedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2 GROUP BY 1),
       r AS (SELECT o."ownerEmployeeId" AS id, SUM(CASE WHEN i.kind = 'invoice' THEN i.subtotal ELSE -i.subtotal END) AS v FROM invoices i JOIN sales_orders o ON o.id = i."salesOrderId"
               WHERE i."isDeleted" = false AND ${COUNTED_INVOICE} AND i."deliveryDate" BETWEEN $1 AND $2 GROUP BY 1),
       c AS (SELECT o."ownerEmployeeId" AS id, SUM(a.amount * i.subtotal / NULLIF(i.total,0)) AS v FROM payment_allocations a JOIN invoices i ON i.id = a."invoiceId" JOIN sales_orders o ON o.id = i."salesOrderId"
               WHERE a."isDeleted" = false AND a."allocatedDate" BETWEEN $1 AND $2 GROUP BY 1),
       w AS (SELECT "ownerEmployeeId" AS id, COUNT(*) FILTER (WHERE status = 'won') AS won, COUNT(*) FILTER (WHERE status = 'lost') AS lost,
                    AVG(EXTRACT(EPOCH FROM ("closedAt" - "createdDate")) / 86400) FILTER (WHERE status = 'won') AS cycle
               FROM opportunities WHERE "isDeleted" = false AND status IN ('won','lost') AND ("closedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2 GROUP BY 1)
       SELECT e.id, e.code, e."fullName", COALESCE(b.v,0) AS booked, COALESCE(b.c,0)::int AS orders, COALESCE(r.v,0) AS revenue, COALESCE(c.v,0) AS collection,
              COALESCE(w.won,0)::int AS won, COALESCE(w.lost,0)::int AS lost, w.cycle
         FROM e LEFT JOIN b ON b.id = e.id LEFT JOIN r ON r.id = e.id LEFT JOIN c ON c.id = e.id LEFT JOIN w ON w.id = e.id
        WHERE COALESCE(b.v,0) <> 0 OR COALESCE(r.v,0) <> 0 OR COALESCE(c.v,0) <> 0 OR COALESCE(w.won,0) + COALESCE(w.lost,0) > 0
        ORDER BY COALESCE(r.v,0) DESC`,
      s.all ? [from, to] : [from, to, s.employeeIds],
    );
    return {
      data: rows.map(r => ({
        employeeId: r.id,
        code: r.code,
        name: r.fullName,
        booked: n(r.booked),
        orders: r.orders,
        revenue: n(r.revenue),
        collection: Math.round(n(r.collection)),
        won: r.won,
        lost: r.lost,
        winRate: pct(r.won, r.won + r.lost),
        cycleDays: r.cycle == null ? null : Math.round(n(r.cycle) * 10) / 10,
      })),
      formula: {
        winRate: 'Thắng ÷ (thắng + thua) đóng trong kỳ',
        cycleDays: 'Bình quân số ngày từ lúc tạo đến lúc thắng',
      },
    };
  }

  /** Tiềm năng và cơ hội. */
  async funnel(user: UserDto, from: string, to: string) {
    const l = await this.scope(user, '"ownerEmployeeId"', [from, to]);
    const [leads] = await this.m.query(
      `SELECT COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE status IN ('qualified','converted'))::int AS qualified,
              COUNT(*) FILTER (WHERE status = 'converted')::int AS converted,
              PERCENTILE_CONT(0.5) WITHIN GROUP (ORDER BY EXTRACT(EPOCH FROM ("firstContactedAt" - "createdDate")) / 3600) AS median_hours
         FROM leads WHERE "isDeleted" = false AND ("createdDate" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2${l.sql}`,
      l.params,
    );
    const [opps] = await this.m.query(
      `SELECT COUNT(*) FILTER (WHERE ("createdDate" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2)::int AS created,
              COUNT(*) FILTER (WHERE status = 'won' AND ("closedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2)::int AS won,
              COUNT(*) FILTER (WHERE status = 'lost' AND ("closedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2)::int AS lost,
              COALESCE(SUM(amount) FILTER (WHERE status = 'won' AND ("closedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2),0) AS won_amount,
              AVG(EXTRACT(EPOCH FROM ("closedAt" - "createdDate")) / 86400) FILTER (WHERE status = 'won' AND ("closedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2) AS cycle
         FROM opportunities WHERE "isDeleted" = false${l.sql}`,
      l.params,
    );
    const p = await this.scope(user, 'o."ownerEmployeeId"', []);
    const stages: any[] = await this.m
      .query(
        `SELECT s.name, s.probability, COUNT(o.id)::int AS count, COALESCE(SUM(o.amount),0) AS amount
         FROM sales_stages s LEFT JOIN opportunities o ON o."salesStageId" = s.id AND o.status = 'open' AND o."isDeleted" = false${p.sql}
        WHERE s."isDeleted" = false GROUP BY s.id, s.name, s.probability, s."stageOrder" ORDER BY s."stageOrder"`,
        p.params,
      )
      .catch(() => []);
    return {
      data: {
        leads: {
          total: leads.total,
          qualified: leads.qualified,
          converted: leads.converted,
          qualifiedRate: pct(leads.qualified, leads.total),
          medianFirstResponseHours:
            leads.median_hours == null ? null : Math.round(n(leads.median_hours) * 10) / 10,
        },
        opportunities: {
          created: opps.created,
          won: opps.won,
          lost: opps.lost,
          wonAmount: n(opps.won_amount),
          winRate: pct(opps.won, opps.won + opps.lost),
          cycleDays: opps.cycle == null ? null : Math.round(n(opps.cycle) * 10) / 10,
        },
        pipeline: stages.map(s => ({ ...s, amount: n(s.amount) })),
      },
      formula: {
        qualifiedRate: 'Tiềm năng đủ điều kiện (kể cả đã chuyển đổi) ÷ tổng tiềm năng tạo trong kỳ',
        medianFirstResponseHours: 'Trung vị số giờ từ lúc tạo tiềm năng đến lần liên hệ đầu',
        winRate: 'Thắng ÷ (thắng + thua) đóng trong kỳ — khác tỷ lệ chuyển đổi tiềm năng',
        cycleDays: 'Bình quân số ngày từ tạo cơ hội đến thắng',
      },
    };
  }

  /** Chụp dự báo đầu tháng (ngày 1, 0:30) để đo sai lệch. */
  @Cron('30 0 1 * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async snapshotForecast(period = vnDate().slice(0, 7)) {
    const rows: any[] = await this.m.query(
      `SELECT "ownerEmployeeId", SUM(amount * probability / 100) AS weighted, SUM(amount) FILTER (WHERE "forecastCategory" = 'commit') AS commit
         FROM opportunities WHERE "isDeleted" = false AND status = 'open' AND to_char("expectedCloseDate", 'YYYY-MM') = $1 GROUP BY 1`,
      [period],
    );
    for (const r of rows) {
      await this.m.query(
        `INSERT INTO forecast_snapshots ("createdBy", period, "ownerEmployeeId", "weightedAmount", "commitAmount") VALUES ('00000000-0000-0000-0000-000000000000', $1, $2, $3, $4)
         ON CONFLICT (period, "ownerEmployeeId") WHERE "isDeleted" = false DO UPDATE SET "weightedAmount" = EXCLUDED."weightedAmount", "commitAmount" = EXCLUDED."commitAmount"`,
        [period, r.ownerEmployeeId, n(r.weighted), n(r.commit)],
      );
    }
    return { data: { period, owners: rows.length } };
  }

  /** Sai lệch dự báo = (thực tế − dự báo) ÷ dự báo. */
  async forecastAccuracy(user: UserDto, period: string) {
    const s = await this.scope(user, 'f."ownerEmployeeId"', [period]);
    const rows: any[] = await this.m.query(
      `SELECT f."ownerEmployeeId", e."fullName", f."weightedAmount", f."commitAmount",
              COALESCE((SELECT SUM(o.amount) FROM opportunities o WHERE o."ownerEmployeeId" = f."ownerEmployeeId" AND o.status = 'won' AND o."isDeleted" = false
                         AND to_char(o."closedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh', 'YYYY-MM') = f.period),0) AS actual
         FROM forecast_snapshots f JOIN employees e ON e.id = f."ownerEmployeeId"
        WHERE f.period = $1 AND f."isDeleted" = false${s.sql}`,
      s.params,
    );
    const data = rows.map(r => ({
      employeeId: r.ownerEmployeeId,
      name: r.fullName,
      forecast: n(r.weightedAmount),
      commit: n(r.commitAmount),
      actual: n(r.actual),
      deviation: n(r.weightedAmount)
        ? pct(n(r.actual) - n(r.weightedAmount), n(r.weightedAmount))
        : null,
    }));
    const f = data.reduce((a, r) => a + r.forecast, 0),
      a = data.reduce((x, r) => x + r.actual, 0);
    return {
      data: {
        period,
        rows: data,
        total: { forecast: f, actual: a, deviation: f ? pct(a - f, f) : null },
      },
      formula: '(Thực tế thắng trong tháng − dự báo gia quyền chụp đầu tháng) ÷ dự báo',
    };
  }

  /** Chăm sóc: tỷ lệ đúng hạn. */
  async support(from: string, to: string) {
    const [r] = await this.m.query(
      `SELECT COUNT(*)::int AS resolved,
              COUNT(*) FILTER (WHERE "resolvedAt" <= "resolutionDueAt" + make_interval(mins => COALESCE("pausedMinutes",0)) )::int AS on_time,
              COUNT(*) FILTER (WHERE "firstRespondedAt" IS NOT NULL AND "firstRespondedAt" <= "firstResponseDueAt" + make_interval(mins => COALESCE("pausedMinutes",0)))::int AS fr_on_time,
              AVG("csatScore")::numeric(4,2) AS csat
         FROM tickets WHERE "isDeleted" = false AND "resolvedAt" IS NOT NULL AND ("resolvedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2`,
      [from, to],
    );
    return {
      data: {
        resolved: r.resolved,
        onTime: r.on_time,
        onTimeRate: pct(r.on_time, r.resolved),
        firstResponseOnTimeRate: pct(r.fr_on_time, r.resolved),
        csat: r.csat == null ? null : n(r.csat),
      },
      formula:
        'Phiếu giải quyết đúng hạn ÷ phiếu đã giải quyết trong kỳ (đã trừ thời gian chờ khách)',
    };
  }

  /** Giữ khách = (khách cuối kỳ − khách mới) ÷ khách đầu kỳ; "khách" = có mua trong 12 tháng tính đến mốc. */
  async retention(from: string, to: string) {
    const q = (asOf: string) =>
      `SELECT DISTINCT "customerId" FROM sales_orders WHERE "isDeleted" = false AND "deliveryStatus" IN ('partial','full') AND "orderDate" > ('${asOf}'::date - interval '12 months') AND "orderDate" <= '${asOf}'::date`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to))
      throw new ForbiddenException();
    const start: any[] = await this.m.query(
      q(new Date(Date.parse(from) - 86_400_000).toISOString().slice(0, 10)),
    );
    const end: any[] = await this.m.query(q(to));
    const startSet = new Set(start.map(r => r.customerId));
    const [first]: any[] = await this.m.query(
      `SELECT COUNT(*)::int AS c FROM (SELECT "customerId", MIN("orderDate") AS f FROM sales_orders WHERE "isDeleted" = false AND "deliveryStatus" IN ('partial','full') GROUP BY 1) x WHERE f BETWEEN $1 AND $2`,
      [from, to],
    );
    const retained = end.filter(r => startSet.has(r.customerId)).length;
    return {
      data: {
        startCustomers: start.length,
        endCustomers: end.length,
        newCustomers: first.c,
        retained,
        retentionRate: pct(end.length - first.c, start.length),
      },
      formula:
        '(Khách cuối kỳ − khách mới trong kỳ) ÷ khách đầu kỳ; khách = có đơn đã giao trong 12 tháng gần nhất tính đến mốc',
    };
  }

  /** Hiệu quả chiến dịch (QT-11): chi phí, tiềm năng, cơ hội, khách mới, doanh thu, ROI, chi phí có một khách. */
  async campaigns(from: string, to: string) {
    const rows: any[] = await this.m.query(
      `SELECT c.id, c.code, c.name, c.channel, c.status, c.budget, c."actualCost",
              (SELECT COUNT(*) FROM leads l WHERE l."campaignId" = c.id AND l."isDeleted" = false)::int AS leads,
              (SELECT COUNT(*) FROM leads l WHERE l."campaignId" = c.id AND l.status = 'converted' AND l."isDeleted" = false)::int AS converted,
              (SELECT COUNT(*) FROM opportunities o WHERE o."campaignId" = c.id AND o."isDeleted" = false)::int AS opportunities,
              (SELECT COUNT(*) FROM opportunities o WHERE o."campaignId" = c.id AND o.status = 'won' AND o."isDeleted" = false)::int AS won,
              (SELECT COALESCE(SUM(CASE WHEN i.kind = 'invoice' THEN i.subtotal ELSE -i.subtotal END),0) FROM invoices i JOIN sales_orders so ON so.id = i."salesOrderId"
                 WHERE so."campaignId" = c.id AND ${COUNTED_INVOICE} AND i."isDeleted" = false) AS revenue,
              (SELECT COUNT(*) FROM campaign_members m WHERE m."campaignId" = c.id AND m.status = 'sent' AND m."isDeleted" = false)::int AS sent
         FROM campaigns c
        WHERE c."isDeleted" = false AND (c."startDate" IS NULL OR c."startDate" <= $2) AND (c."endDate" IS NULL OR c."endDate" >= $1)
        ORDER BY c."createdDate" DESC`,
      [from, to],
    );
    const data = rows.map(r => {
      const cost = n(r.actualCost),
        revenue = n(r.revenue);
      return {
        ...r,
        budget: n(r.budget),
        actualCost: cost,
        revenue,
        roi: cost ? pct(revenue - cost, cost) : null,
        cac: r.converted ? Math.round(cost / r.converted) : null,
      };
    });
    const cost = data.reduce((s, r) => s + r.actualCost, 0),
      customers = data.reduce((s, r) => s + r.converted, 0);
    return {
      data: {
        rows: data,
        total: {
          cost,
          revenue: data.reduce((s, r) => s + r.revenue, 0),
          newCustomers: customers,
          cac: customers ? Math.round(cost / customers) : null,
        },
      },
      formula: {
        roi: '(Doanh thu từ đơn mang mã chiến dịch − chi phí thực tế) ÷ chi phí thực tế',
        cac: 'Chi phí thực tế ÷ số tiềm năng đã chuyển thành khách',
      },
    };
  }

  /** CLV = giá trị đơn × biên lãi gộp × số đơn mỗi năm × số năm. */
  async clv(user: UserDto, years = 3) {
    const to = vnDate();
    const from = new Date(Date.parse(to) - 365 * 86_400_000).toISOString().slice(0, 10);
    const o = (await this.overview(user, from, to)).data;
    const [r] = await this.m.query(
      `SELECT COUNT(*)::int AS orders, COUNT(DISTINCT "customerId")::int AS customers, COALESCE(AVG("netAmount"),0) AS aov FROM sales_orders
        WHERE "isDeleted" = false AND "deliveryStatus" IN ('partial','full') AND "orderDate" BETWEEN $1 AND $2`,
      [from, to],
    );
    const margin = (o.grossMargin.percent ?? 0) / 100;
    const perYear = r.customers ? r.orders / r.customers : 0;
    return {
      data: {
        averageOrderValue: Math.round(n(r.aov)),
        grossMarginPercent: o.grossMargin.percent,
        ordersPerYear: Math.round(perYear * 100) / 100,
        years,
        clv: Math.round(n(r.aov) * margin * perYear * years),
      },
      formula:
        'Giá trị đơn bình quân × biên lãi gộp × số đơn mỗi năm của một khách × số năm (12 tháng gần nhất)',
    };
  }

  /** Xuất danh sách khách: cần quyền riêng và lưu nhật ký ai, lúc nào, bao nhiêu dòng (QT-57). */
  async exportCustomers(
    user: UserDto,
    filter: { customerGroupId?: string; ownerEmployeeId?: string },
  ) {
    const roles = await getRoleCodes(this.m, user.id);
    if (!user.isAdmin && !EXPORT_ROLES.some(r => roles.has(r)))
      throw new ForbiddenException('Không có quyền xuất danh sách khách hàng');
    const s = await this.scope(user, 'c."ownerEmployeeId"', []);
    const params = [...s.params];
    let where = '';
    if (filter.customerGroupId) {
      params.push(filter.customerGroupId);
      where += ` AND c."customerGroupId" = $${params.length}`;
    }
    if (filter.ownerEmployeeId) {
      params.push(filter.ownerEmployeeId);
      where += ` AND c."ownerEmployeeId" = $${params.length}`;
    }
    const rows: any[] = await this.m.query(
      `SELECT c.code, c.name, c."customerType", c."taxCode", c.phone, c.email, c.address, g.name AS "group", e."fullName" AS owner,
              EXISTS (SELECT 1 FROM consents k WHERE k."subjectType" = 'customer' AND k."subjectId" = c.id AND k.purpose = 'marketing' AND k.status = 'granted' AND k."isDeleted" = false) AS "mkt"
         FROM customers c LEFT JOIN customer_groups g ON g.id = c."customerGroupId" LEFT JOIN employees e ON e.id = c."ownerEmployeeId"
        WHERE c."isDeleted" = false${s.sql}${where} ORDER BY c.code`,
      params,
    );
    await this.actionLog.create({
      entityId: user.id,
      entityType: 'CustomerExport',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `Xuất danh sách khách hàng: ${rows.length} dòng`,
      dataBefore: '{}',
      dataAfter: JSON.stringify(filter),
    } as any);
    const content = await buildXlsx(
      'Khách hàng',
      [
        { header: 'Mã', key: 'code', width: 14 },
        { header: 'Tên', key: 'name', width: 34 },
        { header: 'Loại', key: 'type', width: 14 },
        { header: 'Mã số thuế', key: 'taxCode', width: 16 },
        { header: 'Điện thoại', key: 'phone', width: 16 },
        { header: 'Email', key: 'email', width: 28 },
        { header: 'Địa chỉ', key: 'address', width: 40 },
        { header: 'Nhóm khách', key: 'group', width: 18 },
        { header: 'Phụ trách', key: 'owner', width: 24 },
        { header: 'Đồng ý nhận quảng cáo', key: 'mkt', width: 24 },
      ],
      rows.map(r => ({
        ...r,
        type: r.customerType === 'company' ? 'Công ty' : 'Cá nhân',
        mkt: r.mkt ? 'Có' : 'Không',
      })),
    );
    return {
      data: {
        filename: `khach-hang-${vnDate()}.xlsx`,
        rows: rows.length,
        encoding: 'base64',
        content,
      },
    };
  }

  async exportLog() {
    const rows = await this.m
      .query(
        `SELECT "createdDate", "actorCode", "actorName", description, "dataAfter" FROM action_logs WHERE "entityType" = 'CustomerExport' ORDER BY "createdDate" DESC LIMIT 100`,
      )
      .catch(() => []);
    return { data: rows };
  }
}
