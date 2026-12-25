/** CRM-11, CRM-12: RFM, tích điểm, đi tuyến. */

// ---------- RFM ----------
/** Điểm 1–5 theo ngũ phân vị. higherIsBetter = false với R (số ngày càng ít càng tốt). */
export function quintileScores(values: number[], higherIsBetter = true): number[] {
  const n = values.length;
  if (!n) return [];
  const idx = values
    .map((v, i) => ({ v, i }))
    .sort((a, b) => (higherIsBetter ? a.v - b.v : b.v - a.v));
  const out = new Array<number>(n);
  // Giá trị bằng nhau nhận cùng điểm: lấy hạng trung bình của nhóm bằng nhau.
  let k = 0;
  while (k < n) {
    let j = k;
    while (j + 1 < n && idx[j + 1].v === idx[k].v) j++;
    const rank = (k + j) / 2;
    const score = Math.min(5, Math.max(1, Math.ceil(((rank + 1) / n) * 5)));
    for (let t = k; t <= j; t++) out[idx[t].i] = score;
    k = j + 1;
  }
  return out;
}

/** Nhóm theo bảng NV-10. */
export function segmentOf(
  r: number,
  f: number,
  m: number,
): 'best' | 'new' | 'at_risk' | 'dormant' | 'regular' {
  if (r >= 4 && f >= 4 && m >= 4) return 'best';
  if (r >= 4 && f <= 2) return 'new';
  if (r <= 2 && (f >= 3 || m >= 3)) return 'at_risk';
  if (r <= 2 && f <= 2 && m <= 2) return 'dormant';
  return 'regular';
}

export const SEGMENT_TASK: Record<string, string | null> = {
  best: 'Ưu đãi riêng, mời giới thiệu khách mới',
  new: 'Hướng dẫn sử dụng, mời mua lần hai',
  at_risk: 'Gọi trực tiếp, tìm nguyên nhân ngừng mua',
  dormant: 'Gửi một đợt đánh thức; không phản hồi thì dừng',
  regular: null,
};

/** Ngừng mua lâu hơn 2 lần nhịp mua của chính khách. */
export const overdueRhythm = (recencyDays: number, avgInterval: number | null) =>
  avgInterval != null && avgInterval > 0 && recencyDays > 2 * avgInterval;

// ---------- Tích điểm ----------
export const pointsFor = (preTaxAmount: number, amountPerPoint: number) =>
  amountPerPoint > 0 ? Math.floor(preTaxAmount / amountPerPoint) : 0;

/** Dùng điểm lô gần hết hạn trước (QT-51). */
export function consumeFifo(
  lots: { id: string; remaining: number; expiresAt: string | null }[],
  points: number,
) {
  const sorted = [...lots]
    .filter(l => l.remaining > 0)
    .sort((a, b) => (a.expiresAt ?? '9999').localeCompare(b.expiresAt ?? '9999'));
  const available = sorted.reduce((s, l) => s + l.remaining, 0);
  if (points > available) throw new Error('not_enough_points');
  let left = points;
  const take: { id: string; points: number }[] = [];
  for (const l of sorted) {
    if (!left) break;
    const t = Math.min(l.remaining, left);
    take.push({ id: l.id, points: t });
    left -= t;
  }
  return take;
}

/** Tiền giảm khi đổi điểm: không vượt tiền hàng, chỉ trừ số điểm thực dùng. */
export function capRedeem(points: number, pointValue: number, maxAmount: number) {
  const amount = Math.min(points * pointValue, Math.max(0, maxAmount));
  if (!(pointValue > 0) || amount <= 0) return { points: 0, amount: 0 };
  return { points: Math.min(points, Math.ceil(amount / pointValue - 1e-9)), amount };
}

/**
 * Hoàn điểm về các lô đã dùng: bỏ qua phần đã hoàn trước đó, hoàn lô hết hạn muộn trước
 * (lô được dùng sau cùng) để khách không bị thiệt.
 */
export function planRefund(
  used: { id: string; points: number }[],
  alreadyRefunded: number,
  points: number,
) {
  let skip = alreadyRefunded;
  let left = Math.max(0, points);
  const out: { id: string; points: number }[] = [];
  for (const u of [...used].reverse()) {
    const s = Math.min(skip, u.points);
    skip -= s;
    const t = Math.min(u.points - s, left);
    if (t > 0) out.push({ id: u.id, points: t });
    left -= t;
  }
  return out;
}

// ---------- Đi tuyến ----------
/** Khoảng cách hai tọa độ (m). */
export function distanceMeters(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(a)));
}

/** Thứ trong tuần theo kiểu Việt Nam: 1 = thứ Hai … 7 = Chủ nhật. */
export const isoWeekday = (ymd: string) => ((new Date(`${ymd}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;

/** Tuyến có lịch ghé ngày này không. */
export function routeScheduled(
  route: { weekdays: number[]; frequency: string; anchorDate?: string | null },
  ymd: string,
) {
  if (!route.weekdays.includes(isoWeekday(ymd))) return false;
  if (route.frequency !== 'biweekly' || !route.anchorDate) return true;
  const weeks = Math.floor((Date.parse(ymd) - Date.parse(route.anchorDate)) / (7 * 86_400_000));
  return weeks % 2 === 0;
}

/** Chỉ số đi tuyến (bảng NV-08). */
export function routeKpis(
  plannedStops: number,
  plannedVisited: number,
  visits: number,
  visitsWithOrder: number,
  orderValue: number,
  orderCount: number,
) {
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);
  return {
    onRouteRate: pct(plannedVisited, plannedStops),
    orderRate: pct(visitsWithOrder, visits),
    avgOrderValue: orderCount ? Math.round(orderValue / orderCount) : null,
  };
}
