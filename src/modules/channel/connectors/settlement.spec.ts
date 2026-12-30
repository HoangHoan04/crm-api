import {
  lazadaPeriod,
  lazadaSettlements,
  mergeLines,
  shopeeSettlementLine,
  tiktokSettlementLine,
} from './settlement';

const balanced = (l: any) =>
  expect(l.saleAmount - l.platformFee - l.shippingFee - l.otherFee).toBeCloseTo(l.netAmount, 2);

describe('Bảng sàn trả tiền', () => {
  it('Shopee: tách phí, phần mã giảm giá của người bán vào phí khác', () => {
    const l = shopeeSettlementLine('S1', {
      original_price: 200000,
      seller_discount: 20000,
      voucher_from_seller: 5000,
      commission_fee: 9000,
      service_fee: 3000,
      seller_transaction_fee: 4500,
      actual_shipping_fee: 30000,
      buyer_paid_shipping_fee: 10000,
      shopee_shipping_rebate: 20000,
      escrow_amount: 158500,
    });
    expect(l).toMatchObject({
      saleAmount: 180000,
      platformFee: 16500,
      shippingFee: 0,
      otherFee: 5000,
      netAmount: 158500,
    });
    balanced(l);
  });
  it('TikTok: khoản trừ là số âm; đơn hoàn giữ giá trị bán và ghi hoàn vào phí khác', () => {
    const l = tiktokSettlementLine({
      type: 'ORDER',
      order_id: '9',
      revenue_amount: '0',
      revenue_breakdown: {
        subtotal_before_discount_amount: '195000',
        seller_discount_amount: '-96000',
        refund_subtotal_before_discount_amount: '-195000',
        seller_discount_refund_amount: '96000',
      },
      fee_tax_amount: '-2000',
      shipping_cost_amount: '-3000',
      settlement_amount: '-5000',
    });
    expect(l).toMatchObject({
      saleAmount: 99000,
      platformFee: 2000,
      shippingFee: 3000,
      otherFee: 99000,
      netAmount: -5000,
    });
    balanced(l);
  });
  it('gộp nhiều khoản của một đơn', () => {
    const m = mergeLines([
      tiktokSettlementLine({ order_id: 'A', revenue_amount: 100, settlement_amount: 100 }),
      tiktokSettlementLine({ type: 'X', order_id: 'A', settlement_amount: -10 }),
    ]);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ saleAmount: 100, otherFee: 10, netAmount: 90 });
  });
  it('Lazada: đọc kỳ', () => {
    expect(lazadaPeriod('11 May 2016 - 17 May 2016')).toEqual(['2016-05-11', '2016-05-17']);
    expect(lazadaPeriod('')).toBeNull();
  });
  it('Lazada: gom theo kỳ và đơn, bỏ kỳ chưa đóng, chưa trả hoặc bị cắt đầu', () => {
    const row = (statement: string, fee_name: string, amount: string, paid_status = 'Paid') => ({
      statement,
      fee_name,
      amount,
      paid_status,
      order_no: '1',
    });
    const a = '07 Dec 2026 - 13 Dec 2026';
    const out = lazadaSettlements(
      [
        row(a, 'Item Price Credit', '1,000.00'),
        row(a, 'Promotional Charges Vouchers', '-100.00'),
        row(a, 'Commission', '-50.00'),
        row(a, 'Shipping Fee (Paid By Customer)', '20.00'),
        row('21 Dec 2026 - 27 Dec 2026', 'Commission', '-1', 'Not paid'),
        row('28 Dec 2026 - 03 Jan 2027', 'Commission', '-1'),
        row('23 Nov 2026 - 29 Nov 2026', 'Commission', '-1'),
      ],
      '2026-11-30',
      '2026-12-30',
    );
    expect(out).toHaveLength(1);
    expect(out[0].lines).toEqual([
      {
        platformOrderNo: '1',
        saleAmount: 900,
        platformFee: 50,
        shippingFee: -20,
        otherFee: 0,
        netAmount: 870,
      },
    ]);
  });
});
