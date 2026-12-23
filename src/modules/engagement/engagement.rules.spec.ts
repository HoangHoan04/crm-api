import {
  consumeFifo,
  distanceMeters,
  isoWeekday,
  overdueRhythm,
  pointsFor,
  quintileScores,
  routeKpis,
  routeScheduled,
  segmentOf,
} from './engagement.rules';

describe('RFM', () => {
  it('ngũ phân vị', () => {
    expect(quintileScores([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(quintileScores([5, 100, 30], false)).toEqual([5, 2, 4]);
    expect(quintileScores([7, 7, 7])).toEqual([4, 4, 4]);
  });
  it('nhóm', () => {
    expect(segmentOf(5, 5, 5)).toBe('best');
    expect(segmentOf(5, 1, 2)).toBe('new');
    expect(segmentOf(1, 4, 4)).toBe('at_risk');
    expect(segmentOf(1, 1, 1)).toBe('dormant');
    expect(segmentOf(3, 3, 3)).toBe('regular');
  });
  it('nhịp mua', () => {
    expect(overdueRhythm(65, 30)).toBe(true);
    expect(overdueRhythm(50, 30)).toBe(false);
  });
});

describe('tích điểm (QT-50, QT-51)', () => {
  it('1 điểm mỗi 100.000 trước thuế', () => expect(pointsFor(1_250_000, 100_000)).toBe(12));
  it('dùng lô gần hết hạn trước', () => {
    const lots = [
      { id: 'a', remaining: 50, expiresAt: '2027-06-01' },
      { id: 'b', remaining: 30, expiresAt: '2027-02-01' },
    ];
    expect(consumeFifo(lots, 60)).toEqual([
      { id: 'b', points: 30 },
      { id: 'a', points: 30 },
    ]);
    expect(() => consumeFifo(lots, 81)).toThrow('not_enough_points');
  });
});

describe('đi tuyến (QT-41)', () => {
  it('khoảng cách', () => expect(distanceMeters(10.7769, 106.7009, 10.7787, 106.7009)).toBe(200));
  it('lịch ghé', () => {
    expect(isoWeekday('2026-12-21')).toBe(1);
    expect(routeScheduled({ weekdays: [1, 4], frequency: 'weekly' }, '2026-12-24')).toBe(true);
    expect(
      routeScheduled(
        { weekdays: [1], frequency: 'biweekly', anchorDate: '2026-12-07' },
        '2026-12-14',
      ),
    ).toBe(false);
    expect(
      routeScheduled(
        { weekdays: [1], frequency: 'biweekly', anchorDate: '2026-12-07' },
        '2026-12-21',
      ),
    ).toBe(true);
  });
  it('chỉ số', () =>
    expect(routeKpis(10, 8, 9, 6, 30_000_000, 6)).toEqual({
      onRouteRate: 80,
      orderRate: 66.7,
      avgOrderValue: 5_000_000,
    }));
});
