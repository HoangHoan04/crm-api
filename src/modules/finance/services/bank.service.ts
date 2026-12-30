import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Workbook } from 'exceljs';
import { SYSTEM_USER_ID } from '~/common/constants';
import { DefTransaction } from '~/common/core/decorator';
import { PaginationDto, UserDto } from '~/dto';
import { BankTransactionRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { OpenItem, parseCsv, parseStatement, parseWhen, suggestMatches } from '../bank.rules';
import { BankFilterDto, ConfirmBankTxDto, SepayEventDto } from '../dto';
import { FinanceBase, vnDate } from './finance-base';
import { InvoiceService } from './invoice.service';
import { PaymentQrService } from './payment-qr.service';
import { PaymentService } from './payment.service';

/** Giao dịch ngân hàng (NV-07): nhận từ SePay hoặc sao kê, gợi ý hóa đơn, kế toán xác nhận mới thành phiếu thu. */
@Injectable()
export class BankService extends FinanceBase {
  private readonly logger = new Logger(BankService.name);
  constructor(
    private readonly repo: BankTransactionRepo,
    private readonly payments: PaymentService,
    private readonly invoices: InvoiceService,
    private readonly qr: PaymentQrService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  // ---------- Nhận giao dịch ----------

  private async insertNew(row: Record<string, unknown>) {
    const r = await this.repo
      .createQueryBuilder()
      .insert()
      .values(row as any)
      .orIgnore()
      .returning('id')
      .execute();
    return ((r.raw as any[])[0]?.id as string | undefined) ?? null;
  }

  /** Cùng một giao dịch có thể đến từ cả SePay lẫn sao kê: so mã tham chiếu, tài khoản, số tiền, chiều. */
  private async known(source: string, account: string, ref: string | undefined, r: any) {
    if (!ref) return false;
    return (
      (await this.repo
        .createQueryBuilder('b')
        .where(
          `b."isDeleted" = false AND b.source <> :source AND b."accountNumber" = :account
           AND b."referenceCode" = :ref AND b.amount = :amount AND b.direction = :direction`,
          { source, account, ref, amount: r.amount, direction: r.direction },
        )
        .getCount()) > 0
    );
  }

  async sepay(dto: SepayEventDto) {
    const amount = Number(dto.transferAmount);
    const at = parseWhen(dto.transactionDate);
    const account = String(dto.accountNumber ?? '').replace(/\D/g, '');
    // Trả thành công cả khi bỏ qua, nếu không SePay sẽ gửi lại mãi.
    if (!(amount > 0) || !at || !account || !['in', 'out'].includes(dto.transferType))
      return { success: true };
    const direction = dto.transferType;
    const ref = dto.referenceCode?.trim().slice(0, 100) || undefined;
    if (!(await this.known('sepay', account, ref, { amount, direction }))) {
      const id = await this.insertNew({
        source: 'sepay',
        externalId: String(dto.id),
        bankName: dto.gateway?.slice(0, 100),
        accountNumber: account.slice(0, 50),
        transactedAt: new Date(at),
        direction,
        amount,
        content: String(dto.content || dto.description || '').slice(0, 1000),
        referenceCode: ref,
        createdBy: SYSTEM_USER_ID,
      });
      // Ghép hỏng thì giao dịch vẫn nằm ở hàng chờ cho kế toán, không được làm hỏng việc nhận.
      if (id && direction === 'in')
        await this.autoConfirm(id).catch(e =>
          this.logger.warn(`Không tự ghép được giao dịch ${id}: ${e?.message}`),
        );
    }
    return { success: true };
  }

  async importStatement(
    user: UserDto,
    file: { originalname: string; buffer: Buffer } | undefined,
    accountNumber: string,
    bankName?: string,
  ) {
    await this.invoices.assertAccountantPublic(user);
    const account = String(accountNumber ?? '').replace(/\D/g, '');
    if (!file) this.err('bank_file_invalid', { reason: 'chưa chọn tệp' });
    if (!account) this.err('bank_file_invalid', { reason: 'chưa nhập số tài khoản' });
    let rows: ReturnType<typeof parseStatement>;
    try {
      rows = parseStatement(await this.grid(file));
    } catch (e: any) {
      return this.err('bank_file_invalid', { reason: String(e?.message ?? e).slice(0, 200) });
    }
    if (!rows.length) this.err('bank_file_invalid', { reason: 'không có dòng giao dịch nào' });
    let created = 0;
    for (const r of rows) {
      if (await this.known('statement', account, r.referenceCode, r)) continue;
      if (
        await this.insertNew({
          ...r,
          transactedAt: new Date(r.transactedAt),
          source: 'statement',
          accountNumber: account.slice(0, 50),
          bankName: bankName?.slice(0, 100),
          createdBy: user.id,
        })
      )
        created++;
    }
    const skipped = rows.length - created;
    return {
      message: this.i18n.commonTranslate('bank_imported', { created, skipped }),
      data: { created, skipped },
    };
  }

  private async grid(file: { originalname: string; buffer: Buffer }): Promise<unknown[][]> {
    if (/\.csv$/i.test(file.originalname)) return parseCsv(file.buffer.toString('utf8'));
    if (!/\.xlsx$/i.test(file.originalname))
      throw new Error('chỉ nhận tệp .xlsx hoặc .csv (tệp .xls thì mở ra và lưu lại thành .xlsx)');
    const wb = new Workbook();
    await wb.xlsx.load(file.buffer as any);
    const out: unknown[][] = [];
    wb.worksheets[0]?.eachRow({ includeEmpty: true }, row => {
      const cells: unknown[] = [];
      for (let c = 1; c <= row.cellCount; c++) {
        const v: any = row.getCell(c).value;
        cells.push(
          v && typeof v === 'object' && !(v instanceof Date)
            ? (v.result ?? v.text ?? (v.richText ?? []).map((x: any) => x.text).join(''))
            : v,
        );
      }
      out.push(cells);
    });
    return out;
  }

  // ---------- Xem và xử lý ----------

  /** Hóa đơn còn nợ và đơn đã xác nhận chưa lập hóa đơn (có thể là tiền cọc). */
  private async openItems(): Promise<OpenItem[]> {
    const rows: any[] = await this.repo.query(
      `SELECT 'invoice' AS kind, i.id, i.code, i."invoiceNo", o.code AS "orderCode", c.id AS "customerId", c.code AS "customerCode",
              c.name AS "customerName", c."taxCode", c.phone, i.total - i."paidAmount" - i."creditedAmount" AS outstanding
         FROM invoices i JOIN customers c ON c.id = i."customerId" LEFT JOIN sales_orders o ON o.id = i."salesOrderId"
        WHERE i.kind = 'invoice' AND i.status IN ('issued','partially_paid') AND i."isDeleted" = false
          AND i.total - i."paidAmount" - i."creditedAmount" > 0
       UNION ALL
       SELECT 'order', o.id, o.code, NULL, NULL, c.id, c.code, c.name, c."taxCode", c.phone,
              o."grandTotal" - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p."salesOrderId" = o.id AND p.status = 'posted' AND p."isDeleted" = false), 0)
         FROM sales_orders o JOIN customers c ON c.id = o."customerId"
        WHERE o."isDeleted" = false AND o.status IN ('confirmed','on_hold','in_progress') AND o."billingStatus" = 'none'`,
    );
    return rows
      .map(r => ({ ...r, outstanding: Number(r.outstanding) }))
      .filter(r => r.outstanding > 0);
  }

  async pagination(user: UserDto, body: PaginationDto<BankFilterDto>) {
    await this.invoices.assertAccountantPublic(user);
    const { skip = 0, take = 20, where = {} as BankFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('b')
      .leftJoinAndSelect('b.payment', 'p')
      .leftJoinAndSelect('p.customer', 'c')
      .where('b."isDeleted" = false');
    if (where.status) qb.andWhere('b.status = :s', { s: where.status });
    if (where.direction) qb.andWhere('b.direction = :d', { d: where.direction });
    if (where.keyword)
      qb.andWhere('(b.content ILIKE :kw OR b."referenceCode" ILIKE :kw)', {
        kw: `%${where.keyword}%`,
      });
    const [data, total] = await qb
      .orderBy('b.transactedAt', 'DESC')
      .addOrderBy('b.id', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    const open = data.some(b => b.status === 'new' && b.direction === 'in')
      ? await this.openItems()
      : [];
    const refs = data.filter(b => b.status === 'new' && b.referenceCode).map(b => b.referenceCode);
    // Kế toán có thể đã ghi tay phiếu thu cho khoản này trước khi sao kê về.
    const typed: any[] = refs.length
      ? await this.repo.query(
          `SELECT code, reference, amount FROM payments WHERE reference = ANY($1) AND status = 'posted' AND "isDeleted" = false`,
          [refs],
        )
      : [];
    return {
      data: data.map(b => ({
        ...b,
        amount: Number(b.amount),
        suggestions:
          b.status === 'new' && b.direction === 'in'
            ? suggestMatches({ amount: Number(b.amount), content: b.content }, open)
            : [],
        existingPayment:
          typed.find(t => t.reference === b.referenceCode && Number(t.amount) === Number(b.amount))
            ?.code ?? null,
      })),
      total,
    };
  }

  private async lockNew(id: string) {
    const b = await this.repo
      .createQueryBuilder('b')
      .setLock('pessimistic_write')
      .where('b.id = :id AND b."isDeleted" = false', { id })
      .getOne();
    if (!b) throw new NotFoundException(this.i18n.commonTranslate('bank_tx_not_found'));
    return b;
  }

  /** Xác nhận: ghi phiếu thu và gắn hóa đơn trong cùng một giao dịch CSDL. */
  async confirm(user: UserDto, id: string, dto: ConfirmBankTxDto) {
    await this.invoices.assertAccountantPublic(user);
    return this.post(user, id, dto);
  }

  /**
   * Tự lập phiếu thu khi nội dung ghi đúng mã của đúng một chứng từ và tiền không vượt số còn nợ.
   * Chỉ cho giao dịch SePay báo về (có chữ ký), bật ở phần tài khoản VietQR. Ghép sai thì hủy phiếu thu như thường.
   */
  async autoConfirm(id: string) {
    if (!(await this.qr.account())?.autoConfirm) return;
    const b = (await this.repo.findOne({ where: { id } }))!;
    const hits = suggestMatches(
      { amount: Number(b.amount), content: b.content },
      await this.openItems(),
    ).filter(s => s.confidence === 'high');
    if (hits.length !== 1) return;
    const [h] = hits;
    await this.post({ id: SYSTEM_USER_ID, name: 'Tự động (SePay)' } as UserDto, id, {
      customerId: h.customerId,
      salesOrderId: h.salesOrderId,
      allocations: h.invoiceId ? [{ invoiceId: h.invoiceId, amount: Number(b.amount) }] : undefined,
      autoAllocate: false,
    });
  }

  @DefTransaction()
  async post(user: UserDto, id: string, dto: ConfirmBankTxDto) {
    const b = await this.lockNew(id);
    if (b.status !== 'new' || b.direction !== 'in') this.err('bank_tx_bad_status');
    const r = await this.payments.create(user, {
      customerId: dto.customerId,
      amount: Number(b.amount),
      receivedDate: vnDate(b.transactedAt),
      method: 'transfer',
      reference: b.referenceCode ?? undefined,
      note: b.content.slice(0, 500) || undefined,
      salesOrderId: dto.salesOrderId,
      allocations: dto.allocations,
      autoAllocate: dto.autoAllocate ?? false,
    });
    await this.repo.update(id, {
      status: 'matched',
      paymentId: r.data.id,
      updatedBy: user.id,
    });
    return r;
  }

  @DefTransaction()
  async ignore(user: UserDto, id: string, note: string) {
    await this.invoices.assertAccountantPublic(user);
    const b = await this.lockNew(id);
    if (b.status !== 'new') this.err('bank_tx_bad_status');
    await this.repo.update(id, { status: 'ignored', note, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('bank_tx_ignored') };
  }

  @DefTransaction()
  async restore(user: UserDto, id: string) {
    await this.invoices.assertAccountantPublic(user);
    const b = await this.lockNew(id);
    if (b.status !== 'ignored') this.err('bank_tx_bad_status');
    await this.repo.update(id, { status: 'new', note: null, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
