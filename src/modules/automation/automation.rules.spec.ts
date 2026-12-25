import {
  abResult,
  attribute,
  pickVariant,
  render,
  shouldRun,
  validateVersion,
} from './automation.rules';

describe('validateVersion', () => {
  const ok = {
    trigger: { type: 'lead_created' },
    exitConditions: [{ type: 'purchased' }],
    steps: [{ type: 'send' as const, channel: 'email', body: 'x' }],
  };
  it('hợp lệ', () => expect(validateVersion(ok)).toBeNull());
  it('QT-89: thiếu điều kiện thoát thì không phát hành', () =>
    expect(validateVersion({ ...ok, exitConditions: [] })).toBe('automation_exit_required'));
  it('sự kiện theo ngày phải có số ngày', () =>
    expect(validateVersion({ ...ok, trigger: { type: 'no_purchase_days' } })).toBe(
      'automation_trigger_days_required',
    ));
  it('bước chờ phải có thời gian', () =>
    expect(validateVersion({ ...ok, steps: [{ type: 'wait' }, ...ok.steps] })).toBe(
      'automation_wait_required',
    ));
});

it('điều kiện bấm đường dẫn', () => {
  expect(shouldRun(undefined, false)).toBe(true);
  expect(shouldRun('clicked_last', false)).toBe(false);
  expect(shouldRun('not_clicked_last', false)).toBe(true);
});

it('render bỏ trống biến không có', () =>
  expect(render('Chào {{ten}}{{khong_co}}', { ten: 'An' })).toBe('Chào An'));

describe('A/B', () => {
  it('ổn định theo người và chia gần đều', () => {
    expect(pickVariant('t', 'u1')).toBe(pickVariant('t', 'u1'));
    const n = Array.from({ length: 2000 }, (_, i) => pickVariant('t', `u${i}`)).filter(
      v => v === 'A',
    ).length;
    expect(n).toBeGreaterThan(900);
    expect(n).toBeLessThan(1100);
  });
  it('QT-93: chưa đủ mẫu thì không trả tỷ lệ', () => {
    const r = abResult({ sent: 50, success: 20 }, { sent: 100, success: 10 }, 100);
    expect(r.ready).toBe(false);
    expect(r).not.toHaveProperty('rateA');
  });
  it('khác biệt rõ thì có mẫu thắng, gần nhau thì không', () => {
    expect(
      abResult({ sent: 1000, success: 150 }, { sent: 1000, success: 100 }, 1000),
    ).toMatchObject({
      ready: true,
      winner: 'A',
    });
    expect(
      abResult({ sent: 1000, success: 101 }, { sent: 1000, success: 100 }, 1000),
    ).toMatchObject({
      winner: 'none',
    });
  });
});

describe('attribute (QT-94)', () => {
  const t = [
    { key: 'b', at: '2026-02-01' },
    { key: 'a', at: '2026-01-01' },
    { key: 'b', at: '2026-03-01' },
  ];
  it('lần đầu, lần cuối, chia đều', () => {
    expect(attribute(t, 100, 'first')).toEqual({ a: 100 });
    expect(attribute(t, 100, 'last')).toEqual({ b: 100 });
    expect(attribute(t, 100, 'even')).toEqual({ a: 33, b: 67 });
  });
  it('không có lần chạm nào', () => expect(attribute([], 100, 'last')).toEqual({}));
});
