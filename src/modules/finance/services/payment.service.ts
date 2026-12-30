import { BusinessException } from '~/common/systems/exceptions';
import { Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { applyScope, customerInScope, inScope } from '~/common/helpers/scope.helper';
import { PaginationDto, UserDto } from '~/dto';
import { InvoiceRepo, PaymentAllocationRepo, PaymentRepo, SalesOrderRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { LoyaltyService } from '../../engagement/services/loyalty.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { AllocatePaymentDto, CreatePaymentDto, PaymentFilterDto } from '../dto';
import { allocate, COUNTED_INVOICE, invoiceStatus, outstandingOf, r2 } from '../finance.rules';
import { FinanceBase, SYSTEM_ID, vnDate } from './finance-base';

/** Phiếu thu và gắn tiền vào hóa đơn (QT-39). Tiền chưa rõ để ở trả trước của khách. */
@Injectable()
export class PaymentService extends FinanceBase {
  constructor(
    private readonly repo: PaymentRepo,
    private readonly allocations: PaymentAllocationRepo,
    private readonly invoices: InvoiceRepo,
    private readonly orders: SalesOrderRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly loyalty: LoyaltyService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  /** Hóa đơn đang mở (đã lập, còn phải thu) của khách. */
  async openInvoices(customerId: string, salesOrderId?: string) {
    const qb = this.invoices
      .createQueryBuilder('i')
      .where(
        `i."customerId" = :c AND i.kind = 'invoice' AND i.status IN ('issued','partially_paid') AND i."isDeleted" = false`,
        { c: customerId },
      );
    if (salesOrderId) qb.andWhere('i."salesOrderId" = :o', { o: salesOrderId });
    const rows = await qb.getMany();
    return rows
      .map(i => ({ id: i.id, outstanding: outstandingOf(i), dueDate: i.dueDate, inv: i }))
      .filter(i => i.outstanding > 0);
  }

  /** Ghi một dòng gắn tiền (âm = hoàn tiền) và cập nhật hóa đơn, phiếu thu. */
  async applyAllocation(
    userId: string,
    paymentId: string,
    invoiceId: string,
    amount: number,
    date = vnDate(),
  ) {
    await this.allocations.insert({
      paymentId,
      invoiceId,
      amount,
      allocatedDate: date,
      createdBy: userId,
    } as any);
    const inv = (await this.invoices.findOne({ where: { id: invoiceId } }))!;
    const paidAmount = r2(Number(inv.paidAmount) + amount);
    await this.invoices.update(invoiceId, {
      paidAmount,
      status: invoiceStatus({ ...inv, paidAmount }),
    });
    if (inv.salesOrderId && amount > 0) await this.maybeEarnPoints(inv.salesOrderId);
  }

  /** Tích điểm khi đơn đã giao đủ và thu đủ (QT-50). */
  async maybeEarnPoints(orderId: string) {
    const o = await this.orders.findOne({ where: { id: orderId } });
    if (!o || o.deliveryStatus !== 'full' || o.billingStatus !== 'full') return;
    const [r] = await this.invoices.query(
      `SELECT COALESCE(SUM(CASE WHEN kind = 'invoice' THEN total - "paidAmount" - "creditedAmount" ELSE 0 END),0) AS open,
              COALESCE(SUM(CASE WHEN kind = 'invoice' THEN subtotal ELSE -subtotal END),0) AS net
         FROM invoices i WHERE "salesOrderId" = $1 AND ${COUNTED_INVOICE} AND "isDeleted" = false`,
      [orderId],
    );
    if (Number(r.open) > 0.004) return;
    await this.loyalty.earn(o.customerId, Number(r.net), 'sales_order', o.id, `Đơn ${o.code}`);
  }

  private async allocateInto(
    userId: string,
    paymentId: string,
    customerId: string,
    available: number,
    explicit?: { invoiceId: string; amount: number }[],
    auto = true,
    onlyOrderId?: string,
  ) {
    const open = await this.openInvoices(customerId, onlyOrderId);
    let plan: ReturnType<typeof allocate>;
    try {
      plan = allocate(available, open, explicit, auto);
    } catch {
      this.err('payment_invoice_not_open');
    }
    for (const a of plan.allocations)
      await this.applyAllocation(userId, paymentId, a.invoiceId, a.amount);
    await this.repo.update(paymentId, { unallocatedAmount: plan.unallocated });
    return plan;
  }

  /** Kế toán ghi mọi phiếu thu; người bán chỉ ghi được tiền cọc cho đơn mình phụ trách. */
  async assertCanRecord(user: UserDto, dto: CreatePaymentDto) {
    if (await this.isAccountant(user)) return;
    const o = dto.salesOrderId
      ? await this.orders.findOne({ where: { id: dto.salesOrderId, isDeleted: false } })
      : null;
    if (
      !o ||
      o.customerId !== dto.customerId ||
      !(await inScope(this.repo.manager, user, o.ownerEmployeeId))
    )
      this.err('payment_accountant_only');
  }
  async assertAccountant(user: UserDto) {
    if (!(await this.isAccountant(user))) this.err('payment_accountant_only');
  }
  private async isAccountant(user: UserDto) {
    if (user.isAdmin) return true;
    const roles = await getRoleCodes(this.repo.manager, user.id);
    return ['KE_TOAN_CONG_NO', 'GIAM_DOC'].some(r => roles.has(r));
  }
  async assertScope(user: UserDto, customerId: string) {
    if (!(await customerInScope(this.repo.manager, user, customerId)))
      throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
  }

  /** Hóa đơn bị thay thế: tiền đã gắn chuyển sang hóa đơn mới, giữ ngày thu và hoa hồng. */
  async moveAllocations(fromInvoiceId: string, toInvoiceId: string) {
    await this.allocations.update(
      { invoiceId: fromInvoiceId, isDeleted: false },
      { invoiceId: toInvoiceId },
    );
  }

  @DefTransaction()
  async create(user: UserDto, dto: CreatePaymentDto) {
    const code = await this.numberSeries.next('payment');
    const id = uuidv4();
    await this.repo.insert({
      id,
      code,
      kind: 'receipt',
      customerId: dto.customerId,
      salesOrderId: dto.salesOrderId,
      receivedDate: dto.receivedDate,
      amount: dto.amount,
      unallocatedAmount: dto.amount,
      method: dto.method,
      reference: dto.reference,
      note: dto.note,
      status: 'posted',
      createdBy: user.id,
    } as any);
    // Tiền cọc chỉ gắn vào hóa đơn của chính đơn đó; chưa có hóa đơn thì để trả trước.
    const plan = await this.allocateInto(
      user.id,
      id,
      dto.customerId,
      dto.amount,
      dto.allocations,
      dto.autoAllocate ?? true,
      dto.salesOrderId,
    );
    await this.log(
      user,
      'PaymentEntity',
      id,
      `Thu ${dto.amount.toLocaleString('vi-VN')} (${code})`,
    );
    return { message: this.i18n.commonTranslate('payment_created'), data: { id, code, ...plan } };
  }

  /** Gắn phần trả trước của một phiếu thu vào hóa đơn. */
  @DefTransaction()
  async allocateExisting(user: UserDto, id: string, dto: AllocatePaymentDto) {
    const p = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!p || p.status !== 'posted' || p.kind !== 'receipt')
      throw new NotFoundException(this.i18n.commonTranslate('payment_not_found'));
    if (Number(p.unallocatedAmount) <= 0) this.err('payment_nothing_to_allocate');
    const plan = await this.allocateInto(
      user.id,
      id,
      p.customerId,
      Number(p.unallocatedAmount),
      dto.allocations,
      dto.autoAllocate ?? true,
      p.salesOrderId ?? undefined,
    );
    return { message: this.i18n.commonTranslate('payment_allocated'), data: plan };
  }

  /** Khi hóa đơn của đơn được lập: tự gắn tiền cọc đang chờ của đơn đó. */
  async allocateDeposits(orderId: string) {
    const deps = await this.repo.find({
      where: { salesOrderId: orderId, kind: 'receipt', status: 'posted', isDeleted: false },
    });
    for (const p of deps
      .filter(d => Number(d.unallocatedAmount) > 0)
      .sort((a, b) => a.receivedDate.localeCompare(b.receivedDate)))
      await this.allocateInto(
        SYSTEM_ID,
        p.id,
        p.customerId,
        Number(p.unallocatedAmount),
        undefined,
        true,
        orderId,
      );
  }

  /**
   * Ghi phần khách đã trả thừa sau trả hàng: hoàn tiền (refund) hoặc chuyển thành trả trước (offset).
   * Dòng gắn âm vào hóa đơn gốc làm giảm "đã thu" — hoa hồng cũng giảm theo ở kỳ phát sinh (QT-54).
   */
  async recordOverpayment(
    user: UserDto,
    customerId: string,
    invoiceId: string,
    amount: number,
    mode: 'refund' | 'offset',
    note: string,
  ) {
    const id = uuidv4();
    const code = await this.numberSeries.next(mode === 'refund' ? 'refund' : 'payment');
    await this.repo.insert({
      id,
      code,
      kind: mode === 'refund' ? 'refund' : 'receipt',
      customerId,
      receivedDate: vnDate(),
      amount: mode === 'refund' ? -amount : 0,
      unallocatedAmount: mode === 'refund' ? 0 : amount,
      method: mode === 'refund' ? 'transfer' : 'offset',
      note,
      status: 'posted',
      createdBy: user.id,
    } as any);
    await this.applyAllocation(user.id, id, invoiceId, -amount);
    if (mode === 'offset')
      await this.allocateInto(user.id, id, customerId, amount, undefined, true);
    return { id, code };
  }

  /** Hủy phiếu thu: gỡ toàn bộ phần đã gắn. */
  @DefTransaction()
  async cancel(user: UserDto, id: string, reason: string) {
    const p = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { allocations: true },
    });
    if (!p || p.status !== 'posted')
      throw new NotFoundException(this.i18n.commonTranslate('payment_not_found'));
    const allocIds = (p.allocations ?? []).filter(a => !a.isDeleted).map(a => a.id);
    if (allocIds.length) {
      const [{ n }] = await this.repo.query(
        `SELECT COUNT(*)::int AS n FROM commission_entries WHERE "allocationId" = ANY($1) AND "isDeleted" = false`,
        [allocIds],
      );
      if (n > 0)
        throw new BusinessException(this.i18n.commonTranslate('payment_commission_locked'));
    }
    for (const a of (p.allocations ?? []).filter(x => !x.isDeleted)) {
      const inv = (await this.invoices.findOne({ where: { id: a.invoiceId } }))!;
      const paidAmount = r2(Number(inv.paidAmount) - Number(a.amount));
      await this.invoices.update(inv.id, {
        paidAmount,
        status: invoiceStatus({ ...inv, paidAmount }),
      });
      await this.allocations.update(a.id, {
        isDeleted: true,
        deletedAt: new Date(),
        deletedBy: user.id,
      });
      // Đơn không còn thu đủ thì hủy điểm đã tích (QT-50); thu lại đủ sẽ tích lại.
      if (inv.salesOrderId)
        await this.loyalty.unearn('sales_order', inv.salesOrderId, `Hủy phiếu thu ${p.code}`);
    }
    await this.repo.update(id, {
      status: 'cancelled',
      unallocatedAmount: 0,
      note: `${p.note ?? ''} [Hủy: ${reason}]`.trim(),
      updatedBy: user.id,
    });
    // Giao dịch ngân hàng của phiếu quay lại hàng chờ để ghi nhận lại cho đúng.
    await this.repo.query(
      `UPDATE bank_transactions SET status = 'new', "paymentId" = NULL WHERE "paymentId" = $1`,
      [id],
    );
    await this.log(user, 'PaymentEntity', id, `Hủy phiếu ${p.code}: ${reason}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async findOne(user: UserDto, id: string) {
    const p = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { customer: true, allocations: { invoice: true } },
    });
    if (!p) throw new NotFoundException(this.i18n.commonTranslate('payment_not_found'));
    await this.assertScope(user, p.customerId);
    p.allocations = (p.allocations ?? []).filter(a => !a.isDeleted);
    return { data: p };
  }

  async pagination(user: UserDto, body: PaginationDto<PaymentFilterDto>) {
    const { skip = 0, take = 20, where = {} as PaymentFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('p')
      .leftJoinAndSelect('p.customer', 'c')
      .where('p."isDeleted" = false');
    if (where.customerId) await this.assertScope(user, where.customerId);
    else await applyScope(qb, this.repo.manager, user, 'c."ownerEmployeeId"');
    if (where.customerId) qb.andWhere('p."customerId" = :c', { c: where.customerId });
    if (where.kind) qb.andWhere('p.kind = :k', { k: where.kind });
    if (where.hasUnallocated) qb.andWhere(`p."unallocatedAmount" > 0 AND p.status = 'posted'`);
    if (where.from) qb.andWhere('p."receivedDate" >= :f', { f: where.from });
    if (where.to) qb.andWhere('p."receivedDate" <= :t', { t: where.to });
    const [data, total] = await qb
      .orderBy('p.receivedDate', 'DESC')
      .addOrderBy('p.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  /** Tổng trả trước chưa gắn của khách. */
  async prepaid(customerId: string) {
    const [r] = await this.repo.query(
      `SELECT COALESCE(SUM("unallocatedAmount"),0) AS s FROM payments WHERE "customerId" = $1 AND status = 'posted' AND "isDeleted" = false`,
      [customerId],
    );
    return Number(r.s);
  }

  async byInvoices(ids: string[]) {
    return ids.length
      ? this.allocations.find({
          where: { invoiceId: In(ids), isDeleted: false },
          relations: { payment: true },
        })
      : [];
  }
}
