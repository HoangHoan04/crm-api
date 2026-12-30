import { hashOf, pulledTime, toEvent } from './calendar.rules';

const at = (h: string) => new Date(`2027-01-05T${h}:00Z`);
const link = { startAt: at('02:00'), endAt: at('02:30') };

it('sự kiện: thời lượng mặc định 30 phút, dấu đổi khi nội dung đổi', () => {
  const a = { id: '1', activityType: 'call', subject: 'Chào giá', dueAt: at('02:00') };
  const e = toEvent(a, 'u');
  expect(e.title).toBe('Gọi điện: Chào giá');
  expect(e.end).toEqual(at('02:30'));
  expect(hashOf(e)).toBe(hashOf(toEvent({ ...a }, 'u')));
  expect(hashOf(e)).not.toBe(hashOf(toEvent({ ...a, location: 'Q1' }, 'u')));
});
it('dời giờ trên lịch thì CRM theo', () => {
  expect(
    pulledTime(link, { start: at('03:00'), end: at('04:00') }, { dueAt: at('02:00') }),
  ).toEqual({
    dueAt: at('03:00'),
    durationMinutes: 60,
  });
});
it('không đổi, hoặc CRM cũng đã đổi, thì giữ CRM', () => {
  expect(
    pulledTime(link, { start: at('02:00'), end: at('02:30') }, { dueAt: at('02:00') }),
  ).toBeNull();
  expect(
    pulledTime(link, { start: at('03:00'), end: at('03:30') }, { dueAt: at('05:00') }),
  ).toBeNull();
});
