import { applyPromotions, inWindow, normalizeCoupon, PromoRule, spread } from './promotion.rules';

const rule = (o: Partial<PromoRule>): PromoRule => ({
  id: o.id ?? 'p',
  code: 'KM',
  name: 'KM',
  promoType: 'order',
  minAmount: 0,
  productIds: [],
  discountPercent: 0,
  discountAmount: 0,
  stackable: false,
  priority: 100,
  ...o,
});
const L = (productId: string, qty: number, amount: number) => ({ productId, qty, amount });
// 2026-12-30 là thứ tư; 10:00 giờ Việt Nam là 03:00 UTC
const at = (d: string, t: string) => new Date(`${d}T${t}:00+07:00`);

describe('thời gian áp dụng', () => {
  const p = { validFrom: '2026-12-01', validTo: '2026-12-31' };
  it('ngày cuối vẫn tính, hôm sau thì không', () => {
    expect(inWindow(p, at('2026-12-31', '23:59'))).toBe(true);
    expect(inWindow(p, at('2027-01-01', '00:00'))).toBe(false);
  });
  it('giờ vàng, giờ kết thúc không tính', () => {
    const h = { ...p, timeFrom: '17:00', timeTo: '19:00' };
    expect(inWindow(h, at('2026-12-30', '17:00'))).toBe(true);
    expect(inWindow(h, at('2026-12-30', '19:00'))).toBe(false);
  });
  it('khung qua nửa đêm tính theo ngày bắt đầu', () => {
    const h = { ...p, timeFrom: '22:00', timeTo: '02:00', weekdays: [4] };
    expect(inWindow(h, at('2026-12-31', '23:00'))).toBe(true);
    expect(inWindow(h, at('2027-01-01', '01:00'))).toBe(true);
    expect(inWindow(h, at('2026-12-31', '01:00'))).toBe(false);
    expect(inWindow(h, at('2026-12-31', '12:00'))).toBe(false);
  });
});

describe('giảm hóa đơn và hàng', () => {
  it('phần trăm có trần, chia hết vào các dòng', () => {
    const r = applyPromotions(
      [rule({ discountPercent: 10, maxDiscount: 100 })],
      [L('a', 1, 1000), L('b', 1, 2000), L('c', 3, 333.33)],
    );
    expect(r.total).toBe(100);
    expect(r.lineDiscounts.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 6);
  });
  it('chưa đủ tiền tối thiểu thì không giảm; giảm tiền không vượt tiền hàng', () => {
    expect(
      applyPromotions([rule({ discountAmount: 50, minAmount: 1000 })], [L('a', 1, 999)]).total,
    ).toBe(0);
    expect(applyPromotions([rule({ discountAmount: 5000 })], [L('a', 1, 999)]).total).toBe(999);
  });
  it('giảm theo đơn vị hàng chỉ trên hàng đã chọn', () => {
    const r = applyPromotions(
      [rule({ promoType: 'product', discountAmount: 10, productIds: ['a'] })],
      [L('a', 3, 300), L('b', 1, 100)],
    );
    expect(r.lineDiscounts).toEqual([30, 0]);
  });
});

describe('mua X tặng Y', () => {
  it('cùng hàng: mua 2 tặng 1', () => {
    const p = rule({ promoType: 'buy_get', buyQty: 2, getQty: 1 });
    expect(applyPromotions([p], [L('a', 7, 700)]).total).toBe(200);
    const short = applyPromotions([p], [L('a', 2, 200)]);
    expect(short.total).toBe(0);
    expect(short.hints).toEqual([{ promotionId: 'p', name: 'KM', productId: 'a', qty: 1 }]);
  });
  it('khác hàng: chưa có hàng tặng thì nhắc, có rồi thì miễn phí đúng số', () => {
    const p = rule({
      promoType: 'buy_get',
      buyQty: 2,
      getQty: 1,
      productIds: ['a'],
      getProductId: 'g',
    });
    expect(applyPromotions([p], [L('a', 4, 400)]).hints[0]).toMatchObject({
      productId: 'g',
      qty: 2,
    });
    expect(applyPromotions([p], [L('a', 4, 400), L('g', 3, 90)]).lineDiscounts).toEqual([0, 60]);
  });
  it('hàng tặng cũng là hàng phải mua thì không tính hai lần', () => {
    const p = rule({ promoType: 'buy_get', buyQty: 2, getQty: 1, getProductId: 'g' });
    expect(applyPromotions([p], [L('g', 2, 200)]).total).toBe(0);
    expect(applyPromotions([p], [L('a', 1, 50), L('g', 2, 200)]).total).toBe(100);
  });
});

describe('cộng chương trình', () => {
  it('chọn cách lợi nhất cho khách', () => {
    const rules = [
      rule({ id: '1', discountPercent: 5, stackable: true }),
      rule({ id: '2', promoType: 'product', discountPercent: 10, stackable: true }),
      rule({ id: '3', discountPercent: 12 }),
    ];
    const r = applyPromotions(rules, [L('a', 1, 1000)]);
    expect(r.applied.map(a => a.promotionId)).toEqual(['2', '1']);
    expect(r.total).toBe(145);
    expect(
      applyPromotions([...rules, rule({ id: '4', discountPercent: 20 })], [L('a', 1, 1000)])
        .applied[0].promotionId,
    ).toBe('4');
  });
});

it('chia tiền và chuẩn hóa mã', () => {
  expect(spread(10, [1, 1, 1, 0])).toEqual([3.33, 3.33, 3.34, 0]);
  expect(normalizeCoupon(' tet 2027 ')).toBe('TET2027');
});
