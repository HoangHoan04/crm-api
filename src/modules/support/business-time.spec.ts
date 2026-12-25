import {
  DEFAULT_WEEKLY_HOURS,
  workdaySpan,
  addBusinessMinutes,
  businessMinutesBetween,
  canReopen,
  slaState,
  tzOffsetMinutes,
  validateWeeklyHours,
  type BusinessCalendar,
} from './business-time';

const TZ = 'Asia/Ho_Chi_Minh';
const weekdays = (ranges: [string, string][]) =>
  Object.fromEntries(['1', '2', '3', '4', '5'].map(d => [d, ranges]));
const CAL: BusinessCalendar = {
  timezone: TZ,
  weeklyHours: weekdays([['08:00', '17:00']]),
  holidays: [],
};
const LUNCH: BusinessCalendar = {
  timezone: TZ,
  weeklyHours: weekdays([
    ['08:00', '12:00'],
    ['13:00', '17:00'],
  ]),
  holidays: [],
};
/** Giờ Việt Nam → Date */
const vn = (s: string) => new Date(`${s}+07:00`);
const fmt = (d: Date) =>
  new Date(d.getTime() + 7 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');

describe('Múi giờ', () => {
  it('Việt Nam lệch +7 giờ', () =>
    expect(tzOffsetMinutes(new Date('2027-01-01T00:00:00Z'), TZ)).toBe(420));
});

describe('addBusinessMinutes — ví dụ tài liệu nghiệp vụ', () => {
  it('16:00 thứ Sáu + 4 giờ → 11:00 thứ Hai', () => {
    // 2027-01-08 là thứ Sáu
    expect(fmt(addBusinessMinutes(vn('2027-01-08T16:00:00'), 240, CAL))).toBe('2027-01-11 11:00');
  });
  it('tạo ngoài giờ thì tính từ đầu giờ làm hôm sau', () => {
    expect(fmt(addBusinessMinutes(vn('2027-01-06T20:30:00'), 30, CAL))).toBe('2027-01-07 08:30');
  });
  it('bỏ qua giờ nghỉ trưa', () => {
    expect(fmt(addBusinessMinutes(vn('2027-01-06T11:00:00'), 120, LUNCH))).toBe('2027-01-06 14:00');
  });
  it('bỏ qua ngày lễ', () => {
    const cal = { ...CAL, holidays: ['2027-01-11'] };
    expect(fmt(addBusinessMinutes(vn('2027-01-08T16:00:00'), 240, cal))).toBe('2027-01-12 11:00');
  });
  it('vừa hết giờ trong ngày thì hạn là cuối giờ', () => {
    expect(fmt(addBusinessMinutes(vn('2027-01-06T16:00:00'), 60, CAL))).toBe('2027-01-06 17:00');
  });
  it('3 ngày làm việc (27 giờ) từ thứ Năm', () => {
    expect(fmt(addBusinessMinutes(vn('2027-01-07T09:00:00'), 27 * 60, CAL))).toBe(
      '2027-01-12 09:00',
    );
  });
  it('lịch không có giờ làm thì báo lỗi', () => {
    expect(() =>
      addBusinessMinutes(new Date(), 10, { timezone: TZ, weeklyHours: {}, holidays: [] }),
    ).toThrow();
  });
});

describe('businessMinutesBetween', () => {
  it('qua cuối tuần', () => {
    expect(businessMinutesBetween(vn('2027-01-08T16:00:00'), vn('2027-01-11T11:00:00'), CAL)).toBe(
      240,
    );
  });
  it('khoảng ngoài giờ bằng 0', () => {
    expect(businessMinutesBetween(vn('2027-01-09T09:00:00'), vn('2027-01-10T18:00:00'), CAL)).toBe(
      0,
    );
  });
  it('nghịch đảo của addBusinessMinutes', () => {
    const start = vn('2027-01-05T10:17:00');
    const due = addBusinessMinutes(start, 1234, LUNCH);
    expect(businessMinutesBetween(start, due, LUNCH)).toBe(1234);
  });
});

describe('slaState (QT-47)', () => {
  const start = vn('2027-01-06T08:00:00');
  const due = vn('2027-01-06T12:00:00'); // 240 phút
  const base = { startedAt: start, dueAt: due, totalMinutes: 240, warnAtPercent: 80, cal: CAL };
  it('còn sớm', () =>
    expect(slaState({ ...base, now: vn('2027-01-06T09:00:00') }).state).toBe('ok'));
  it('dùng ≥80% → cảnh báo', () =>
    expect(slaState({ ...base, now: vn('2027-01-06T11:20:00') }).state).toBe('warning'));
  it('quá hạn', () =>
    expect(slaState({ ...base, now: vn('2027-01-06T13:00:00') }).state).toBe('breached'));
  it('xong đúng hạn / trễ', () => {
    expect(slaState({ ...base, now: new Date(), doneAt: vn('2027-01-06T11:59:00') }).state).toBe(
      'met',
    );
    expect(slaState({ ...base, now: new Date(), doneAt: vn('2027-01-06T12:01:00') }).state).toBe(
      'missed',
    );
  });
});

describe('Mở lại phiếu (QT-48)', () => {
  it('trong 7 ngày', () => expect(canReopen(new Date(Date.now() - 6 * 86400_000))).toBe(true));
  it('quá 7 ngày', () => expect(canReopen(new Date(Date.now() - 8 * 86400_000))).toBe(false));
});

describe('validateWeeklyHours', () => {
  it('hợp lệ', () =>
    expect(
      validateWeeklyHours({
        '1': [
          ['08:00', '12:00'],
          ['13:00', '17:00'],
        ],
      }),
    ).toBeNull());
  it('chồng giờ', () =>
    expect(
      validateWeeklyHours({
        '1': [
          ['08:00', '13:00'],
          ['12:00', '17:00'],
        ],
      }),
    ).toBe('weekly_hours_overlap'));
  it('sai định dạng', () =>
    expect(validateWeeklyHours({ '1': [['8h', '17:00']] })).toBe('weekly_hours_invalid_time'));
  it('sai thứ', () => expect(validateWeeklyHours({ '7': [] })).toBe('weekly_hours_invalid_day'));
});

describe('Khung giờ làm trong ngày (QT-44)', () => {
  const cal = {
    timezone: 'Asia/Ho_Chi_Minh',
    weeklyHours: DEFAULT_WEEKLY_HOURS,
    holidays: ['2026-12-24'],
  };
  it('gồm cả nghỉ trưa, bỏ ngày nghỉ', () => {
    const d = workdaySpan(new Date('2026-12-25T05:30:00Z'), cal)!;
    expect([d.start.toISOString(), d.end.toISOString()]).toEqual([
      '2026-12-25T01:00:00.000Z',
      '2026-12-25T10:00:00.000Z',
    ]);
    expect(workdaySpan(new Date('2026-12-24T05:30:00Z'), cal)).toBeNull();
    expect(workdaySpan(new Date('2026-12-27T05:30:00Z'), cal)).toBeNull();
  });
});
