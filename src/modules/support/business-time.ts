/**
 * Tính thời gian theo giờ làm việc (SLA, NV-09).
 * Lịch gồm khung giờ theo thứ trong tuần và danh sách ngày nghỉ, ở một múi giờ cụ thể.
 * Ví dụ trong tài liệu: giờ làm 8:00–17:00 thứ Hai–Sáu, phiếu tạo 16:00 thứ Sáu, hạn 4 giờ
 * → dùng 1 giờ thứ Sáu và 3 giờ thứ Hai → hạn 11:00 thứ Hai.
 */
export type WeeklyHours = Record<string, [string, string][]>;

export interface BusinessCalendar {
  timezone: string;
  weeklyHours: WeeklyHours;
  holidays: string[]; // yyyy-mm-dd theo giờ địa phương
}

const MIN = 60_000;
const DAY_LIMIT = 3660; // không quét quá 10 năm

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};

/** Độ lệch (phút) của múi giờ so với UTC tại một thời điểm. */
export function tzOffsetMinutes(at: Date, timezone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const get = (t: string) => Number(parts.find(p => p.type === t)?.value);
  const asUtc = Date.UTC(
    get('year'),
    get('month') - 1,
    get('day'),
    get('hour'),
    get('minute'),
    get('second'),
  );
  return Math.round((asUtc - Math.floor(at.getTime() / 1000) * 1000) / MIN);
}

interface LocalDay {
  /** 00:00 giờ địa phương của ngày, dưới dạng epoch ms */
  startMs: number;
  ymd: string;
  weekday: number;
}

function localDayOf(at: Date, timezone: string): LocalDay {
  const off = tzOffsetMinutes(at, timezone);
  const local = new Date(at.getTime() + off * MIN);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  const midnightLocalAsUtc = Date.UTC(y, m, d);
  const startMs =
    midnightLocalAsUtc - tzOffsetMinutes(new Date(midnightLocalAsUtc - off * MIN), timezone) * MIN;
  return {
    startMs,
    ymd: `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
    weekday: new Date(midnightLocalAsUtc).getUTCDay(),
  };
}

function nextLocalDay(day: LocalDay, timezone: string): LocalDay {
  // cộng 26 giờ rồi lấy lại 00:00 để an toàn với ngày đổi giờ
  return localDayOf(new Date(day.startMs + 26 * 60 * MIN), timezone);
}

/** Các khung làm việc [bắt đầu, kết thúc] (epoch ms) của một ngày. */
function windowsOf(day: LocalDay, cal: BusinessCalendar): [number, number][] {
  if (cal.holidays.includes(day.ymd)) return [];
  const ranges = cal.weeklyHours[String(day.weekday)] ?? [];
  return ranges
    .map(
      ([s, e]) => [day.startMs + toMin(s) * MIN, day.startMs + toMin(e) * MIN] as [number, number],
    )
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
}

/** Khung giờ làm của ngày chứa `at`: từ lúc mở ca đầu tới hết ca cuối, tính cả nghỉ trưa; ngày nghỉ thì null. */
export function workdaySpan(at: Date, cal: BusinessCalendar): { start: Date; end: Date } | null {
  const w = windowsOf(localDayOf(at, cal.timezone), cal);
  if (!w.length) return null;
  return { start: new Date(w[0][0]), end: new Date(Math.max(...w.map(x => x[1]))) };
}

export function hasWorkingTime(cal: BusinessCalendar) {
  return Object.values(cal.weeklyHours).some(r => r.some(([s, e]) => toMin(e) > toMin(s)));
}

/** Cộng `minutes` phút làm việc vào thời điểm `start`. */
export function addBusinessMinutes(start: Date, minutes: number, cal: BusinessCalendar): Date {
  if (!hasWorkingTime(cal)) throw new Error('Lịch làm việc không có giờ làm');
  let remaining = Math.max(0, Math.round(minutes)) * MIN;
  let day = localDayOf(start, cal.timezone);
  for (let i = 0; i < DAY_LIMIT; i++) {
    for (const [s, e] of windowsOf(day, cal)) {
      const cursor = Math.max(s, start.getTime());
      if (cursor >= e) continue;
      const avail = e - cursor;
      if (remaining <= avail) return new Date(cursor + remaining);
      remaining -= avail;
    }
    day = nextLocalDay(day, cal.timezone);
  }
  throw new Error('Không tính được hạn trong phạm vi cho phép');
}

/** Số phút làm việc giữa hai thời điểm (from < to). */
export function businessMinutesBetween(from: Date, to: Date, cal: BusinessCalendar): number {
  if (to <= from) return 0;
  let total = 0;
  let day = localDayOf(from, cal.timezone);
  for (let i = 0; i < DAY_LIMIT && day.startMs < to.getTime(); i++) {
    for (const [s, e] of windowsOf(day, cal)) {
      const a = Math.max(s, from.getTime());
      const b = Math.min(e, to.getTime());
      if (b > a) total += b - a;
    }
    day = nextLocalDay(day, cal.timezone);
  }
  return Math.round(total / MIN);
}

export type SlaState = 'met' | 'missed' | 'ok' | 'warning' | 'breached' | 'paused';

/**
 * Trạng thái một mốc SLA (QT-47): đã đạt/trễ nếu đã xong; đang chạy thì
 * ok → warning khi đã dùng ≥ warnAtPercent phút làm việc → breached khi quá hạn.
 */
export function slaState(params: {
  now: Date;
  startedAt: Date;
  dueAt: Date;
  doneAt?: Date | null;
  totalMinutes: number;
  warnAtPercent: number;
  paused?: boolean;
  cal: BusinessCalendar;
}): { state: SlaState; usedPercent: number; remainingMinutes: number } {
  const { now, startedAt, dueAt, doneAt, totalMinutes, warnAtPercent, paused, cal } = params;
  if (doneAt) {
    return { state: doneAt <= dueAt ? 'met' : 'missed', usedPercent: 0, remainingMinutes: 0 };
  }
  if (now > dueAt) {
    return {
      state: 'breached',
      usedPercent: 100,
      remainingMinutes: -businessMinutesBetween(dueAt, now, cal),
    };
  }
  const remainingMinutes = businessMinutesBetween(now, dueAt, cal);
  const usedPercent =
    totalMinutes > 0
      ? Math.round(((totalMinutes - remainingMinutes) / totalMinutes) * 1000) / 10
      : 0;
  if (paused) return { state: 'paused', usedPercent, remainingMinutes };
  return { state: usedPercent >= warnAtPercent ? 'warning' : 'ok', usedPercent, remainingMinutes };
}

/** QT-48: số ngày cho phép mở lại phiếu đã giải quyết. */
export const REOPEN_DAYS = Number(process.env.TICKET_REOPEN_DAYS || 7);

export function canReopen(
  resolvedAt: Date | null | undefined,
  now = new Date(),
  days = REOPEN_DAYS,
) {
  if (!resolvedAt) return false;
  return now.getTime() - new Date(resolvedAt).getTime() <= days * 24 * 60 * MIN;
}

/** Chuyển trạng thái phiếu hợp lệ. */
export const TICKET_FLOW: Record<string, string[]> = {
  new: ['in_progress', 'waiting_customer', 'resolved'],
  in_progress: ['waiting_customer', 'resolved'],
  waiting_customer: ['in_progress', 'resolved'],
  resolved: ['closed', 'in_progress'],
  closed: ['in_progress'],
};

export const DEFAULT_WEEKLY_HOURS: WeeklyHours = {
  '1': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '2': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '3': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '4': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '5': [
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ],
  '6': [['08:00', '12:00']],
};

export function validateWeeklyHours(w: WeeklyHours): string | null {
  for (const [k, ranges] of Object.entries(w)) {
    if (!/^[0-6]$/.test(k)) return 'weekly_hours_invalid_day';
    let last = -1;
    for (const r of ranges) {
      if (
        !Array.isArray(r) ||
        r.length !== 2 ||
        !r.every(t => /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(t))
      )
        return 'weekly_hours_invalid_time';
      const [s, e] = r.map(toMin);
      if (e <= s || s < last) return 'weekly_hours_overlap';
      last = e;
    }
  }
  return null;
}
