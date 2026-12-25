import { hidesCost, stripCost } from './cost.helper';

describe('Ẩn giá vốn', () => {
  it('có một vai trò được xem thì vẫn xem được', () => {
    expect(hidesCost(new Set(['CSKH']))).toBe(true);
    expect(hidesCost(new Set(['CSKH', 'TRUONG_NHOM']))).toBe(false);
    expect(hidesCost(new Set(['VAI_TRO_KHAC']))).toBe(false);
  });
  it('bỏ trường giá vốn ở mọi tầng, giữ ngày và trường khác', () => {
    const d = new Date();
    expect(
      stripCost({
        data: [{ standardCost: 1, price: 2, at: d, product: { unitCost: 3, name: 'x' } }],
      }),
    ).toEqual({ data: [{ price: 2, at: d, product: { name: 'x' } }] });
  });
});
