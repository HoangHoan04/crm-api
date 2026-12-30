import axios from 'axios';
import { EInvoiceResult } from '~/entities';

export interface EInvoiceRequest {
  /** Mã đối chiếu (id hóa đơn trong CRM): nhà cung cấp dùng để chống phát hành trùng. */
  reference: string;
  code: string;
  buyer: {
    company: boolean;
    code: string;
    name: string;
    taxCode?: string;
    address?: string;
    email?: string;
    phone?: string;
  };
  paymentMethod: string;
  lines: {
    itemCode?: string;
    name: string;
    unit?: string;
    qty: number;
    unitPrice: number;
    netAmount: number;
    taxRate: number;
    taxAmount: number;
  }[];
  subtotal: number;
  taxAmount: number;
  total: number;
  /** Chỉ có ở hóa đơn điều chỉnh, thay thế. Số lượng và tiền điều chỉnh giảm là số âm. */
  adjustment?: EInvoiceAdjustment;
}

export interface EInvoiceAdjustment {
  type: 'increase' | 'decrease' | 'info' | 'replace';
  reason: string;
  /** Câu bắt buộc ghi trên hóa đơn, ví dụ "Điều chỉnh cho hóa đơn Mẫu số… ký hiệu… số… ngày…". */
  statement: string;
  original: { reference: string; invoiceNo: string; invoiceSymbol?: string; invoiceDate: string };
}

/** Hóa đơn điều chỉnh, thay thế phải ghi rõ xử lý cho hóa đơn nào (Nghị định 254/2026). */
export function adjustmentStatement(
  type: string,
  o: { invoiceNo: string; invoiceSymbol?: string; invoiceDate: string },
) {
  const [y, m, d] = o.invoiceDate.slice(0, 10).split('-');
  // Ký hiệu đầy đủ như 1C26TAA: chữ số đầu là mẫu số.
  const f = o.invoiceSymbol?.match(/^(\d)([A-Z].*)$/);
  const where = f ? `Mẫu số ${f[1]} ký hiệu ${f[2]}` : `ký hiệu ${o.invoiceSymbol ?? ''}`;
  return `${type === 'replace' ? 'Thay thế' : 'Điều chỉnh'} cho hóa đơn ${where} số ${o.invoiceNo} ngày ${d} tháng ${m} năm ${y}`;
}

/** Nhà cung cấp trả lời rõ là không phát hành: sửa rồi gửi lại được. */
export class EInvoiceRejected extends Error {}
/** Không rõ đã phát hành hay chưa (mất mạng, quá giờ, lỗi máy chủ): phải tra trước khi gửi lại. */
export class EInvoiceUnknown extends Error {}

export interface EInvoiceProvider {
  missingConfig(): string[];
  issue(r: EInvoiceRequest): Promise<EInvoiceResult>;
  /** Tra theo mã đối chiếu; null là chắc chắn chưa phát hành. */
  lookup(reference: string): Promise<EInvoiceResult | null>;
  preview?(r: EInvoiceRequest): Promise<{ filename: string; content: string }>;
  file?(r: EInvoiceResult): Promise<{ filename: string; content: string }>;
}

const env = (k: string) => process.env[k]?.trim() || '';
const vnDate = (d: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
const r2 = (n: number) => Math.round(n * 100) / 100;

async function send(cfg: Parameters<typeof axios.request>[0]) {
  let res;
  try {
    // Tài liệu Viettel khuyến nghị chờ ít nhất 90 giây.
    res = await axios.request({ timeout: 95_000, validateStatus: () => true, ...cfg });
  } catch (e: any) {
    throw new EInvoiceUnknown(e?.code || 'mất kết nối');
  }
  const d = res.data;
  const why = String(d?.description || d?.message || d?.data || d?.errorCode || '').slice(0, 300);
  if (res.status >= 500) throw new EInvoiceUnknown(`máy chủ báo lỗi ${res.status} ${why}`.trim());
  return { status: res.status, data: d, why: why || `lỗi ${res.status}` };
}

/** Tách "C26TAA123" thành ký hiệu và số khi biết ký hiệu. */
export function splitInvoiceNo(full: string, series: string) {
  return series && full.startsWith(series)
    ? { invoiceSymbol: series, invoiceNo: full.slice(series.length) }
    : { invoiceSymbol: series || undefined, invoiceNo: full };
}

/** Nội dung gửi Viettel S-Invoice. Thuế suất 0 gửi theo EINVOICE_ZERO_VAT_CODE: 0, -2 (không chịu thuế) hoặc -1 (không kê khai). */
export function viettelPayload(
  r: EInvoiceRequest,
  template: string,
  series: string,
  zeroVat = 0,
  now = Date.now(),
) {
  const rate = (x: number) => (Number(x) === 0 ? zeroVat : Number(x));
  const tax = new Map<number, { taxableAmount: number; taxAmount: number }>();
  for (const l of r.lines) {
    const t = tax.get(rate(l.taxRate)) ?? { taxableAmount: 0, taxAmount: 0 };
    t.taxableAmount = r2(t.taxableAmount + l.netAmount);
    t.taxAmount = r2(t.taxAmount + l.taxAmount);
    tax.set(rate(l.taxRate), t);
  }
  return {
    generalInvoiceInfo: {
      invoiceType: '1',
      templateCode: template,
      invoiceSeries: series,
      currencyCode: 'VND',
      exchangeRate: 1,
      adjustmentType: !r.adjustment ? '1' : r.adjustment.type === 'replace' ? '3' : '5',
      ...(r.adjustment && {
        ...(r.adjustment.type !== 'replace' && {
          adjustmentInvoiceType: r.adjustment.type === 'info' ? '2' : '1',
        }),
        originalInvoiceId: `${r.adjustment.original.invoiceSymbol ?? ''}${r.adjustment.original.invoiceNo}`,
        originalInvoiceIssueDate: Date.parse(
          `${r.adjustment.original.invoiceDate.slice(0, 10)}T00:00:00+07:00`,
        ),
        originalTemplateCode: template,
        additionalReferenceDesc: r.adjustment.reason.slice(0, 225),
        additionalReferenceDate: now,
        invoiceNote: r.adjustment.statement,
      }),
      paymentStatus: true,
      cusGetInvoiceRight: true,
      transactionUuid: r.reference,
    },
    buyerInfo: {
      buyerCode: r.buyer.code,
      ...(r.buyer.company
        ? { buyerName: '', buyerLegalName: r.buyer.name, buyerTaxCode: r.buyer.taxCode }
        : { buyerName: r.buyer.name }),
      buyerAddressLine: r.buyer.address ?? '',
      buyerPhoneNumber: r.buyer.phone,
      buyerEmail: r.buyer.email,
    },
    payments: [{ paymentMethodName: r.paymentMethod }],
    itemInfo: r.lines.map((l, i) => ({
      lineNumber: i + 1,
      selection: 1,
      itemCode: l.itemCode,
      itemName: l.name,
      unitName: l.unit,
      quantity: l.qty,
      unitPrice: l.unitPrice,
      itemTotalAmountWithoutTax: l.netAmount,
      taxPercentage: rate(l.taxRate),
      taxAmount: l.taxAmount,
      ...(r.adjustment &&
        ['increase', 'decrease'].includes(r.adjustment.type) && {
          isIncreaseItem: r.adjustment.type === 'increase',
        }),
    })),
    summarizeInfo: {
      sumOfTotalLineAmountWithoutTax: r.subtotal,
      totalAmountWithoutTax: r.subtotal,
      totalTaxAmount: r.taxAmount,
      totalAmountWithTax: r.total,
      discountAmount: 0,
    },
    taxBreakdowns: [...tax].map(([taxPercentage, t]) => ({ taxPercentage, ...t })),
  };
}

export class ViettelProvider implements EInvoiceProvider {
  private token?: { value: string; until: number };
  missingConfig = () =>
    ['VIETTEL_USERNAME', 'VIETTEL_PASSWORD', 'VIETTEL_TEMPLATE_CODE', 'VIETTEL_INVOICE_SERIES']
      .map(k => `EINVOICE_${k}`)
      .filter(k => !env(k));

  private host = () => env('EINVOICE_VIETTEL_URL') || 'https://api-vinvoice.viettel.vn';
  private api = (p: string) => `${this.host()}/services/einvoiceapplication/api/InvoiceAPI/${p}`;
  private taxCode = () => env('EINVOICE_VIETTEL_TAX_CODE') || env('EINVOICE_VIETTEL_USERNAME');

  /** Đăng nhập hỏng thì chắc chắn chưa gửi hóa đơn nào, nên tính là bị từ chối. */
  private async headers() {
    if (!this.token || this.token.until < Date.now()) {
      let r;
      try {
        r = await send({
          method: 'POST',
          url: `${this.host()}/auth/login`,
          data: {
            username: env('EINVOICE_VIETTEL_USERNAME'),
            password: env('EINVOICE_VIETTEL_PASSWORD'),
          },
          timeout: 20_000,
        });
      } catch (e: any) {
        throw new EInvoiceRejected(`không đăng nhập được (${e.message})`);
      }
      if (!r.data?.access_token) throw new EInvoiceRejected(`không đăng nhập được: ${r.why}`);
      this.token = {
        value: r.data.access_token,
        until: Date.now() + Math.max(60, Number(r.data.expires_in || 300) - 60) * 1000,
      };
    }
    return { Authorization: `Bearer ${this.token.value}` };
  }

  private payload = (r: EInvoiceRequest) =>
    viettelPayload(
      r,
      env('EINVOICE_VIETTEL_TEMPLATE_CODE'),
      env('EINVOICE_VIETTEL_INVOICE_SERIES'),
      Number(env('EINVOICE_ZERO_VAT_CODE') || 0),
    );

  private result(x: any): EInvoiceResult {
    return {
      ...splitInvoiceNo(String(x.invoiceNo), env('EINVOICE_VIETTEL_INVOICE_SERIES')),
      invoiceDate: vnDate(x.issueDate ? new Date(Number(x.issueDate)) : new Date()),
      taxAuthorityCode: x.codeOfTax || undefined,
      lookupCode: x.reservationCode || undefined,
    };
  }

  async issue(r: EInvoiceRequest) {
    const headers = await this.headers();
    const x = await send({
      method: 'POST',
      url: this.api(`InvoiceWS/createInvoice/${this.taxCode()}`),
      data: this.payload(r),
      headers,
    });
    if (x.data?.result?.invoiceNo) return this.result(x.data.result);
    if (x.status === 401) this.token = undefined;
    if (x.status >= 400 || x.data?.errorCode) throw new EInvoiceRejected(x.why);
    // Trả 200 nhưng không có số hóa đơn: không được đoán.
    throw new EInvoiceUnknown('nhà cung cấp không trả số hóa đơn');
  }

  async lookup(reference: string) {
    const x = await send({
      method: 'POST',
      url: this.api('InvoiceWS/searchInvoiceByTransactionUuid'),
      data: new URLSearchParams({ supplierTaxCode: this.taxCode(), transactionUuid: reference }),
      headers: await this.headers(),
      timeout: 30_000,
    });
    const rows = Array.isArray(x.data?.result) ? x.data.result : [];
    const hit = rows.find((y: any) => y.invoiceNo);
    if (hit) return this.result(hit);
    // Chỉ kết luận "chưa có" khi câu trả lời rõ ràng, còn lại coi là chưa biết.
    if (x.status === 200 && !x.data?.errorCode && Array.isArray(x.data?.result)) return null;
    if (/NOT_FOUND/i.test(String(x.data?.errorCode ?? ''))) return null;
    if (x.status === 401) this.token = undefined;
    throw new EInvoiceUnknown(`không tra được: ${x.why}`);
  }

  private pdf(x: any, filename: string) {
    if (!x.data?.fileToBytes) throw new EInvoiceRejected(x.why);
    return { filename, content: String(x.data.fileToBytes) };
  }

  async preview(r: EInvoiceRequest) {
    const x = await send({
      method: 'POST',
      url: this.api(`InvoiceUtilsWS/createInvoiceDraftPreview/${this.taxCode()}`),
      data: this.payload(r),
      headers: await this.headers(),
    });
    return this.pdf(x, `xem-truoc-${r.code}.pdf`);
  }

  async file(r: EInvoiceResult) {
    const invoiceNo = `${r.invoiceSymbol ?? ''}${r.invoiceNo}`;
    const x = await send({
      method: 'POST',
      url: this.api('InvoiceUtilsWS/getInvoiceRepresentationFile'),
      data: {
        supplierTaxCode: this.taxCode(),
        invoiceNo,
        templateCode: env('EINVOICE_VIETTEL_TEMPLATE_CODE'),
        fileType: 'PDF',
      },
      headers: await this.headers(),
    });
    return this.pdf(x, `${invoiceNo.replace(/[^\w-]/g, '-')}.pdf`);
  }
}

/**
 * Cổng trung gian cho nhà cung cấp khác (VNPT, MISA, BKAV…).
 * POST <url> nhận EInvoiceRequest, trả { invoiceNo, invoiceSymbol, invoiceDate, taxAuthorityCode, lookupCode }.
 * GET <url>/<reference> trả cùng dạng, 404 nếu chưa phát hành. Gửi trùng reference phải trả lại hóa đơn cũ.
 */
export class GatewayProvider implements EInvoiceProvider {
  missingConfig = () => (env('EINVOICE_GATEWAY_URL') ? [] : ['EINVOICE_GATEWAY_URL']);
  private url = () => env('EINVOICE_GATEWAY_URL').replace(/\/$/, '');
  private headers = (): Record<string, string> =>
    env('EINVOICE_GATEWAY_TOKEN')
      ? { Authorization: `Bearer ${env('EINVOICE_GATEWAY_TOKEN')}` }
      : {};
  private result(d: any): EInvoiceResult {
    return {
      invoiceNo: String(d.invoiceNo),
      invoiceSymbol: d.invoiceSymbol || undefined,
      invoiceDate: /^\d{4}-\d{2}-\d{2}/.test(d.invoiceDate ?? '')
        ? d.invoiceDate.slice(0, 10)
        : vnDate(new Date()),
      taxAuthorityCode: d.taxAuthorityCode || undefined,
      lookupCode: d.lookupCode || undefined,
    };
  }
  async issue(r: EInvoiceRequest) {
    const x = await send({ method: 'POST', url: this.url(), data: r, headers: this.headers() });
    if (x.status >= 400) throw new EInvoiceRejected(x.why);
    if (!x.data?.invoiceNo) throw new EInvoiceUnknown('cổng không trả số hóa đơn');
    return this.result(x.data);
  }
  async lookup(reference: string) {
    const x = await send({
      method: 'GET',
      url: `${this.url()}/${reference}`,
      headers: this.headers(),
      timeout: 30_000,
    });
    if (x.status === 404) return null;
    if (x.status < 400 && x.data?.invoiceNo) return this.result(x.data);
    throw new EInvoiceUnknown(`không tra được: ${x.why}`);
  }
}

const PROVIDERS: Record<string, EInvoiceProvider> = {
  viettel: new ViettelProvider(),
  gateway: new GatewayProvider(),
};
export const einvoiceProvider = (): EInvoiceProvider | undefined =>
  PROVIDERS[env('EINVOICE_PROVIDER').toLowerCase()];
