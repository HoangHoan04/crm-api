import { Injectable, NotFoundException } from '@nestjs/common';
import { scopeOf } from '~/common/helpers/scope.helper';
import { vnDate } from '~/common/helpers/vn-date';
import { UserDto } from '~/dto';
import { InvoiceService } from '~/modules/finance/services/invoice.service';
import { ReportService } from '~/modules/report/services/report.service';
import { UserRepo } from '~/repositories';
import { buildDatasetQuery, DatasetQuery, DATASETS } from '../dataset.rules';
import { CoreAccessService } from './core-access.service';

/** Bỏ dấu để tìm "cong ty an phat" ra "Công ty An Phát". */
const plain = (sql: string) =>
  `translate(regexp_replace(normalize(lower(${sql}), NFD), '[\u0300-\u036f]', '', 'g'), 'đ', 'd')`;
const plainText = (v: string) =>
  v
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd');

interface SearchSource {
  type: string;
  typeName: string;
  path: string;
  /** Câu chọn id, title, sub, owner và chuỗi để tìm. */
  sql: string;
  url: (id: string) => string;
  scoped: boolean;
}
const SOURCES: SearchSource[] = [
  {
    type: 'CUSTOMER',
    typeName: 'Khách hàng',
    path: '/api/admin/customers',
    scoped: true,
    url: id => `/customers/list/detail/${id}`,
    sql: `SELECT id, name AS title, concat_ws(' · ', code, phone) AS sub, "ownerEmployeeId" AS owner, "createdDate" AS at, concat_ws(' ', name, code, phone, "phoneNormalized", email, "taxCode") AS hay FROM customers WHERE "isDeleted" = false AND "mergedIntoId" IS NULL`,
  },
  {
    type: 'LEAD',
    typeName: 'Khách tiềm năng',
    path: '/api/admin/leads',
    scoped: true,
    url: id => `/sales/leads/detail/${id}`,
    sql: `SELECT id, concat_ws(' - ', "fullName", "companyName") AS title, concat_ws(' · ', code, phone) AS sub, "ownerEmployeeId" AS owner, "createdDate" AS at, concat_ws(' ', "fullName", "companyName", code, phone, "phoneNormalized", email) AS hay FROM leads WHERE "isDeleted" = false`,
  },
  {
    type: 'OPPORTUNITY',
    typeName: 'Cơ hội',
    path: '/api/admin/opportunities',
    scoped: true,
    url: id => `/sales/opportunities/detail/${id}`,
    sql: `SELECT o.id, o.name AS title, concat_ws(' · ', o.code, c.name) AS sub, o."ownerEmployeeId" AS owner, o."createdDate" AS at, concat_ws(' ', o.name, o.code, c.name) AS hay FROM opportunities o LEFT JOIN customers c ON c.id = o."customerId" WHERE o."isDeleted" = false`,
  },
  {
    type: 'QUOTATION',
    typeName: 'Báo giá',
    path: '/api/admin/quotations',
    scoped: true,
    url: id => `/sales/quotations/detail/${id}`,
    sql: `SELECT q.id, 'Báo giá ' || q.code AS title, c.name AS sub, q."ownerEmployeeId" AS owner, q."createdDate" AS at, concat_ws(' ', q.code, c.name) AS hay FROM quotations q JOIN customers c ON c.id = q."customerId" WHERE q."isDeleted" = false AND q.status <> 'superseded'`,
  },
  {
    type: 'ORDER',
    typeName: 'Đơn hàng',
    path: '/api/admin/sales-orders',
    scoped: true,
    url: id => `/sales/orders/detail/${id}`,
    sql: `SELECT o.id, 'Đơn ' || o.code AS title, c.name AS sub, o."ownerEmployeeId" AS owner, o."createdDate" AS at, concat_ws(' ', o.code, c.name) AS hay FROM sales_orders o JOIN customers c ON c.id = o."customerId" WHERE o."isDeleted" = false`,
  },
  {
    type: 'TICKET',
    typeName: 'Phiếu hỗ trợ',
    path: '/api/admin/tickets',
    scoped: true,
    url: id => `/support/tickets/detail/${id}`,
    sql: `SELECT t.id, t.subject AS title, concat_ws(' · ', t.code, c.name) AS sub, c."ownerEmployeeId" AS owner, t."createdDate" AS at, concat_ws(' ', t.subject, t.code, c.name) AS hay FROM tickets t LEFT JOIN customers c ON c.id = t."customerId" WHERE t."isDeleted" = false`,
  },
  {
    type: 'PRODUCT',
    typeName: 'Hàng hóa',
    path: '/api/admin/products',
    scoped: false,
    url: id => `/pricing/products/detail/${id}`,
    sql: `SELECT id, name AS title, code AS sub, NULL::uuid AS owner, "createdDate" AS at, concat_ws(' ', name, code) AS hay FROM products WHERE "isDeleted" = false AND "isActive" = true`,
  },
];

const DAY = 86_400_000;
const shift = (ymd: string, days: number) =>
  new Date(Date.parse(`${ymd}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);

/** Tìm kiếm, chỉ số và bộ dữ liệu cho Core, tất cả theo quyền và phạm vi của người đang hỏi. */
@Injectable()
export class CoreInsightService {
  constructor(
    private readonly users: UserRepo,
    private readonly access: CoreAccessService,
    private readonly reports: ReportService,
    private readonly invoices: InvoiceService,
  ) {}

  private get em() {
    return this.users.manager;
  }

  private async scopeIds(user: UserDto) {
    const s = await scopeOf(this.em, user);
    return s.all ? null : s.employeeIds;
  }

  async search(user: UserDto, query: string, limit = 8) {
    const words = plainText(query ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8);
    if (words.join('').length < 2) return { items: [] };
    const can = await this.access.checker(user);
    const ids = await this.scopeIds(user);
    const take = Math.min(Math.max(1, Number(limit) || 8), 50);
    const params = words.map(w => `%${w.replace(/[\\%_]/g, '\\$&')}%`);
    const lists = await Promise.all(
      SOURCES.filter(s => can(s.path)).map(async s => {
        const scoped = s.scoped && ids;
        const rows = await this.em.query(
          `SELECT id, title, sub FROM (${s.sql}) x WHERE ${words
            .map((_, i) => `${plain('x.hay')} LIKE $${i + 1}`)
            .join(' AND ')}${scoped ? ` AND x.owner = ANY($${params.length + 1}::uuid[])` : ''}
            ORDER BY x.at DESC LIMIT ${take}`,
          scoped ? [...params, ids] : params,
        );
        return rows.map((r: any) => ({
          type: s.type,
          typeName: s.typeName,
          id: r.id,
          title: r.title,
          subtitle: r.sub ?? '',
          url: s.url(r.id),
        }));
      }),
    );
    // Xen kẽ các loại để một loại nhiều kết quả không chiếm hết chỗ.
    const items: any[] = [];
    for (let i = 0; items.length < take && lists.some(l => l[i]); i++)
      for (const l of lists) if (l[i] && items.length < take) items.push(l[i]);
    return { items };
  }

  async metrics(user: UserDto, from?: string, to?: string) {
    const ok = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
    const end = ok(to) ?? vnDate();
    const start = ok(from) ?? `${end.slice(0, 7)}-01`;
    const days = Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1;
    if (days < 1) return { metrics: [] };
    const pFrom = shift(start, -days);
    const pTo = shift(start, -1);
    const can = await this.access.checker(user);
    const ids = await this.scopeIds(user);
    const out: any[] = [];
    if (can('/api/admin/reports/overview')) {
      const [a, b] = await Promise.all([
        this.reports.overview(user, start, end),
        this.reports.overview(user, pFrom, pTo),
      ]);
      // Bán tại quầy là số toàn công ty, chỉ cộng cho người xem được toàn công ty.
      const total = (r: typeof a) => r.data.revenue.value + (ids ? 0 : r.data.posRevenue.value);
      out.push(
        {
          code: 'revenue',
          name: 'Doanh thu',
          group: 'Bán hàng',
          unit: 'VND',
          value: total(a),
          previous: total(b),
          goodWhen: 'UP',
          url: '/reports/overview',
        },
        {
          code: 'orders',
          name: 'Đơn đã xác nhận',
          group: 'Bán hàng',
          unit: 'COUNT',
          value: a.data.booked.orders,
          previous: b.data.booked.orders,
          goodWhen: 'UP',
          url: '/sales/orders',
        },
      );
    }
    if (can('/api/admin/invoices/aging')) {
      const g: any = await this.invoices.aging(user);
      const t = g.totals ?? g.data?.totals;
      const overdue = t?.overdue ?? 0;
      if (t)
        out.push(
          {
            code: 'receivable',
            name: 'Công nợ phải thu',
            group: 'Công nợ',
            unit: 'VND',
            value: t.total,
            previous: null,
            goodWhen: 'DOWN',
            url: '/finance/aging',
          },
          {
            code: 'receivable_overdue',
            name: 'Công nợ quá hạn',
            group: 'Công nợ',
            unit: 'VND',
            value: overdue,
            previous: null,
            goodWhen: 'DOWN',
            url: '/finance/aging',
          },
        );
    }
    if (can('/api/admin/leads')) {
      const count = async (x: string, y: string) =>
        (
          await this.em.query(
            `SELECT COUNT(*)::int AS n FROM leads WHERE "isDeleted" = false
              AND ("createdDate" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2${ids ? ' AND "ownerEmployeeId" = ANY($3::uuid[])' : ''}`,
            ids ? [x, y, ids] : [x, y],
          )
        )[0].n;
      out.push({
        code: 'new_leads',
        name: 'Khách tiềm năng mới',
        group: 'Bán hàng',
        unit: 'COUNT',
        value: await count(start, end),
        previous: await count(pFrom, pTo),
        goodWhen: 'UP',
        url: '/sales/leads',
      });
    }
    return { metrics: out };
  }

  async datasets(user: UserDto) {
    const can = await this.access.checker(user);
    return {
      datasets: DATASETS.filter(d => can(d.path)).map(d => ({
        code: d.code,
        name: d.name,
        description: d.description,
        fields: d.fields.map(({ sql: _sql, ...f }) => f),
      })),
    };
  }

  async query(user: UserDto, code: string, body: DatasetQuery) {
    const can = await this.access.checker(user);
    const d = DATASETS.find(x => x.code === code && can(x.path));
    if (!d) throw new NotFoundException('Không có bộ dữ liệu này');
    const built = buildDatasetQuery(d, body, d.owner ? await this.scopeIds(user) : null);
    const [rows, [{ n }]] = await this.em.connection.transaction(async em => {
      // Core chỉ chờ 10 giây; câu nặng hơn thì dừng để không giữ CSDL.
      await em.query(`SET LOCAL statement_timeout = 9000`);
      return [
        await em.query(built.sql, built.params),
        await em.query(built.countSql, built.params),
      ];
    });
    const numeric = built.columns.filter(c => c.type === 'number' || c.type === 'money');
    for (const r of rows)
      for (const c of numeric) r[c.code] = r[c.code] === null ? null : Number(r[c.code]);
    return { columns: built.columns, rows, total: n };
  }
}
