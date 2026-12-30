import { Injectable, NotFoundException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { applyScope, inScope } from '~/common/helpers/scope.helper';
import { PaginationDto, UserDto } from '~/dto';
import {
  InvoiceLineRepo,
  InvoiceRepo,
  SalesOrderLineRepo,
  SalesOrderRepo,
  SalesReturnLineRepo,
  SalesReturnRepo,
} from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { LoyaltyService } from '../../engagement/services/loyalty.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { WmsLinkService } from '../../wms/services/wms-link.service';
import { CreateReturnDto, ReturnFilterDto } from '../dto';
import {
  invoiceStatus,
  outstandingOf,
  r2,
  returnLine,
  splitReturn,
  sumLines,
} from '../finance.rules';
import { FinanceBase, vnDate } from './finance-base';
import { PaymentService } from './payment.service';

const APPROVERS = ['TRUONG_NHOM', 'GD_KINH_DOANH', 'GIAM_DOC', 'KE_TOAN_CONG_NO'];

/**
 * Trả hàng (NV-07): kinh doanh lập → người có quyền duyệt (không tự duyệt, QT-56) → kho nhận và kiểm →
 * hoàn tất: lập hóa đơn điều chỉnh giảm theo giá thực (QT-37), giảm công nợ hoặc hoàn tiền,
 * giảm doanh thu, trừ điểm, thu lại hoa hồng (qua khoản hoàn tiền).
 */
@Injectable()
export class SalesReturnService extends FinanceBase {
  constructor(
    private readonly repo: SalesReturnRepo,
    private readonly lines: SalesReturnLineRepo,
    private readonly orders: SalesOrderRepo,
    private readonly orderLines: SalesOrderLineRepo,
    private readonly invoices: InvoiceRepo,
    private readonly invoiceLines: InvoiceLineRepo,
    private readonly payments: PaymentService,
    private readonly loyalty: LoyaltyService,
    private readonly numberSeries: NumberSeriesService,
    private readonly wms: WmsLinkService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  private async returnedQty(orderLineId: string, excludeReturnId?: string) {
    const [r] = await this.lines.query(
      `SELECT COALESCE(SUM(l.qty),0) AS q FROM sales_return_lines l JOIN sales_returns r ON r.id = l."salesReturnId"
        WHERE l."salesOrderLineId" = $1 AND r.status IN ('draft','approved','received','completed') AND r."isDeleted" = false AND l."isDeleted" = false
          ${excludeReturnId ? 'AND r.id <> $2' : ''}`,
      excludeReturnId ? [orderLineId, excludeReturnId] : [orderLineId],
    );
    return Number(r.q);
  }

  @DefTransaction()
  async create(user: UserDto, dto: CreateReturnDto) {
    const o = await this.orders.findOne({
      where: { id: dto.salesOrderId, isDeleted: false },
      relations: { lines: true },
    });
    if (!o || !(await inScope(this.repo.manager, user, o.ownerEmployeeId)))
      throw new NotFoundException(this.i18n.commonTranslate('order_not_found'));
    const byId = new Map((o.lines ?? []).map(l => [l.id, l]));
    const out: any[] = [];
    for (const r of dto.lines) {
      const l = byId.get(r.salesOrderLineId);
      if (!l) this.err('return_line_not_found');
      // Chỉ trả phần đã lập hóa đơn (hóa đơn lập ngay khi giao).
      const already = await this.returnedQty(l.id);
      try {
        const c = returnLine(
          {
            qty: Number(l.qty),
            netAmount: Number(l.netAmount),
            taxRate: Number(l.taxRate),
            deliveredQty: Math.min(Number(l.deliveredQty), Number(l.billedQty)),
          },
          already,
          r.qty,
        );
        out.push({
          salesOrderLineId: l.id,
          productId: l.productId,
          qty: r.qty,
          taxRate: Number(l.taxRate),
          ...c,
        });
      } catch {
        this.err('return_exceeds_delivered', { product: l.description });
      }
    }
    const t = sumLines(out);
    const id = uuidv4();
    const code = await this.numberSeries.next('salesReturn');
    await this.repo.insert({
      id,
      code,
      salesOrderId: o.id,
      customerId: o.customerId,
      requestDate: vnDate(),
      reason: dto.reason,
      resolution: dto.resolution,
      status: 'draft',
      ...t,
      createdBy: user.id,
    } as any);
    for (const l of out)
      await this.lines.insert({ salesReturnId: id, ...l, createdBy: user.id } as any);
    await this.log(
      user,
      'SalesReturnEntity',
      id,
      `Lập phiếu trả hàng ${code} (${t.total.toLocaleString('vi-VN')} đ)`,
    );
    return { message: this.i18n.commonTranslate('create_success'), data: { id, code, ...t } };
  }

  private async getOrFail(id: string) {
    const r = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { lines: { product: true }, salesOrder: true, customer: true },
    });
    if (!r) throw new NotFoundException(this.i18n.commonTranslate('return_not_found'));
    return r;
  }

  @DefTransaction()
  async approve(user: UserDto, id: string) {
    const r = await this.getOrFail(id);
    if (r.status !== 'draft') this.err('return_bad_status');
    if (r.createdBy === user.id) this.err('self_approval_forbidden');
    const roles = await getRoleCodes(this.repo.manager, user.id);
    if (!user.isAdmin && !APPROVERS.some(c => roles.has(c))) this.err('return_approver_only');
    await this.repo.update(id, {
      status: 'approved',
      approvedByName: user.name,
      approvedAt: new Date(),
      updatedBy: user.id,
    });
    await this.wms.returnApproved(id);
    await this.log(user, 'SalesReturnEntity', id, `Duyệt trả hàng ${r.code}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async reject(user: UserDto, id: string, reason: string) {
    const r = await this.getOrFail(id);
    if (!['draft', 'approved'].includes(r.status)) this.err('return_bad_status');
    await this.repo.update(id, { status: 'rejected', qualityNote: reason, updatedBy: user.id });
    await this.wms.returnCancelled(id);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async receive(user: UserDto, id: string, qualityNote: string) {
    const r = await this.getOrFail(id);
    if (r.status !== 'approved') this.err('return_bad_status');
    await this.repo.update(id, { status: 'received', qualityNote, updatedBy: user.id });
    await this.log(user, 'SalesReturnEntity', id, `Kho nhận hàng trả ${r.code}: ${qualityNote}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Hoàn tất: hóa đơn điều chỉnh giảm gắn vào hóa đơn gốc; phần khách đã trả thừa thì hoàn tiền hoặc giữ làm trả trước. */
  @DefTransaction()
  async complete(user: UserDto, id: string) {
    const r = await this.getOrFail(id);
    if (r.status !== 'received') this.err('return_bad_status');
    // Hàng giao nhiều đợt nằm ở nhiều hóa đơn: mỗi hóa đơn gốc một hóa đơn giảm, không giảm quá phần của nó.
    const billed: { salesOrderLineId: string; invoiceId: string; left: string }[] =
      await this.invoices.query(
        `SELECT il."salesOrderLineId", il."invoiceId", il.qty - COALESCE((
             SELECT SUM(cl.qty) FROM invoice_lines cl JOIN invoices c ON c.id = cl."invoiceId"
              WHERE c."originalInvoiceId" = i.id AND c."salesReturnId" IS NOT NULL AND c.status <> 'cancelled'
                AND c."isDeleted" = false AND cl."salesOrderLineId" = il."salesOrderLineId"), 0) AS left
           FROM invoice_lines il JOIN invoices i ON i.id = il."invoiceId"
          WHERE il."salesOrderLineId" = ANY($1) AND il."isDeleted" = false AND i.kind = 'invoice' AND i.status <> 'cancelled'
            AND i."isDeleted" = false AND (i."adjustmentType" IS NULL OR (i."adjustmentType" = 'replace' AND i.status <> 'requested'))
          ORDER BY i."createdDate" DESC`,
        [r.lines!.map(l => l.salesOrderLineId)],
      );
    const groups = splitReturn(
      r.lines!.map(l => ({
        ...l,
        qty: Number(l.qty),
        netAmount: Number(l.netAmount),
        taxAmount: Number(l.taxAmount),
      })),
      billed.map(b => ({ ...b, left: Number(b.left) })),
    );
    if (!groups) this.err('return_no_invoice');
    let cnId = '';
    const codes: string[] = [];
    let overpaid = 0;
    let money: any = null;
    for (const [origId, ls] of groups) {
      await this.invoices.query(`SELECT id FROM invoices WHERE id = $1 FOR UPDATE`, [origId]);
      const inv = (await this.invoices.findOne({ where: { id: origId } }))!;
      const before = Math.max(outstandingOf(inv), 0);
      const t = sumLines(ls);
      cnId = uuidv4();
      const cnCode = await this.numberSeries.next('creditNote');
      codes.push(cnCode);
      await this.invoices.insert({
        id: cnId,
        code: cnCode,
        kind: 'credit_note',
        customerId: r.customerId,
        salesOrderId: r.salesOrderId,
        originalInvoiceId: origId,
        salesReturnId: r.id,
        deliveryDate: vnDate(),
        ...t,
        status: 'requested',
        createdBy: user.id,
      } as any);
      for (const l of ls)
        await this.invoiceLines.insert({
          invoiceId: cnId,
          salesOrderLineId: l.salesOrderLineId,
          productId: l.productId,
          description: l.product?.name ?? '',
          qty: l.qty,
          unitPrice: l.unitPrice,
          netAmount: l.netAmount,
          taxRate: l.taxRate,
          taxAmount: l.taxAmount,
          total: l.total,
          createdBy: user.id,
        } as any);
      const creditedAmount = r2(Number(inv.creditedAmount) + t.total);
      await this.invoices.update(origId, {
        creditedAmount,
        status: invoiceStatus({ ...inv, creditedAmount }),
      });
      const over = r2(t.total - before);
      if (over > 0) {
        overpaid = r2(overpaid + over);
        money = await this.payments.recordOverpayment(
          user,
          r.customerId,
          origId,
          over,
          r.resolution === 'refund' ? 'refund' : 'offset',
          `Trả hàng ${r.code}`,
        );
      }
    }
    const cnCode = codes.join(', ');
    await this.repo.update(id, { status: 'completed', creditNoteId: cnId, updatedBy: user.id });
    await this.loyalty.reverse(
      r.customerId,
      Number(r.subtotal),
      'sales_return',
      r.id,
      `Trả hàng ${r.code}`,
      { refType: 'sales_order', refId: r.salesOrderId },
    );
    // Hàng trả đã giảm giá bằng điểm thì hoàn điểm theo tỷ lệ tiền hàng trả lại.
    if (r.salesOrderId) {
      const [so] = await this.invoices.query(
        `SELECT "redeemPoints", "netAmount" FROM sales_orders WHERE id = $1`,
        [r.salesOrderId],
      );
      if (so?.redeemPoints > 0 && Number(so.netAmount) > 0)
        await this.loyalty.refund(
          r.customerId,
          Math.floor((so.redeemPoints * Number(r.subtotal)) / Number(so.netAmount)),
          'sales_order',
          r.salesOrderId,
          `Trả hàng ${r.code}`,
        );
    }
    await this.log(
      user,
      'SalesReturnEntity',
      id,
      `Hoàn tất trả hàng ${r.code}: hóa đơn điều chỉnh ${cnCode}${money ? `, ${r.resolution === 'refund' ? 'hoàn tiền' : 'giữ làm trả trước'} ${overpaid.toLocaleString('vi-VN')} đ` : ''}`,
    );
    return {
      message: this.i18n.commonTranslate('return_completed'),
      data: {
        creditNoteId: cnId,
        creditNoteCode: cnCode,
        overpaid: Math.max(overpaid, 0),
        payment: money,
      },
    };
  }

  async findOne(user: UserDto, id: string) {
    const r = await this.getOrFail(id);
    if (!(await inScope(this.repo.manager, user, r.salesOrder?.ownerEmployeeId)))
      throw new NotFoundException(this.i18n.commonTranslate('return_not_found'));
    return { data: r };
  }

  async pagination(user: UserDto, body: PaginationDto<ReturnFilterDto>) {
    const { skip = 0, take = 20, where = {} as ReturnFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.customer', 'c')
      .leftJoinAndSelect('r.salesOrder', 'o')
      .where('r."isDeleted" = false');
    await applyScope(qb, this.repo.manager, user, 'o."ownerEmployeeId"');
    if (where.customerId) qb.andWhere('r."customerId" = :c', { c: where.customerId });
    if (where.salesOrderId) qb.andWhere('r."salesOrderId" = :o', { o: where.salesOrderId });
    if (where.status) qb.andWhere('r.status = :s', { s: where.status });
    const [data, total] = await qb
      .orderBy('r.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
