import { Injectable, NotFoundException } from '@nestjs/common';
import { UserDto } from '~/dto';
import { EInvoiceResult, InvoiceEntity } from '~/entities';
import { InvoiceRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import {
  adjustmentStatement,
  EInvoiceAdjustment,
  EInvoiceProvider,
  einvoiceProvider,
  EInvoiceRejected,
  EInvoiceRequest,
} from '../einvoice.provider';
import { FinanceBase } from './finance-base';
import { InvoiceService } from './invoice.service';

/** Dòng "đang gửi" quá lâu là do máy chủ dừng giữa chừng: coi như chưa rõ kết quả. */
const STALE_MINUTES = 5;

/**
 * Phát hành hóa đơn điện tử qua nhà cung cấp (NV-07).
 * Không bao giờ gửi lại khi chưa biết lần trước ra sao: tra theo mã đối chiếu trước, vì hóa đơn đã phát hành không xóa được.
 */
@Injectable()
export class EInvoiceService extends FinanceBase {
  constructor(
    private readonly repo: InvoiceRepo,
    private readonly invoices: InvoiceService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  config() {
    const p = einvoiceProvider();
    const missing = p ? p.missingConfig() : ['EINVOICE_PROVIDER'];
    return {
      data: { ready: !missing.length, missing, canPreview: !!p?.preview, canFile: !!p?.file },
    };
  }

  private provider(): EInvoiceProvider {
    const p = einvoiceProvider();
    const missing = p ? p.missingConfig() : ['EINVOICE_PROVIDER'];
    if (!p || missing.length) this.err('einvoice_not_configured', { keys: missing.join(', ') });
    return p;
  }

  private async load(id: string): Promise<InvoiceEntity> {
    const i = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { lines: { product: true } },
    });
    if (!i) throw new NotFoundException(this.i18n.commonTranslate('invoice_not_found'));
    return i;
  }

  private async request(i: InvoiceEntity): Promise<EInvoiceRequest> {
    const b = await this.invoices.buyerOrFail(i.customerId);
    const adjustment = await this.adjustment(i);
    const sign = i.kind === 'credit_note' ? -1 : 1;
    return {
      ...(adjustment && { adjustment }),
      reference: i.id!,
      code: i.code,
      buyer: {
        company: b.customerType === 'company',
        code: b.code,
        name: b.name,
        taxCode: b.taxCode ?? undefined,
        address: b.address ?? undefined,
        email: b.email ?? undefined,
        phone: b.phone ?? undefined,
      },
      paymentMethod: 'TM/CK',
      lines: (i.lines ?? [])
        .filter(l => !l.isDeleted)
        .map(l => ({
          itemCode: l.product?.code,
          name: l.description || l.product?.name || '',
          unit: l.product?.uomCode,
          qty: sign * Number(l.qty),
          unitPrice: Number(l.unitPrice),
          netAmount: sign * Number(l.netAmount),
          taxRate: Number(l.taxRate),
          taxAmount: sign * Number(l.taxAmount),
        })),
      subtotal: sign * Number(i.subtotal),
      taxAmount: sign * Number(i.taxAmount),
      total: sign * Number(i.total),
    };
  }

  /** Phần tham chiếu hóa đơn gốc; hóa đơn gốc phải có số rồi mới điều chỉnh được. */
  private async adjustment(i: InvoiceEntity): Promise<EInvoiceAdjustment | undefined> {
    if (i.kind === 'invoice' && !i.adjustmentType) return undefined;
    const o = i.originalInvoiceId
      ? await this.repo.findOne({ where: { id: i.originalInvoiceId } })
      : null;
    if (!o?.invoiceNo || !o.invoiceDate) this.err('invoice_original_not_issued');
    this.invoices.assertAdjustable(i, o);
    const original = {
      reference: o.id!,
      invoiceNo: o.invoiceNo,
      invoiceSymbol: o.invoiceSymbol ?? undefined,
      invoiceDate: o.invoiceDate,
    };
    const type = (i.adjustmentType ?? 'decrease') as EInvoiceAdjustment['type'];
    return {
      type,
      reason: i.adjustmentReason || 'Khách trả lại hàng',
      statement: adjustmentStatement(type, original),
      original,
    };
  }

  async publish(user: UserDto, id: string) {
    await this.invoices.assertAccountantPublic(user);
    const p = this.provider();
    const i = await this.load(id);
    if (i.status !== 'requested') this.err('invoice_bad_status');
    // Lần trước đã phát hành nhưng chưa ghi được vào CRM: chỉ ghi lại, không gửi.
    if (i.einvoiceResult) return this.record(user, id, i.einvoiceResult);
    const req = await this.request(i);

    // Giành quyền gửi bằng một câu lệnh, hai người bấm cùng lúc chỉ một người gửi được.
    const [rows] = await this.repo.query(
      `WITH cur AS (SELECT id, "einvoiceStatus" AS prev FROM invoices WHERE id = $1 FOR UPDATE)
       UPDATE invoices i SET "einvoiceStatus" = 'sending', "einvoiceSentAt" = now(), "einvoiceError" = NULL
         FROM cur WHERE i.id = cur.id AND i.status = 'requested' AND i."einvoiceResult" IS NULL
          AND (cur.prev IS NULL OR cur.prev IN ('failed','unknown')
               OR (cur.prev = 'sending' AND i."einvoiceSentAt" < now() - interval '${STALE_MINUTES} minutes'))
       RETURNING cur.prev`,
      [id],
    );
    if (!rows?.length) this.err('einvoice_sending');
    const uncertain = ['unknown', 'sending'].includes(rows[0].prev);

    let result: EInvoiceResult;
    try {
      result = (uncertain ? await p.lookup(id) : null) ?? (await p.issue(req));
    } catch (e: any) {
      // Lần trước chưa rõ mà lần tra này hỏng thì vẫn là chưa rõ, dù lỗi là từ chối đăng nhập.
      const rejected = e instanceof EInvoiceRejected && !uncertain;
      const reason = String(e?.message ?? e).slice(0, 400);
      await this.repo.update(id, {
        einvoiceStatus: rejected ? 'failed' : 'unknown',
        einvoiceError: reason,
      });
      this.err(rejected ? 'einvoice_failed' : 'einvoice_unknown', { reason });
    }
    // Lưu số trước khi ghi sổ: bước sau hỏng cũng không mất số hóa đơn đã phát hành.
    await this.repo.update(id, {
      einvoiceStatus: 'issued',
      einvoiceResult: result as any,
      einvoiceError: null,
    });
    await this.log(
      user,
      'InvoiceEntity',
      id,
      `Phát hành hóa đơn điện tử ${result.invoiceSymbol ?? ''}${result.invoiceNo}`,
    );
    return this.record(user, id, result);
  }

  private record(user: UserDto, id: string, r: EInvoiceResult) {
    return this.invoices.issue(user, id, {
      invoiceNo: r.invoiceNo,
      invoiceSymbol: r.invoiceSymbol,
      invoiceDate: r.invoiceDate,
    });
  }

  private async fetchFile(fn: () => Promise<{ filename: string; content: string }>) {
    try {
      return { data: { ...(await fn()), encoding: 'base64', mimeType: 'application/pdf' } };
    } catch (e: any) {
      return this.err('einvoice_failed', { reason: String(e?.message ?? e) });
    }
  }

  async preview(user: UserDto, id: string) {
    await this.invoices.assertAccountantPublic(user);
    const p = this.provider();
    const i = await this.load(id);
    if (i.status !== 'requested') this.err('invoice_bad_status');
    const req = await this.request(i);
    if (!p.preview) this.err('einvoice_failed', { reason: 'nhà cung cấp không có bản xem trước' });
    return this.fetchFile(() => p.preview!(req));
  }

  async file(user: UserDto, id: string) {
    await this.invoices.assertInvoiceScope(user, id);
    const p = this.provider();
    const i = await this.load(id);
    if (!i.einvoiceResult) this.err('invoice_bad_status');
    if (!p.file) this.err('einvoice_failed', { reason: 'nhà cung cấp không cho tải tệp' });
    return this.fetchFile(() => p.file!(i.einvoiceResult!));
  }
}
