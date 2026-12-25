import { CLAIM_FLOW, warrantyExpiry } from './warranty.rules';

describe('warrantyExpiry', () => {
  it('cộng tháng bình thường', () => {
    expect(warrantyExpiry('2026-01-15', 12)).toBe('2027-01-15');
    expect(warrantyExpiry('2026-11-30', 3)).toBe('2027-02-28');
  });
  it('ngày cuối tháng không tràn sang tháng sau', () => {
    expect(warrantyExpiry('2026-01-31', 1)).toBe('2026-02-28');
    expect(warrantyExpiry('2027-08-31', 6)).toBe('2028-02-29');
  });
});

it('phiếu đã trả khách là bước cuối', () => {
  expect(CLAIM_FLOW.returned).toEqual([]);
  expect(CLAIM_FLOW.received).not.toContain('ready');
});
