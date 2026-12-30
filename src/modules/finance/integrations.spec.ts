import { createHmac } from 'crypto';
import { invoiceJournal, paymentJournal } from './accounting.rules';
import {
  OpenItem,
  parseAmount,
  parseCsv,
  parseStatement,
  parseWhen,
  suggestMatches,
} from './bank.rules';
import { adjustmentStatement, splitInvoiceNo, viettelPayload } from './einvoice.provider';
import { verifySepay } from './sepay';

describe('Đọc sao kê', () => {
  it.each([
    ['1.250.000', 1250000],
    ['1,250,000.00', 1250000],
    ['1.250.000,50', 1250000.5],
    ['500,000', 500000],
    ['-200000', -200000],
    ['(200.000)', -200000],
    ['+ 5.000 VND', 5000],
    ['', 0],
    [75000, 75000],
  ])('số tiền %s', (a, b) => expect(parseAmount(a)).toBe(b));
  it('ngày', () => {
    expect(parseWhen('29/12/2026 08:05')).toBe('2026-12-29T08:05:00+07:00');
    expect(parseWhen('2026-12-29')).toBe('2026-12-29T00:00:00+07:00');
    expect(parseWhen('Số dư đầu kỳ')).toBeNull();
  });
  it('hai cột ghi nợ, ghi có; bỏ dòng số dư; dòng giống hệt nhau vẫn giữ đủ', () => {
    const g = [
      ['NGÂN HÀNG ABC'],
      ['STT', 'Ngày giao dịch', 'Tài khoản ghi có', 'Ghi nợ', 'Ghi có', 'Nội dung'],
      ['', 'Số dư đầu kỳ', '', '', '9.000.000', ''],
      ['1', '28/12/2026', '0123', '', '1.000.000', 'TT HDN2612-00001'],
      ['2', '28/12/2026', '0123', '', '1.000.000', 'TT HDN2612-00001'],
      ['3', '29/12/2026', '0123', '50.000', '', 'Phi'],
    ];
    const r = parseStatement(g);
    expect(r.map(x => [x.direction, x.amount])).toEqual([
      ['in', 1000000],
      ['in', 1000000],
      ['out', 50000],
    ]);
    expect(new Set(r.map(x => x.externalId)).size).toBe(3);
    expect(parseStatement(g)).toEqual(r);
  });
  it('một cột số tiền có dấu, cột "No." không bị hiểu là ghi nợ', () => {
    const r = parseStatement([
      ['No.', 'Transaction date', 'Amount', 'Description', 'Reference'],
      ['1', '2026-12-28', '-3,000', 'fee', 'FT1'],
      ['2', '2026-12-28', '7,000', 'in', 'FT2'],
    ]);
    expect(r.map(x => [x.direction, x.amount, x.referenceCode])).toEqual([
      ['out', 3000, 'FT1'],
      ['in', 7000, 'FT2'],
    ]);
  });
  it('không có tiêu đề thì báo lỗi', () => expect(() => parseStatement([['a']])).toThrow());
  it('CSV có dấu nháy và dấu chấm phẩy', () =>
    expect(parseCsv('\uFEFFa;"b;""c"""\r\n1;2')).toEqual([
      ['a', 'b;"c"'],
      ['1', '2'],
    ]));
});

describe('Gợi ý hóa đơn', () => {
  const inv = (o: Partial<OpenItem>): OpenItem => ({
    kind: 'invoice',
    id: 'i1',
    code: 'HDN2612-00001',
    customerId: 'c1',
    customerCode: 'KH2612-00001',
    customerName: 'Công ty TNHH Minh Phát',
    outstanding: 1000000,
    ...o,
  });
  const top = (content: string, amount: number, items: OpenItem[]) =>
    suggestMatches({ content, amount }, items)[0];
  it('ngân hàng bỏ dấu gạch vẫn nhận ra mã', () =>
    expect(top('CK HDN2612 00001 MINH PHAT', 1000000, [inv({})])).toMatchObject({
      confidence: 'high',
      invoiceId: 'i1',
    }));
  it('mã dài hơn không khớp nhầm mã ngắn', () =>
    expect(top('HDN2612000012', 5, [inv({})])).toBeUndefined());
  it('tiền nhiều hơn số còn nợ thì chỉ ở mức vừa', () =>
    expect(top('HDN2612-00001', 2000000, [inv({})]).confidence).toBe('medium'));
  it('nhận ra tên khách và tiền khớp', () =>
    expect(top('CONG TY TNHH MINH PHAT TT TIEN HANG', 1000000, [inv({})]).confidence).toBe(
      'medium',
    ));
  it('chỉ khớp tiền: một chứng từ thì mức thấp, hai chứng từ thì không gợi ý', () => {
    expect(top('chuyen tien', 1000000, [inv({})]).confidence).toBe('low');
    expect(top('chuyen tien', 1000000, [inv({}), inv({ id: 'i2', code: 'X' })])).toBeUndefined();
  });
});

describe('SePay', () => {
  const raw = Buffer.from('{"id":1}');
  const now = 1798500000_000;
  const sig = (ts: number) =>
    `sha256=${createHmac('sha256', 's').update(`${ts}.{"id":1}`).digest('hex')}`;
  afterEach(() => {
    delete process.env.SEPAY_WEBHOOK_SECRET;
    delete process.env.SEPAY_API_KEY;
  });
  it('chưa đặt khóa thì đóng', () =>
    expect(verifySepay({ authorization: 'Apikey ' }, raw, now)).toBe(false));
  it('chữ ký đúng, sai, quá giờ', () => {
    process.env.SEPAY_WEBHOOK_SECRET = 's';
    const ts = now / 1000;
    const head = (t: number, s: string) => ({
      'x-sepay-timestamp': `${t}`,
      'x-sepay-signature': s,
    });
    expect(verifySepay(head(ts, sig(ts)), raw, now)).toBe(true);
    expect(verifySepay(head(ts, sig(ts + 1)), raw, now)).toBe(false);
    expect(verifySepay(head(ts - 600, sig(ts - 600)), raw, now)).toBe(false);
  });
  it('khóa API', () => {
    process.env.SEPAY_API_KEY = 'k';
    expect(verifySepay({ authorization: 'Apikey k' }, raw, now)).toBe(true);
    expect(verifySepay({ authorization: 'Apikey x' }, raw, now)).toBe(false);
  });
});

describe('Hóa đơn điện tử', () => {
  const line = (taxRate: number, net: number) => ({
    name: 'A',
    qty: 1,
    unitPrice: net,
    netAmount: net,
    taxRate,
    taxAmount: (net * taxRate) / 100,
  });
  it('gộp thuế theo từng thuế suất, đổi thuế suất 0 theo cấu hình', () => {
    const p = viettelPayload(
      {
        reference: 'r',
        code: 'c',
        buyer: { company: true, code: 'KH', name: 'Cty', taxCode: '01' },
        paymentMethod: 'TM/CK',
        lines: [line(8, 100), line(8, 200), line(0, 50)],
        subtotal: 350,
        taxAmount: 24,
        total: 374,
      },
      '1/001',
      'C26TAA',
      -2,
    );
    expect(p.taxBreakdowns).toEqual([
      { taxPercentage: 8, taxableAmount: 300, taxAmount: 24 },
      { taxPercentage: -2, taxableAmount: 50, taxAmount: 0 },
    ]);
    expect(p.generalInvoiceInfo.transactionUuid).toBe('r');
    expect(p.buyerInfo).toMatchObject({ buyerLegalName: 'Cty', buyerTaxCode: '01' });
  });
  it('tách ký hiệu và số', () => {
    expect(splitInvoiceNo('C26TAA123', 'C26TAA')).toEqual({
      invoiceSymbol: 'C26TAA',
      invoiceNo: '123',
    });
    expect(splitInvoiceNo('123', '')).toEqual({ invoiceSymbol: undefined, invoiceNo: '123' });
  });
});

describe('Bút toán', () => {
  it('hóa đơn, hóa đơn giảm', () => {
    expect(invoiceJournal({ kind: 'invoice', subtotal: 100, taxAmount: 8 })).toMatchObject([
      { debit: '131', credit: '5111', amount: 100 },
      { debit: '131', credit: '33311', amount: 8 },
    ]);
    expect(invoiceJournal({ kind: 'credit_note', subtotal: 100, taxAmount: 0 })).toMatchObject([
      { debit: '5212', credit: '131', amount: 100 },
    ]);
  });
  it('thu, hoàn, bù trừ', () => {
    expect(paymentJournal({ kind: 'receipt', method: 'cash', amount: 5 })[0]).toMatchObject({
      debit: '1111',
      credit: '131',
    });
    expect(paymentJournal({ kind: 'refund', method: 'transfer', amount: -5 })[0]).toMatchObject({
      debit: '131',
      credit: '1121',
      amount: 5,
    });
    expect(paymentJournal({ kind: 'receipt', method: 'offset', amount: 5 })).toEqual([]);
  });
});

describe('Hóa đơn điều chỉnh gửi Viettel', () => {
  const original = {
    reference: 'o',
    invoiceNo: '15',
    invoiceSymbol: '1C26TAA',
    invoiceDate: '2026-12-01',
  };
  const req = (type: any, k = 1): any => ({
    reference: 'r',
    code: 'HDG1',
    buyer: { company: false, code: 'K', name: 'A' },
    paymentMethod: 'TM/CK',
    lines: [
      { name: 'X', qty: k, unitPrice: 100, netAmount: 100 * k, taxRate: 10, taxAmount: 10 * k },
    ],
    subtotal: 100 * k,
    taxAmount: 10 * k,
    total: 110 * k,
    adjustment: {
      type,
      reason: 'Sai giá',
      statement: adjustmentStatement(type, original),
      original,
    },
  });
  it('câu ghi trên hóa đơn', () => {
    expect(adjustmentStatement('decrease', original)).toBe(
      'Điều chỉnh cho hóa đơn Mẫu số 1 ký hiệu C26TAA số 15 ngày 01 tháng 12 năm 2026',
    );
    expect(adjustmentStatement('replace', original)).toMatch(/^Thay thế cho hóa đơn/);
  });
  it('điều chỉnh giảm mang số âm, thay thế là loại 3', () => {
    const d: any = viettelPayload(req('decrease', -1), '1/001', '1C26TAA', 0, 1);
    expect(d.generalInvoiceInfo).toMatchObject({
      adjustmentType: '5',
      adjustmentInvoiceType: '1',
      originalInvoiceId: '1C26TAA15',
    });
    expect(d.itemInfo[0]).toMatchObject({
      quantity: -1,
      itemTotalAmountWithoutTax: -100,
      isIncreaseItem: false,
    });
    const r: any = viettelPayload(req('replace'), '1/001', '1C26TAA', 0, 1);
    expect(r.generalInvoiceInfo.adjustmentType).toBe('3');
    expect(r.itemInfo[0].isIncreaseItem).toBeUndefined();
  });
});
