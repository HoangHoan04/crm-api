const DAY = 86_400_000;
const utc = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
const ymd = (d: Date) => d.toISOString().slice(0, 10);
export const addDays = (d: string, n: number) => ymd(new Date(utc(d).getTime() + n * DAY));
export const daysBetween = (a: string, b: string) =>
  Math.round((utc(b).getTime() - utc(a).getTime()) / DAY);

/** Ngày của kỳ thứ `index`. Tháng thiếu ngày thì lấy ngày cuối tháng, kỳ sau vẫn về đúng ngày gốc. */
export function occurrence(start: string, unit: string, count: number, index: number): string {
  if (unit === 'week') return addDays(start, 7 * count * index);
  const d = utc(start);
  const month = d.getUTCMonth() + count * index;
  const last = new Date(Date.UTC(d.getUTCFullYear(), month + 1, 0)).getUTCDate();
  return ymd(new Date(Date.UTC(d.getUTCFullYear(), month, Math.min(d.getUTCDate(), last))));
}

/** Kỳ đầu tiên không sớm hơn `from`. */
export function firstIndexFrom(
  r: { startDate: string; intervalUnit: string; intervalCount: number },
  from: string,
  after = 0,
) {
  let i = after;
  while (occurrence(r.startDate, r.intervalUnit, r.intervalCount, i) < from) i++;
  return i;
}

/** Trễ quá số ngày này thì bỏ kỳ, không giao bù. */
export const GRACE_DAYS = 3;

export function runDecision(due: string, leadDays: number, today: string) {
  if (due < addDays(today, -GRACE_DAYS)) return 'skip' as const;
  return addDays(due, -leadDays) <= today ? ('create' as const) : ('wait' as const);
}

// ---------- K-16 ----------
const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

export interface Forecast {
  intervalDays: number;
  nextDate: string;
  confidence: 'low' | 'medium' | 'high';
  usualQty: number;
}

/** Dự đoán từ các ngày mua khác nhau, xếp tăng dần. Dưới ba lần mua thì không đoán. */
export function forecast(buys: { date: string; qty: number }[]): Forecast | null {
  if (buys.length < 3) return null;
  const gaps = buys.slice(1).map((b, i) => daysBetween(buys[i].date, b.date));
  const mid = median(gaps);
  if (mid < 3) return null;
  const spread = gaps.reduce((t, g) => t + Math.abs(g - mid), 0) / gaps.length / mid;
  const intervalDays = Math.round(mid);
  return {
    intervalDays,
    nextDate: addDays(buys[buys.length - 1].date, intervalDays),
    confidence: spread <= 0.25 && buys.length >= 5 ? 'high' : spread <= 0.5 ? 'medium' : 'low',
    usualQty: median(buys.slice(-5).map(b => b.qty)),
  };
}

/** Có nên gọi khách lúc này không. Quá hạn hơn một nhịp thì để phần phân nhóm RFM lo. */
export const dueToCall = (
  f: Pick<Forecast, 'nextDate' | 'intervalDays' | 'confidence'>,
  today: string,
  leadDays: number,
) =>
  f.confidence !== 'low' &&
  addDays(f.nextDate, -leadDays) <= today &&
  today <= addDays(f.nextDate, f.intervalDays);
