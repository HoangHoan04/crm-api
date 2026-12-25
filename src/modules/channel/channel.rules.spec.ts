import {
  allocateRefund,
  canApplyStatus,
  distributorStats,
  expectedByMethod,
  mapPlatformStatus,
  marketplaceLine,
  matchSettlement,
  overlaps,
  posLine,
  settlePayments,
  stockToPush,
  varianceCheck,
  pickBonusScheme,
  suggestReplenishment,
} from './channel.rules';

describe('quầy (QT-64..69)', () => {
  it('KT-18: tiền hệ thống 14.900.000, đếm 14.850.000 → thiếu 50.000', () => {
    const e = expectedByMethod({
      opening: { cash: 2_000_000 },
      sales: { cash: 18_500_000 },
      refunds: { cash: 600_000 },
      cashIn: 0,
      cashOut: 5_000_000,
    });
    expect(e.cash).toBe(14_900_000);
    expect(varianceCheck(e.cash, 14_850_000, 20_000)).toEqual({
      difference: -50_000,
      needsReason: true,
    });
    expect(varianceCheck(e.cash, 14_850_000, 100_000).needsReason).toBe(false);
  });
  it('tiền thối chỉ từ tiền mặt', () => {
    expect(settlePayments(95_000, [{ method: 'cash', amount: 100_000 }])).toEqual({
      ok: true,
      paid: 100_000,
      change: 5_000,
    });
    expect(settlePayments(95_000, [{ method: 'card', amount: 100_000 }]).ok).toBe(false);
    expect(settlePayments(95_000, [{ method: 'cash', amount: 50_000 }]).ok).toBe(false);
  });
  it('QT-69: hoàn đúng hình thức đã trả', () => {
    const paid = [
      { method: 'cash', amount: 300_000 },
      { method: 'card', amount: 200_000 },
    ];
    expect(allocateRefund(250_000, paid)).toEqual([
      { method: 'card', amount: 200_000 },
      { method: 'cash', amount: 50_000 },
    ]);
    expect(allocateRefund(100_000, paid, { card: 200_000 })).toEqual([
      { method: 'cash', amount: 100_000 },
    ]);
  });
  it('thành tiền quầy cộng thuế sau giảm giá', () =>
    expect(posLine({ qty: 2, unitPrice: 100_000, discountAmount: 20_000, vatRate: 10 })).toEqual({
      gross: 200_000,
      net: 180_000,
      vatAmount: 18_000,
      lineTotal: 198_000,
    }));
});

describe('sàn (QT-71..76)', () => {
  it('KT-20: đã giao rồi mới nhận đang giao → giữ đã giao', () => {
    expect(canApplyStatus('delivered', 'shipped')).toBe(false);
    expect(canApplyStatus('shipped', 'delivered')).toBe(true);
  });
  it('không hủy sau khi đã giao vận chuyển', () => {
    expect(canApplyStatus('ready_to_ship', 'cancelled')).toBe(true);
    expect(canApplyStatus('shipped', 'cancelled')).toBe(false);
  });
  it('KT-21: sàn báo hoàn chỉ là đang hoàn', () =>
    expect(mapPlatformStatus('returned')).toBe('returning'));
  it('KT-22: đối soát ví dụ', () => {
    const l = marketplaceLine(10, 250_000, 125_000);
    expect(l).toEqual({ itemsAmount: 2_500_000, saleAmount: 2_375_000 });
    const fee = Math.round(l.saleAmount * 0.12);
    expect(fee).toBe(285_000);
    const line = {
      saleAmount: 2_375_000,
      platformFee: fee,
      shippingFee: 0,
      otherFee: 0,
      netAmount: 2_090_000,
    };
    expect(matchSettlement(line, { saleAmount: 2_375_000, status: 'delivered' })).toBe('matched');
    expect(matchSettlement(line, { saleAmount: 2_500_000, status: 'delivered' })).toBe(
      'amount_mismatch',
    );
    expect(
      matchSettlement(
        { ...line, netAmount: 2_100_000 },
        { saleAmount: 2_375_000, status: 'delivered' },
      ),
    ).toBe('net_mismatch');
    expect(matchSettlement(line, null)).toBe('order_not_found');
  });
  it('QT-75: tồn ≤ ngưỡng đẩy 0', () => {
    expect(stockToPush(5, 100, 5)).toBe(0);
    expect(stockToPush(100, 80, 5)).toBe(80);
    expect(stockToPush(100, 80, 5, 3)).toBe(26);
  });
});

describe('nhà phân phối (QT-79..80)', () => {
  it('ví dụ tài liệu: tồn 83, bán ra/nhập 74,7%, 17,5 ngày tồn', () => {
    expect(
      distributorStats({
        opening: 40,
        sellIn: 200,
        returnToCompany: 10,
        sellOut: 150,
        outletReturn: 8,
        adjustment: -5,
        days: 30,
      }),
    ).toEqual({
      closing: 83,
      netOut: 142,
      netIn: 190,
      sellThrough: 74.7,
      daysOfStock: 17.5,
    });
  });
  it('khoảng thời gian giao nhau', () => {
    expect(overlaps('2026-01-01', null, '2026-06-01', '2026-12-31')).toBe(true);
    expect(overlaps('2026-01-01', '2026-05-31', '2026-06-01', null)).toBe(false);
  });
});

describe('Đề xuất nhập và thưởng nhà phân phối', () => {
  const base = { netSellOut: 90, days: 30, stock: 20, inTransit: 10, targetDays: 20 };
  it('đủ số ngày mục tiêu, trừ tồn và hàng đang về', () => {
    expect(suggestReplenishment(base)).toEqual({ perDay: 3, suggested: 30 });
    expect(suggestReplenishment({ ...base, stock: 100 }).suggested).toBe(0);
    expect(
      suggestReplenishment({ ...base, netSellOut: -5, stock: 0, inTransit: 0 }).suggested,
    ).toBe(0);
  });
  it('chọn bậc cao nhất đạt được', () => {
    const s = [{ minSellOut: 100 }, { minSellOut: 500 }];
    expect(pickBonusScheme(s, 499)?.minSellOut).toBe(100);
    expect(pickBonusScheme(s, 500)?.minSellOut).toBe(500);
    expect(pickBonusScheme(s, 99)).toBeNull();
    expect(pickBonusScheme([{ minSellOut: 0 }], 0)).toBeNull();
  });
});
