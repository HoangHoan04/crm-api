import { createHmac } from 'crypto';
import { lazadaSign, lazadaStatus, lazadaTime, mapLazadaOrder } from './lazada.connector';
import { mapShopeeOrder, shopeeSign } from './shopee.connector';
import { mapTikiOrder, tikiStamp, tikiTime } from './tiki.connector';
import { mapTiktokOrder, tiktokSign } from './tiktok.connector';
import { readState, signState } from '../connect-state';
import { openJson, sealJson } from '~/common/helpers/secret-box.helper';

const h = (k: string, s: string) => createHmac('sha256', k).update(s).digest('hex');

describe('Chữ ký gọi sàn', () => {
  it('Shopee: mã đối tác + đường dẫn + giờ + mã truy cập + gian hàng', () =>
    expect(shopeeSign('k', '1', '/api/v2/x', 100, 'tok9')).toBe(h('k', '1/api/v2/x100tok9')));
  it('Lazada: tham số xếp theo tên, viết hoa', () =>
    expect(lazadaSign('k', '/orders/get', { b: 2, a: 1 })).toBe(
      h('k', '/orders/geta1b2').toUpperCase(),
    ));
  it('TikTok: bọc bằng khóa hai đầu, bỏ sign và access_token, cộng thân', () =>
    expect(tiktokSign('k', '/p', { b: 2, a: 1, sign: 'x', access_token: 'y' }, '{}')).toBe(
      h('k', 'k/pa1b2{}k'),
    ));
});

describe('Chuyển đơn của sàn', () => {
  it('Shopee: người bán giảm tính trên cả số lượng', () => {
    const o = mapShopeeOrder({
      order_sn: 'S1',
      create_time: 1798500000,
      order_status: 'READY_TO_SHIP',
      item_list: [
        {
          item_id: 5,
          model_id: 0,
          item_name: 'Áo',
          item_sku: 'AO',
          model_quantity_purchased: 10,
          model_original_price: 250000,
          model_discounted_price: 237500,
        },
      ],
    });
    expect(o).toMatchObject({ platformOrderNo: 'S1', status: 'new' });
    expect(o.lines[0]).toMatchObject({
      platformSku: 'AO',
      qty: 10,
      unitPrice: 250000,
      sellerDiscount: 125000,
      platformItemId: '5',
      platformModelId: undefined,
    });
  });
  it('Shopee: đang xin hủy thì không đổi trạng thái', () =>
    expect(
      mapShopeeOrder({ order_sn: 'S', create_time: 1, order_status: 'IN_CANCEL' }).status,
    ).toBeUndefined());
  it('Lazada: gộp dòng cùng mã, bỏ dòng hủy, lấy bước chậm nhất', () => {
    const it_ = (status: string, v = 0) => ({
      sku: 'A',
      name: 'A',
      item_price: 100,
      voucher_seller: v,
      status,
    });
    const o = mapLazadaOrder({ order_id: 7, created_at: '2026-12-29 10:00:00 +0700' }, [
      it_('shipped', 5),
      it_('packed'),
      it_('canceled'),
    ]);
    expect(o).toMatchObject({ orderedAt: '2026-12-29T03:00:00.000Z', status: 'ready_to_ship' });
    expect(o.lines).toHaveLength(1);
    expect(o.lines[0]).toMatchObject({ qty: 2, sellerDiscount: 5 });
    expect(lazadaStatus(['canceled', 'canceled'])).toBe('cancelled');
    expect(lazadaTime('2026-12-29 10:00:00 +07:00')).toBe('2026-12-29T03:00:00.000Z');
  });
  it('TikTok: mỗi đơn vị một dòng thì gộp lại', () => {
    const l = {
      product_id: '1',
      sku_id: '2',
      seller_sku: 'T',
      original_price: '90',
      seller_discount: '9',
    };
    const o = mapTiktokOrder({ id: '9', create_time: 1, status: 'IN_TRANSIT', line_items: [l, l] });
    expect(o.status).toBe('shipped');
    expect(o.lines).toEqual([
      expect.objectContaining({ qty: 2, unitPrice: 90, sellerDiscount: 18, platformModelId: '2' }),
    ]);
  });
  it('Tiki: giờ không kèm múi giờ là giờ Việt Nam', () => {
    expect(tikiTime('2026-12-29 07:00:00').toISOString()).toBe('2026-12-29T00:00:00.000Z');
    expect(tikiStamp(new Date('2026-12-29T00:00:00Z'))).toBe('2026-12-29 07:00:00');
    expect(
      mapTikiOrder({
        code: 'K',
        created_at: '2026-12-29 07:00:00',
        status: 'canceled',
        items: [{ qty: 2, price: 50, product: { id: 3, sku: 'K1', name: 'X' } }],
      }),
    ).toMatchObject({ status: 'cancelled', lines: [{ platformSku: 'K1', qty: 2, unitPrice: 50 }] });
  });
});

describe('Cấp quyền và giữ mã truy cập', () => {
  it('mã trạng thái đúng khóa, còn hạn thì đọc được gian hàng', () => {
    const s = signState('shop-1', 'k', 1000);
    expect(readState(s, 'k', 2000)).toBe('shop-1');
    expect(readState(s, 'khác', 2000)).toBeNull();
    expect(readState(s, 'k', 1000 + 16 * 60_000)).toBeNull();
    expect(readState(s.replace('shop-1', 'shop-2'), 'k', 2000)).toBeNull();
    expect(readState(s, '', 2000)).toBeNull();
  });
  it('mã truy cập được mã hóa và phát hiện bị sửa', () => {
    process.env.INTEGRATION_SECRET = 'x';
    const c = sealJson({ accessToken: 'bi-mat' });
    expect(Buffer.from(c, 'base64').toString('latin1')).not.toContain('bi-mat');
    expect(openJson(c)).toEqual({ accessToken: 'bi-mat' });
    const b = Buffer.from(c, 'base64');
    b[b.length - 1] ^= 1;
    expect(() => openJson(b.toString('base64'))).toThrow();
    delete process.env.INTEGRATION_SECRET;
  });
});
