import { createHash } from 'crypto';

/** Đọc sao kê và ghép tiền vào với hóa đơn, viết thuần để kiểm thử. */
export interface StatementRow {
  transactedAt: string;
  direction: 'in' | 'out';
  amount: number;
  content: string;
  referenceCode?: string;
  externalId: string;
}

const plain = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const HEAD: Record<string, RegExp> = {
  date: /^(ngay( gio)?( giao dich| gd| hach toan| hieu luc| phat sinh)?|(transaction|posting|effective|value|tnx)? ?date( time)?)\b/,
  credit: /(ghi co|so tien co|phat sinh co|tien vao|thu vao|^co\b|credit)/,
  debit: /(ghi no|so tien no|phat sinh no|tien ra|chi ra|^no\b|debit)/,
  amount: /^(so tien|amount|gia tri)/,
  content: /(noi dung|dien giai|mo ta|description|detail|remark|narrative)/,
  ref: /(tham chieu|so ct|so chung tu|ma giao dich|ma gd|so but toan|reference|ref no|transaction (id|no)|doc no|seq)/,
};

/** Số kiểu Việt Nam hoặc Anh: "1.250.000", "1,250,000.00", "-500000", "(200.000)". */
export function parseAmount(v: unknown): number {
  if (typeof v === 'number') return v;
  let s = String(v ?? '').replace(/[^\d.,()+-]/g, '');
  if (!/\d/.test(s)) return 0;
  const neg = /^\(.*\)$/.test(s) || s.includes('-');
  s = s.replace(/[()+-]/g, '');
  // Dấu cuối cùng theo sau bởi đúng 1-2 chữ số là phần lẻ, còn lại là ngăn cách nghìn.
  const m = s.match(/^(.*)[.,](\d{1,2})$/);
  const n = m
    ? Number(`${m[1].replace(/[.,]/g, '') || 0}.${m[2]}`)
    : Number(s.replace(/[.,]/g, ''));
  return neg ? -n : n;
}

/** Ngày giờ Việt Nam → ISO có múi giờ. Nhận Date của Excel, dd/mm/yyyy, yyyy-mm-dd, kèm giờ hoặc không. */
export function parseWhen(v: unknown): string | null {
  if (v instanceof Date)
    return Number.isNaN(v.getTime()) ? null : `${v.toISOString().slice(0, 19)}+07:00`;
  const s = String(v ?? '').trim();
  const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
  const time = t ? `${t[1].padStart(2, '0')}:${t[2]}:${t[3] ?? '00'}` : '00:00:00';
  let y: string, m: string, d: string;
  const a = s.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  const b = s.match(/(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (a) [, y, m, d] = a;
  else if (b) [, d, m, y] = b;
  else return null;
  const iso = `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}T${time}+07:00`;
  return Number.isNaN(new Date(iso).getTime()) ? null : iso;
}

/**
 * Tìm dòng tiêu đề rồi đọc từng dòng. Bỏ dòng không có ngày hoặc không có tiền (số dư, cộng cuối kỳ).
 * Không có mã tham chiếu thì khóa chống trùng là ngày + tiền + nội dung + thứ tự trong nhóm giống hệt nhau.
 */
export function parseStatement(grid: unknown[][]): StatementRow[] {
  let cols: Record<string, number> = {};
  let start = -1;
  for (let r = 0; r < Math.min(grid.length, 60); r++) {
    const c: Record<string, number> = {};
    grid[r].forEach((cell, i) => {
      const h = plain(cell);
      // "Tài khoản ghi có" là số tài khoản, không phải số tiền; "No." là số thứ tự, không phải "Nợ".
      if (!h || h.length > 60 || /tai khoan|account/.test(h)) return;
      if (h === 'no' && !/[^\x00-\x7f]/.test(String(cell))) return;
      for (const [k, re] of Object.entries(HEAD))
        if (c[k] === undefined && re.test(h)) {
          c[k] = i;
          break;
        }
    });
    if (
      c.date !== undefined &&
      c.content !== undefined &&
      (c.credit !== undefined || c.amount !== undefined)
    ) {
      cols = c;
      start = r + 1;
      break;
    }
  }
  if (start < 0)
    throw new Error('không thấy dòng tiêu đề có Ngày, Nội dung và Số tiền (hoặc Ghi có)');
  const seen = new Map<string, number>();
  const out: StatementRow[] = [];
  for (const row of grid.slice(start)) {
    const when = parseWhen(row[cols.date]);
    if (!when) continue;
    const credit = cols.credit === undefined ? 0 : Math.abs(parseAmount(row[cols.credit]));
    const debit = cols.debit === undefined ? 0 : Math.abs(parseAmount(row[cols.debit]));
    const signed =
      cols.credit === undefined ? parseAmount(row[cols.amount]) : credit ? credit : -debit;
    if (!signed) continue;
    const content = String(row[cols.content] ?? '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 1000);
    const ref = cols.ref === undefined ? '' : String(row[cols.ref] ?? '').trim();
    const base = `${ref}|${when}|${signed}|${plain(content)}`;
    const nth = (seen.get(base) ?? 0) + 1;
    seen.set(base, nth);
    out.push({
      transactedAt: when,
      direction: signed > 0 ? 'in' : 'out',
      amount: Math.abs(signed),
      content,
      referenceCode: ref.slice(0, 100) || undefined,
      externalId: createHash('sha256').update(`${base}|${nth}`).digest('hex').slice(0, 40),
    });
  }
  return out;
}

// ---------- Gợi ý ----------

export interface OpenItem {
  kind: 'invoice' | 'order';
  id: string;
  code: string;
  /** Số hóa đơn điện tử. */
  invoiceNo?: string | null;
  orderCode?: string | null;
  customerId: string;
  customerCode: string;
  customerName: string;
  taxCode?: string | null;
  phone?: string | null;
  /** Còn phải thu; với đơn chưa lập hóa đơn là giá trị đơn. */
  outstanding: number;
}
export interface Suggestion {
  customerId: string;
  customerName: string;
  invoiceId?: string;
  salesOrderId?: string;
  label: string;
  outstanding: number;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

const squash = (s: string) => plain(s).replace(/ /g, '').toUpperCase();
const RANK = { high: 0, medium: 1, low: 2 };

/**
 * Ngân hàng hay bỏ dấu gạch và dấu cách nên so chuỗi đã bỏ ký tự đặc biệt.
 * Cao: nội dung có mã chứng từ và số tiền không vượt số còn nợ. Vừa: có mã nhưng tiền vượt, hoặc nhận ra khách và tiền khớp.
 * Thấp: chỉ khớp số tiền với đúng một chứng từ, hoặc chỉ nhận ra khách.
 */
export function suggestMatches(
  tx: { amount: number; content: string },
  items: OpenItem[],
): Suggestion[] {
  const text = squash(tx.content);
  const words = plain(tx.content).toUpperCase().split(' ');
  // Mã có số ở cuối: "…-0001" không được khớp với "…-00012".
  const has = (code?: string | null) => {
    const c = squash(code ?? '');
    if (c.length < 6) return false;
    for (let at = text.indexOf(c); at >= 0; at = text.indexOf(c, at + 1))
      if (!/\d/.test(text[at + c.length] ?? '')) return true;
    return false;
  };
  const same = (a: number) => Math.abs(a - tx.amount) < 1;
  const byAmount = items.filter(i => same(i.outstanding));
  const out: Suggestion[] = [];
  for (const i of items) {
    const doc =
      has(i.code) ||
      has(i.orderCode) ||
      (!!i.invoiceNo && String(i.invoiceNo).length >= 4 && words.includes(String(i.invoiceNo)));
    const phone = (i.phone ?? '').replace(/\D/g, '').slice(-9);
    const who =
      has(i.customerCode) ||
      (!!i.taxCode && words.includes(squash(i.taxCode))) ||
      (phone.length === 9 && text.includes(phone)) ||
      (squash(i.customerName).length >= 10 && text.includes(squash(i.customerName)));
    const fits = tx.amount <= i.outstanding + 1;
    let confidence: Suggestion['confidence'];
    let reason: string;
    if (doc && fits) [confidence, reason] = ['high', 'Nội dung có mã chứng từ'];
    else if (doc)
      [confidence, reason] = ['medium', 'Có mã chứng từ nhưng tiền nhiều hơn số còn nợ'];
    else if (who && same(i.outstanding))
      [confidence, reason] = ['medium', 'Nhận ra khách, số tiền khớp'];
    else if (who) [confidence, reason] = ['low', 'Nhận ra khách, số tiền không khớp'];
    else if (byAmount.length === 1 && byAmount[0] === i)
      [confidence, reason] = ['low', 'Chỉ khớp số tiền'];
    else continue;
    out.push({
      customerId: i.customerId,
      customerName: i.customerName,
      ...(i.kind === 'invoice' ? { invoiceId: i.id } : { salesOrderId: i.id }),
      label: i.code,
      outstanding: i.outstanding,
      confidence,
      reason,
    });
  }
  return out.sort((a, b) => RANK[a.confidence] - RANK[b.confidence]).slice(0, 5);
}

/** Đọc CSV có dấu nháy, tự nhận dấu phẩy, chấm phẩy hoặc tab. */
export function parseCsv(text: string): string[][] {
  const t = text.replace(/^\uFEFF/, '');
  const head = t.slice(0, 4000);
  const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      rows.push([...row, cell.replace(/\r$/, '')]);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) rows.push([...row, cell]);
  return rows;
}
