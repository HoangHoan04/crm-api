import {
  agingBucket,
  allocate,
  billableLines,
  dueDateOf,
  invoiceStatus,
  outstandingOf,
  returnLine,
  sumLines,
} from './finance.rules';

// Ví dụ xuyên suốt: 20 máy × 12.000.000, chiết khấu 5% rồi 2%, thuế 10%.
const line = {
  id: 'l1',
  productId: 'p',
  description: 'Máy in',
  qty: 20,
  netAmount: 223_440_000,
  taxRate: 10,
  deliveredQty: 20,
  billedQty: 0,
};

describe('hóa đơn từ phần đã giao', () => {
  it('giao đủ 20 máy → hóa đơn 223.440.000 + thuế', () => {
    const ls = billableLines([line]);
    expect(ls[0].unitPrice).toBe(11_172_000);
    expect(sumLines(ls)).toEqual({
      subtotal: 223_440_000,
      taxAmount: 22_344_000,
      total: 245_784_000,
    });
  });
  it('giao 7 rồi 13 không lệch tổng', () => {
    const a = billableLines([{ ...line, deliveredQty: 7 }]);
    const b = billableLines([{ ...line, deliveredQty: 20, billedQty: 7 }]);
    expect(a[0].netAmount + b[0].netAmount).toBe(223_440_000);
  });
  it('chưa giao thì không lập', () =>
    expect(billableLines([{ ...line, deliveredQty: 0 }])).toEqual([]));
});

describe('trả hàng (QT-37, QT-38)', () => {
  it('ví dụ tài liệu: trả 2 máy theo giá thực 11.172.000 → 22.344.000, gồm thuế 24.578.400', () =>
    expect(returnLine(line, 0, 2)).toEqual({
      unitPrice: 11_172_000,
      netAmount: 22_344_000,
      taxAmount: 2_234_400,
      total: 24_578_400,
    }));
  it('không trả quá số đã giao', () =>
    expect(() => returnLine({ ...line, deliveredQty: 5 }, 4, 2)).toThrow(
      'return_exceeds_delivered',
    ));
});

describe('hạn và tuổi nợ', () => {
  it('30 ngày từ ngày hóa đơn', () =>
    expect(
      dueDateOf('invoice_date', 30, {
        orderDate: '2026-11-01',
        invoiceDate: '2026-11-20',
        deliveryDate: '2026-11-19',
      }),
    ).toBe('2026-12-20'));
  it('nhóm tuổi nợ', () => {
    expect(agingBucket('2026-12-28', '2026-12-23')).toBe('due_soon');
    expect(agingBucket('2027-01-30', '2026-12-23')).toBe('not_due');
    expect(agingBucket('2026-12-01', '2026-12-23')).toBe('d1_30');
    expect(agingBucket('2026-11-01', '2026-12-23')).toBe('d31_60');
    expect(agingBucket('2026-09-01', '2026-12-23')).toBe('over_60');
  });
});

describe('gắn tiền vào hóa đơn (QT-39)', () => {
  const inv = [
    { id: 'a', outstanding: 100, dueDate: '2026-12-01' },
    { id: 'b', outstanding: 50, dueDate: '2026-11-01' },
  ];
  it('tự động: hóa đơn đến hạn sớm trước, dư để trả trước', () =>
    expect(allocate(180, inv)).toEqual({
      allocations: [
        { invoiceId: 'b', amount: 50 },
        { invoiceId: 'a', amount: 100 },
      ],
      unallocated: 30,
    }));
  it('chỉ định, không tự động', () =>
    expect(allocate(80, inv, [{ invoiceId: 'a', amount: 60 }], false)).toEqual({
      allocations: [{ invoiceId: 'a', amount: 60 }],
      unallocated: 20,
    }));
  it('ví dụ tài liệu: phải thu sau trả hàng 253.545.600; đã thu 203.437.200 → còn 50.108.400', () => {
    const i = {
      total: 278_124_000,
      paidAmount: 203_437_200,
      creditedAmount: 24_578_400,
      status: 'partially_paid',
    };
    expect(outstandingOf(i)).toBe(50_108_400);
    expect(invoiceStatus(i)).toBe('partially_paid');
    expect(invoiceStatus({ ...i, paidAmount: 253_545_600 })).toBe('paid');
  });
});
