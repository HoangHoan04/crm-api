import { formatNumber, periodKeyOf } from './number-series.rules';

describe('Đánh số chứng từ', () => {
  it('kỳ theo yyMM', () => {
    expect(periodKeyOf(new Date(2026, 11, 23))).toBe('2612');
    expect(periodKeyOf(new Date(2027, 0, 1))).toBe('2701');
  });
  it('định dạng PREFIX + kỳ + số', () => {
    expect(formatNumber('TN', '2612', 1, 5)).toBe('TN2612-00001');
    expect(formatNumber('CH', '2701', 123, 5)).toBe('CH2701-00123');
  });
});
