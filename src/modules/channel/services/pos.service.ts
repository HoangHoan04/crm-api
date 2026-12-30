import { normalizePhone } from '~/common/helpers/phone.helper';
import { LoyaltyService } from '../../engagement/services/loyalty.service';
import { Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, PosProfileEntity, PosSaleEntity, ProductEntity } from '~/entities';
import {
  PosCashMoveRepo,
  PosProfileRepo,
  PosSaleLineRepo,
  PosSaleRepo,
  PosShiftPaymentRepo,
  PosShiftRepo,
} from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { BaseCatalogService } from '../../catalog/base-catalog.service';
import { CustomerService } from '../../customer/customer.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { PriceListService } from '../../sales/services/price-list.service';
import { PromotionService } from '../../promotion/promotion.service';
import { WmsLinkService } from '../../wms/services/wms-link.service';
import {
  allocateRefund,
  expectedByMethod,
  PAY_METHODS,
  posLine,
  settlePayments,
  varianceCheck,
} from '../channel.rules';
import {
  CashMoveDto,
  CloseShiftDto,
  CreatePosSaleDto,
  OpenShiftDto,
  PosReturnDto,
  PosSaleFilterDto,
  SavePosProfileDto,
  ShiftFilterDto,
} from '../dto';
import { isStoreManager } from './roles';

const r2 = (n: number) => Math.round(n * 100) / 100;
const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);

@Injectable()
export class PosProfileService extends BaseCatalogService<PosProfileEntity> {
  protected readonly entityType = 'PosProfileEntity';
  protected readonly label = 'quầy bán';
  protected readonly extraFields = [
    'warehouseCode',
    'priceListId',
    'cashVarianceLimit',
    'walkInCustomerId',
  ];
  constructor(
    repo: PosProfileRepo,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
    private readonly customers: CustomerService,
  ) {
    super(repo, i18n, actionLog);
  }

  /** Mỗi quầy có một khách lẻ riêng nếu không chọn sẵn. */
  async create(dto: SavePosProfileDto, user: UserDto) {
    if (!dto.walkInCustomerId) {
      const c = await this.customers.createEntity(
        {
          name: `Khách lẻ - ${dto.name}`,
          customerType: 'individual',
          channelRole: 'direct',
        } as any,
        user,
      );
      dto.walkInCustomerId = c.id;
    }
    return super.create(dto as any, user);
  }
}

@Injectable()
export class PosService {
  constructor(
    private readonly profiles: PosProfileRepo,
    private readonly shifts: PosShiftRepo,
    private readonly shiftPayments: PosShiftPaymentRepo,
    private readonly cashMoves: PosCashMoveRepo,
    private readonly sales: PosSaleRepo,
    private readonly saleLines: PosSaleLineRepo,
    private readonly prices: PriceListService,
    private readonly loyalty: LoyaltyService,
    private readonly numberSeries: NumberSeriesService,
    private readonly actionLog: ActionLogService,
    private readonly i18n: I18nCustomService,
    private readonly wms: WmsLinkService,
    private readonly promotions: PromotionService,
  ) {}

  private err(key: string, args?: Record<string, any>): never {
    throw new BusinessException(this.i18n.commonTranslate(key, args));
  }

  private async log(user: UserDto, id: string, type: string, description: string) {
    await this.actionLog.create({
      entityId: id,
      entityType: type,
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description,
      dataBefore: '{}',
      dataAfter: '{}',
    } as any);
  }

  private async myOpenShift(user: UserDto) {
    if (!user.employeeId) this.err('employee_required');
    const s = await this.shifts.findOne({
      where: { cashierEmployeeId: user.employeeId, status: 'open', isDeleted: false },
      relations: { posProfile: true },
    });
    if (!s) this.err('pos_no_open_shift');
    return s;
  }

  // ---------- Ca ----------

  /** Mở ca: một thu ngân một ca, một quầy một ca (QT-64). */
  @DefTransaction()
  async openShift(user: UserDto, dto: OpenShiftDto) {
    if (!user.employeeId) this.err('employee_required');
    const profile = await this.profiles.findOne({
      where: { id: dto.posProfileId, isDeleted: false, isActive: true },
    });
    if (!profile) throw new NotFoundException(this.i18n.commonTranslate('pos_profile_not_found'));
    if (
      await this.shifts.count({
        where: { cashierEmployeeId: user.employeeId, status: 'open', isDeleted: false },
      })
    )
      this.err('pos_cashier_has_shift');
    if (
      await this.shifts.count({
        where: { posProfileId: profile.id, status: 'open', isDeleted: false },
      })
    )
      this.err('pos_profile_has_shift');
    const code = await this.numberSeries.next('posShift');
    const id = uuidv4();
    await this.shifts.insert({
      id,
      code,
      posProfileId: profile.id,
      cashierEmployeeId: user.employeeId,
      openedAt: new Date(),
      status: 'open',
      createdBy: user.id,
    } as any);
    const opening = Object.fromEntries(dto.opening.map(o => [o.method, o.amount]));
    for (const m of PAY_METHODS)
      await this.shiftPayments.insert({
        shiftId: id,
        method: m,
        openingAmount: opening[m] ?? 0,
        createdBy: user.id,
      } as any);
    await this.log(user, id, 'PosShiftEntity', `Mở ca ${code}`);
    return { message: this.i18n.commonTranslate('pos_shift_opened'), data: { id, code } };
  }

  /** Ca đang mở của tôi. Không trả số hệ thống tính để thu ngân đếm mù (QT-66). */
  async current(user: UserDto) {
    if (!user.employeeId) return { data: null };
    const s = await this.shifts.findOne({
      where: { cashierEmployeeId: user.employeeId, status: 'open', isDeleted: false },
      relations: { posProfile: true },
    });
    if (!s) return { data: null };
    const [count, payments] = await Promise.all([
      this.sales.count({ where: { shiftId: s.id, status: 'completed', isDeleted: false } }),
      this.shiftPayments.find({
        where: { shiftId: s.id, isDeleted: false },
        select: { method: true, openingAmount: true },
      }),
    ]);
    return { data: { ...s, saleCount: count, payments } };
  }

  async cashMove(user: UserDto, dto: CashMoveDto) {
    const s = await this.myOpenShift(user);
    await this.cashMoves.insert({ shiftId: s.id, ...dto, createdBy: user.id } as any);
    await this.log(
      user,
      s.id,
      'PosShiftEntity',
      `${dto.direction === 'in' ? 'Nộp' : 'Rút'} ${dto.amount} tiền mặt ca ${s.code}: ${dto.reason}`,
    );
    return { message: this.i18n.commonTranslate('create_success') };
  }

  async figures(shiftId: string) {
    const pays = await this.shiftPayments.find({ where: { shiftId, isDeleted: false } });
    const sales = await this.sales.find({
      where: { shiftId, status: 'completed', isDeleted: false },
    });
    const moves = await this.cashMoves.find({ where: { shiftId, isDeleted: false } });
    const salesBy: Record<string, number> = {};
    const refundsBy: Record<string, number> = {};
    for (const s of sales) {
      for (const p of s.payments) {
        const bucket = s.saleType === 'return' ? refundsBy : salesBy;
        bucket[p.method] = r2((bucket[p.method] ?? 0) + Number(p.amount));
      }
      if (s.saleType === 'sale' && Number(s.changeAmount))
        salesBy.cash = r2((salesBy.cash ?? 0) - Number(s.changeAmount));
    }
    const opening = Object.fromEntries(pays.map(p => [p.method, Number(p.openingAmount)]));
    const cashIn = moves
      .filter(m => m.direction === 'in')
      .reduce((s, m) => s + Number(m.amount), 0);
    const cashOut = moves
      .filter(m => m.direction === 'out')
      .reduce((s, m) => s + Number(m.amount), 0);
    return {
      opening,
      sales: salesBy,
      refunds: refundsBy,
      cashIn,
      cashOut,
      expected: expectedByMethod({ opening, sales: salesBy, refunds: refundsBy, cashIn, cashOut }),
      saleTotal: r2(
        sales.filter(s => s.saleType === 'sale').reduce((a, s) => a + Number(s.grandTotal), 0),
      ),
      returnTotal: r2(
        sales
          .filter(s => s.saleType === 'return')
          .reduce((a, s) => a + Math.abs(Number(s.grandTotal)), 0),
      ),
    };
  }

  /** Đóng ca: thu ngân nhập số đếm, hệ thống so với số tính; vượt mức phải có lý do (QT-66, QT-67). */
  @DefTransaction()
  async closeShift(user: UserDto, dto: CloseShiftDto) {
    const s = await this.myOpenShift(user);
    const f = await this.figures(s.id);
    const counted = Object.fromEntries(dto.counted.map(c => [c.method, c.amount]));
    const limit = Number(s.posProfile!.cashVarianceLimit);
    const rows = PAY_METHODS.map(m => ({
      method: m,
      expected: f.expected[m],
      counted: counted[m] ?? 0,
      ...varianceCheck(f.expected[m], counted[m] ?? 0, m === 'cash' ? limit : 0),
    }));
    const needReason = rows.some(r => r.needsReason);
    if (needReason && !dto.varianceReason?.trim()) {
      const cash = rows.find(r => r.method === 'cash')!;
      throw new BusinessException(
        this.i18n.commonTranslate('pos_variance_reason_required', {
          diff: cash.difference.toLocaleString('vi-VN'),
        }),
      );
    }
    for (const r of rows)
      await this.shiftPayments.update(
        { shiftId: s.id, method: r.method },
        {
          expectedAmount: r.expected,
          countedAmount: r.counted,
          differenceAmount: r.difference,
          updatedBy: user.id,
        },
      );
    await this.shifts.update(s.id, {
      status: 'closed',
      closedAt: new Date(),
      varianceReason: dto.varianceReason ?? (null as any),
      updatedBy: user.id,
    });
    await this.log(user, s.id, 'PosShiftEntity', `Đóng ca ${s.code}`);
    return {
      message: this.i18n.commonTranslate('pos_shift_closed'),
      data: { id: s.id, rows, needsApproval: true },
    };
  }

  /** Quản lý duyệt ca; không tự duyệt ca của mình (QT-56). */
  async approveShift(user: UserDto, id: string) {
    const s = await this.shifts.findOne({ where: { id, isDeleted: false } });
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('pos_shift_not_found'));
    if (s.status !== 'closed') this.err('pos_shift_not_closed');
    if (!(await isStoreManager(this.shifts.manager, user))) this.err('pos_manager_only');
    if (s.cashierEmployeeId === user.employeeId) this.err('self_approval_forbidden');
    await this.shifts.update(id, {
      status: 'approved',
      approvedBy: user.id,
      approvedByName: user.name,
      approvedAt: new Date(),
      updatedBy: user.id,
    });
    await this.log(user, id, 'PosShiftEntity', `Duyệt ca ${s.code}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async shiftDetail(user: UserDto, id: string) {
    const s = await this.shifts.findOne({
      where: { id, isDeleted: false },
      relations: { posProfile: true, cashier: true, payments: true },
    });
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('pos_shift_not_found'));
    const f = await this.figures(id);
    const moves = await this.cashMoves.find({
      where: { shiftId: id, isDeleted: false },
      order: { createdDate: 'ASC' },
    });
    // Ca đang mở: chỉ quản lý mới thấy số hệ thống tính.
    const hide = s.status === 'open' && !(await isStoreManager(this.shifts.manager, user));
    return { data: { ...s, figures: hide ? null : f, moves } };
  }

  async shiftPagination(body: PaginationDto<ShiftFilterDto>) {
    const { skip = 0, take = 20, where = {} as ShiftFilterDto } = body;
    const qb = this.shifts
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.posProfile', 'p')
      .leftJoinAndSelect('s.cashier', 'c')
      .leftJoinAndSelect('s.payments', 'pm')
      .where('s."isDeleted" = false');
    if (where.status) qb.andWhere('s.status = :st', { st: where.status });
    if (where.posProfileId) qb.andWhere('s."posProfileId" = :pid', { pid: where.posProfileId });
    const [data, total] = await qb
      .orderBy('s.openedAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    for (const s of data as any[]) {
      const cash = s.payments?.find((p: any) => p.method === 'cash');
      s.cashDifference = s.status === 'open' ? null : (cash?.differenceAmount ?? null);
      delete s.payments;
    }
    return { data, total };
  }

  // ---------- Bán ----------

  /** Tính tiền theo bảng giá (giá chưa thuế + thuế), kiểm quyền giảm giá tay (QT-68). */
  private async price(
    user: UserDto,
    profile: PosProfileEntity,
    dto: {
      lines: CreatePosSaleDto['lines'];
      customerId?: string;
      customerPhone?: string;
      redeemPoints?: number;
      couponCodes?: string[];
      usePromotions?: boolean;
    },
  ) {
    if (
      dto.lines.some(l => (l.discountAmount ?? 0) > 0) &&
      !(await isStoreManager(this.shifts.manager, user))
    )
      this.err('pos_discount_manager_only');
    // Khách đưa số điện thoại tích điểm: tìm khách theo số đã chuẩn hóa.
    let customerId = dto.customerId ?? profile.walkInCustomerId;
    if (!dto.customerId && dto.customerPhone) {
      const found = await this.sales.manager.findOne(CustomerEntity, {
        where: { phoneNormalized: normalizePhone(dto.customerPhone) ?? '-', isDeleted: false },
      });
      if (found) customerId = found.id;
    }
    const qty: Record<string, number> = {};
    for (const l of dto.lines) qty[l.productId] = (qty[l.productId] ?? 0) + l.qty;
    const resolved = await this.prices.resolvePrices(customerId, Object.keys(qty), vnDate(), qty);
    const products = await this.sales.manager.find(ProductEntity, {
      where: { id: In(Object.keys(qty)) },
    });
    const pById = new Map(products.map(p => [p.id, p]));
    const lines = dto.lines.map(l => {
      const price = resolved[l.productId];
      if (!price || price.listPrice == null || !pById.has(l.productId))
        this.err('pos_no_price', { product: pById.get(l.productId)?.name ?? l.productId });
      const c = posLine({
        qty: l.qty,
        unitPrice: price.listPrice!,
        discountAmount: l.discountAmount,
        vatRate: price.taxRate,
      });
      if (c.net < 0) this.err('pos_discount_too_big');
      return {
        ...l,
        unitPrice: price.listPrice!,
        vatRate: price.taxRate,
        description: pById.get(l.productId)!.name,
        ...c,
      };
    });
    // K-04: khuyến mại tính trên tiền sau giảm giá tay, trước đổi điểm.
    const promo =
      dto.usePromotions || dto.couponCodes?.length
        ? await this.promotions.evaluate({
            channel: 'pos',
            customerId,
            anonymous: customerId === profile.walkInCustomerId,
            codes: dto.couponCodes,
            lines: lines.map(l => ({ productId: l.productId, qty: l.qty, amount: l.net })),
          })
        : null;
    promo?.lineDiscounts.forEach((d, i) => {
      if (!(d > 0)) return;
      const l = lines[i];
      const discountAmount = r2((l.discountAmount ?? 0) + d);
      Object.assign(l, {
        discountAmount,
        ...posLine({ qty: l.qty, unitPrice: l.unitPrice, discountAmount, vatRate: l.vatRate }),
      });
    });
    // Đổi điểm là giảm giá (QT-52): chia vào các dòng theo tỷ lệ tiền hàng, giảm cả thuế.
    let redeemValue = 0;
    let redeemPoints = 0;
    if (dto.redeemPoints && dto.redeemPoints > 0) {
      if (customerId === profile.walkInCustomerId) this.err('loyalty_need_customer');
      const sumNet = lines.reduce((a, l) => a + l.net, 0);
      const r = await this.loyalty.quoteRedeem(customerId, dto.redeemPoints, sumNet);
      redeemValue = r.amount;
      redeemPoints = r.points;
      let left = redeemValue;
      lines.forEach((l, i) => {
        const extra =
          i === lines.length - 1
            ? left
            : sumNet > 0
              ? Math.round((redeemValue * l.net) / sumNet)
              : 0;
        left -= extra;
        const c = posLine({
          qty: l.qty,
          unitPrice: l.unitPrice,
          discountAmount: (l.discountAmount ?? 0) + extra,
          vatRate: l.vatRate,
        });
        Object.assign(l, { discountAmount: (l.discountAmount ?? 0) + extra, ...c });
      });
    }
    const subtotal = r2(lines.reduce((a, l) => a + l.gross, 0));
    const discountAmount = r2(lines.reduce((a, l) => a + (l.discountAmount ?? 0), 0));
    const vatAmount = r2(lines.reduce((a, l) => a + l.vatAmount, 0));
    const grandTotal = r2(lines.reduce((a, l) => a + l.lineTotal, 0));
    return {
      customerId,
      lines,
      subtotal,
      discountAmount,
      vatAmount,
      grandTotal,
      redeemValue,
      redeemPoints,
      promotions: promo?.applied ?? [],
      promotionAmount: promo?.total ?? 0,
      promotionHints: promo?.hints ?? [],
      rejectedCodes: promo?.rejected ?? [],
    };
  }

  /** Bảng giá của quầy để máy quầy giữ sẵn, dùng khi mất mạng (QT-70). */
  async priceBook(user: UserDto) {
    const s = await this.myOpenShift(user);
    const products = await this.sales.manager.find(ProductEntity, {
      where: { isActive: true, isDeleted: false },
      order: { name: 'ASC' },
    });
    const resolved = products.length
      ? await this.prices.resolvePrices(
          s.posProfile!.walkInCustomerId,
          products.map(p => p.id!),
          vnDate(),
        )
      : {};
    return {
      data: products
        .filter(p => resolved[p.id!]?.listPrice != null)
        .map(p => ({
          productId: p.id,
          unitPrice: resolved[p.id!].listPrice,
          vatRate: resolved[p.id!].taxRate,
        })),
    };
  }

  /** Xem trước tiền của giỏ hàng, không lưu. */
  async quote(
    user: UserDto,
    dto: {
      lines: CreatePosSaleDto['lines'];
      customerId?: string;
      customerPhone?: string;
      redeemPoints?: number;
      couponCodes?: string[];
      usePromotions?: boolean;
    },
  ) {
    const s = await this.myOpenShift(user);
    const r = await this.price(user, s.posProfile!, dto);
    return {
      data: {
        ...r,
        lines: r.lines.map(l => ({
          productId: l.productId,
          description: l.description,
          qty: l.qty,
          unitPrice: l.unitPrice,
          discountAmount: l.discountAmount ?? 0,
          vatRate: l.vatRate,
          vatAmount: l.vatAmount,
          lineTotal: l.lineTotal,
        })),
      },
    };
  }

  /** Bán: phải có ca mở (QT-65); gửi lại cùng clientRef không tạo trùng (QT-70). */
  @DefTransaction()
  async createSale(user: UserDto, dto: CreatePosSaleDto) {
    if (dto.clientRef) {
      const dup = await this.sales.findOne({ where: { clientRef: dto.clientRef } });
      if (dup)
        return {
          message: this.i18n.commonTranslate('pos_sale_duplicate'),
          data: { id: dup.id, code: dup.code, duplicate: true },
        };
    }
    const s = await this.myOpenShift(user);
    const profile = s.posProfile!;
    const {
      customerId,
      lines,
      subtotal,
      discountAmount,
      vatAmount,
      grandTotal,
      redeemValue,
      redeemPoints,
      promotions,
      promotionAmount,
      rejectedCodes,
    } = await this.price(user, profile, dto);
    if (rejectedCodes.length)
      throw new BusinessException(rejectedCodes.map(x => `${x.code}: ${x.reason}`).join('; '));
    const pay = settlePayments(grandTotal, dto.payments);
    if (!pay.ok)
      this.err(pay.reason === 'underpaid' ? 'pos_underpaid' : 'pos_noncash_over', {
        total: grandTotal.toLocaleString('vi-VN'),
      });
    const id = uuidv4();
    const code = await this.numberSeries.next('posSale');
    await this.sales.insert({
      id,
      code,
      shiftId: s.id,
      posProfileId: profile.id,
      customerId,
      customerPhone: dto.customerPhone,
      saleType: 'sale',
      subtotal,
      discountAmount,
      promotions,
      promotionAmount,
      vatAmount,
      grandTotal,
      payments: dto.payments,
      changeAmount: pay.change,
      status: 'completed',
      clientRef: dto.clientRef,
      soldAt: dto.soldAt ? new Date(dto.soldAt) : new Date(),
      createdBy: user.id,
    } as any);
    for (const l of lines)
      await this.saleLines.insert({
        saleId: id,
        productId: l.productId,
        description: l.description,
        qty: l.qty,
        unitPrice: l.unitPrice,
        discountAmount: l.discountAmount ?? 0,
        vatRate: l.vatRate,
        vatAmount: l.vatAmount,
        lineTotal: l.lineTotal,
        createdBy: user.id,
      } as any);
    if (promotions.length)
      await this.promotions.commit(
        { type: 'pos_sale', id, code, customerId, netAmount: r2(subtotal - discountAmount) },
        promotions,
        user.id,
      );
    if (redeemPoints > 0)
      await this.loyalty.redeem(customerId, redeemPoints, 'pos_sale', id, `Hóa đơn ${code}`);
    const earned =
      customerId !== profile.walkInCustomerId
        ? await this.loyalty.earn(
            customerId,
            r2(subtotal - discountAmount),
            'pos_sale',
            id,
            `Hóa đơn ${code}`,
          )
        : 0;
    await this.wms.posSold(id);
    const manual = r2(discountAmount - redeemValue - promotionAmount);
    if (manual > 0)
      await this.log(user, id, 'PosSaleEntity', `Giảm giá tay ${manual} trên ${code}`);
    return {
      message: this.i18n.commonTranslate('pos_sale_done'),
      data: { id, code, grandTotal, change: pay.change, pointsEarned: earned, redeemValue },
    };
  }

  /** Trả hàng theo hóa đơn gốc, hoàn đúng hình thức đã trả, ghi vào ca đang mở (QT-69). */
  @DefTransaction()
  async returnSale(user: UserDto, id: string, dto: PosReturnDto) {
    const s = await this.myOpenShift(user);
    const orig = await this.sales.findOne({
      where: { id, isDeleted: false },
      relations: { lines: true },
    });
    if (!orig || orig.saleType !== 'sale')
      throw new NotFoundException(this.i18n.commonTranslate('pos_sale_not_found'));
    if (orig.status !== 'completed') this.err('pos_sale_cancelled');
    const byId = new Map(orig.lines!.map(l => [l.id, l]));
    let total = 0,
      vat = 0,
      sub = 0;
    const out: any[] = [];
    for (const r of dto.lines) {
      const l = byId.get(r.lineId);
      if (!l) this.err('pos_line_not_found');
      if (r.qty > Number(l.qty) - Number(l.returnedQty))
        this.err('pos_return_too_many', { product: l.description });
      const ratio = r.qty / Number(l.qty);
      const lineTotal = r2(Number(l.lineTotal) * ratio);
      const vatAmount = r2(Number(l.vatAmount) * ratio);
      total += lineTotal;
      vat += vatAmount;
      sub += r2(Number(l.unitPrice) * r.qty);
      out.push({ l, qty: r.qty, lineTotal, vatAmount });
    }
    total = r2(total);
    const prior = await this.sales.find({
      where: { returnOfId: orig.id, status: 'completed', isDeleted: false },
    });
    const already: Record<string, number> = {};
    for (const p of prior)
      for (const x of p.payments)
        already[x.method] = r2((already[x.method] ?? 0) + Number(x.amount));
    const paidNet = orig.payments.map(p => ({
      method: p.method,
      amount:
        p.method === 'cash' ? r2(Number(p.amount) - Number(orig.changeAmount)) : Number(p.amount),
    }));
    const refunds = allocateRefund(total, paidNet, already);
    const rid = uuidv4();
    const code = await this.numberSeries.next('posSale');
    await this.sales.insert({
      id: rid,
      code,
      shiftId: s.id,
      posProfileId: s.posProfileId,
      customerId: orig.customerId,
      customerPhone: orig.customerPhone,
      saleType: 'return',
      returnOfId: orig.id,
      subtotal: -r2(sub),
      discountAmount: 0,
      vatAmount: -r2(vat),
      grandTotal: -total,
      payments: refunds,
      changeAmount: 0,
      status: 'completed',
      soldAt: new Date(),
      createdBy: user.id,
    } as any);
    for (const o of out) {
      await this.saleLines.insert({
        saleId: rid,
        productId: o.l.productId,
        returnOfLineId: o.l.id,
        description: o.l.description,
        qty: -o.qty,
        unitPrice: o.l.unitPrice,
        discountAmount: 0,
        vatRate: o.l.vatRate,
        vatAmount: -o.vatAmount,
        lineTotal: -o.lineTotal,
        createdBy: user.id,
      } as any);
      await this.saleLines.update(o.l.id, { returnedQty: r2(Number(o.l.returnedQty) + o.qty) });
    }
    await this.loyalty.reverse(
      orig.customerId,
      r2(total - vat),
      'pos_return',
      rid,
      `Trả hàng ${code}`,
      { refType: 'pos_sale', refId: orig.id! },
    );
    await this.wms.posReturned(rid, dto.reason);
    await this.log(user, rid, 'PosSaleEntity', `Trả hàng ${code} theo ${orig.code}: ${dto.reason}`);
    return {
      message: this.i18n.commonTranslate('pos_return_done'),
      data: { id: rid, code, refunds, total },
    };
  }

  /** Hủy hóa đơn: chỉ quản lý, chỉ khi ca còn mở (QT-65, QT-68). */
  @DefTransaction()
  async cancelSale(user: UserDto, id: string, reason: string) {
    const sale = await this.sales.findOne({
      where: { id, isDeleted: false },
      relations: { shift: true },
    });
    if (!sale) throw new NotFoundException(this.i18n.commonTranslate('pos_sale_not_found'));
    if (sale.shift!.status !== 'open') this.err('pos_shift_closed_locked');
    if (sale.status !== 'completed') this.err('pos_sale_cancelled');
    if (!(await isStoreManager(this.sales.manager, user))) this.err('pos_manager_only');
    if (
      sale.saleType === 'sale' &&
      (await this.sales.count({ where: { returnOfId: id, status: 'completed', isDeleted: false } }))
    )
      this.err('pos_sale_has_return');
    await this.sales.update(id, { status: 'cancelled', updatedBy: user.id });
    if (sale.saleType === 'sale') {
      await this.loyalty.refund(
        sale.customerId,
        Number.MAX_SAFE_INTEGER,
        'pos_sale',
        id,
        `Hủy hóa đơn ${sale.code}`,
      );
      await this.loyalty.unearn('pos_sale', id, `Hủy hóa đơn ${sale.code}`);
      await this.promotions.release('pos_sale', id);
    } else {
      // Hủy phiếu trả: hàng coi như chưa trả, điểm đã trừ được hoàn lại.
      const ls = await this.saleLines.find({ where: { saleId: id, isDeleted: false } });
      for (const l of ls)
        if (l.returnOfLineId)
          await this.saleLines.decrement(
            { id: l.returnOfLineId },
            'returnedQty',
            Math.abs(Number(l.qty)),
          );
      await this.loyalty.refund(
        sale.customerId,
        Number.MAX_SAFE_INTEGER,
        'pos_return',
        id,
        `Hủy phiếu trả ${sale.code}`,
      );
    }
    await this.wms.posCancelled(id, reason);
    await this.log(user, id, 'PosSaleEntity', `Hủy hóa đơn ${sale.code}: ${reason}`);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async saleDetail(id: string) {
    const s = await this.sales.findOne({
      where: { id, isDeleted: false },
      relations: { lines: true, customer: true, shift: true },
    });
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('pos_sale_not_found'));
    const returns = await this.sales.find({
      where: { returnOfId: id, isDeleted: false },
      select: { id: true, code: true, grandTotal: true, status: true, soldAt: true },
    });
    return { data: { ...s, returns } };
  }

  async salePagination(body: PaginationDto<PosSaleFilterDto>) {
    const { skip = 0, take = 20, where = {} as PosSaleFilterDto } = body;
    const qb = this.sales
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.customer', 'c')
      .where('s."isDeleted" = false');
    if (where.shiftId) qb.andWhere('s."shiftId" = :sid', { sid: where.shiftId });
    if (where.saleType) qb.andWhere('s."saleType" = :t', { t: where.saleType });
    if (where.keyword)
      qb.andWhere('(s.code ILIKE :kw OR s."customerPhone" ILIKE :kw)', {
        kw: `%${where.keyword}%`,
      });
    const [data, total] = await qb
      .orderBy('s.soldAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
