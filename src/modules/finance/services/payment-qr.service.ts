import { Injectable, NotFoundException } from '@nestjs/common';
import { toDataURL } from 'qrcode';
import { inScope } from '~/common/helpers/scope.helper';
import { UserDto } from '~/dto';
import { AppSettingRepo, InvoiceRepo, SalesOrderRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { QrAccountDto } from '../dto';
import { outstandingOf, r2 } from '../finance.rules';
import { QrAccount, qrContent, vietQr } from '../vietqr';
import { FinanceBase, SYSTEM_ID } from './finance-base';
import { InvoiceService } from './invoice.service';

const KEY = 'VIETQR_ACCOUNT';

/** Mã VietQR cho hóa đơn và đơn hàng (K-01). */
@Injectable()
export class PaymentQrService extends FinanceBase {
  constructor(
    private readonly settings: AppSettingRepo,
    private readonly invoices: InvoiceRepo,
    private readonly orders: SalesOrderRepo,
    private readonly invoiceService: InvoiceService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  async account(): Promise<QrAccount | null> {
    const s = await this.settings.findOne({ where: { settingKey: KEY, isDeleted: false } });
    return s?.value ? (JSON.parse(s.value) as QrAccount) : null;
  }

  async saveAccount(user: UserDto, dto: QrAccountDto) {
    await this.invoiceService.assertAccountantPublic(user);
    const value = JSON.stringify({ ...dto, accountName: dto.accountName.toUpperCase() });
    const s = await this.settings.findOne({ where: { settingKey: KEY } });
    if (s) await this.settings.update(s.id!, { value, updatedBy: user.id });
    else
      await this.settings.insert({
        settingKey: KEY,
        tab: 'payment',
        fieldType: 'json',
        value,
        createdBy: user.id || SYSTEM_ID,
      } as any);
    // Đổi tài khoản nhận tiền là việc nhạy cảm, phải để lại dấu vết.
    await this.log(
      user,
      'AppSettingEntity',
      s?.id ?? user.id,
      `Đổi tài khoản nhận tiền VietQR: ${dto.bankBin} ${dto.accountNo} ${dto.accountName}`,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  private async build(amount: number, content: string) {
    const a = await this.account();
    if (!a) return { data: null };
    const payload = vietQr(a, amount, content);
    return {
      data: {
        payload,
        image: await toDataURL(payload, { margin: 1, width: 480, errorCorrectionLevel: 'M' }),
        amount: Math.round(amount),
        content: qrContent(content),
        bankBin: a.bankBin,
        accountNo: a.accountNo,
        accountName: a.accountName,
      },
    };
  }

  async forInvoice(user: UserDto, id: string) {
    await this.invoiceService.assertInvoiceScope(user, id);
    return this.qrOf(id);
  }

  /** Khách tự quét mã trên cổng: hóa đơn phải là của chính khách. */
  async forOwner(customerId: string, id: string) {
    if (!(await this.invoices.count({ where: { id, customerId, isDeleted: false } })))
      throw new NotFoundException(this.i18n.commonTranslate('invoice_not_found'));
    return this.qrOf(id);
  }

  private async qrOf(id: string) {
    const i = (await this.invoices.findOne({ where: { id } }))!;
    const left = outstandingOf(i);
    if (i.status === 'requested' || left <= 0) return { data: null };
    return this.build(left, i.code);
  }

  /** Phần còn phải trả của đơn chưa lập hóa đơn; đã có hóa đơn thì quét mã trên hóa đơn. */
  async forOrder(user: UserDto, id: string, amount?: number) {
    const o = await this.orders.findOne({ where: { id, isDeleted: false } });
    if (!o || !(await inScope(this.orders.manager, user, o.ownerEmployeeId)))
      throw new NotFoundException(this.i18n.commonTranslate('order_not_found'));
    if (!['confirmed', 'on_hold', 'in_progress'].includes(o.status) || o.billingStatus !== 'none')
      return { data: null };
    const [p] = await this.orders.query(
      `SELECT COALESCE(SUM(amount),0) AS s FROM payments WHERE "salesOrderId" = $1 AND status = 'posted' AND "isDeleted" = false`,
      [id],
    );
    const left = r2(Number(o.grandTotal) - Number(p.s));
    if (left <= 0) return { data: null };
    return this.build(amount && amount > 0 ? Math.min(amount, left) : left, o.code);
  }
}
