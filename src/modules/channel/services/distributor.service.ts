import { Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, ProductEntity } from '~/entities';
import {
  CustomerRepo,
  DistributorOrderLineRepo,
  DistributorOrderRepo,
  DistributorOutletRepo,
  DistributorProfileRepo,
  DistributorStockMoveRepo,
} from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { NumberSeriesService } from '../../number-series/number-series.service';
import { distributorStats, overlaps } from '../channel.rules';
import {
  AssignOutletDto,
  DistributorOrderFilterDto,
  DistributorReturnDto,
  SaveDistributorDto,
  SaveDistributorOrderDto,
  StockMoveDto,
  UpdateDistributorDto,
} from '../dto';

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);
const dayBefore = (ymd: string) =>
  new Date(new Date(`${ymd}T00:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) =>
  Math.round(
    (new Date(`${b}T00:00:00Z`).getTime() - new Date(`${a}T00:00:00Z`).getTime()) / 86_400_000,
  ) + 1;

/** Kênh nhà phân phối: điểm bán, đơn bán ra (sell-out), sổ tồn và tốc độ bán ra. */
@Injectable()
export class DistributorService {
  constructor(
    private readonly profiles: DistributorProfileRepo,
    private readonly outlets: DistributorOutletRepo,
    private readonly orders: DistributorOrderRepo,
    private readonly orderLines: DistributorOrderLineRepo,
    private readonly moves: DistributorStockMoveRepo,
    private readonly customers: CustomerRepo,
    private readonly numberSeries: NumberSeriesService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string, args?: Record<string, any>): never {
    throw new BusinessException(this.i18n.commonTranslate(key, args));
  }

  private async profileOrFail(customerId: string) {
    const p = await this.profiles.findOne({
      where: { customerId, isDeleted: false },
      relations: { customer: true, parentDistributor: true },
    });
    if (!p) throw new NotFoundException(this.i18n.commonTranslate('distributor_not_found'));
    return p;
  }

  // ---------- Hồ sơ ----------

  async create(user: UserDto, dto: SaveDistributorDto) {
    const c = await this.customers.findOne({ where: { id: dto.customerId, isDeleted: false } });
    if (!c) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    if (await this.profiles.count({ where: { customerId: c.id, isDeleted: false } }))
      this.err('distributor_exists');
    if (dto.parentDistributorId) await this.profileOrFail(dto.parentDistributorId);
    await this.profiles.insert({
      ...dto,
      level: dto.parentDistributorId ? Math.max(dto.level ?? 2, 2) : (dto.level ?? 1),
      createdBy: user.id,
    } as any);
    if (c.channelRole !== 'distributor')
      await this.customers.update(c.id, { channelRole: 'distributor', updatedBy: user.id });
    return { message: this.i18n.commonTranslate('create_success') };
  }

  async update(user: UserDto, customerId: string, dto: UpdateDistributorDto) {
    const p = await this.profileOrFail(customerId);
    if (dto.parentDistributorId === customerId) this.err('distributor_parent_self');
    await this.profiles.update(p.id, { ...dto, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async list() {
    const rows = await this.profiles.find({
      where: { isDeleted: false },
      relations: { customer: true, parentDistributor: true },
      order: { level: 'ASC' },
    });
    const today = vnDate();
    const counts: any[] = await this.outlets.query(
      `SELECT "distributorId", COUNT(DISTINCT "outletId")::int AS n FROM distributor_outlets
        WHERE "isDeleted" = false AND "effectiveFrom" <= $1 AND ("effectiveTo" IS NULL OR "effectiveTo" >= $1) GROUP BY "distributorId"`,
      [today],
    );
    const by = new Map(counts.map(c => [c.distributorId, c.n]));
    return { data: rows.map(r => ({ ...r, outletCount: by.get(r.customerId) ?? 0 })) };
  }

  async selectBox() {
    const rows = await this.profiles.find({
      where: { isDeleted: false },
      relations: { customer: true },
    });
    return rows.map(r => ({
      value: r.customerId,
      label: `${r.customer!.code} - ${r.customer!.name}`,
    }));
  }

  async detail(customerId: string) {
    const p = await this.profileOrFail(customerId);
    const outlets = await this.outlets.find({
      where: { distributorId: customerId, isDeleted: false },
      relations: { outlet: true },
      order: { effectiveFrom: 'DESC' },
    });
    return { data: { ...p, outlets, stock: await this.stockOf(customerId) } };
  }

  // ---------- Điểm bán ----------

  /**
   * Gán điểm bán. Một điểm bán chỉ thuộc một nhà phân phối cho mỗi nhóm hàng tại một thời điểm (QT-80):
   * nếu đang thuộc nhà phân phối khác thì đóng dòng cũ vào hôm trước; trùng khoảng trong tương lai thì chặn.
   */
  @DefTransaction()
  async assignOutlet(user: UserDto, distributorId: string, dto: AssignOutletDto) {
    await this.profileOrFail(distributorId);
    if (dto.outletId === distributorId) this.err('distributor_outlet_self');
    const group = dto.itemGroupCode || 'ALL';
    const existing = await this.outlets.find({
      where: { outletId: dto.outletId, itemGroupCode: group, isDeleted: false },
    });
    for (const e of existing) {
      if (!overlaps(e.effectiveFrom, e.effectiveTo, dto.effectiveFrom, dto.effectiveTo)) continue;
      if (e.effectiveFrom < dto.effectiveFrom && !e.effectiveTo) {
        await this.outlets.update(e.id, {
          effectiveTo: dayBefore(dto.effectiveFrom),
          updatedBy: user.id,
        });
        continue;
      }
      this.err('distributor_outlet_overlap');
    }
    await this.outlets.insert({
      distributorId,
      outletId: dto.outletId,
      itemGroupCode: group,
      effectiveFrom: dto.effectiveFrom,
      effectiveTo: dto.effectiveTo,
      createdBy: user.id,
    } as any);
    const o = await this.customers.findOne({ where: { id: dto.outletId } });
    if (o && o.channelRole === 'direct')
      await this.customers.update(o.id, {
        channelRole: 'outlet',
        parentCustomerId: distributorId,
        updatedBy: user.id,
      });
    return { message: this.i18n.commonTranslate('distributor_outlet_assigned') };
  }

  async endOutlet(user: UserDto, id: string, effectiveTo: string) {
    const e = await this.outlets.findOne({ where: { id, isDeleted: false } });
    if (!e) throw new NotFoundException();
    if (effectiveTo < e.effectiveFrom) this.err('date_range_invalid');
    await this.outlets.update(id, { effectiveTo, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Nhà phân phối phụ trách điểm bán tại ngày. */
  async distributorOf(outletId: string, date: string, group = 'ALL') {
    const r = await this.outlets
      .createQueryBuilder('o')
      .where('o."isDeleted" = false AND o."outletId" = :id AND o."itemGroupCode" IN (:...g)', {
        id: outletId,
        g: [group, 'ALL'],
      })
      .andWhere('o."effectiveFrom" <= :d AND (o."effectiveTo" IS NULL OR o."effectiveTo" >= :d)', {
        d: date,
      })
      .getOne();
    return r?.distributorId ?? null;
  }

  /** Điểm bán hiện thuộc nhà phân phối (cho ô chọn khi lấy đơn). */
  async outletOptions(distributorId: string) {
    const today = vnDate();
    const rows = await this.outlets
      .createQueryBuilder('o')
      .innerJoinAndSelect('o.outlet', 'c')
      .where('o."isDeleted" = false AND o."distributorId" = :id', { id: distributorId })
      .andWhere('o."effectiveFrom" <= :d AND (o."effectiveTo" IS NULL OR o."effectiveTo" >= :d)', {
        d: today,
      })
      .getMany();
    const seen = new Set<string>();
    return rows
      .filter(r => !seen.has(r.outletId) && seen.add(r.outletId))
      .map(r => ({ value: r.outletId, label: `${r.outlet!.code} - ${r.outlet!.name}` }));
  }

  // ---------- Tồn ----------

  async stockOf(distributorId: string, productIds?: string[]) {
    const qb = this.moves
      .createQueryBuilder('m')
      .select('m."productId"', 'productId')
      .addSelect('SUM(m."qtyChange")', 'qty')
      .where('m."isDeleted" = false AND m."distributorId" = :id', { id: distributorId })
      .groupBy('m."productId"');
    if (productIds?.length) qb.andWhere('m."productId" IN (:...p)', { p: productIds });
    const rows: { productId: string; qty: string }[] = await qb.getRawMany();
    const prods = rows.length
      ? await this.moves.manager.find(ProductEntity, {
          where: { id: In(rows.map(r => r.productId)) },
        })
      : [];
    const name = new Map(prods.map(p => [p.id, p]));
    return rows.map(r => ({
      productId: r.productId,
      product: name.get(r.productId)?.name,
      code: name.get(r.productId)?.code,
      qty: Number(r.qty),
    }));
  }

  /** Ghi tồn đầu kỳ, hàng trả công ty, chênh lệch kiểm kê. */
  async addMove(user: UserDto, distributorId: string, dto: StockMoveDto) {
    await this.profileOrFail(distributorId);
    const qty =
      dto.moveType === 'adjustment'
        ? dto.qty
        : dto.moveType === 'return_to_company'
          ? -Math.abs(dto.qty)
          : Math.abs(dto.qty);
    if (!qty) this.err('qty_required');
    await this.moves.insert({
      distributorId,
      productId: dto.productId,
      moveDate: dto.moveDate,
      moveType: dto.moveType,
      qtyChange: qty,
      refType: 'manual',
      note: dto.note,
      createdBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  /** Sell-in: gọi khi công ty giao hàng cho nhà phân phối (từ đơn hàng thường). */
  async recordSellIn(
    userId: string,
    distributorId: string,
    productId: string,
    qty: number,
    date: string,
    orderId: string,
    refType = 'sales_order',
  ) {
    if (!(await this.profiles.count({ where: { customerId: distributorId, isDeleted: false } })))
      return;
    await this.moves.insert({
      distributorId,
      productId,
      moveDate: date,
      moveType: 'sell_in',
      qtyChange: qty,
      refType,
      refId: orderId,
      createdBy: userId,
    } as any);
  }

  /** Báo cáo tồn theo kỳ: đầu kỳ, nhập, trả, bán ra, điểm bán trả, kiểm kê, cuối kỳ, tỷ lệ bán ra, số ngày tồn. */
  async stockReport(distributorId: string, from: string, to: string) {
    await this.profileOrFail(distributorId);
    if (to < from) this.err('date_range_invalid');
    const rows: any[] = await this.moves.query(
      `SELECT m."productId",
              SUM(CASE WHEN m."moveDate" < $2 THEN m."qtyChange" ELSE 0 END) AS opening,
              SUM(CASE WHEN m."moveDate" >= $2 AND m."moveType" = 'opening' THEN m."qtyChange" ELSE 0 END) AS "openingIn",
              SUM(CASE WHEN m."moveDate" >= $2 AND m."moveType" = 'sell_in' THEN m."qtyChange" ELSE 0 END) AS "sellIn",
              SUM(CASE WHEN m."moveDate" >= $2 AND m."moveType" = 'return_to_company' THEN -m."qtyChange" ELSE 0 END) AS "returnToCompany",
              SUM(CASE WHEN m."moveDate" >= $2 AND m."moveType" = 'sell_out' THEN -m."qtyChange" ELSE 0 END) AS "sellOut",
              SUM(CASE WHEN m."moveDate" >= $2 AND m."moveType" = 'outlet_return' THEN m."qtyChange" ELSE 0 END) AS "outletReturn",
              SUM(CASE WHEN m."moveDate" >= $2 AND m."moveType" = 'adjustment' THEN m."qtyChange" ELSE 0 END) AS adjustment
         FROM distributor_stock_moves m
        WHERE m."isDeleted" = false AND m."distributorId" = $1 AND m."moveDate" <= $3
        GROUP BY m."productId"`,
      [distributorId, from, to],
    );
    const prods = rows.length
      ? await this.moves.manager.find(ProductEntity, {
          where: { id: In(rows.map(r => r.productId)) },
        })
      : [];
    const pm = new Map(prods.map(p => [p.id, p]));
    const days = daysBetween(from, to);
    return {
      data: {
        from,
        to,
        days,
        rows: rows.map(r => {
          const p = {
            opening: Number(r.opening) + Number(r.openingIn),
            sellIn: Number(r.sellIn),
            returnToCompany: Number(r.returnToCompany),
            sellOut: Number(r.sellOut),
            outletReturn: Number(r.outletReturn),
            adjustment: Number(r.adjustment),
            days,
          };
          return {
            productId: r.productId,
            code: pm.get(r.productId)?.code,
            product: pm.get(r.productId)?.name,
            ...p,
            ...distributorStats(p),
          };
        }),
      },
    };
  }

  // ---------- Đơn bán ra ----------

  private async orderOrFail(id: string) {
    const o = await this.orders.findOne({
      where: { id, isDeleted: false },
      relations: { lines: { product: true }, distributor: true, outlet: true, employee: true },
    });
    if (!o) throw new NotFoundException(this.i18n.commonTranslate('distributor_order_not_found'));
    return o;
  }

  /** Đơn nhà phân phối bán cho điểm bán. Không tạo doanh thu công ty, không sang kế toán (QT-78). */
  @DefTransaction()
  async createOrder(user: UserDto, dto: SaveDistributorOrderDto) {
    // Máy mất mạng gửi lại cùng một đơn thì trả đơn đã có, không tạo thêm.
    if (dto.clientRef) {
      const old = await this.orders.findOne({
        where: { clientRef: dto.clientRef, isDeleted: false },
      });
      if (old)
        return {
          message: this.i18n.commonTranslate('create_success'),
          data: {
            id: old.id,
            code: old.code,
            outOfTerritory: old.outOfTerritory,
            duplicated: true,
          },
        };
    }
    await this.profileOrFail(dto.distributorId);
    const outlet = await this.orders.manager.findOne(CustomerEntity, {
      where: { id: dto.outletId, isDeleted: false },
    });
    if (!outlet) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    const orderDate = dto.orderDate ?? vnDate();
    const owner = await this.distributorOf(dto.outletId, orderDate);
    const id = uuidv4();
    const code = await this.numberSeries.next('distributorOrder');
    const lines = dto.lines.map(l => ({ ...l, amount: Math.round(l.qty * l.unitPrice) }));
    await this.orders.insert({
      id,
      code,
      distributorId: dto.distributorId,
      outletId: dto.outletId,
      employeeId: user.employeeId,
      clientRef: dto.clientRef,
      orderDate,
      status: 'draft',
      totalAmount: lines.reduce((s, l) => s + l.amount, 0),
      outOfTerritory: owner !== dto.distributorId,
      note: dto.note,
      createdBy: user.id,
    } as any);
    for (const l of lines)
      await this.orderLines.insert({ orderId: id, ...l, createdBy: user.id } as any);
    return {
      message: this.i18n.commonTranslate(
        owner !== dto.distributorId ? 'distributor_order_out_of_territory' : 'create_success',
      ),
      data: { id, code, outOfTerritory: owner !== dto.distributorId },
    };
  }

  @DefTransaction()
  async updateOrder(user: UserDto, id: string, dto: SaveDistributorOrderDto) {
    const o = await this.orderOrFail(id);
    if (o.status !== 'draft') this.err('distributor_order_not_draft');
    const lines = dto.lines.map(l => ({ ...l, amount: Math.round(l.qty * l.unitPrice) }));
    const orderDate = dto.orderDate ?? o.orderDate;
    const owner = await this.distributorOf(dto.outletId, orderDate);
    await this.orderLines.delete({ orderId: id });
    for (const l of lines)
      await this.orderLines.insert({ orderId: id, ...l, createdBy: user.id } as any);
    await this.orders.update(id, {
      outletId: dto.outletId,
      orderDate,
      note: dto.note,
      totalAmount: lines.reduce((s, l) => s + l.amount, 0),
      outOfTerritory: owner !== o.distributorId,
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Xác nhận: so với tồn nhà phân phối; vượt thì cảnh báo hoặc chặn theo cấu hình (QT-79). */
  async confirmOrder(user: UserDto, id: string) {
    const o = await this.orderOrFail(id);
    if (o.status !== 'draft') this.err('distributor_order_not_draft');
    const profile = await this.profileOrFail(o.distributorId);
    const need: Record<string, number> = {};
    for (const l of o.lines!) need[l.productId] = r3((need[l.productId] ?? 0) + Number(l.qty));
    const stock = new Map(
      (await this.stockOf(o.distributorId, Object.keys(need))).map(s => [s.productId, s.qty]),
    );
    const short = Object.entries(need)
      .filter(([p, q]) => q > (stock.get(p) ?? 0))
      .map(([p, q]) => ({
        productId: p,
        product: o.lines!.find(l => l.productId === p)!.product?.name,
        need: q,
        available: stock.get(p) ?? 0,
      }));
    if (short.length && profile.stockPolicy === 'block')
      this.err('distributor_stock_short', {
        items: short.map(s => `${s.product}: cần ${s.need}, còn ${s.available}`).join('; '),
      });
    await this.orders.update(id, {
      status: 'confirmed',
      overStock: short.length > 0,
      updatedBy: user.id,
    });
    return {
      message: this.i18n.commonTranslate(
        short.length ? 'distributor_order_confirmed_short' : 'distributor_order_confirmed',
      ),
      data: { short },
    };
  }

  /** Nhà phân phối đã giao cho điểm bán: trừ tồn nhà phân phối. */
  @DefTransaction()
  async deliverOrder(user: UserDto, id: string) {
    const o = await this.orderOrFail(id);
    if (o.status !== 'confirmed') this.err('distributor_order_not_confirmed');
    const date = vnDate();
    // QT-82: bên mua cũng là nhà phân phối (cấp dưới) thì hàng vào sổ tồn của bên đó.
    for (const l of o.lines!)
      await this.recordSellIn(
        user.id,
        o.outletId,
        l.productId,
        Number(l.qty),
        date,
        o.id,
        'distributor_order',
      );
    for (const l of o.lines!)
      await this.moves.insert({
        distributorId: o.distributorId,
        productId: l.productId,
        moveDate: date,
        moveType: 'sell_out',
        qtyChange: -Number(l.qty),
        refType: 'distributor_order',
        refId: o.id,
        createdBy: user.id,
      } as any);
    await this.orders.update(id, { status: 'delivered', updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Điểm bán trả hàng cho nhà phân phối: cộng lại tồn nhà phân phối. */
  @DefTransaction()
  async returnOrder(user: UserDto, id: string, dto: DistributorReturnDto) {
    const o = await this.orderOrFail(id);
    if (o.status !== 'delivered') this.err('distributor_order_not_delivered');
    const byId = new Map(o.lines!.map(l => [l.id, l]));
    const date = vnDate();
    if (o.verifiedAt) this.err('distributor_order_verified');
    const buyerIsDistributor = await this.profiles.count({
      where: { customerId: o.outletId, isDeleted: false },
    });
    for (const r of dto.lines) {
      const l = byId.get(r.lineId);
      if (!l) this.err('pos_line_not_found');
      if (r.qty > Number(l.qty) - Number(l.returnedQty))
        this.err('pos_return_too_many', { product: l.product?.name });
      await this.orderLines.update(l.id, { returnedQty: r3(Number(l.returnedQty) + r.qty) });
      await this.moves.insert({
        distributorId: o.distributorId,
        productId: l.productId,
        moveDate: date,
        moveType: 'outlet_return',
        qtyChange: r.qty,
        refType: 'distributor_order',
        refId: o.id,
        createdBy: user.id,
      } as any);
      if (buyerIsDistributor)
        await this.moves.insert({
          distributorId: o.outletId,
          productId: l.productId,
          moveDate: date,
          moveType: 'return_to_company',
          qtyChange: -r.qty,
          refType: 'distributor_order',
          refId: o.id,
          createdBy: user.id,
        } as any);
    }
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async cancelOrder(user: UserDto, id: string) {
    const o = await this.orderOrFail(id);
    if (!['draft', 'confirmed'].includes(o.status)) this.err('distributor_order_not_cancellable');
    await this.orders.update(id, { status: 'cancelled', updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async orderDetail(id: string) {
    return { data: await this.orderOrFail(id) };
  }

  async orderPagination(body: PaginationDto<DistributorOrderFilterDto>) {
    const { skip = 0, take = 20, where = {} as DistributorOrderFilterDto } = body;
    const qb = this.orders
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.distributor', 'd')
      .leftJoinAndSelect('o.outlet', 't')
      .leftJoinAndSelect('o.employee', 'e')
      .where('o."isDeleted" = false');
    if (where.distributorIds?.length)
      qb.andWhere('o."distributorId" IN (:...ds)', { ds: where.distributorIds });
    if (where.unverified) qb.andWhere(`o.status = 'delivered' AND o."verifiedAt" IS NULL`);
    if (where.distributorId) qb.andWhere('o."distributorId" = :d', { d: where.distributorId });
    if (where.outletId) qb.andWhere('o."outletId" = :t', { t: where.outletId });
    if (where.employeeId) qb.andWhere('o."employeeId" = :e', { e: where.employeeId });
    if (where.status) qb.andWhere('o.status = :s', { s: where.status });
    if (where.flagged) qb.andWhere('(o."outOfTerritory" = true OR o."overStock" = true)');
    const [data, total] = await qb
      .orderBy('o.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
