/**
 * Quy tắc tính tiền, duyệt chiết khấu, hạn mức nợ và giao hàng của CRM-05.
 * Viết thành hàm thuần để kiểm thử độc lập với CSDL.
 */

export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface LineInput {
  qty: number;
  listPrice: number;
  lineDiscountPercent?: number;
  taxRate: number;
  floorPrice?: number | null;
  unitCost?: number | null;
  /** Tiền giảm do khuyến mại, tính sau chiết khấu dòng (K-04). */
  promoDiscount?: number;
}

export interface LineResult extends LineInput {
  lineDiscountPercent: number;
  grossAmount: number;
  lineDiscountAmount: number;
  lineAmount: number;
  allocatedOrderDiscount: number;
  netAmount: number;
  taxAmount: number;
  effectiveUnitPrice: number;
  belowFloor: boolean;
}

export interface DocTotals {
  lines: LineResult[];
  grossAmount: number;
  lineDiscountAmount: number;
  orderDiscountPercent: number;
  orderDiscountAmount: number;
  redeemAmount: number;
  promotionAmount: number;
  netAmount: number;
  taxAmount: number;
  grandTotal: number;
  totalDiscountPercent: number;
  unitCostTotal: number | null;
  belowFloor: boolean;
}

/**
 * Tính báo giá/đơn hàng:
 * gộp = SL × giá gốc → trừ chiết khấu dòng → chiết khấu đơn tính trên tổng sau chiết khấu dòng
 * và phân bổ về từng dòng theo tỷ lệ (dòng cuối nhận phần lẻ) → thuế tính trên từng dòng.
 * Tiền đổi điểm là giảm giá (QT-52): phân bổ về dòng cùng chiết khấu đơn, trước thuế, tính vào tổng chiết khấu.
 * Tổng chiết khấu % = (chiết khấu dòng + chiết khấu đơn + đổi điểm) / tổng gộp — dùng để duyệt (QT-29).
 */
export function computeDocument(
  inputs: LineInput[],
  orderDiscountPercent = 0,
  redeem = 0,
): DocTotals {
  const pre = inputs.map(l => {
    const pct = Number(l.lineDiscountPercent || 0);
    const grossAmount = round2(Number(l.qty) * Number(l.listPrice));
    const lineDiscountAmount = round2((grossAmount * pct) / 100);
    const promoDiscount = round2(
      Math.min(Number(l.promoDiscount) || 0, round2(grossAmount - lineDiscountAmount)),
    );
    return {
      ...l,
      promoDiscount,
      lineDiscountPercent: pct,
      grossAmount,
      lineDiscountAmount,
      lineAmount: round2(grossAmount - lineDiscountAmount - promoDiscount),
    };
  });
  const sumLineAmount = round2(pre.reduce((s, l) => s + l.lineAmount, 0));
  const orderDiscountAmount = round2((sumLineAmount * Number(orderDiscountPercent || 0)) / 100);
  const redeemAmount = round2(
    Math.min(Math.max(Number(redeem) || 0, 0), round2(sumLineAmount - orderDiscountAmount)),
  );
  const toAllocate = round2(orderDiscountAmount + redeemAmount);

  let allocatedSoFar = 0;
  const lines: LineResult[] = pre.map((l, i) => {
    const isLast = i === pre.length - 1;
    const share = sumLineAmount > 0 ? (l.lineAmount / sumLineAmount) * toAllocate : 0;
    const allocatedOrderDiscount = isLast ? round2(toAllocate - allocatedSoFar) : round2(share);
    allocatedSoFar = round2(allocatedSoFar + allocatedOrderDiscount);
    const netAmount = round2(l.lineAmount - allocatedOrderDiscount);
    const taxAmount = round2((netAmount * Number(l.taxRate)) / 100);
    const effectiveUnitPrice = Number(l.qty) > 0 ? round2(netAmount / Number(l.qty)) : 0;
    // Khuyến mại đã được duyệt khi lập chương trình nên không tính vào giá sàn của người bán.
    const soldPrice = Number(l.qty) > 0 ? round2((netAmount + l.promoDiscount) / Number(l.qty)) : 0;
    const belowFloor = l.floorPrice != null && soldPrice < Number(l.floorPrice);
    return { ...l, allocatedOrderDiscount, netAmount, taxAmount, effectiveUnitPrice, belowFloor };
  });

  const grossAmount = round2(lines.reduce((s, l) => s + l.grossAmount, 0));
  const lineDiscountAmount = round2(lines.reduce((s, l) => s + l.lineDiscountAmount, 0));
  const netAmount = round2(lines.reduce((s, l) => s + l.netAmount, 0));
  const taxAmount = round2(lines.reduce((s, l) => s + l.taxAmount, 0));
  const costs = lines.map(l => (l.unitCost == null ? null : Number(l.unitCost) * Number(l.qty)));
  const unitCostTotal =
    costs.every(c => c != null) && costs.length
      ? round2(costs.reduce((s, c) => s + (c as number), 0))
      : null;
  const totalDiscountPercent =
    grossAmount > 0
      ? Math.round(((lineDiscountAmount + toAllocate) / grossAmount) * 100 * 10000) / 10000
      : 0;

  return {
    lines,
    grossAmount,
    lineDiscountAmount,
    orderDiscountPercent: Number(orderDiscountPercent || 0),
    orderDiscountAmount,
    redeemAmount,
    promotionAmount: round2(lines.reduce((s, l) => s + Number(l.promoDiscount || 0), 0)),
    netAmount,
    taxAmount,
    grandTotal: round2(netAmount + taxAmount),
    totalDiscountPercent,
    unitCostTotal,
    belowFloor: lines.some(l => l.belowFloor),
  };
}

export interface ApprovalRule {
  level: number;
  maxDiscountPercent: number;
  approverRoleCode?: string | null;
  name?: string;
}

/**
 * Mức duyệt cần có (QT-29): mức thấp nhất có maxDiscountPercent ≥ tổng chiết khấu.
 * Dưới giá sàn hoặc vượt mọi mức → mức cao nhất. Mức 0 = nhân viên tự quyết.
 */
export function requiredApprovalLevel(
  totalDiscountPercent: number,
  belowFloor: boolean,
  rules: ApprovalRule[],
): number {
  if (!rules.length) return 0;
  const sorted = [...rules].sort((a, b) => a.level - b.level);
  const top = sorted[sorted.length - 1].level;
  if (belowFloor) return top;
  const hit = sorted.find(r => Number(totalDiscountPercent) <= Number(r.maxDiscountPercent) + 1e-9);
  return hit ? hit.level : top;
}

/** Người có vai trò của mức L hoặc cao hơn được duyệt mức L. Quản trị hệ thống luôn được duyệt. */
export function canApprove(
  level: number,
  roleCodes: Set<string>,
  rules: ApprovalRule[],
  isAdmin = false,
): boolean {
  if (level <= 0 || isAdmin) return true;
  return rules.some(
    r => r.level >= level && r.approverRoleCode && roleCodes.has(r.approverRoleCode),
  );
}

export type CreditResult = {
  outcome: 'ok' | 'warn' | 'hold';
  exposure: number;
  limit: number | null;
};

/**
 * QT-33: nợ dự kiến = dư nợ đơn đang mở + đơn đang xác nhận. Vượt hạn mức thì
 * block → tạm giữ, warn → cho qua kèm cảnh báo, allow hoặc chưa có hạn mức → cho qua.
 */
export function evaluateCredit(
  credit: { creditLimit: number; controlLevel: string } | null,
  openExposure: number,
  orderTotal: number,
): CreditResult {
  const exposure = round2(Number(openExposure) + Number(orderTotal));
  if (!credit || credit.controlLevel === 'allow')
    return { outcome: 'ok', exposure, limit: credit ? Number(credit.creditLimit) : null };
  const limit = Number(credit.creditLimit);
  if (exposure <= limit) return { outcome: 'ok', exposure, limit };
  return { outcome: credit.controlLevel === 'warn' ? 'warn' : 'hold', exposure, limit };
}

/** QT-34: số giao tối đa của dòng = SL đặt × (1 + % giao dư). */
export const maxDeliverable = (qty: number, overDeliveryPercent: number) =>
  Math.round(Number(qty) * (1 + Number(overDeliveryPercent || 0) / 100) * 10000) / 10000;

export function deliveryStatusOf(
  lines: { qty: number; deliveredQty: number }[],
): 'none' | 'partial' | 'full' {
  const any = lines.some(l => Number(l.deliveredQty) > 0);
  const all = lines.length > 0 && lines.every(l => Number(l.deliveredQty) >= Number(l.qty));
  return all ? 'full' : any ? 'partial' : 'none';
}

/** Tỷ lệ tiền hàng chưa giao của đơn (0..1), dùng để hoàn điểm khi đóng phần còn lại. */
export function undeliveredShare(
  lines: { qty: number; deliveredQty: number; netAmount: number }[],
): number {
  const total = lines.reduce((s, l) => s + Number(l.netAmount), 0);
  if (!(total > 0)) return 0;
  const left = lines.reduce(
    (s, l) =>
      s +
      (Number(l.netAmount) * Math.max(0, Number(l.qty) - Number(l.deliveredQty))) / Number(l.qty),
    0,
  );
  return left / total;
}

/** Chuyển trạng thái báo giá hợp lệ. */
export const QUOTATION_FLOW: Record<string, string[]> = {
  draft: ['pending', 'approved'],
  pending: ['approved', 'draft'],
  approved: ['sent', 'draft'],
  sent: ['accepted', 'rejected', 'expired'],
  accepted: [],
  rejected: [],
  expired: [],
  superseded: [],
};
