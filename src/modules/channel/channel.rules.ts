/** CRM-08: quy tắc kênh bán (quầy, sàn, nhà phân phối), viết thuần để kiểm thử. */

const r2 = (n: number) => Math.round(n * 100) / 100;

// ---------- Quầy ----------

export const PAY_METHODS = ['cash', 'card', 'qr', 'transfer'] as const;

export interface ShiftFigures {
  opening: Record<string, number>;
  /** Tiền thu theo hình thức (hóa đơn bán, đã trừ tiền thối). */
  sales: Record<string, number>;
  /** Tiền hoàn theo hình thức (hóa đơn trả), số dương. */
  refunds: Record<string, number>;
  cashIn: number;
  cashOut: number;
}

/** Tiền hệ thống tính cho từng hình thức khi đóng ca. Ví dụ tài liệu: 2.000.000 + 18.500.000 − 600.000 − 5.000.000 = 14.900.000. */
export function expectedByMethod(f: ShiftFigures): Record<string, number> {
  const out: Record<string, number> = {};
  for (const m of PAY_METHODS) {
    out[m] = r2(
      (f.opening[m] ?? 0) +
        (f.sales[m] ?? 0) -
        (f.refunds[m] ?? 0) +
        (m === 'cash' ? f.cashIn - f.cashOut : 0),
    );
  }
  return out;
}

/** Chênh lệch = thực đếm − hệ thống; vượt mức cho phép thì phải có lý do (QT-67). */
export function varianceCheck(expected: number, counted: number, limit: number) {
  const difference = r2(counted - expected);
  return { difference, needsReason: Math.abs(difference) > limit };
}

/** Tiền thối: chỉ tiền mặt được trả lại phần dư. */
export function settlePayments(total: number, payments: { method: string; amount: number }[]) {
  const paid = r2(payments.reduce((s, p) => s + p.amount, 0));
  const nonCash = r2(payments.filter(p => p.method !== 'cash').reduce((s, p) => s + p.amount, 0));
  if (paid < total) return { ok: false as const, reason: 'underpaid' as const, paid };
  if (nonCash > total) return { ok: false as const, reason: 'noncash_over' as const, paid };
  return { ok: true as const, paid, change: r2(paid - total) };
}

/**
 * Hoàn tiền theo đúng hình thức khách đã trả (QT-69): đi theo thứ tự các hình thức không phải tiền mặt trước,
 * mỗi hình thức hoàn tối đa số đã thu (trừ phần đã hoàn trước), còn lại hoàn tiền mặt.
 */
export function allocateRefund(
  amount: number,
  paid: { method: string; amount: number }[],
  alreadyRefunded: Record<string, number> = {},
) {
  let left = r2(amount);
  const out: { method: string; amount: number }[] = [];
  const order = [
    ...paid.filter(p => p.method !== 'cash'),
    ...paid.filter(p => p.method === 'cash'),
  ];
  for (const p of order) {
    if (left <= 0) break;
    const room = r2(p.amount - (alreadyRefunded[p.method] ?? 0));
    const take = Math.min(room, left);
    if (take > 0) {
      out.push({ method: p.method, amount: r2(take) });
      left = r2(left - take);
    }
  }
  if (left > 0) out.push({ method: 'cash', amount: left });
  return out;
}

export interface PosLineCalc {
  qty: number;
  unitPrice: number;
  discountAmount?: number;
  vatRate: number;
}

/** Giá trong bảng giá là giá chưa thuế (như bán B2B); thành tiền quầy = (SL × đơn giá − giảm) + thuế. */
export function posLine(l: PosLineCalc) {
  const gross = r2(l.qty * l.unitPrice);
  const net = r2(gross - (l.discountAmount ?? 0));
  const vatAmount = r2((net * l.vatRate) / 100);
  return { gross, net, vatAmount, lineTotal: r2(net + vatAmount) };
}

// ---------- Sàn ----------

/** Thứ tự trạng thái đơn sàn. Thông báo có hạng thấp hơn hoặc bằng thì bỏ qua (QT-73). */
export const MP_RANK: Record<string, number> = {
  unpaid: 0,
  new: 1,
  ready_to_ship: 2,
  shipped: 3,
  delivered: 4,
  failed_delivery: 4,
  returning: 5,
  returned: 6,
  cancelled: 9,
};

/** Hủy chỉ áp dụng khi đơn chưa giao cho vận chuyển. */
export function canApplyStatus(current: string, next: string): boolean {
  if (!(next in MP_RANK)) return false;
  if (next === 'cancelled') return (MP_RANK[current] ?? 0) < MP_RANK.shipped;
  if (current === 'cancelled') return false;
  return MP_RANK[next] > (MP_RANK[current] ?? -1);
}

/** Sàn báo hoàn: chỉ thành "đang hoàn"; "đã hoàn" do kho xác nhận khi nhận và kiểm (QT-74). */
export const mapPlatformStatus = (s: string) => (s === 'returned' ? 'returning' : s);

/** Ví dụ tài liệu: 10 × 250.000, người bán giảm 5%, phí sàn 12% → giá trị bán 2.375.000, phí 285.000, sàn trả 2.090.000. */
export function marketplaceLine(qty: number, unitPrice: number, sellerDiscount: number) {
  const items = r2(qty * unitPrice);
  return { itemsAmount: items, saleAmount: r2(items - sellerDiscount) };
}

export function matchSettlement(
  line: {
    saleAmount: number;
    platformFee: number;
    shippingFee: number;
    otherFee: number;
    netAmount: number;
  },
  order: { saleAmount: number; status: string } | null,
) {
  if (!order) return 'order_not_found';
  if (
    Math.abs(
      r2(line.saleAmount - line.platformFee - line.shippingFee - line.otherFee) - line.netAmount,
    ) > 1
  )
    return 'net_mismatch';
  if (Math.abs(line.saleAmount - order.saleAmount) > 1) return 'amount_mismatch';
  if (!['delivered', 'returning', 'returned', 'failed_delivery'].includes(order.status))
    return 'not_delivered';
  return 'matched';
}

/** Số đẩy lên sàn cho một mã: tồn ≤ ngưỡng thì 0, còn lại lấy % rồi quy về số mã của sàn (QT-75). */
export function stockToPush(available: number, percent: number, threshold: number, qtyPerSku = 1) {
  if (available <= threshold) return 0;
  return Math.max(0, Math.floor((available * percent) / 100 / qtyPerSku));
}

// ---------- Nhà phân phối ----------

export const MOVE_SIGN: Record<string, 1 | -1 | 0> = {
  opening: 1,
  sell_in: 1,
  return_to_company: -1,
  sell_out: -1,
  outlet_return: 1,
  adjustment: 0, // dấu theo số nhập
};

export interface DistributorPeriod {
  opening: number;
  sellIn: number;
  returnToCompany: number;
  sellOut: number;
  outletReturn: number;
  adjustment: number;
  days: number;
}

/**
 * Ví dụ tài liệu (30 ngày): đầu kỳ 40, nhập 200, trả công ty 10, bán ra 150, điểm bán trả 8, kiểm kê thiếu 5
 * → tồn 83; bán ra/nhập vào 74,7%; số ngày tồn 17,5.
 */
export function distributorStats(p: DistributorPeriod) {
  const closing =
    p.opening + p.sellIn - p.returnToCompany - p.sellOut + p.outletReturn + p.adjustment;
  const netOut = p.sellOut - p.outletReturn;
  const netIn = p.sellIn - p.returnToCompany;
  const sellThrough = netIn > 0 ? Math.round((netOut / netIn) * 1000) / 10 : null;
  const perDay = p.days > 0 ? netOut / p.days : 0;
  const daysOfStock = perDay > 0 ? Math.round((closing / perDay) * 10) / 10 : null;
  return { closing, netOut, netIn, sellThrough, daysOfStock };
}

/** Hai khoảng ngày [from, to] (to rỗng = không hạn) có giao nhau không (QT-80). */
export function overlaps(
  aFrom: string,
  aTo: string | null | undefined,
  bFrom: string,
  bTo: string | null | undefined,
) {
  const end = (x?: string | null) => x || '9999-12-31';
  return aFrom <= end(bTo) && bFrom <= end(aTo);
}

/** Đề xuất nhập (NV-14 bước 7): đủ bán số ngày mục tiêu, trừ hàng đang có và đang trên đường. */
export function suggestReplenishment(p: {
  netSellOut: number;
  days: number;
  stock: number;
  inTransit: number;
  targetDays: number;
}): { perDay: number; suggested: number } {
  const perDay = p.days > 0 ? Math.max(0, p.netSellOut) / p.days : 0;
  const need = perDay * p.targetDays - p.stock - p.inTransit;
  return { perDay: Math.round(perDay * 100) / 100, suggested: Math.max(0, Math.ceil(need - 1e-9)) };
}

/** Thưởng nhà phân phối: bậc có mức tối thiểu cao nhất mà bán ra đã kiểm chứng đạt tới (QT-81). */
export function pickBonusScheme<T extends { minSellOut: number | string }>(
  schemes: T[],
  sellOut: number,
): T | null {
  return (
    schemes
      .filter(s => sellOut > 0 && sellOut >= Number(s.minSellOut))
      .sort((a, b) => Number(b.minSellOut) - Number(a.minSellOut))[0] ?? null
  );
}
