import { BadRequestException } from '@nestjs/common';

/** Bộ dữ liệu cho báo cáo và trợ lý của Core (mục 8 giao ước). Tên trường chỉ lấy từ danh sách ở đây, giá trị luôn là tham số. */
export type FieldType = 'text' | 'number' | 'money' | 'date' | 'datetime' | 'bool' | 'enum';
export interface DatasetField {
  code: string;
  name: string;
  type: FieldType;
  sql: string;
  options?: { value: string; label: string }[];
  groupable?: boolean;
  aggregatable?: boolean;
}
export interface Dataset {
  code: string;
  name: string;
  description: string;
  /** Đường dẫn API người dùng phải được vào mới thấy bộ này. */
  path: string;
  from: string;
  where: string;
  /** Cột người phụ trách để áp phạm vi dữ liệu; trống là dữ liệu chung. */
  owner?: string;
  fields: DatasetField[];
}
export interface DatasetQuery {
  select?: string[];
  groupBy?: { field: string; interval?: string | null }[];
  aggregates?: { field?: string | null; fn: string; as?: string }[];
  filters?: { field: string; op: string; value?: unknown }[];
  sort?: { field: string; dir?: string }[];
  limit?: number;
  offset?: number;
}
export interface OutColumn {
  code: string;
  name: string;
  type: FieldType;
}

const TZ = 'Asia/Ho_Chi_Minh';
const CAST: Record<FieldType, string> = {
  text: 'text',
  enum: 'text',
  number: 'numeric',
  money: 'numeric',
  date: 'date',
  datetime: 'timestamptz',
  bool: 'boolean',
};
const INTERVALS = ['DAY', 'WEEK', 'MONTH', 'QUARTER', 'YEAR'];
const COMPARE: Record<string, string> = {
  EQ: '=',
  NE: '<>',
  GT: '>',
  GTE: '>=',
  LT: '<',
  LTE: '<=',
};
const FNS = ['COUNT', 'SUM', 'AVG', 'MIN', 'MAX', 'COUNT_DISTINCT'];
const FN_NAME: Record<string, string> = {
  COUNT: 'Số dòng',
  SUM: 'Tổng',
  AVG: 'Trung bình',
  MIN: 'Nhỏ nhất',
  MAX: 'Lớn nhất',
  COUNT_DISTINCT: 'Số giá trị khác nhau',
};

const bad = (m: string): never => {
  throw new BadRequestException(m);
};
const q = (c: string) => `"${c}"`;

function coerce(f: DatasetField, v: unknown): unknown {
  if (v === null || v === undefined || typeof v === 'object')
    return bad(`Giá trị lọc của ${f.name} không hợp lệ`);
  switch (CAST[f.type]) {
    case 'numeric':
      return v !== '' && Number.isFinite(Number(v)) ? Number(v) : bad(`${f.name} phải là số`);
    case 'date':
      return /^\d{4}-\d{2}-\d{2}/.test(String(v)) && !Number.isNaN(Date.parse(String(v)))
        ? String(v).slice(0, 10)
        : bad(`${f.name} phải là ngày yyyy-MM-dd`);
    case 'timestamptz':
      if (Number.isNaN(Date.parse(String(v)))) return bad(`${f.name} phải là thời điểm`);
      // Chỉ có ngày thì hiểu là đầu ngày giờ Việt Nam.
      return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? `${v}T00:00:00+07:00` : String(v);
    case 'boolean':
      return v === true || v === 'true'
        ? true
        : v === false || v === 'false'
          ? false
          : bad(`${f.name} phải là đúng hoặc sai`);
    default:
      return String(v);
  }
}

/**
 * Dựng câu truy vấn. `base` chỉ chứa cột trong danh sách nên phần ngoài không chạm được cột khác.
 * `scopeIds = null` là xem được tất cả.
 */
export function buildDatasetQuery(d: Dataset, body: DatasetQuery, scopeIds: string[] | null) {
  for (const k of ['select', 'groupBy', 'aggregates', 'filters', 'sort'] as const)
    if (body[k] !== undefined && body[k] !== null && !Array.isArray(body[k]))
      bad(`${k} phải là danh sách`);
  const params: unknown[] = [];
  const bind = (v: unknown) => `$${params.push(v)}`;
  const field = (code: unknown) =>
    d.fields.find(f => f.code === code) ?? bad(`Bộ dữ liệu không có trường ${String(code)}`);

  let where = d.where;
  if (scopeIds && d.owner) where += ` AND ${d.owner} = ANY(${bind(scopeIds)}::uuid[])`;
  const base = `SELECT ${d.fields.map(f => `${f.sql} AS ${q(f.code)}`).join(', ')} FROM ${d.from} WHERE ${where}`;

  const conds: string[] = [];
  for (const x of body.filters ?? []) {
    const f = field(x.field);
    const col = q(f.code);
    const cast = CAST[f.type];
    if (x.op === 'IS_NULL') conds.push(`${col} IS NULL`);
    else if (x.op === 'NOT_NULL') conds.push(`${col} IS NOT NULL`);
    else if (COMPARE[x.op])
      conds.push(`${col} ${COMPARE[x.op]} ${bind(coerce(f, x.value))}::${cast}`);
    else if (x.op === 'IN') {
      if (!Array.isArray(x.value) || !x.value.length || x.value.length > 1000)
        bad(`Danh sách lọc của ${f.name} không hợp lệ`);
      conds.push(`${col} = ANY(${bind((x.value as unknown[]).map(v => coerce(f, v)))}::${cast}[])`);
    } else if (x.op === 'BETWEEN') {
      const v = x.value as unknown[];
      if (!Array.isArray(v) || v.length !== 2) bad(`${f.name}: BETWEEN cần đúng hai giá trị`);
      const from = `${bind(coerce(f, v[0]))}::${cast}`;
      // Thời điểm mà chỉ cho ngày thì lấy hết ngày cuối.
      if (f.type === 'datetime' && /^\d{4}-\d{2}-\d{2}$/.test(String(v[1])))
        conds.push(
          `${col} >= ${from} AND ${col} < ${bind(coerce(f, v[1]))}::timestamptz + interval '1 day'`,
        );
      else conds.push(`${col} BETWEEN ${from} AND ${bind(coerce(f, v[1]))}::${cast}`);
    } else if (x.op === 'CONTAINS') {
      if (cast !== 'text') bad(`${f.name} không tìm theo chữ được`);
      conds.push(
        `${col} ILIKE ${bind(`%${String(coerce(f, x.value)).replace(/[\\%_]/g, '\\$&')}%`)}`,
      );
    } else bad(`Không có phép lọc ${x.op}`);
  }

  const columns: OutColumn[] = [];
  const outputs: string[] = [];
  const groups: string[] = [];
  const add = (c: OutColumn, sql: string) => {
    if (columns.some(x => x.code === c.code)) bad(`Cột ${c.code} bị lặp`);
    columns.push(c);
    outputs.push(`${sql} AS ${q(c.code)}`);
  };
  if (body.aggregates?.length) {
    for (const g of body.groupBy ?? []) {
      const f = field(g.field);
      if (!f.groupable) bad(`Không nhóm theo ${f.name} được`);
      let sql = q(f.code);
      let type = f.type;
      const isDate = f.type === 'date' || f.type === 'datetime';
      if (g.interval) {
        if (!isDate || !INTERVALS.includes(g.interval)) bad(`Không chia kỳ ${g.interval} được`);
        const local = f.type === 'datetime' ? `(${sql} AT TIME ZONE '${TZ}')` : `${sql}::timestamp`;
        sql = `date_trunc('${g.interval.toLowerCase()}', ${local})::date`;
        type = 'date';
      }
      groups.push(sql);
      add({ code: f.code, name: f.name, type }, type === 'date' ? `(${sql})::text` : sql);
    }
    for (const a of body.aggregates) {
      if (!FNS.includes(a.fn)) bad(`Không có phép tính ${a.fn}`);
      const f = a.field ? field(a.field) : null;
      if (!f && a.fn !== 'COUNT') bad(`Phép ${a.fn} cần tên trường`);
      if (f && (a.fn === 'SUM' || a.fn === 'AVG') && !f.aggregatable)
        bad(`Không cộng ${f.name} được`);
      if (f && (a.fn === 'MIN' || a.fn === 'MAX') && f.type === 'bool')
        bad(`Không so sánh ${f.name} được`);
      const as = a.as ?? `${a.fn.toLowerCase()}${f ? `_${f.code}` : ''}`;
      if (!/^[A-Za-z_]\w{0,59}$/.test(as)) bad('Tên cột kết quả không hợp lệ');
      const sql =
        a.fn === 'COUNT'
          ? `COUNT(${f ? q(f.code) : '*'})`
          : a.fn === 'COUNT_DISTINCT'
            ? `COUNT(DISTINCT ${q(f!.code)})`
            : `${a.fn}(${q(f!.code)})`;
      const type = a.fn.startsWith('COUNT') ? 'number' : f!.type;
      add(
        { code: as, name: f ? `${FN_NAME[a.fn]} ${f.name.toLowerCase()}` : FN_NAME.COUNT, type },
        type === 'date' ? `(${sql})::text` : sql,
      );
    }
  } else {
    const list = body.select?.length ? body.select : d.fields.map(f => f.code);
    for (const s of list) {
      const f = field(s);
      add(
        { code: f.code, name: f.name, type: f.type },
        f.type === 'date' ? `${q(f.code)}::text` : q(f.code),
      );
    }
  }

  const inner =
    `WITH base AS (${base}) SELECT ${outputs.join(', ')} FROM base` +
    (conds.length ? ` WHERE ${conds.join(' AND ')}` : '') +
    (groups.length ? ` GROUP BY ${groups.join(', ')}` : '');
  const order = (body.sort ?? []).map(s => {
    const i = columns.findIndex(c => c.code === s.field);
    if (i < 0) bad(`Chỉ sắp xếp theo cột có trong kết quả, không có ${s.field}`);
    return `${i + 1} ${String(s.dir).toUpperCase() === 'DESC' ? 'DESC NULLS LAST' : 'ASC'}`;
  });
  // Không yêu cầu sắp xếp thì vẫn cố định thứ tự để chia trang không trùng.
  if (!order.length) order.push('1 ASC');
  const int = (v: unknown, def: number, max: number) =>
    v === undefined || v === null
      ? def
      : Number.isInteger(v) && (v as number) >= 0
        ? Math.min(v as number, max)
        : bad('limit và offset phải là số nguyên không âm');
  const limit = int(body.limit, 100, 5000);
  const offset = int(body.offset, 0, 1_000_000);
  return {
    columns,
    params,
    sql: `${inner} ORDER BY ${order.join(', ')} LIMIT ${limit} OFFSET ${offset}`,
    countSql: `SELECT COUNT(*)::int AS n FROM (${inner}) x`,
  };
}

const opt = (o: Record<string, string>) =>
  Object.entries(o).map(([value, label]) => ({ value, label }));
const text = (code: string, name: string, sql: string): DatasetField => ({
  code,
  name,
  type: 'text',
  sql,
  groupable: true,
});
const en = (code: string, name: string, sql: string, o: Record<string, string>): DatasetField => ({
  code,
  name,
  type: 'enum',
  sql,
  options: opt(o),
  groupable: true,
});
const money = (code: string, name: string, sql: string): DatasetField => ({
  code,
  name,
  type: 'money',
  sql,
  aggregatable: true,
});
const num = (code: string, name: string, sql: string): DatasetField => ({
  code,
  name,
  type: 'number',
  sql,
  aggregatable: true,
});
const day = (code: string, name: string, sql: string): DatasetField => ({
  code,
  name,
  type: 'date',
  sql,
  groupable: true,
});
const at = (code: string, name: string, sql: string): DatasetField => ({
  code,
  name,
  type: 'datetime',
  sql,
  groupable: true,
});

const ORDER = {
  confirmed: 'Đã xác nhận',
  in_progress: 'Đang giao',
  completed: 'Hoàn thành',
  on_hold: 'Tạm giữ',
  closed: 'Đã đóng',
  cancelled: 'Đã hủy',
};
const OWNER = 'LEFT JOIN employees e ON e.id =';
const CUSTOMER = 'JOIN customers c ON c.id =';

export const DATASETS: Dataset[] = [
  {
    code: 'orders',
    name: 'Đơn hàng',
    description: 'Mỗi dòng là một đơn hàng, không gồm đơn nháp',
    path: '/api/admin/sales-orders',
    from: `sales_orders o ${CUSTOMER} o."customerId" ${OWNER} o."ownerEmployeeId"`,
    where: `o."isDeleted" = false AND o.status <> 'draft'`,
    owner: 'o."ownerEmployeeId"',
    fields: [
      text('code', 'Mã đơn', 'o.code'),
      day('orderDate', 'Ngày đặt', 'o."orderDate"'),
      text('customerCode', 'Mã khách', 'c.code'),
      text('customerName', 'Khách hàng', 'c.name'),
      text('ownerName', 'Nhân viên phụ trách', 'e."fullName"'),
      en('status', 'Trạng thái', 'o.status', ORDER),
      money('netAmount', 'Tiền hàng trước thuế', 'o."netAmount"'),
      money('total', 'Tổng tiền', 'o."grandTotal"'),
    ],
  },
  {
    code: 'order_lines',
    name: 'Hàng trong đơn',
    description: 'Mỗi dòng là một mặt hàng trong đơn, không gồm đơn nháp và đơn hủy',
    path: '/api/admin/sales-orders',
    from: `sales_order_lines l JOIN sales_orders o ON o.id = l."salesOrderId" JOIN products p ON p.id = l."productId" ${CUSTOMER} o."customerId" ${OWNER} o."ownerEmployeeId"`,
    where: `l."isDeleted" = false AND o."isDeleted" = false AND o.status NOT IN ('draft','cancelled')`,
    owner: 'o."ownerEmployeeId"',
    fields: [
      text('orderCode', 'Mã đơn', 'o.code'),
      day('orderDate', 'Ngày đặt', 'o."orderDate"'),
      text('productCode', 'Mã hàng', 'p.code'),
      text('productName', 'Tên hàng', 'p.name'),
      text('customerName', 'Khách hàng', 'c.name'),
      text('ownerName', 'Nhân viên phụ trách', 'e."fullName"'),
      num('qty', 'Số lượng đặt', 'l.qty'),
      num('deliveredQty', 'Số lượng đã giao', 'l."deliveredQty"'),
      money('netAmount', 'Tiền hàng trước thuế', 'l."netAmount"'),
    ],
  },
  {
    code: 'invoices',
    name: 'Hóa đơn và công nợ',
    description:
      'Mỗi dòng là một hóa đơn bán đã có số, không gồm hóa đơn đã hủy hoặc đã bị thay thế. Còn phải thu = tổng tiền trừ đã thu và đã giảm',
    path: '/api/admin/invoices',
    from: `invoices i ${CUSTOMER} i."customerId" ${OWNER} c."ownerEmployeeId"`,
    where: `i."isDeleted" = false AND i.kind = 'invoice' AND i.status IN ('issued','partially_paid','paid')`,
    owner: 'c."ownerEmployeeId"',
    fields: [
      text('code', 'Mã', 'i.code'),
      text('invoiceNo', 'Số hóa đơn', 'i."invoiceNo"'),
      day('invoiceDate', 'Ngày hóa đơn', 'i."invoiceDate"'),
      day('dueDate', 'Hạn thanh toán', 'i."dueDate"'),
      text('customerName', 'Khách hàng', 'c.name'),
      text('ownerName', 'Nhân viên phụ trách', 'e."fullName"'),
      en('status', 'Trạng thái', 'i.status', {
        issued: 'Chưa thu',
        partially_paid: 'Thu một phần',
        paid: 'Đã thu đủ',
      }),
      money('subtotal', 'Tiền hàng trước thuế', 'i.subtotal'),
      money('total', 'Tổng tiền', 'i.total'),
      money('paid', 'Đã thu', 'i."paidAmount"'),
      money(
        'outstanding',
        'Còn phải thu',
        'GREATEST(i.total - i."paidAmount" - i."creditedAmount", 0)',
      ),
      {
        code: 'overdue',
        name: 'Quá hạn',
        type: 'bool',
        groupable: true,
        sql: `(i.status <> 'paid' AND i."dueDate" < (now() AT TIME ZONE '${TZ}')::date)`,
      },
    ],
  },
  {
    code: 'payments',
    name: 'Phiếu thu',
    description: 'Mỗi dòng là một phiếu thu đã ghi, không gồm phiếu hủy. Phiếu hoàn tiền là số âm',
    path: '/api/admin/payments',
    from: `payments p ${CUSTOMER} p."customerId"`,
    where: `p."isDeleted" = false AND p.status = 'posted'`,
    owner: 'c."ownerEmployeeId"',
    fields: [
      text('code', 'Mã phiếu', 'p.code'),
      day('receivedDate', 'Ngày thu', 'p."receivedDate"'),
      text('customerName', 'Khách hàng', 'c.name'),
      text('method', 'Hình thức', 'p.method'),
      money('amount', 'Số tiền', 'p.amount'),
    ],
  },
  {
    code: 'leads',
    name: 'Khách tiềm năng',
    description: 'Mỗi dòng là một khách tiềm năng',
    path: '/api/admin/leads',
    from: `leads l LEFT JOIN lead_sources s ON s.id = l."leadSourceId" ${OWNER} l."ownerEmployeeId"`,
    where: `l."isDeleted" = false`,
    owner: 'l."ownerEmployeeId"',
    fields: [
      text('code', 'Mã', 'l.code'),
      at('createdAt', 'Ngày tạo', 'l."createdDate"'),
      text('companyName', 'Công ty', 'l."companyName"'),
      text('sourceName', 'Nguồn', 's.name'),
      text('ownerName', 'Nhân viên phụ trách', 'e."fullName"'),
      en('status', 'Trạng thái', 'l.status', {
        new: 'Mới',
        contacted: 'Đã liên hệ',
        qualified: 'Đủ điều kiện',
        nurturing: 'Nuôi dưỡng',
        disqualified: 'Đã loại',
        converted: 'Đã chuyển đổi',
      }),
      num('score', 'Điểm', 'l.score'),
      money('expectedAmount', 'Giá trị dự kiến', 'l."expectedAmount"'),
    ],
  },
  {
    code: 'opportunities',
    name: 'Cơ hội',
    description: 'Mỗi dòng là một cơ hội bán hàng',
    path: '/api/admin/opportunities',
    from: `opportunities p ${CUSTOMER} p."customerId" LEFT JOIN sales_stages s ON s.id = p."salesStageId" ${OWNER} p."ownerEmployeeId"`,
    where: `p."isDeleted" = false`,
    owner: 'p."ownerEmployeeId"',
    fields: [
      text('code', 'Mã', 'p.code'),
      text('name', 'Tên cơ hội', 'p.name'),
      text('customerName', 'Khách hàng', 'c.name'),
      text('stageName', 'Giai đoạn', 's.name'),
      text('ownerName', 'Nhân viên phụ trách', 'e."fullName"'),
      en('status', 'Trạng thái', 'p.status', { open: 'Đang mở', won: 'Thắng', lost: 'Thua' }),
      at('createdAt', 'Ngày tạo', 'p."createdDate"'),
      day('expectedCloseDate', 'Dự kiến chốt', 'p."expectedCloseDate"'),
      money('amount', 'Giá trị', 'p.amount'),
      num('probability', 'Xác suất (%)', 'p.probability'),
    ],
  },
  {
    code: 'customers',
    name: 'Khách hàng',
    description: 'Mỗi dòng là một khách hàng, không gồm hồ sơ đã gộp',
    path: '/api/admin/customers',
    from: `customers c LEFT JOIN customer_groups g ON g.id = c."customerGroupId" LEFT JOIN territories t ON t.id = c."territoryId" ${OWNER} c."ownerEmployeeId"`,
    where: `c."isDeleted" = false AND c."mergedIntoId" IS NULL`,
    owner: 'c."ownerEmployeeId"',
    fields: [
      text('code', 'Mã', 'c.code'),
      text('name', 'Tên khách', 'c.name'),
      en('customerType', 'Loại khách', 'c."customerType"', {
        company: 'Doanh nghiệp',
        individual: 'Cá nhân',
      }),
      text('groupName', 'Nhóm khách', 'g.name'),
      text('territoryName', 'Khu vực', 't.name'),
      text('industry', 'Ngành', 'c.industry'),
      text('ownerName', 'Nhân viên phụ trách', 'e."fullName"'),
      at('createdAt', 'Ngày tạo', 'c."createdDate"'),
    ],
  },
  {
    code: 'tickets',
    name: 'Phiếu hỗ trợ',
    description: 'Mỗi dòng là một yêu cầu hỗ trợ của khách',
    path: '/api/admin/tickets',
    from: `tickets t LEFT JOIN customers c ON c.id = t."customerId" ${OWNER} t."assigneeEmployeeId"`,
    where: `t."isDeleted" = false`,
    owner: 'c."ownerEmployeeId"',
    fields: [
      text('code', 'Mã phiếu', 't.code'),
      text('subject', 'Nội dung', 't.subject'),
      text('customerName', 'Khách hàng', 'c.name'),
      text('assigneeName', 'Người xử lý', 'e."fullName"'),
      en('status', 'Trạng thái', 't.status', {
        new: 'Mới',
        in_progress: 'Đang xử lý',
        waiting_customer: 'Chờ khách',
        resolved: 'Đã giải quyết',
        closed: 'Đã đóng',
      }),
      en('priority', 'Mức ưu tiên', 't.priority', {
        urgent: 'Khẩn',
        high: 'Cao',
        normal: 'Thường',
        low: 'Thấp',
      }),
      at('createdAt', 'Ngày tạo', 't."createdDate"'),
      num('csatScore', 'Điểm hài lòng', 't."csatScore"'),
    ],
  },
  {
    code: 'pos_sales',
    name: 'Bán tại quầy',
    description: 'Mỗi dòng là một hóa đơn quầy đã xong; hóa đơn trả hàng là số âm',
    path: '/api/admin/pos-sales',
    from: `pos_sales s JOIN pos_profiles p ON p.id = s."posProfileId"`,
    where: `s."isDeleted" = false AND s.status = 'completed'`,
    fields: [
      text('code', 'Mã hóa đơn', 's.code'),
      at('soldAt', 'Thời điểm bán', 's."soldAt"'),
      text('posName', 'Quầy', 'p.name'),
      money('netAmount', 'Tiền hàng trước thuế', 's.subtotal - s."discountAmount"'),
      money('total', 'Tổng tiền', 's."grandTotal"'),
    ],
  },
];
