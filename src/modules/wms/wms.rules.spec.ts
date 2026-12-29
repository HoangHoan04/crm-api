import {
  applyCumulative,
  backoffSeconds,
  orderStatusAfter,
  returnNote,
  signEvent,
  verifyEvent,
} from './wms.rules';

describe('Nối Kho vận', () => {
  const goods = { id: 'a', qty: 5, deliveredQty: 0, isService: false };
  const service = { id: 'b', qty: 1, deliveredQty: 0, isService: true };

  it('số giao cộng dồn: gửi trùng không giao thêm, đảo phiếu thì trừ lại', () => {
    expect(applyCumulative([goods], [{ lineId: 'a', delivered: 2 }])).toEqual([
      { id: 'a', after: 2, change: 2 },
    ]);
    expect(
      applyCumulative([{ ...goods, deliveredQty: 2 }], [{ lineId: 'a', delivered: 2 }]),
    ).toEqual([]);
    expect(
      applyCumulative([{ ...goods, deliveredQty: 5 }], [{ lineId: 'a', delivered: 3 }]),
    ).toEqual([{ id: 'a', after: 3, change: -2 }]);
  });

  it('giao đủ hàng thì dòng dịch vụ xong theo, giao một phần thì chưa', () => {
    expect(applyCumulative([goods, service], [{ lineId: 'a', delivered: 4 }])).toHaveLength(1);
    expect(applyCumulative([goods, service], [{ lineId: 'a', delivered: 5 }])).toEqual([
      { id: 'a', after: 5, change: 5 },
      { id: 'b', after: 1, change: 1 },
    ]);
  });

  it('đơn đã đóng không mở lại, đơn đã hủy mà kho lỡ giao thành đóng', () => {
    expect(orderStatusAfter('confirmed', 'partial')).toBe('in_progress');
    expect(orderStatusAfter('completed', 'none')).toBe('confirmed');
    expect(orderStatusAfter('closed', 'full')).toBe('closed');
    expect(orderStatusAfter('cancelled', 'partial')).toBe('closed');
    expect(orderStatusAfter('cancelled', 'none')).toBe('cancelled');
  });

  it('chữ ký: sai khóa, sửa nội dung hoặc quá 5 phút đều bị từ chối', () => {
    process.env.WMS_SECRET = 'khoa';
    const body = Buffer.from('{"id":"1"}');
    const now = 1_800_000_000_000;
    const ts = String(now / 1000);
    const h = { 'x-event-timestamp': ts, 'x-event-signature': signEvent('khoa', ts, body) };
    expect(verifyEvent(h, body, now)).toBe(true);
    expect(verifyEvent(h, Buffer.from('{"id":"2"}'), now)).toBe(false);
    expect(verifyEvent(h, body, now + 301_000)).toBe(false);
    expect(verifyEvent({ ...h, 'x-event-signature': signEvent('khac', ts, body) }, body, now)).toBe(
      false,
    );
    delete process.env.WMS_SECRET;
    expect(verifyEvent(h, body, now)).toBe(false);
  });

  it('thử lại giãn dần, có mức trần', () => {
    expect([1, 2, 3, 9].map(n => backoffSeconds(n, 10, 600))).toEqual([10, 20, 40, 600]);
  });

  it('ghi kết quả kiểm hàng trả', () => {
    expect(
      returnNote({
        documents: ['PN1'],
        concluded: true,
        lines: [{ code: 'H1', qty: 3, resale: 2, repair: 0, supplier: 0, scrap: 1 }],
      }),
    ).toBe('Kho vận nhận hàng, phiếu PN1. H1: nhận 3 (bán lại 2, hủy 1)');
  });
});
