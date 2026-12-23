import {
  canApprove,
  computeDocument,
  deliveryStatusOf,
  evaluateCredit,
  maxDeliverable,
  requiredApprovalLevel,
} from './sales.rules';

const RULES = [
  { level: 0, maxDiscountPercent: 5 },
  { level: 1, maxDiscountPercent: 10, approverRoleCode: 'TRUONG_NHOM' },
  { level: 2, maxDiscountPercent: 15, approverRoleCode: 'GD_KINH_DOANH' },
  { level: 3, maxDiscountPercent: 100, approverRoleCode: 'GIAM_DOC' },
];

describe('computeDocument — ví dụ trong tài liệu nghiệp vụ', () => {
  // 20 máy in × 12tr, CK dòng 5%; 20 bộ mực × 1,5tr; CK đơn 2%; thuế 10%
  const doc = computeDocument(
    [
      { qty: 20, listPrice: 12_000_000, lineDiscountPercent: 5, taxRate: 10 },
      { qty: 20, listPrice: 1_500_000, taxRate: 10 },
    ],
    2,
  );

  it('khớp từng số', () => {
    expect(doc.grossAmount).toBe(270_000_000);
    expect(doc.lineDiscountAmount).toBe(12_000_000);
    expect(doc.orderDiscountAmount).toBe(5_160_000);
    expect(doc.netAmount).toBe(252_840_000);
    expect(doc.taxAmount).toBe(25_284_000);
    expect(doc.grandTotal).toBe(278_124_000);
    expect(doc.totalDiscountPercent).toBeCloseTo(6.3556, 3);
  });

  it('chiết khấu đơn phân bổ đủ về các dòng', () => {
    const allocated = doc.lines.reduce((s, l) => s + l.allocatedOrderDiscount, 0);
    expect(allocated).toBe(5_160_000);
    expect(doc.lines[0].allocatedOrderDiscount).toBe(4_560_000); // 228tr × 2%
    expect(doc.lines[0].effectiveUnitPrice).toBe(11_172_000);
  });

  it('cần trưởng nhóm duyệt dù từng loại chiết khấu đều ≤ 5% (QT-29)', () => {
    expect(requiredApprovalLevel(doc.totalDiscountPercent, doc.belowFloor, RULES)).toBe(1);
  });
});

describe('requiredApprovalLevel', () => {
  it.each([
    [0, 0],
    [5, 0],
    [5.01, 1],
    [10, 1],
    [12, 2],
    [15, 2],
    [20, 3],
  ])('%s%% → mức %s', (pct, level) => expect(requiredApprovalLevel(pct, false, RULES)).toBe(level));

  it('dưới giá sàn luôn lên mức cao nhất', () =>
    expect(requiredApprovalLevel(1, true, RULES)).toBe(3));
  it('chưa có ma trận thì không cần duyệt', () =>
    expect(requiredApprovalLevel(50, false, [])).toBe(0));

  it('phát hiện dưới giá sàn sau chiết khấu', () => {
    const d = computeDocument([
      { qty: 1, listPrice: 100, lineDiscountPercent: 20, taxRate: 0, floorPrice: 85 },
    ]);
    expect(d.belowFloor).toBe(true);
  });
});

describe('canApprove', () => {
  it('vai trò cấp cao duyệt được mức thấp hơn', () => {
    expect(canApprove(1, new Set(['GD_KINH_DOANH']), RULES)).toBe(true);
    expect(canApprove(2, new Set(['TRUONG_NHOM']), RULES)).toBe(false);
    expect(canApprove(3, new Set(), RULES, true)).toBe(true);
    expect(canApprove(0, new Set(), RULES)).toBe(true);
  });
});

describe('evaluateCredit (QT-33)', () => {
  it('chưa có hạn mức thì cho qua', () =>
    expect(evaluateCredit(null, 1e9, 1e9).outcome).toBe('ok'));
  it('trong hạn mức', () =>
    expect(evaluateCredit({ creditLimit: 100, controlLevel: 'block' }, 40, 60).outcome).toBe('ok'));
  it('vượt + block → tạm giữ', () =>
    expect(evaluateCredit({ creditLimit: 100, controlLevel: 'block' }, 50, 60).outcome).toBe(
      'hold',
    ));
  it('vượt + warn → cảnh báo', () =>
    expect(evaluateCredit({ creditLimit: 100, controlLevel: 'warn' }, 50, 60).outcome).toBe(
      'warn',
    ));
  it('allow → không kiểm tra', () =>
    expect(evaluateCredit({ creditLimit: 0, controlLevel: 'allow' }, 50, 60).outcome).toBe('ok'));
});

describe('giao hàng (QT-34, QT-06)', () => {
  it('giao dư tối đa', () => expect(maxDeliverable(100, 5)).toBe(105));
  it('trạng thái giao', () => {
    expect(deliveryStatusOf([{ qty: 10, deliveredQty: 0 }])).toBe('none');
    expect(
      deliveryStatusOf([
        { qty: 10, deliveredQty: 4 },
        { qty: 5, deliveredQty: 0 },
      ]),
    ).toBe('partial');
    expect(
      deliveryStatusOf([
        { qty: 10, deliveredQty: 10 },
        { qty: 5, deliveredQty: 6 },
      ]),
    ).toBe('full');
  });
});
