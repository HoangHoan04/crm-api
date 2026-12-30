/** Tính khuyến mại (K-04). Hàm thuần, mọi số tiền là tiền trước thuế. */
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export interface PromoRule {
  id: string;
  code: string;
  name: string;
  promoType: string;
  minAmount: number;
  productIds: string[];
  discountPercent: number;
  discountAmount: number;
  maxDiscount?: number | null;
  buyQty?: number | null;
  getQty?: number | null;
  getProductId?: string | null;
  stackable: boolean;
  priority: number;
}
export interface PromoLine {
  productId: string;
  qty: number;
  /** Tiền dòng sau giảm giá tay. */
  amount: number;
}
export interface PromoHint {
  promotionId: string;
  name: string;
  productId: string;
  qty: number;
}
export interface PromoResult {
  lineDiscounts: number[];
  applied: { promotionId: string; code: string; name: string; amount: number }[];
  hints: PromoHint[];
  total: number;
}

export interface PromoWindow {
  validFrom: string;
  validTo?: string | null;
  timeFrom?: string | null;
  timeTo?: string | null;
  weekdays?: number[];
}

/** Ngày, giờ, thứ theo giờ Việt Nam. */
export function vnMoment(at: Date) {
  const s = new Date(at.getTime() + 7 * 3600_000);
  return {
    date: s.toISOString().slice(0, 10),
    time: s.toISOString().slice(11, 16),
    weekday: s.getUTCDay() || 7,
  };
}

/** Chương trình có đang chạy không. Khung giờ qua nửa đêm (22:00 đến 02:00) tính theo ngày bắt đầu. */
export function inWindow(p: PromoWindow, at: Date): boolean {
  let { date, time, weekday } = vnMoment(at);
  if (p.timeFrom && p.timeTo) {
    const overnight = p.timeFrom > p.timeTo;
    if (overnight) {
      if (time < p.timeFrom && time >= p.timeTo) return false;
      if (time < p.timeTo)
        ({ date, time, weekday } = vnMoment(new Date(at.getTime() - 86_400_000)));
    } else if (time < p.timeFrom || time >= p.timeTo) return false;
  }
  if (date < p.validFrom || (p.validTo && date > p.validTo)) return false;
  return !p.weekdays?.length || p.weekdays.includes(weekday);
}

/** Chia một số tiền vào các dòng theo tỷ lệ, dòng cuối nhận phần lẻ. */
export function spread(amount: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const out = weights.map(() => 0);
  if (!(sum > 0) || !(amount > 0)) return out;
  const last = weights.reduce((l, w, i) => (w > 0 ? i : l), 0);
  let left = r2(amount);
  weights.forEach((w, i) => {
    if (!(w > 0)) return;
    out[i] = i === last ? left : Math.min(left, r2((amount * w) / sum));
    left = r2(left - out[i]);
  });
  return out;
}

const cap = (v: number, max?: number | null) =>
  max != null && Number(max) > 0 ? Math.min(v, Number(max)) : v;

/** Tiền giảm của một chương trình trên phần tiền còn lại của từng dòng. */
function one(p: PromoRule, lines: PromoLine[], left: number[], base: number, hints: PromoHint[]) {
  const none = lines.map(() => 0);
  const hit = lines.map(l => !p.productIds.length || p.productIds.includes(l.productId));
  if (base + 1e-9 < Number(p.minAmount)) return none;
  if (p.promoType === 'order') {
    const w = left.map((v, i) => (hit[i] ? v : 0));
    const sum = r2(w.reduce((a, b) => a + b, 0));
    const want = Number(p.discountPercent)
      ? r2((sum * Number(p.discountPercent)) / 100)
      : Number(p.discountAmount);
    return spread(Math.min(cap(want, p.maxDiscount), sum), w);
  }
  if (p.promoType === 'product') {
    const raw = lines.map((l, i) => {
      if (!hit[i]) return 0;
      const want = Number(p.discountPercent)
        ? r2((left[i] * Number(p.discountPercent)) / 100)
        : r2(Number(p.discountAmount) * l.qty);
      return Math.min(want, left[i]);
    });
    const sum = r2(raw.reduce((a, b) => a + b, 0));
    const max = cap(sum, p.maxDiscount);
    return max < sum ? spread(max, raw) : raw;
  }
  // Mua X tặng Y
  const buy = Number(p.buyQty);
  const get = Number(p.getQty);
  if (!(buy > 0) || !(get > 0)) return none;
  const pct = Number(p.discountPercent) || 100;
  const free = new Map<string, number>();
  const count = (id: string) => lines.reduce((a, l) => a + (l.productId === id ? l.qty : 0), 0);
  if (!p.getProductId) {
    for (const id of new Set(lines.filter((_, i) => hit[i]).map(l => l.productId))) {
      const q = count(id);
      const sets = Math.floor((q + 1e-9) / (buy + get));
      free.set(id, sets * get);
      const rest = q - sets * (buy + get);
      if (rest + 1e-9 >= buy)
        hints.push({
          promotionId: p.id,
          name: p.name,
          productId: id,
          qty: r2(buy + get - rest),
        });
    }
  } else {
    const gift = p.getProductId;
    const giftIsBought = !p.productIds.length || p.productIds.includes(gift);
    const bought = lines.reduce((a, l, i) => a + (hit[i] ? l.qty : 0), 0);
    const have = count(gift);
    // Hàng tặng nằm trong danh sách phải mua thì một đơn vị không vừa tính mua vừa tính tặng.
    let sets = Math.floor((bought + 1e-9) / buy);
    if (giftIsBought)
      while (sets > 0 && bought - Math.min(have, sets * get) + 1e-9 < sets * buy) sets--;
    if (!sets) return none;
    const due = sets * get;
    free.set(gift, Math.min(due, have));
    if (have + 1e-9 < due)
      hints.push({ promotionId: p.id, name: p.name, productId: gift, qty: r2(due - have) });
  }
  const raw = lines.map((l, i) => {
    const f = Math.min(free.get(l.productId) ?? 0, l.qty);
    if (!(f > 0)) return 0;
    free.set(l.productId, free.get(l.productId)! - f);
    return r2((((left[i] * f) / l.qty) * pct) / 100);
  });
  const sum = r2(raw.reduce((a, b) => a + b, 0));
  const max = cap(sum, p.maxDiscount);
  return max < sum ? spread(max, raw) : raw;
}

const ORDER = { buy_get: 0, product: 1, order: 2 } as Record<string, number>;

function run(rules: PromoRule[], lines: PromoLine[]): PromoResult {
  const left = lines.map(l => r2(Math.max(0, l.amount)));
  const base = r2(left.reduce((a, b) => a + b, 0));
  const lineDiscounts = lines.map(() => 0);
  const applied: PromoResult['applied'] = [];
  const hints: PromoHint[] = [];
  const sorted = [...rules].sort(
    (a, b) => ORDER[a.promoType] - ORDER[b.promoType] || a.priority - b.priority,
  );
  for (const p of sorted) {
    const d = one(p, lines, left, base, hints);
    const amount = r2(d.reduce((a, b) => a + b, 0));
    if (!(amount > 0)) continue;
    d.forEach((v, i) => {
      lineDiscounts[i] = r2(lineDiscounts[i] + v);
      left[i] = r2(left[i] - v);
    });
    applied.push({ promotionId: p.id, code: p.code, name: p.name, amount });
  }
  return { lineDiscounts, applied, hints, total: r2(applied.reduce((a, x) => a + x.amount, 0)) };
}

/**
 * Chọn cách có lợi nhất cho khách: hoặc cộng mọi chương trình cho phép cộng,
 * hoặc dùng riêng một chương trình không cho cộng.
 */
export function applyPromotions(rules: PromoRule[], lines: PromoLine[]): PromoResult {
  const combos = [
    rules.filter(r => r.stackable),
    ...rules.filter(r => !r.stackable).map(r => [r]),
  ].map(c => run(c, lines));
  const best = combos.reduce((a, b) => (b.total > a.total + 1e-9 ? b : a));
  const seen = new Set<string>();
  const hints = combos
    .flatMap(c => c.hints)
    .filter(h => {
      const key = `${h.promotionId}:${h.productId}`;
      return !seen.has(key) && !!seen.add(key);
    });
  return { ...best, hints };
}

export const normalizeCoupon = (s: string) => s.trim().toUpperCase().replace(/\s+/g, '');
