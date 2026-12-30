import { vnDate } from '~/common/helpers/vn-date';
import { InvoiceService } from '../../finance/services/invoice.service';
import { CommissionService } from '../../performance/services/commission.service';
import { applyScope, inScope, scopeOf } from '~/common/helpers/scope.helper';
import { Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { CRM_ROLES, getRoleCodes } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  ContactEntity,
  CustomerEntity,
  OpportunityEntity,
  OpportunityStageLogEntity,
  PaymentTermEntity,
  ProductEntity,
  QuotationEntity,
  QuotationLineEntity,
  DistributorProfileEntity,
  DistributorStockMoveEntity,
  SalesOrderEntity,
  SalesStageEntity,
} from '~/entities';
import { SalesOrderLineRepo, SalesOrderRepo } from '~/repositories';
import { LoyaltyService } from '../../engagement/services/loyalty.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NotificationService } from '../../notification/services/notification.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { OrderFilterDto, OrderFromQuotationDto, RecordDeliveryDto, SaveOrderDto } from '../dto';
import {
  computeDocument,
  deliveryStatusOf,
  evaluateCredit,
  maxDeliverable,
  round2,
  undeliveredShare,
} from '../sales.rules';
import { PromotionService } from '../../promotion/promotion.service';
import { WmsLinkService } from '../../wms/services/wms-link.service';
import { applyCumulative, orderStatusAfter } from '../../wms/wms.rules';
import { CustomerCreditService } from './customer-credit.service';
import { PriceListService } from './price-list.service';
import { SalesLogService } from './sales-log.service';

const today = () => vnDate();
const DOC = 'sales_order';

@Injectable()
export class SalesOrderService {
  constructor(
    private readonly repo: SalesOrderRepo,
    private readonly lineRepo: SalesOrderLineRepo,
    private readonly priceList: PriceListService,
    private readonly credit: CustomerCreditService,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
    private readonly log: SalesLogService,
    private readonly invoices: InvoiceService,
    private readonly commissions: CommissionService,
    private readonly loyalty: LoyaltyService,
    private readonly notices: NotificationService,
    private readonly wms: WmsLinkService,
    private readonly promotions: PromotionService,
  ) {}

  /** Khách đưa mã mà không dùng được thì báo ngay, không lặng lẽ bỏ qua. */
  private assertCoupons(rejected: { code: string; reason: string }[]) {
    if (rejected.length)
      throw new BusinessException(rejected.map(r => `${r.code}: ${r.reason}`).join('; '));
  }

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  /** QT-11: mã chiến dịch đi theo từ tiềm năng → cơ hội → đơn hàng. */
  private async campaignOf(opportunityId: string): Promise<string | null> {
    const [r] = await this.repo.query(`SELECT "campaignId" FROM opportunities WHERE id = $1`, [
      opportunityId,
    ]);
    return r?.campaignId ?? null;
  }

  /** CRM-08: giao cho nhà phân phối thì ghi nhập (sell-in) vào sổ tồn của họ. */
  private async recordDistributorSellIn(
    user: UserDto,
    o: SalesOrderEntity,
    lines: { productId: string; qty: number }[],
  ) {
    const isDistributor = await this.repo.manager.count(DistributorProfileEntity, {
      where: { customerId: o.customerId, isDeleted: false },
    });
    if (!isDistributor) return;
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
      new Date(),
    );
    for (const l of lines)
      if (l.qty !== 0)
        await this.repo.manager.insert(DistributorStockMoveEntity, {
          distributorId: o.customerId,
          productId: l.productId,
          moveDate: day,
          moveType: 'sell_in',
          qtyChange: l.qty,
          refType: 'sales_order',
          refId: o.id,
          createdBy: user.id,
        } as any);
  }

  async getOrFail(id: string) {
    const o = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!o) throw new NotFoundException(this.i18n.commonTranslate('order_not_found'));
    return o;
  }

  private async checkParties(dto: {
    customerId: string;
    contactId?: string;
    paymentTermId?: string;
  }) {
    const customer = await this.repo.manager.findOne(CustomerEntity, {
      where: { id: dto.customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (!customer.isActive) this.err('customer_inactive');
    if (dto.contactId) {
      const c = await this.repo.manager.findOne(ContactEntity, {
        where: { id: dto.contactId, customerId: dto.customerId, isDeleted: false },
      });
      if (!c) this.err('contact_not_of_customer');
    }
    if (dto.paymentTermId) {
      const t = await this.repo.manager.findOne(PaymentTermEntity, {
        where: { id: dto.paymentTermId, isDeleted: false, isActive: true },
      });
      if (!t) this.err('payment_term_invalid');
    }
    return customer;
  }

  private async depositOf(paymentTermId: string | undefined | null, grandTotal: number) {
    if (!paymentTermId) return 0;
    const t = await this.repo.manager.findOne(PaymentTermEntity, { where: { id: paymentTermId } });
    return t ? round2((grandTotal * Number(t.depositPercent)) / 100) : 0;
  }

  private async buildLines(dto: SaveOrderDto, orderDate: string, channel = 'direct') {
    const ids = dto.lines.map(l => l.productId);
    const products = await this.repo.manager.find(ProductEntity, {
      where: { id: In(ids), isDeleted: false },
    });
    const byId = new Map(products.map(p => [p.id, p]));
    for (const l of dto.lines) if (!byId.get(l.productId)?.isActive) this.err('product_inactive');
    const prices = await this.priceList.resolvePrices(
      dto.customerId,
      ids,
      orderDate,
      Object.fromEntries(dto.lines.map(l => [l.productId, l.qty])),
    );
    const inputs = dto.lines.map(l => {
      const listPrice = l.listPrice ?? prices[l.productId].listPrice;
      if (!(listPrice > 0)) this.err('price_missing');
      return {
        qty: l.qty,
        listPrice,
        lineDiscountPercent: l.lineDiscountPercent ?? 0,
        taxRate: l.taxRate ?? prices[l.productId].taxRate,
        floorPrice: prices[l.productId].floorPrice,
        unitCost: prices[l.productId].unitCost,
      };
    });
    // K-04: khuyến mại tính trên tiền còn lại sau chiết khấu dòng, trước chiết khấu đơn và đổi điểm.
    const promo = await this.promotions.evaluate({
      channel,
      customerId: dto.customerId,
      codes: dto.couponCodes,
      lines: dto.lines.map((l, i) => ({
        productId: l.productId,
        qty: l.qty,
        amount: round2(
          round2(l.qty * inputs[i].listPrice) * (1 - inputs[i].lineDiscountPercent / 100),
        ),
      })),
    });
    const priced = inputs.map((x, i) => ({ ...x, promoDiscount: promo.lineDiscounts[i] }));
    let totals = computeDocument(priced, dto.orderDiscountPercent ?? 0);
    const redeem = await this.loyalty.quoteRedeem(
      dto.customerId,
      dto.redeemPoints,
      totals.netAmount,
    );
    if (redeem.points)
      totals = computeDocument(priced, dto.orderDiscountPercent ?? 0, redeem.amount);
    // Đơn tạo thẳng (không qua báo giá) không có bước duyệt chiết khấu → không cho bán dưới giá sàn.
    if (totals.belowFloor) this.err('order_below_floor_use_quotation');
    const rows = totals.lines.map((t, i) => {
      const l = dto.lines[i];
      const p = byId.get(l.productId)!;
      return {
        lineNo: i + 1,
        productId: l.productId,
        description: l.description || p.name,
        uomCode: prices[l.productId].uomCode || p.uomCode,
        qty: t.qty,
        listPrice: t.listPrice,
        unitPrice: t.effectiveUnitPrice,
        lineDiscountPercent: t.lineDiscountPercent,
        discountAmount: round2(
          t.lineDiscountAmount + (t.promoDiscount ?? 0) + t.allocatedOrderDiscount,
        ),
        netAmount: t.netAmount,
        taxRate: t.taxRate,
        taxAmount: t.taxAmount,
        overDeliveryPercent: l.overDeliveryPercent ?? 0,
        unitCost: t.unitCost ?? null,
      };
    });
    return { totals, rows, redeemPoints: redeem.points, promo };
  }

  /** Tính thử đơn: khuyến mại, tiền từng dòng, không lưu. */
  async preview(user: UserDto, dto: SaveOrderDto) {
    const { totals, rows, redeemPoints, promo } = await this.buildLines(
      dto,
      dto.orderDate || today(),
      user.customerId ? 'portal' : 'direct',
    );
    return {
      data: {
        ...totals,
        lines: rows.map((r, i) => ({ ...r, promoDiscount: totals.lines[i].promoDiscount })),
        redeemPoints,
        promotions: promo.applied,
        promotionHints: promo.hints,
        rejectedCodes: promo.rejected,
      },
    };
  }

  private async writeLines(user: UserDto, salesOrderId: string, rows: Record<string, any>[]) {
    await this.lineRepo.update(
      { salesOrderId, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    await this.lineRepo.insert(
      rows.map(r => this.lineRepo.create({ ...r, id: uuidv4(), salesOrderId, createdBy: user.id })),
    );
  }

  @DefTransaction()
  async create(user: UserDto, dto: SaveOrderDto) {
    const customer = await this.checkParties(dto);
    const orderDate = dto.orderDate || today();
    const { totals, rows, redeemPoints, promo } = await this.buildLines(
      dto,
      orderDate,
      user.customerId ? 'portal' : 'direct',
    );
    this.assertCoupons(promo.rejected);
    const o = this.repo.create({
      id: uuidv4(),
      code: await this.numberSeries.next('salesOrder'),
      channel: 'direct',
      customerId: dto.customerId,
      contactId: dto.contactId ?? null,
      opportunityId: dto.opportunityId ?? null,
      campaignId: dto.opportunityId ? await this.campaignOf(dto.opportunityId) : null,
      contractId: dto.contractId ?? null,
      ownerEmployeeId: user.employeeId || customer.ownerEmployeeId,
      orderDate,
      expectedDeliveryDate: dto.expectedDeliveryDate ?? null,
      shipToAddress: dto.shipToAddress ?? customer.address ?? null,
      paymentTermId: dto.paymentTermId ?? null,
      status: 'draft',
      grossAmount: totals.grossAmount,
      discountAmount: round2(
        totals.lineDiscountAmount +
          totals.promotionAmount +
          totals.orderDiscountAmount +
          totals.redeemAmount,
      ),
      redeemPoints,
      redeemAmount: totals.redeemAmount,
      orderDiscountPercent: totals.orderDiscountPercent,
      promotions: promo.applied,
      promotionAmount: totals.promotionAmount,
      couponCodes: promo.applied.flatMap(a => a.couponCode ?? []),
      netAmount: totals.netAmount,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      depositAmount: await this.depositOf(dto.paymentTermId, totals.grandTotal),
      note: dto.note,
      createdBy: user.id,
    });
    await this.repo.insert(o);
    await this.writeLines(user, o.id, rows);
    await this.log.action(
      user,
      'SalesOrderEntity',
      o.id,
      'CREATE',
      `Tạo đơn hàng ${o.code}`,
      {},
      { grandTotal: o.grandTotal },
    );
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: o.id, code: o.code },
    };
  }

  /** QT-03: đơn lấy nguyên dòng, giá và chiết khấu từ báo giá đã được khách chấp nhận; không gõ lại. */
  @DefTransaction()
  async createFromQuotation(user: UserDto, quotationId: string, dto: OrderFromQuotationDto) {
    const q = await this.repo.manager.findOne(QuotationEntity, {
      where: { id: quotationId, isDeleted: false },
    });
    if (!q) throw new NotFoundException(this.i18n.commonTranslate('quotation_not_found'));
    if (q.status !== 'accepted') this.err('quotation_not_accepted');
    if (q.validUntil < today()) this.err('quotation_expired');
    const existed = await this.repo.findOne({
      where: {
        quotationId,
        isDeleted: false,
        status: In(['draft', 'confirmed', 'in_progress', 'on_hold', 'completed']),
      },
    });
    if (existed) this.err('quotation_already_ordered');
    const customer = await this.checkParties({
      customerId: q.customerId,
      contactId: q.contactId,
      paymentTermId: dto.paymentTermId,
    });
    const qLines = await this.repo.manager.find(QuotationLineEntity, {
      where: { quotationId, isDeleted: false },
      order: { lineNo: 'ASC' },
    });
    const o = this.repo.create({
      id: uuidv4(),
      code: await this.numberSeries.next('salesOrder'),
      channel: 'direct',
      customerId: q.customerId,
      contactId: q.contactId ?? null,
      quotationId,
      opportunityId: q.opportunityId ?? null,
      campaignId: q.opportunityId ? await this.campaignOf(q.opportunityId) : null,
      ownerEmployeeId: q.ownerEmployeeId,
      orderDate: today(),
      expectedDeliveryDate: dto.expectedDeliveryDate ?? null,
      shipToAddress: dto.shipToAddress ?? customer.address ?? null,
      paymentTermId: dto.paymentTermId ?? null,
      status: 'draft',
      grossAmount: q.grossAmount,
      discountAmount: round2(
        Number(q.lineDiscountAmount) + Number(q.orderDiscountAmount) + Number(q.redeemAmount),
      ),
      orderDiscountPercent: q.orderDiscountPercent,
      redeemPoints: q.redeemPoints,
      redeemAmount: q.redeemAmount,
      netAmount: q.netAmount,
      taxAmount: q.taxAmount,
      grandTotal: q.grandTotal,
      depositAmount: await this.depositOf(dto.paymentTermId, Number(q.grandTotal)),
      createdBy: user.id,
    });
    await this.repo.insert(o);
    await this.writeLines(
      user,
      o.id,
      qLines.map(l => ({
        lineNo: l.lineNo,
        productId: l.productId,
        description: l.description,
        uomCode: l.uomCode,
        qty: l.qty,
        listPrice: l.listPrice,
        unitPrice: round2(Number(l.netAmount) / Number(l.qty)),
        lineDiscountPercent: l.lineDiscountPercent,
        discountAmount: round2(Number(l.qty) * Number(l.listPrice) - Number(l.netAmount)),
        netAmount: l.netAmount,
        taxRate: l.taxRate,
        taxAmount: l.taxAmount,
        overDeliveryPercent: 0,
        unitCost: l.unitCost ?? null,
      })),
    );
    await this.log.action(
      user,
      'SalesOrderEntity',
      o.id,
      'CREATE',
      `Tạo đơn hàng ${o.code} từ báo giá ${q.code} lần ${q.revision}`,
    );
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: o.id, code: o.code },
    };
  }

  /** QT-36: chỉ sửa khi còn nháp. Đơn tạo từ báo giá giữ nguyên giá, chỉ sửa thông tin giao hàng. */
  @DefTransaction()
  async update(user: UserDto, id: string, dto: SaveOrderDto) {
    const o = await this.getOrFail(id);
    if (o.status !== 'draft') this.err('order_not_draft');
    if (o.quotationId) {
      await this.repo.update(id, {
        expectedDeliveryDate: dto.expectedDeliveryDate ?? o.expectedDeliveryDate,
        shipToAddress: dto.shipToAddress ?? o.shipToAddress,
        paymentTermId: dto.paymentTermId ?? o.paymentTermId,
        depositAmount: await this.depositOf(
          dto.paymentTermId ?? o.paymentTermId,
          Number(o.grandTotal),
        ),
        note: dto.note ?? o.note,
        updatedBy: user.id,
      });
    } else {
      await this.checkParties({ ...dto, customerId: o.customerId });
      const [creator] = await this.repo.query(`SELECT "customerId" FROM users WHERE id = $1`, [
        o.createdBy,
      ]);
      const { totals, rows, redeemPoints, promo } = await this.buildLines(
        { ...dto, customerId: o.customerId, couponCodes: dto.couponCodes ?? o.couponCodes },
        o.orderDate,
        creator?.customerId ? 'portal' : 'direct',
      );
      this.assertCoupons(promo.rejected);
      await this.repo.update(id, {
        contactId: dto.contactId ?? null,
        expectedDeliveryDate: dto.expectedDeliveryDate ?? null,
        shipToAddress: dto.shipToAddress ?? null,
        paymentTermId: dto.paymentTermId ?? null,
        grossAmount: totals.grossAmount,
        discountAmount: round2(
          totals.lineDiscountAmount +
            totals.promotionAmount +
            totals.orderDiscountAmount +
            totals.redeemAmount,
        ),
        redeemPoints,
        redeemAmount: totals.redeemAmount,
        orderDiscountPercent: totals.orderDiscountPercent,
        promotions: promo.applied,
        promotionAmount: totals.promotionAmount,
        couponCodes: promo.applied.flatMap(a => a.couponCode ?? []),
        netAmount: totals.netAmount,
        taxAmount: totals.taxAmount,
        grandTotal: totals.grandTotal,
        depositAmount: await this.depositOf(dto.paymentTermId, totals.grandTotal),
        note: dto.note,
        updatedBy: user.id,
      });
      await this.writeLines(user, id, rows);
    }
    await this.log.action(user, 'SalesOrderEntity', id, 'UPDATE', `Sửa đơn hàng ${o.code}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Cơ hội gắn với đơn tự chốt thắng khi đơn được xác nhận (dữ liệu chảy một chiều, QT-03). */
  private async winOpportunity(user: UserDto, opportunityId: string, amount: number) {
    const opp = await this.repo.manager.findOne(OpportunityEntity, {
      where: { id: opportunityId, isDeleted: false },
    });
    if (!opp || opp.status !== 'open') return;
    const won = await this.repo.manager.findOne(SalesStageEntity, {
      where: { stageType: 'won', isDeleted: false, isActive: true },
      order: { stageOrder: 'ASC' },
    });
    if (!won) return;
    await this.repo.manager.update(OpportunityEntity, opportunityId, {
      status: 'won',
      salesStageId: won.id,
      probability: 100,
      forecastCategory: 'commit',
      amount,
      closedAt: new Date(),
      updatedBy: user.id,
    });
    await this.repo.manager.insert(OpportunityStageLogEntity, {
      id: uuidv4(),
      opportunityId,
      fromStageId: opp.salesStageId,
      toStageId: won.id,
      changedAt: new Date(),
      changedBy: user.id,
      amount,
      probability: 100,
      note: 'Đơn hàng được xác nhận',
      createdBy: user.id,
    });
  }

  /** QT-33: xác nhận đơn; vượt hạn mức nợ thì tạm giữ hoặc cảnh báo theo mức kiểm soát của khách. */
  @DefTransaction()
  async confirm(user: UserDto, id: string) {
    const o = await this.getOrFail(id);
    if (o.status !== 'draft') this.err('order_not_draft');
    const [credit, exposure] = await Promise.all([
      this.credit.current(o.customerId),
      this.credit.openExposure(o.customerId, o.id),
    ]);
    const result = evaluateCredit(
      credit
        ? { creditLimit: Number(credit.creditLimit), controlLevel: credit.controlLevel }
        : null,
      exposure,
      Number(o.grandTotal),
    );
    // QT-33: có nợ quá hạn lâu hơn mức cho phép (mặc định 30 ngày) thì cũng tạm giữ, trừ khách "cho phép".
    const overdueDays = await this.invoices.maxOverdueDays(o.customerId);
    const overdueLimit = Number(process.env.CREDIT_OVERDUE_HOLD_DAYS || 30);
    const overdueHold = overdueDays > overdueLimit && credit?.controlLevel !== 'allow';
    const hold = result.outcome === 'hold' || overdueHold;
    // QT-52: trừ điểm ngay khi xác nhận (kể cả đơn bị giữ) để không đổi cùng một điểm hai lần.
    if (o.redeemPoints > 0)
      await this.loyalty.redeem(o.customerId, o.redeemPoints, 'sales_order', o.id, `Đơn ${o.code}`);
    // K-04: lượt khuyến mại cũng tính từ lúc xác nhận; chương trình đã hết thì phải tính lại đơn.
    if (o.promotions?.length)
      await this.promotions.commit(
        {
          type: 'sales_order',
          id: o.id!,
          code: o.code,
          customerId: o.customerId,
          netAmount: Number(o.netAmount),
        },
        o.promotions,
        user.id,
      );
    await this.repo.update(id, {
      status: hold ? 'on_hold' : 'confirmed',
      holdReason: hold ? (result.outcome === 'hold' ? 'credit_limit' : 'overdue') : null,
      holdNote: hold
        ? result.outcome === 'hold'
          ? `Nợ dự kiến ${result.exposure.toLocaleString('vi-VN')} vượt hạn mức ${result.limit?.toLocaleString('vi-VN')}`
          : `Khách có nợ quá hạn ${overdueDays} ngày (mức cho phép ${overdueLimit} ngày)`
        : null,
      confirmedAt: hold ? null : new Date(),
      updatedBy: user.id,
    });
    if (!hold)
      await this.commissions.onOrderConfirmed(
        user.id,
        o,
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()),
      );
    if (!hold && o.opportunityId)
      await this.winOpportunity(user, o.opportunityId, Number(o.netAmount));
    if (!hold) await this.wms.orderConfirmed(id);
    await this.log.approval(user, DOC, id, 'submit', 0, hold ? 'Vượt hạn mức nợ' : undefined);
    await this.log.action(
      user,
      'SalesOrderEntity',
      id,
      'UPDATE',
      hold ? `Đơn ${o.code} bị tạm giữ do vượt hạn mức nợ` : `Xác nhận đơn ${o.code}`,
      { status: o.status },
      { status: hold ? 'on_hold' : 'confirmed', credit: result },
    );
    if (hold)
      await this.notices.toRoles(
        [CRM_ROLES.CREDIT],
        {
          kind: 'order',
          title: `Đơn ${o.code} bị tạm giữ`,
          body:
            result.outcome === 'hold'
              ? 'Vượt hạn mức nợ'
              : `Khách có nợ quá hạn ${overdueDays} ngày`,
          refType: 'sales_order',
          refId: id,
        },
        user.id,
      );
    return {
      message: this.i18n.commonTranslate(
        hold
          ? overdueHold && result.outcome !== 'hold'
            ? 'order_on_hold_overdue'
            : 'order_on_hold_credit'
          : result.outcome === 'warn'
            ? 'order_confirmed_credit_warn'
            : 'order_confirmed',
      ),
      data: { status: hold ? 'on_hold' : 'confirmed', credit: result },
    };
  }

  /** QT-33: chỉ người có quyền tín dụng mở tạm giữ. */
  @DefTransaction()
  async releaseHold(user: UserDto, id: string, comment: string) {
    const o = await this.getOrFail(id);
    if (o.status !== 'on_hold') this.err('order_not_on_hold');
    const roles = await getRoleCodes(this.repo.manager, user.id);
    if (!user.isAdmin && !roles.has(CRM_ROLES.CREDIT) && !roles.has(CRM_ROLES.DIRECTOR))
      this.err('no_credit_permission');
    await this.repo.update(id, {
      status: 'confirmed',
      holdReason: null,
      holdNote: null,
      confirmedAt: new Date(),
      updatedBy: user.id,
    });
    await this.commissions.onOrderConfirmed(
      user.id,
      o,
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date()),
    );
    if (o.opportunityId) await this.winOpportunity(user, o.opportunityId, Number(o.netAmount));
    await this.wms.orderConfirmed(id);
    await this.log.approval(user, DOC, id, 'release', 0, comment);
    await this.log.action(
      user,
      'SalesOrderEntity',
      id,
      'UPDATE',
      `Mở tạm giữ đơn ${o.code}: ${comment}`,
    );
    await this.notices.toEmployees(
      [o.ownerEmployeeId],
      {
        kind: 'order',
        title: `Đơn ${o.code} đã được mở tạm giữ`,
        body: comment,
        refType: 'sales_order',
        refId: id,
      },
      user.id,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /**
   * Ghi nhận số đã giao (thường do Kho vận gửi sang). QT-34: không vượt SL đặt cộng % giao dư.
   * QT-06: cập nhật trạng thái giao riêng với trạng thái hóa đơn.
   */
  @DefTransaction()
  async recordDelivery(user: UserDto, id: string, dto: RecordDeliveryDto) {
    const o = await this.getOrFail(id);
    if (!['confirmed', 'in_progress'].includes(o.status)) this.err('order_not_deliverable');
    const lines = await this.lineRepo.find({
      where: { salesOrderId: id, isDeleted: false },
      relations: { product: true },
    });
    const byId = new Map(lines.map(l => [l.id, l]));
    for (const d of dto.lines) {
      const l = byId.get(d.lineId);
      if (!l) this.err('order_line_not_found');
      if (this.wms.enabled && o.wmsSentAt && !l.product?.isService) this.err('delivery_by_wms');
      const next = Number(l.deliveredQty) + d.qty;
      if (next > maxDeliverable(Number(l.qty), Number(l.overDeliveryPercent)) + 1e-9)
        this.err('over_delivery');
      l.deliveredQty = next;
    }
    for (const d of dto.lines)
      await this.lineRepo.update(d.lineId, {
        deliveredQty: byId.get(d.lineId)!.deliveredQty,
        updatedBy: user.id,
      });
    const deliveryStatus = deliveryStatusOf(
      lines.map(l => ({ qty: Number(l.qty), deliveredQty: Number(l.deliveredQty) })),
    );
    const status = deliveryStatus === 'full' ? 'completed' : 'in_progress';
    await this.repo.update(id, { deliveryStatus, status, updatedBy: user.id });
    // CRM-09: đã giao là căn cứ lập hóa đơn → sinh đề nghị xuất hóa đơn cho phần vừa giao.
    await this.invoices.requestFromOrder(user, id);
    await this.recordDistributorSellIn(
      user,
      o,
      dto.lines.map(d => ({ productId: byId.get(d.lineId)!.productId, qty: d.qty })),
    );
    await this.log.action(
      user,
      'SalesOrderEntity',
      id,
      'UPDATE',
      `Ghi nhận giao hàng đơn ${o.code}${dto.reference ? ` (phiếu ${dto.reference})` : ''}`,
      {},
      dto,
    );
    return {
      message: this.i18n.commonTranslate('update_success'),
      data: { deliveryStatus, status },
    };
  }

  /**
   * Kho vận báo số đã xuất cộng dồn của đơn: giao thêm thì đề nghị hóa đơn, đảo phiếu xuất thì trừ lại.
   * Giá vốn thật của phần đã giao đi kèm, có thể báo lại nhiều lần khi giá vốn tính lại.
   */
  @DefTransaction()
  async syncFromWms(
    user: UserDto,
    d: {
      orderId: string;
      wmsNo: string;
      documents?: string[];
      lines: { lineId: string; delivered: number; cost: number }[];
    },
  ) {
    const id = d.orderId;
    await this.repo.query(`SELECT id FROM sales_orders WHERE id = $1 FOR UPDATE`, [id]);
    const o = await this.getOrFail(id);
    const lines = await this.lineRepo.find({
      where: { salesOrderId: id, isDeleted: false },
      relations: { product: true },
    });
    const byId = new Map(lines.map(l => [l.id, l]));
    for (const r of d.lines) {
      const l = byId.get(r.lineId);
      if (!l) this.err('order_line_not_found');
      if (Number(r.cost) !== Number(l.issuedCost ?? 0))
        await this.lineRepo.update(l.id!, { issuedCost: r.cost });
    }
    const changes = applyCumulative(
      lines.map(l => ({ ...l, isService: !!l.product?.isService })),
      d.lines,
    );
    if (o.wmsNo !== d.wmsNo) await this.repo.update(id, { wmsNo: d.wmsNo });
    if (!changes.length) return;
    for (const c of changes) {
      byId.get(c.id)!.deliveredQty = c.after;
      await this.lineRepo.update(c.id, { deliveredQty: c.after, updatedBy: user.id });
    }
    const deliveryStatus = deliveryStatusOf(
      lines.map(l => ({ qty: Number(l.qty), deliveredQty: Number(l.deliveredQty) })),
    );
    const status = orderStatusAfter(o.status, deliveryStatus);
    await this.repo.update(id, { deliveryStatus, status, updatedBy: user.id });
    const invoice = await this.invoices.requestFromOrder(user, id);
    if (!invoice) await this.invoices.refreshBilling(id);
    await this.recordDistributorSellIn(
      user,
      o,
      changes.map(c => ({ productId: byId.get(c.id)!.productId, qty: c.change })),
    );
    const back = changes.some(c => c.change < 0);
    const ref = d.documents?.length ? ` (phiếu ${d.documents.join(', ')})` : '';
    await this.log.action(
      user,
      'SalesOrderEntity',
      id,
      'UPDATE',
      `Kho vận ${back ? 'đảo phiếu xuất' : 'giao hàng'} đơn ${o.code}${ref}`,
      { status: o.status, deliveryStatus: o.deliveryStatus },
      { status, deliveryStatus, changes },
    );
    const notice = { kind: 'order' as const, refType: 'sales_order', refId: id };
    if (o.status === 'cancelled' && status !== 'cancelled')
      await this.notices.toEmployees([o.ownerEmployeeId], {
        ...notice,
        title: `Đơn ${o.code} đã hủy nhưng kho đã giao`,
        body: `Kho giao trước khi nhận lệnh hủy${ref}. Liên hệ khách để nhận lại hàng hoặc lập phiếu trả.`,
      });
    // Số đã lập hóa đơn lớn hơn số đã giao: chỉ kế toán biết hóa đơn đã gửi cơ quan thuế hay chưa.
    const over = lines.filter(l => Number(l.billedQty) > Number(l.deliveredQty) + 1e-9);
    if (back && over.length)
      await this.notices.toRoles([CRM_ROLES.CREDIT], {
        ...notice,
        title: `Đơn ${o.code} có hóa đơn nhiều hơn số đã giao`,
        body: `Kho đảo phiếu xuất: ${over.map(l => l.description).join(', ')}. Hủy đề nghị xuất hóa đơn hoặc lập hóa đơn điều chỉnh.`,
      });
  }

  /** QT-35: chưa giao gì thì hủy được; đã giao một phần thì chỉ đóng phần còn lại kèm lý do. */
  @DefTransaction()
  async cancelOrClose(user: UserDto, id: string, reason: string) {
    const o = await this.getOrFail(id);
    if (['closed', 'cancelled', 'completed'].includes(o.status)) this.err('order_already_closed');
    const status = o.deliveryStatus === 'none' ? 'cancelled' : 'closed';
    await this.repo.update(id, {
      status,
      closeReason: reason,
      holdReason: null,
      updatedBy: user.id,
    });
    if (o.redeemPoints > 0 && o.status !== 'draft') {
      let points = o.redeemPoints;
      if (status === 'closed') {
        // Đóng phần còn lại: hoàn điểm theo tỷ lệ tiền hàng chưa giao.
        const ls = await this.lineRepo.find({ where: { salesOrderId: id, isDeleted: false } });
        points = Math.floor(o.redeemPoints * undeliveredShare(ls));
      }
      await this.loyalty.refund(
        o.customerId,
        points,
        'sales_order',
        o.id,
        `${status === 'cancelled' ? 'Hủy' : 'Đóng phần còn lại'} đơn ${o.code}`,
      );
    }
    if (status === 'cancelled') await this.promotions.release('sales_order', id);
    await this.wms.orderClosed(o, reason);
    await this.log.approval(user, DOC, id, 'cancel', 0, reason);
    await this.log.action(
      user,
      'SalesOrderEntity',
      id,
      'UPDATE',
      `${status === 'cancelled' ? 'Hủy' : 'Đóng phần còn lại của'} đơn ${o.code}: ${reason}`,
    );
    return { message: this.i18n.commonTranslate('update_success'), data: { status } };
  }

  async softDelete(user: UserDto, id: string) {
    const o = await this.getOrFail(id);
    if (o.status !== 'draft') this.err('order_cannot_delete');
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
    });
    await this.log.action(user, 'SalesOrderEntity', id, 'DELETE', `Xóa đơn nháp ${o.code}`);
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  async findOne(id: string, user?: UserDto) {
    const o = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: {
        customer: true,
        contact: true,
        quotation: true,
        ownerEmployee: true,
        paymentTerm: true,
      },
    });
    if (!o) throw new NotFoundException(this.i18n.commonTranslate('order_not_found'));
    if (user && !(await inScope(this.repo.manager, user, (o as any).ownerEmployeeId)))
      throw new NotFoundException();
    const [lines, approvals, credit] = await Promise.all([
      this.lineRepo.find({
        where: { salesOrderId: id, isDeleted: false },
        relations: { product: true },
        order: { lineNo: 'ASC' },
      }),
      this.log.approvals(DOC, id),
      this.credit.summary(o.customerId),
    ]);
    const stock = await this.wms.available(lines.map(l => l.productId));
    for (const l of lines as any[]) l.available = stock.get(l.productId) ?? null;
    return {
      message: this.i18n.commonTranslate('find_success'),
      data: {
        ...o,
        wmsManaged: this.wms.enabled && !!o.wmsSentAt,
        lines,
        approvals,
        credit: { ...credit, history: undefined },
      },
    };
  }

  async pagination(body: PaginationDto<OrderFilterDto>, user?: UserDto) {
    const { skip = 0, take = 20, where = {} as OrderFilterDto } = body;
    const qb = this.repo
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.customer', 'c')
      .leftJoinAndSelect('o.ownerEmployee', 'e')
      .where('o."isDeleted" = false');
    if (user) await applyScope(qb, this.repo.manager, user, 'o."ownerEmployeeId"');
    if (where.status) qb.andWhere('o.status = :status', { status: where.status });
    if (where.deliveryStatus) qb.andWhere('o."deliveryStatus" = :ds', { ds: where.deliveryStatus });
    if (where.customerId) qb.andWhere('o."customerId" = :cid', { cid: where.customerId });
    if (where.ownerEmployeeId)
      qb.andWhere('o."ownerEmployeeId" = :eid', { eid: where.ownerEmployeeId });
    if (where.dateFrom) qb.andWhere('o."orderDate" >= :df', { df: where.dateFrom });
    if (where.dateTo) qb.andWhere('o."orderDate" <= :dt', { dt: where.dateTo });
    if (where.keyword)
      qb.andWhere('(o.code ILIKE :kw OR c.name ILIKE :kw)', { kw: `%${where.keyword}%` });
    const [data, total] = await qb
      .orderBy('o.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
