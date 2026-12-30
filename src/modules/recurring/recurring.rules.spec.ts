import { dueToCall, firstIndexFrom, forecast, occurrence, runDecision } from './recurring.rules';

it('kỳ theo tuần, theo tháng, cuối tháng', () => {
  expect(occurrence('2027-01-04', 'week', 2, 3)).toBe('2027-02-15');
  expect([1, 2, 3].map(i => occurrence('2027-01-31', 'month', 1, i))).toEqual([
    '2027-02-28',
    '2027-03-31',
    '2027-04-30',
  ]);
  expect(occurrence('2027-11-30', 'month', 3, 1)).toBe('2028-02-29');
});
it('mở lại sau khi dừng thì bỏ các kỳ đã qua', () => {
  const r = { startDate: '2027-01-01', intervalUnit: 'week', intervalCount: 1 };
  expect(firstIndexFrom(r, '2027-01-20')).toBe(3);
  expect(firstIndexFrom(r, '2027-01-22')).toBe(3);
  expect(firstIndexFrom(r, '2026-12-01', 5)).toBe(5);
});
it('lập đơn đúng lúc, trễ quá ba ngày thì bỏ', () => {
  expect(runDecision('2027-01-10', 2, '2027-01-07')).toBe('wait');
  expect(runDecision('2027-01-10', 2, '2027-01-08')).toBe('create');
  expect(runDecision('2027-01-10', 2, '2027-01-13')).toBe('create');
  expect(runDecision('2027-01-10', 2, '2027-01-14')).toBe('skip');
});
it('dự đoán mua lại', () => {
  const b = (...d: string[]) => d.map(date => ({ date, qty: 2 }));
  expect(forecast(b('2027-01-01', '2027-02-01'))).toBeNull();
  const f = forecast(b('2027-01-01', '2027-01-31', '2027-03-02', '2027-04-01', '2027-05-01'))!;
  expect(f).toEqual({ intervalDays: 30, nextDate: '2027-05-31', confidence: 'high', usualQty: 2 });
  expect(forecast(b('2027-01-01', '2027-01-05', '2027-03-20', '2027-03-25'))!.confidence).toBe(
    'low',
  );
  expect(dueToCall(f, '2027-05-27', 3)).toBe(false);
  expect(dueToCall(f, '2027-05-28', 3)).toBe(true);
  expect(dueToCall(f, '2027-07-01', 3)).toBe(false);
});
