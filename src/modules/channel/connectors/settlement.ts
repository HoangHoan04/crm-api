import { num, r2 } from './shared';
import { PulledSettlement, PulledSettlementLine } from './types';

const DAY = 86_400_000;
const VN = 7 * 3_600_000;
/** Ngày theo giờ Việt Nam, dạng YYYY-MM-DD. */
export const vnDay = (d: Date) => new Date(d.getTime() + VN).toISOString().slice(0, 10);
export const vnStart = (day: string) => new Date(`${day}T00:00:00+07:00`);

/** Khoản không xếp được vào phí sàn hay phí vận chuyển (mã giảm giá, thuế, hoàn tiền) dồn vào "phí khác". */
const line = (
  platformOrderNo: string,
  saleAmount: number,
  platformFee: number,
  shippingFee: number,
  netAmount: number,
): PulledSettlementLine => ({
  platformOrderNo,
  saleAmount: r2(saleAmount),
  platformFee: r2(platformFee),
  shippingFee: r2(shippingFee),
  otherFee: r2(saleAmount - platformFee - shippingFee - netAmount),
  netAmount: r2(netAmount),
});

/** Một đơn xuất hiện nhiều lần trong một kỳ thì cộng lại thành một dòng. */
export function mergeLines(lines: PulledSettlementLine[]) {
  const by = new Map<string, PulledSettlementLine>();
  for (const l of lines) {
    const g = by.get(l.platformOrderNo);
    if (!g) by.set(l.platformOrderNo, { ...l });
    else
      for (const k of [
        'saleAmount',
        'platformFee',
        'shippingFee',
        'otherFee',
        'netAmount',
      ] as const)
        g[k] = r2(g[k] + l[k]);
  }
  return [...by.values()];
}

/** Shopee `order_income`: phí là số dương, tiền nhận là escrow_amount (đã trừ điều chỉnh nếu có). */
export function shopeeSettlementLine(orderSn: string, i: any, payout?: number) {
  return line(
    orderSn,
    num(i.original_price) - num(i.seller_discount),
    num(i.commission_fee) +
      num(i.service_fee) +
      num(i.seller_transaction_fee) +
      num(i.seller_order_processing_fee) +
      num(i.campaign_fee) +
      num(i.order_ams_commission_fee),
    num(i.actual_shipping_fee) +
      num(i.reverse_shipping_fee) -
      num(i.buyer_paid_shipping_fee) -
      num(i.shopee_shipping_rebate) -
      num(i.shipping_fee_discount_from_3pl),
    payout ?? num(i.escrow_amount_after_adjustment ?? i.escrow_amount),
  );
}

/** TikTok Shop: khoản trừ là số âm. Khoản không gắn đơn vẫn giữ một dòng để tổng khớp tiền sàn trả. */
export function tiktokSettlementLine(t: any) {
  const b = t.revenue_breakdown ?? {};
  const sale =
    b.subtotal_before_discount_amount === undefined
      ? num(t.revenue_amount)
      : num(b.subtotal_before_discount_amount) + num(b.seller_discount_amount);
  const isOrder = !t.type || t.type === 'ORDER';
  return line(
    String(t.order_id || t.adjustment_order_id || t.adjustment_id || t.id),
    isOrder ? sale : 0,
    -num(t.fee_tax_amount),
    -num(t.shipping_cost_amount),
    num(t.settlement_amount),
  );
}

const MONTH = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** "11 May 2016 - 17 May 2016" → hai ngày; trống khi không đọc được. */
export function lazadaPeriod(s: string): [string, string] | null {
  const day = (x: string) => {
    const m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4})$/.exec(x.trim());
    const i = m ? MONTH.indexOf(m[2]) : -1;
    return m && i >= 0
      ? `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`
      : null;
  };
  const [a, b] = String(s ?? '')
    .split(' - ')
    .map(day);
  return a && b ? [a, b] : null;
}

/** Lazada trả từng khoản một; gom theo kỳ rồi theo đơn. Chỉ lấy kỳ đã đóng và nằm trọn trong khoảng đã đọc. */
export function lazadaSettlements(rows: any[], fromDay: string, today: string): PulledSettlement[] {
  const by = new Map<string, any[]>();
  for (const r of rows) by.set(r.statement, [...(by.get(r.statement) ?? []), r]);
  const out: PulledSettlement[] = [];
  for (const [name, list] of by) {
    const p = lazadaPeriod(name);
    if (!p || p[0] < fromDay || p[1] >= today) continue;
    const paid = list.every(r => /^(paid|yes|true|1)$/i.test(String(r.paid_status).trim()));
    // Kỳ vừa đóng thì chờ sàn chuyển tiền; quá 14 ngày vẫn chưa chuyển thì ghi vào để kế toán thấy.
    if (!paid && Date.parse(today) - Date.parse(p[1]) < 14 * DAY) continue;
    out.push({
      settlementNo: `LZD ${p[0]} ${p[1]}`,
      periodFrom: p[0],
      periodTo: p[1],
      lines: mergeLines(
        list.map(r => {
          const a = num(String(r.amount).replace(/,/g, ''));
          const fee = String(r.fee_name || r.transaction_type || '');
          const no = String(r.order_no || r.transaction_number || fee);
          // Giá bán và phần người bán giảm tính vào giá trị bán; hoàn tiền rơi vào "phí khác".
          if (/^(item price credit|promotional charges)/i.test(fee)) return line(no, a, 0, 0, a);
          if (/shipping/i.test(fee)) return line(no, 0, 0, -a, a);
          if (/reversal|refund/i.test(fee)) return line(no, 0, 0, 0, a);
          return line(no, 0, -a, 0, a);
        }),
      ),
    });
  }
  return out;
}
