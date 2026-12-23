import { normalizeEmail, normalizePhone } from './phone.helper';

describe('normalizePhone', () => {
  it.each([
    ['0912 345 678', '0912345678'],
    ['+84 912-345-678', '0912345678'],
    ['84912345678', '0912345678'],
    ['912345678', '0912345678'],
    ['(028) 3822 1234', '02838221234'],
  ])('%s → %s', (input, expected) => expect(normalizePhone(input)).toBe(expected));

  it('rỗng trả null', () => {
    expect(normalizePhone('')).toBeNull();
    expect(normalizePhone(undefined)).toBeNull();
    expect(normalizePhone('abc')).toBeNull();
  });
});

describe('normalizeEmail', () => {
  it('cắt khoảng trắng và viết thường', () =>
    expect(normalizeEmail('  An.Nguyen@Example.COM ')).toBe('an.nguyen@example.com'));
  it('rỗng trả null', () => expect(normalizeEmail('  ')).toBeNull());
});
