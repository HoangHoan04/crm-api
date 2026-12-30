import { planRoute, toMinutes } from './route-plan';

const at = (id: string, x: number, open?: number, close?: number) => ({
  id,
  lat: 10.7 + x / 100,
  lng: 106.7,
  open,
  close,
});
const o = { startAt: 480, speedKmh: 30, stayMinutes: 10, start: { lat: 10.7, lng: 106.7 } };

it('đi thẳng một mạch thay vì chạy qua chạy lại', () => {
  const r = planRoute([at('c', 3), at('a', 1), at('d', 4), at('b', 2)], o);
  expect(r.after.order).toEqual(['a', 'b', 'c', 'd']);
  expect(r.after.km).toBeLessThan(r.before.km);
});
it('nơi đóng cửa sớm được ghé trước', () => {
  const r = planRoute([at('a', 1), at('b', 2), at('xa', 6, 480, 500)], o);
  expect(r.after.order[0]).toBe('xa');
  expect(r.after.stops.every(s => s.late === 0)).toBe(true);
});
it('nơi mở muộn để sau, có chờ thì nói rõ', () => {
  const r = planRoute([at('muon', 1, 600), at('b', 2), at('c', 3)], o);
  expect(r.after.order[2]).toBe('muon');
  expect(r.after.stops[2].wait).toBeGreaterThan(0);
});
it('100 điểm vẫn nhanh', () => {
  const s = Array.from({ length: 100 }, (_, i) => ({
    id: String(i),
    lat: 10.7 + ((i * 37) % 100) / 500,
    lng: 106.6 + ((i * 61) % 100) / 500,
  }));
  const t = Date.now();
  const r = planRoute(s, o);
  expect(new Set(r.after.order).size).toBe(100);
  expect(r.after.km).toBeLessThan(r.before.km / 2);
  expect(Date.now() - t).toBeLessThan(4000);
});
it('đọc giờ', () => {
  expect(toMinutes('07:30')).toBe(450);
  expect(toMinutes(null)).toBeNull();
});
