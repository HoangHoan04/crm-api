import {
  commissionLines,
  entryPeriod,
  pacing,
  periodRange,
  preTaxOf,
  quarterOf,
  validateSplits,
} from './performance.rules';

describe('hoa hồng (ví dụ xuyên suốt, bước 6)', () => {
  const inv = { subtotal: 252_840_000, total: 278_124_000 };
  it('đã thu 203.437.200 → trước thuế 184.942.909; 3% chia 70/30 = 3.883.801 và 1.664.486', () => {
    const base = preTaxOf(203_437_200, inv);
    expect(Math.round(base)).toBe(184_942_909);
    expect(
      commissionLines(base, 3, [
        { employeeId: 'a', sharePercent: 70 },
        { employeeId: 'b', sharePercent: 30 },
      ]).map(x => x.amount),
    ).toEqual([3_883_801, 1_664_486]);
  });
  it('thu hết sau trả 2 máy: 253.545.600 → trước thuế 230.496.000 → 6.914.880', () => {
    expect(Math.round(preTaxOf(253_545_600, inv))).toBe(230_496_000);
    expect(Math.round((preTaxOf(253_545_600, inv) * 3) / 100)).toBe(6_914_880);
  });
});

describe('chia đơn (QT-53)', () => {
  it('tổng 100%', () => {
    expect(
      validateSplits([
        { employeeId: 'a', sharePercent: 70 },
        { employeeId: 'b', sharePercent: 30 },
      ]),
    ).toBeNull();
    expect(
      validateSplits([
        { employeeId: 'a', sharePercent: 70 },
        { employeeId: 'b', sharePercent: 20 },
      ]),
    ).toBe('splits_not_100');
    expect(
      validateSplits([
        { employeeId: 'a', sharePercent: 50 },
        { employeeId: 'a', sharePercent: 50 },
      ]),
    ).toBe('splits_duplicate');
  });
});

describe('kỳ và tiến độ', () => {
  it('quý', () => {
    expect(quarterOf('2027-05-10')).toBe('2027-Q2');
    expect(periodRange('2027-Q1')).toEqual({ from: '2027-01-01', to: '2027-03-31' });
    expect(periodRange('2028-02')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
  });
  it('đạt 40% khi qua 50% thời gian là chậm', () =>
    expect(pacing(40, 100, '2027-04', '2027-04-15')).toEqual({
      achievedPercent: 40,
      timePercent: 50,
      onTrack: false,
    }));
  it('thu vào kỳ đã khóa thì ghi kỳ mở sau (QT-54)', () =>
    expect(entryPeriod('2026-12-30', new Set(['2026-12']))).toBe('2027-01'));
});
