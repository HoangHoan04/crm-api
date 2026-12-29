import { Injectable, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { applyScope } from '~/common/helpers/scope.helper';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, PaymentTermEntity } from '~/entities';
import {
  CollectionNoteRepo,
  InvoiceLineRepo,
  InvoiceRepo,
  SalesOrderLineRepo,
  SalesOrderRepo,
} from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { ActivityService } from '../../engagement/services/activity.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { MessagingService } from '../../privacy/services/messaging.service';
import { SubjectService } from '../../privacy/services/subject.service';
import { CollectionNoteDto, InvoiceFilterDto, IssueInvoiceDto } from '../dto';
import {
  AGING_ACTION,
  agingBucket,
  billableLines,
  daysBetween,
  dueDateOf,
  outstandingOf,
  r2,
  sumLines,
} from '../finance.rules';
import { FinanceBase, SYSTEM_ID, vnDate } from './finance-base';
import { PaymentService } from './payment.service';

/**
 * Hóa đơn (NV-07). Sự kiện lập hóa đơn là "đã giao": mỗi lần giao sinh đề nghị xuất hóa đơn;
 * kế toán lập hóa đơn điện tử rồi ghi số vào đây. Kế toán giữ số gốc về công nợ, CRM hiển thị và nhắc.
 */
@Injectable()
export class InvoiceService extends FinanceBase {
  constructor(
    private readonly repo: InvoiceRepo,
    private readonly lines: InvoiceLineRepo,
    private readonly orders: SalesOrderRepo,
    private readonly orderLines: SalesOrderLineRepo,
    private readonly notes: CollectionNoteRepo,
    private readonly payments: PaymentService,
    private readonly numberSeries: NumberSeriesService,
    private readonly activities: ActivityService,
    private readonly messaging: MessagingService,
    private readonly subjects: SubjectService,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
  ) {
    super(i18n, actionLog);
  }

  /** Lập đề nghị xuất hóa đơn cho phần đã giao chưa lập. Gọi từ bước giao hàng; không có gì thì bỏ qua. */
  async requestFromOrder(user: UserDto, orderId: string) {
    const o = await this.orders.findOne({
      where: { id: orderId, isDeleted: false },
      relations: { lines: true },
    });
    if (!o) return null;
    const ls = billableLines(
      (o.lines ?? [])
        .filter(l => !l.isDeleted)
        .map(l => ({ ...l, description: l.description ?? '' })) as any,
    );
    if (!ls.length) return null;
    const t = sumLines(ls);
    const id = uuidv4();
    const code = await this.numberSeries.next('invoice');
    await this.repo.insert({
      id,
      code,
      kind: 'invoice',
      customerId: o.customerId,
      salesOrderId: o.id,
      deliveryDate: vnDate(),
      ...t,
      status: 'requested',
      createdBy: user.id,
    } as any);
    for (const l of ls) {
      await this.lines.insert({ invoiceId: id, ...l, createdBy: user.id } as any);
      await this.orderLines.increment({ id: l.salesOrderLineId }, 'billedQty', l.qty);
    }
    await this.refreshBilling(o.id);
    await this.log(user, 'InvoiceEntity', id, `Đề nghị xuất hóa đơn ${code} cho đơn ${o.code}`);
    return { id, code, ...t };
  }

  async refreshBilling(orderId: string) {
    const o = await this.orders.findOne({ where: { id: orderId } });
    const ls = await this.orderLines.find({ where: { salesOrderId: orderId, isDeleted: false } });
    const any = ls.some(l => Number(l.billedQty) > 0);
    // Đơn đã đóng phần còn lại (QT-35) thì lập đủ phần đã giao là xong.
    const all =
      ls.length > 0 &&
      ls.every(
        l =>
          Number(l.billedQty) >= Number(l.qty) ||
          (o?.status === 'closed' && Number(l.billedQty) >= Number(l.deliveredQty)),
      );
    await this.orders.update(orderId, { billingStatus: all ? 'full' : any ? 'partial' : 'none' });
  }

  private async getOrFail(id: string) {
    const i = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { customer: true, salesOrder: true, lines: { product: true } },
    });
    if (!i) throw new NotFoundException(this.i18n.commonTranslate('invoice_not_found'));
    return i;
  }

  /** Ghi số, hủy đề nghị, chạy nhắc nợ: chỉ kế toán công nợ, giám đốc hoặc quản trị. */
  private async assertAccountant(user: UserDto) {
    if (user.isAdmin) return;
    const roles = await getRoleCodes(this.repo.manager, user.id);
    if (!['KE_TOAN_CONG_NO', 'GIAM_DOC'].some(r => roles.has(r)))
      this.err('invoice_accountant_only');
  }

  assertAccountantPublic(user: UserDto) {
    return this.assertAccountant(user);
  }

  /** QT-18: hóa đơn cho công ty phải có mã số thuế và địa chỉ. */
  async buyerOrFail(customerId: string) {
    const buyer = (await this.repo.manager.findOne(CustomerEntity, {
      where: { id: customerId },
    }))!;
    if (buyer.customerType === 'company' && (!buyer.taxCode || !buyer.address))
      this.err('invoice_buyer_info_missing');
    return buyer;
  }

  /** Kế toán ghi số hóa đơn điện tử; tính hạn thanh toán; gắn tiền cọc của đơn. */
  @DefTransaction()
  async issue(user: UserDto, id: string, dto: IssueInvoiceDto) {
    await this.assertAccountant(user);
    const i = await this.getOrFail(id);
    if (i.status !== 'requested') this.err('invoice_bad_status');
    if (i.einvoiceStatus === 'sending') this.err('einvoice_sending');
    // Đã phát hành qua nhà cung cấp thì chỉ được ghi đúng số đó.
    if (i.einvoiceResult && i.einvoiceResult.invoiceNo !== dto.invoiceNo)
      this.err('einvoice_number_mismatch');
    await this.buyerOrFail(i.customerId);
    const dup = await this.repo
      .createQueryBuilder('x')
      .where(
        'x."invoiceNo" = :n AND COALESCE(x."invoiceSymbol",\'\') = :s AND x.id <> :id AND x."isDeleted" = false',
        { n: dto.invoiceNo, s: dto.invoiceSymbol ?? '', id },
      )
      .getCount();
    if (dup) this.err('invoice_no_duplicate');
    let dueDate = dto.invoiceDate;
    if (i.salesOrder?.paymentTermId) {
      const pt = await this.repo.manager.findOne(PaymentTermEntity, {
        where: { id: i.salesOrder.paymentTermId },
      });
      if (pt)
        dueDate = dueDateOf(pt.dueBasis, pt.creditDays, {
          orderDate: i.salesOrder.orderDate,
          invoiceDate: dto.invoiceDate,
          deliveryDate: i.deliveryDate,
        });
    }
    await this.repo.update(id, {
      invoiceNo: dto.invoiceNo,
      invoiceSymbol: dto.invoiceSymbol,
      invoiceDate: dto.invoiceDate,
      dueDate,
      status: 'issued',
      updatedBy: user.id,
    });
    if (i.kind === 'invoice' && i.salesOrderId) {
      await this.payments.allocateDeposits(i.salesOrderId);
      const after = (await this.repo.findOne({ where: { id } }))!;
      if (outstandingOf(after) > 0) {
        // Trả trước chung của khách (không gắn đơn) cũng được dùng.
        const open = await this.repo.query(
          `SELECT id FROM payments WHERE "customerId" = $1 AND status = 'posted' AND kind = 'receipt' AND "salesOrderId" IS NULL AND "unallocatedAmount" > 0 AND "isDeleted" = false ORDER BY "receivedDate"`,
          [i.customerId],
        );
        for (const p of open)
          await this.payments
            .allocateExisting({ ...user }, p.id, { autoAllocate: true })
            .catch(() => undefined);
      }
    }
    await this.log(user, 'InvoiceEntity', id, `Lập hóa đơn số ${dto.invoiceNo}`);
    return { message: this.i18n.commonTranslate('invoice_issued'), data: { dueDate } };
  }

  /** Hủy đề nghị chưa lập hóa đơn: trả lại số chưa lập cho dòng đơn. */
  @DefTransaction()
  async cancelRequest(user: UserDto, id: string, reason: string) {
    await this.assertAccountant(user);
    const i = await this.getOrFail(id);
    if (i.status !== 'requested' || i.kind !== 'invoice') this.err('invoice_bad_status');
    // Có thể đã có hóa đơn thật ở cơ quan thuế: không được hủy đề nghị.
    if (['sending', 'unknown', 'issued'].includes(i.einvoiceStatus ?? ''))
      this.err('einvoice_cannot_cancel');
    for (const l of i.lines ?? [])
      if (l.salesOrderLineId)
        await this.orderLines.decrement({ id: l.salesOrderLineId }, 'billedQty', Number(l.qty));
    await this.repo.update(id, { status: 'cancelled', updatedBy: user.id });
    if (i.salesOrderId) await this.refreshBilling(i.salesOrderId);
    await this.log(user, 'InvoiceEntity', id, `Hủy đề nghị ${i.code}: ${reason}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async findOne(id: string) {
    const i = await this.getOrFail(id);
    const allocations = await this.payments.byInvoices([id]);
    const credits = await this.repo.find({
      where: { originalInvoiceId: id, kind: 'credit_note', isDeleted: false },
    });
    const notes = await this.notes.find({
      where: { invoiceId: id, isDeleted: false },
      order: { createdDate: 'DESC' },
    });
    const today = vnDate();
    return {
      data: {
        ...i,
        outstanding: outstandingOf(i),
        agingBucket:
          i.kind === 'invoice' && ['issued', 'partially_paid'].includes(i.status)
            ? agingBucket(i.dueDate, today)
            : null,
        daysOverdue: i.dueDate ? Math.max(0, daysBetween(i.dueDate, today)) : 0,
        allocations,
        credits,
        notes,
      },
    };
  }

  async pagination(user: UserDto, body: PaginationDto<InvoiceFilterDto>) {
    const { skip = 0, take = 20, where = {} as InvoiceFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('i')
      .leftJoinAndSelect('i.customer', 'c')
      .leftJoinAndSelect('i.salesOrder', 'o')
      .where('i."isDeleted" = false');
    await applyScope(qb, this.repo.manager, user, 'o."ownerEmployeeId"');
    if (where.customerId) qb.andWhere('i."customerId" = :c', { c: where.customerId });
    if (where.salesOrderId) qb.andWhere('(i."salesOrderId" = :o)', { o: where.salesOrderId });
    if (where.status) qb.andWhere('i.status = :s', { s: where.status });
    if (where.kind) qb.andWhere('i.kind = :k', { k: where.kind });
    if (where.openOnly)
      qb.andWhere(`i.kind = 'invoice' AND i.status IN ('issued','partially_paid')`);
    if (where.overdue)
      qb.andWhere(
        `i.kind = 'invoice' AND i.status IN ('issued','partially_paid') AND i."dueDate" < CURRENT_DATE`,
      );
    if (where.keyword)
      qb.andWhere('(i.code ILIKE :kw OR i."invoiceNo" ILIKE :kw OR c.name ILIKE :kw)', {
        kw: `%${where.keyword}%`,
      });
    const [rows, total] = await qb
      .orderBy('i.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    const today = vnDate();
    return {
      data: rows.map(i => ({
        ...i,
        outstanding: outstandingOf(i),
        daysOverdue:
          i.dueDate && i.status !== 'paid' ? Math.max(0, daysBetween(i.dueDate, today)) : 0,
      })),
      total,
    };
  }

  /** Bảng tuổi nợ theo khách (đơn vị: tiền còn phải thu). */
  async aging(user: UserDto, ownerEmployeeId?: string) {
    const qb = this.repo
      .createQueryBuilder('i')
      .leftJoin('i.customer', 'c')
      .leftJoin('i.salesOrder', 'o')
      .select(['i.id', 'i.customerId', 'i.total', 'i.paidAmount', 'i.creditedAmount', 'i.dueDate'])
      .addSelect(['c.id', 'c.code', 'c.name', 'c.ownerEmployeeId'])
      .where(
        `i."isDeleted" = false AND i.kind = 'invoice' AND i.status IN ('issued','partially_paid')`,
      );
    await applyScope(qb, this.repo.manager, user, 'c."ownerEmployeeId"');
    if (ownerEmployeeId) qb.andWhere('c."ownerEmployeeId" = :o', { o: ownerEmployeeId });
    const rows = await qb.getMany();
    const today = vnDate();
    const by = new Map<string, any>();
    const totals: Record<string, number> = {
      not_due: 0,
      due_soon: 0,
      d1_30: 0,
      d31_60: 0,
      over_60: 0,
      total: 0,
    };
    for (const i of rows) {
      const o = outstandingOf(i);
      if (o <= 0) continue;
      const b = agingBucket(i.dueDate, today);
      const key = i.customerId;
      if (!by.has(key))
        by.set(key, {
          customerId: key,
          code: (i as any).customer?.code,
          name: (i as any).customer?.name,
          not_due: 0,
          due_soon: 0,
          d1_30: 0,
          d31_60: 0,
          over_60: 0,
          total: 0,
          maxDaysOverdue: 0,
        });
      const c = by.get(key);
      c[b] = r2(c[b] + o);
      c.total = r2(c.total + o);
      c.maxDaysOverdue = Math.max(c.maxDaysOverdue, i.dueDate ? daysBetween(i.dueDate, today) : 0);
      totals[b] = r2(totals[b] + o);
      totals.total = r2(totals.total + o);
    }
    const overdue = r2(totals.d1_30 + totals.d31_60 + totals.over_60);
    return {
      data: [...by.values()]
        .sort((a, b) => b.total - a.total)
        .map(c => ({
          ...c,
          action:
            AGING_ACTION[
              c.over_60
                ? 'over_60'
                : c.d31_60
                  ? 'd31_60'
                  : c.d1_30
                    ? 'd1_30'
                    : c.due_soon
                      ? 'due_soon'
                      : 'not_due'
            ],
        })),
      totals: {
        ...totals,
        overdue,
        overdueRate: totals.total ? Math.round((overdue / totals.total) * 1000) / 10 : 0,
      },
    };
  }

  /** Đối chiếu công nợ với khách: hóa đơn, điều chỉnh, phiếu thu, số dư. */
  async statement(customerId: string, from: string, to: string) {
    const rows: any[] = await this.repo.query(
      `SELECT * FROM (
         SELECT to_char(COALESCE(i."invoiceDate", i."deliveryDate"), 'YYYY-MM-DD') AS d, i.code, i."invoiceNo" AS ref,
                CASE WHEN i.kind = 'invoice' THEN 'Hóa đơn' ELSE 'Hóa đơn điều chỉnh giảm' END AS type,
                CASE WHEN i.kind = 'invoice' THEN i.total ELSE 0 END AS debit,
                CASE WHEN i.kind = 'credit_note' THEN i.total ELSE 0 END AS credit
           FROM invoices i WHERE i."customerId" = $1 AND i.status NOT IN ('requested','cancelled') AND i."isDeleted" = false
         UNION ALL
         SELECT to_char(p."receivedDate", 'YYYY-MM-DD'), p.code, p.reference,
                CASE WHEN p.kind = 'refund' THEN 'Hoàn tiền' ELSE 'Phiếu thu' END,
                CASE WHEN p.kind = 'refund' THEN p.amount ELSE 0 END,
                CASE WHEN p.kind = 'receipt' THEN p.amount ELSE 0 END
           FROM payments p WHERE p."customerId" = $1 AND p.status = 'posted' AND p.method <> 'offset' AND p."isDeleted" = false
       ) x ORDER BY d, code`,
      [customerId],
    );
    let opening = 0;
    const lines: any[] = [];
    let bal = 0;
    for (const r of rows) {
      const d = String(r.d).slice(0, 10);
      const delta = Number(r.debit) - Number(r.credit);
      if (d < from) {
        opening = r2(opening + delta);
        continue;
      }
      if (d > to) continue;
      if (!lines.length) bal = opening;
      bal = r2(bal + delta);
      lines.push({ ...r, d, debit: Number(r.debit), credit: Number(r.credit), balance: bal });
    }
    return {
      data: { customerId, from, to, opening, lines, closing: lines.length ? bal : opening },
    };
  }

  async addNote(user: UserDto, dto: CollectionNoteDto) {
    await this.notes.insert({ ...dto, authorName: user.name, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  async customerNotes(customerId: string) {
    return {
      data: await this.notes.find({
        where: { customerId, isDeleted: false },
        order: { createdDate: 'DESC' },
        take: 50,
      }),
    };
  }

  /** Số ngày quá hạn lâu nhất của khách (dùng cho tạm giữ đơn, QT-33). */
  async maxOverdueDays(customerId: string) {
    const [r] = await this.repo.query(
      `SELECT COALESCE(MAX(CURRENT_DATE - "dueDate"), 0)::int AS d FROM invoices
        WHERE "customerId" = $1 AND kind = 'invoice' AND status IN ('issued','partially_paid') AND "isDeleted" = false
          AND total - "paidAmount" - "creditedAmount" > 0`,
      [customerId],
    );
    return Number(r.d);
  }

  /** Hằng ngày 8:05: nhắc nợ theo tuổi nợ (bảng NV-07). Mỗi mức chỉ nhắc một lần cho mỗi hóa đơn. */
  @Cron('5 8 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async collectionRun() {
    if (process.env.COLLECTION_CRON_DISABLED === 'true') return { actions: 0 };
    const today = vnDate();
    const open = await this.repo.find({
      where: [
        { kind: 'invoice', status: 'issued', isDeleted: false },
        { kind: 'invoice', status: 'partially_paid', isDeleted: false },
      ],
      relations: { customer: true, salesOrder: true },
    });
    let actions = 0;
    const accountant: { id: string }[] = await this.repo.query(
      `SELECT e.id FROM employees e JOIN users u ON u."employeeId" = e.id JOIN user_roles ur ON ur."userId" = u.id JOIN roles r ON r.id = ur."roleId"
        WHERE r.code = 'KE_TOAN_CONG_NO' AND e."isDeleted" = false LIMIT 1`,
    );
    for (const i of open) {
      const left = outstandingOf(i);
      if (left <= 0) continue;
      const stage = agingBucket(i.dueDate, today);
      if (stage === 'not_due' || i.lastReminderStage === stage) continue;
      const owner = i.salesOrder?.ownerEmployeeId ?? i.customer?.ownerEmployeeId;
      const label = `${i.invoiceNo ?? i.code} (${i.customer?.name}) còn ${left.toLocaleString('vi-VN')} đ, hạn ${i.dueDate}`;
      if (stage === 'due_soon') {
        const s = await this.subjects.find('customer', i.customerId);
        if (s?.email)
          await this.messaging.sendTo(
            { id: SYSTEM_ID } as any,
            s,
            'email',
            'service',
            `Kính gửi ${s.name}: hóa đơn ${i.invoiceNo ?? i.code} số tiền ${left.toLocaleString('vi-VN')} đ đến hạn ngày ${i.dueDate}. Xin cảm ơn.`,
            { subject: `Nhắc hạn thanh toán hóa đơn ${i.invoiceNo ?? i.code}` },
          );
        await this.notes.insert({
          customerId: i.customerId,
          invoiceId: i.id,
          noteType: 'auto',
          note: `Nhắc trước hạn${s?.email ? ` qua email ${s.email}` : ' (khách chưa có email)'}`,
          createdBy: SYSTEM_ID,
        } as any);
      } else {
        let assignee = owner;
        let subject = `Gọi nhắc nợ ${label}; ghi ngày hẹn trả`;
        let priority = 'normal';
        if (stage === 'd31_60') {
          const lead: { leaderEmployeeId: string }[] = owner
            ? await this.repo.query(
                `SELECT t."leaderEmployeeId" FROM sales_team_members m JOIN sales_teams t ON t.id = m."teamId" WHERE m."employeeId" = $1 AND m."isDeleted" = false AND t."leaderEmployeeId" IS NOT NULL LIMIT 1`,
                [owner],
              )
            : [];
          assignee = lead[0]?.leaderEmployeeId ?? owner;
          subject = `Làm việc với khách về nợ quá hạn 31–60 ngày: ${label}. Đơn mới của khách sẽ bị tạm giữ.`;
          priority = 'high';
        }
        if (stage === 'over_60') {
          assignee = accountant[0]?.id ?? owner;
          subject = `Nợ quá hạn trên 60 ngày, chuyển kế toán trưởng / pháp lý: ${label}`;
          priority = 'high';
          await this.notes.insert({
            customerId: i.customerId,
            invoiceId: i.id,
            noteType: 'escalate',
            note: 'Tự động chuyển kế toán trưởng, pháp lý (quá hạn trên 60 ngày)',
            createdBy: SYSTEM_ID,
          } as any);
        }
        if (assignee)
          await this.activities.createSystemTask({
            ownerEmployeeId: assignee,
            customerId: i.customerId,
            subject,
            dueAt: new Date(Date.now() + 2 * 86_400_000),
            priority,
            source: 'debt',
            refType: `invoice_${stage}`,
            refId: i.id,
            activityType: stage === 'd1_30' ? 'call' : 'task',
          });
      }
      await this.repo.update(i.id, { lastReminderStage: stage, lastReminderDate: today });
      actions++;
    }
    return { actions };
  }
}
