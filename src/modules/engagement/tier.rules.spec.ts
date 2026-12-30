import { decideTier, nextTier } from './tier.rules';

const T = [
  { id: 'dong', minRevenue: 0 },
  { id: 'bac', minRevenue: 10 },
  { id: 'vang', minRevenue: 50 },
];
const d = (rev: number, cur?: string | null, hold?: string | null) =>
  decideTier(T, rev, cur, hold, '2027-01-10');

it('lên hạng ngay, kể cả nhảy bậc', () => {
  expect(d(60, 'dong', '2028-01-01')).toEqual({ tierId: 'vang', move: 'up' });
  expect(d(0, null)).toEqual({ tierId: 'dong', move: 'up' });
});
it('còn hạn giữ hạng thì chưa xuống', () => {
  expect(d(12, 'vang', '2027-01-10')).toEqual({ tierId: 'vang', move: 'keep' });
  expect(d(12, 'vang', '2027-01-09')).toEqual({ tierId: 'bac', move: 'down' });
});
it('hết hạn mà vẫn đủ thì gia hạn', () => {
  expect(d(55, 'vang', '2026-12-31')).toEqual({ tierId: 'vang', move: 'renew' });
});
it('không đạt hạng nào, hạng đã xóa', () => {
  const t = T.slice(1);
  expect(decideTier(t, 5, null, null, '2027-01-01')).toEqual({ tierId: null, move: 'keep' });
  expect(decideTier(t, 5, 'bac', '2026-01-01', '2027-01-01')).toEqual({
    tierId: null,
    move: 'down',
  });
  expect(d(12, 'da-xoa', '2030-01-01').tierId).toBe('bac');
});
it('còn thiếu bao nhiêu', () => {
  expect(nextTier(T, 12, 'bac')).toEqual({ id: 'vang', missing: 38 });
  expect(nextTier(T, 99, 'vang')).toBeNull();
});
