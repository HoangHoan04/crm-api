/** CRM-09: quy tắc hóa đơn, công nợ, thu tiền, trả hàng (NV-06, NV-07), viết thuần để kiểm thử. */
export const r2 = (n: number) => Math.round(n * 100) / 100;
const r4 = (n: number) => Math.round(n * 10000) / 10000;

export interface OrderLineLike {
  id: string;
  productId: string;
  description: string;
  qty: number;
  netAmount: number;
  taxRate: number;
  deliveredQty: number;
  billedQty: number;
}

/** Giá thực một đơn vị = thành tiền sau mọi chiết khấu ÷ SL (QT-37). */
export const netUnitPrice = (l: { netAmount: number; qty: number }) =>
  r4(Number(l.netAmount) / Number(l.qty));

/** Dòng hóa đơn cho phần đã giao mà chưa lập hóa đơn. Sự kiện lập hóa đơn là "đã giao" (Điều 9 NĐ 254/2026). */
export function billableLines(lines: OrderLineLike[]) {
  return lines
    .map(l => {
      const q = r4(Number(l.deliveredQty) - Number(l.billedQty));
      if (q <= 0) return null;
      const unitPrice = netUnitPrice(l);
      // Lập hết phần còn lại thì lấy đúng số còn lại để không lệch xu.
      const full = r4(Number(l.billedQty) + q) >= Number(l.qty);
      const billedNet = r2((Number(l.netAmount) * Number(l.billedQty)) / Number(l.qty));
      const netAmount = full ? r2(Number(l.netAmount) - billedNet) : r2(unitPrice * q);
      const taxAmount = r2((netAmount * Number(l.taxRate)) / 100);
      return {
        salesOrderLineId: l.id,
        productId: l.productId,
        description: l.description,
        qty: q,
        unitPrice,
        netAmount,
        taxRate: Number(l.taxRate),
        taxAmount,
        total: r2(netAmount + taxAmount),
      };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
}

export const sumLines = (ls: { netAmount: number; taxAmount: number; total: number }[]) => ({
  subtotal: r2(ls.reduce((s, l) => s + Number(l.netAmount), 0)),
  taxAmount: r2(ls.reduce((s, l) => s + Number(l.taxAmount), 0)),
  total: r2(ls.reduce((s, l) => s + Number(l.total), 0)),
});

const addDays = (ymd: string, d: number) =>
  new Date(new Date(`${ymd}T00:00:00Z`).getTime() + d * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (a: string, b: string) =>
  Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000,
  );

/** Hạn thanh toán theo điều khoản: tính từ ngày đơn, ngày hóa đơn hoặc ngày giao. */
export function dueDateOf(
  basis: string,
  creditDays: number,
  d: { orderDate: string; invoiceDate: string; deliveryDate: string },
) {
  const start =
    basis === 'order_date'
      ? d.orderDate
      : basis === 'delivery_date'
        ? d.deliveryDate
        : d.invoiceDate;
  return addDays(start, creditDays || 0);
}

export const outstandingOf = (i: {
  total: number;
  paidAmount: number;
  creditedAmount: number;
  kind?: string;
  status?: string;
}) =>
  i.kind === 'credit_note' || i.status === 'cancelled'
    ? 0
    : r2(Number(i.total) - Number(i.paidAmount) - Number(i.creditedAmount));

/** Nhóm tuổi nợ và việc cần làm (bảng NV-07). */
export type AgingBucket = 'not_due' | 'due_soon' | 'd1_30' | 'd31_60' | 'over_60';
export function agingBucket(dueDate: string | null | undefined, today: string): AgingBucket {
  if (!dueDate) return 'not_due';
  const late = daysBetween(dueDate, today);
  if (late <= 0) return late >= -5 ? 'due_soon' : 'not_due';
  if (late <= 30) return 'd1_30';
  if (late <= 60) return 'd31_60';
  return 'over_60';
}
export const AGING_ACTION: Record<AgingBucket, string> = {
  not_due: 'Chưa đến hạn',
  due_soon: 'Nhắc tự động trước hạn',
  d1_30: 'Người phụ trách gọi, ghi ngày hẹn trả',
  d31_60: 'Trưởng nhóm làm việc, tạm giữ đơn mới',
  over_60: 'Chuyển kế toán trưởng, pháp lý',
};

/** Gắn tiền vào hóa đơn: theo danh sách chỉ định, phần còn lại vào hóa đơn đến hạn sớm nhất nếu chọn tự động; dư thì để trả trước (QT-39). */
export function allocate(
  amount: number,
  invoices: { id: string; outstanding: number; dueDate?: string | null }[],
  explicit?: { invoiceId: string; amount: number }[],
  auto = true,
) {
  let left = r2(amount);
  const out: { invoiceId: string; amount: number }[] = [];
  const room = new Map(invoices.map(i => [i.id, r2(i.outstanding)]));
  for (const e of explicit ?? []) {
    const cap = room.get(e.invoiceId);
    if (cap === undefined) throw new Error(`invoice_not_open:${e.invoiceId}`);
    const take = r2(Math.min(e.amount, cap, left));
    if (take > 0) {
      out.push({ invoiceId: e.invoiceId, amount: take });
      room.set(e.invoiceId, r2(cap - take));
      left = r2(left - take);
    }
  }
  if (auto)
    for (const i of [...invoices].sort((a, b) =>
      (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999'),
    )) {
      if (left <= 0) break;
      const cap = room.get(i.id)!;
      const take = r2(Math.min(cap, left));
      if (take > 0) {
        const ex = out.find(o => o.invoiceId === i.id);
        if (ex) ex.amount = r2(ex.amount + take);
        else out.push({ invoiceId: i.id, amount: take });
        room.set(i.id, r2(cap - take));
        left = r2(left - take);
      }
    }
  return { allocations: out, unallocated: left };
}

/** Dòng trả hàng theo giá thực dòng gốc (QT-37); không trả quá số đã giao (QT-38). */
export function returnLine(
  orig: { qty: number; netAmount: number; taxRate: number; deliveredQty: number },
  alreadyReturned: number,
  qty: number,
) {
  if (qty <= 0) throw new Error('qty_positive');
  if (r4(alreadyReturned + qty) > Number(orig.deliveredQty))
    throw new Error('return_exceeds_delivered');
  const unitPrice = netUnitPrice(orig);
  const netAmount = r2(unitPrice * qty);
  const taxAmount = r2((netAmount * Number(orig.taxRate)) / 100);
  return { unitPrice, netAmount, taxAmount, total: r2(netAmount + taxAmount) };
}

export function invoiceStatus(i: {
  total: number;
  paidAmount: number;
  creditedAmount: number;
  status: string;
}) {
  if (i.status === 'requested' || i.status === 'cancelled') return i.status;
  const o = outstandingOf(i);
  if (o <= 0.004) return 'paid';
  return Number(i.paidAmount) > 0 ? 'partially_paid' : 'issued';
}

/** Điều kiện SQL: hóa đơn được tính vào doanh thu, công nợ. Hóa đơn điều chỉnh, thay thế chỉ tính khi đã có số. */
export const COUNTED_INVOICE = `i.status <> 'cancelled' AND NOT (i.status = 'requested' AND i."adjustmentType" IS NOT NULL)`;

export type AdjustmentType = 'increase' | 'decrease' | 'info' | 'replace';

/**
 * Được chọn cách xử lý nào cho một hóa đơn đã có số. Đã xử lý lần đầu bằng cách nào thì
 * các lần sau phải theo đúng cách đó (Nghị định 254/2026).
 */
export function adjustmentError(
  o: { kind: string; status: string; adjustmentType?: string | null },
  type: AdjustmentType,
  others: { adjustmentType?: string | null; status: string }[],
): string | null {
  if (o.kind !== 'invoice' || !['issued', 'partially_paid', 'paid'].includes(o.status))
    return 'invoice_original_not_issued';
  if (['increase', 'decrease', 'info'].includes(o.adjustmentType ?? ''))
    return 'invoice_adjust_original_only';
  if (others.some(x => x.status === 'requested')) return 'invoice_adjust_pending';
  const adjusted = others.some(x => x.status !== 'cancelled');
  if (type === 'replace' && adjusted) return 'invoice_adjusted_no_replace';
  if (type !== 'replace' && o.adjustmentType === 'replace') return 'invoice_replaced_no_adjust';
  return null;
}

/** Tính tiền dòng nhập tay cho hóa đơn điều chỉnh, thay thế. */
export function adjustmentLine(l: { qty: number; unitPrice: number; taxRate: number }) {
  const netAmount = r2(l.qty * l.unitPrice);
  const taxAmount = r2((netAmount * l.taxRate) / 100);
  return { netAmount, taxAmount, total: r2(netAmount + taxAmount) };
}

/**
 * Chia dòng trả vào các hóa đơn đã lập cho dòng đơn đó, theo thứ tự đưa vào.
 * Mảnh cuối lấy phần tiền còn lại nên tổng không lệch xu. Trả null khi hóa đơn không đủ số lượng.
 */
export function splitReturn<
  T extends { salesOrderLineId: string; qty: number; netAmount: number; taxAmount: number },
>(lines: T[], billed: { salesOrderLineId: string; invoiceId: string; left: number }[]) {
  const out = new Map<string, (T & { total: number })[]>();
  for (const l of lines) {
    let [q, net, tax] = [l.qty, l.netAmount, l.taxAmount];
    for (const b of billed.filter(x => x.salesOrderLineId === l.salesOrderLineId)) {
      const take = r4(Math.min(q, b.left));
      if (take <= 0) continue;
      const last = r4(q - take) <= 0;
      const n = last ? net : r2((l.netAmount * take) / l.qty);
      const t = last ? tax : r2((l.taxAmount * take) / l.qty);
      const piece = { ...l, qty: take, netAmount: n, taxAmount: t, total: r2(n + t) };
      out.set(b.invoiceId, [...(out.get(b.invoiceId) ?? []), piece]);
      q = r4(q - take);
      net = r2(net - n);
      tax = r2(tax - t);
      if (last) break;
    }
    if (q > 0) return null;
  }
  return out;
}
