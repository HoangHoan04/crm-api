import { Injectable, NotFoundException } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { WmsLinkService } from '../../wms/services/wms-link.service';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { MarketplaceOrderEntity, StatusEvent } from '~/entities';
import {
  MarketplaceItemMapRepo,
  MarketplaceOrderLineRepo,
  MarketplaceOrderRepo,
  MarketplaceSettlementLineRepo,
  MarketplaceSettlementRepo,
  MarketplaceShopRepo,
} from '~/repositories';
import { CustomerService } from '../../customer/customer.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import {
  canApplyStatus,
  mapPlatformStatus,
  marketplaceLine,
  matchSettlement,
  stockToPush,
} from '../channel.rules';
import {
  ImportSettlementDto,
  IngestOrderDto,
  MpOrderFilterDto,
  ReceiveReturnDto,
  SaveItemMapDto,
  SaveShopDto,
  SettlementFilterDto,
  StatusEventDto,
  StockPushDto,
} from '../dto';

const r2 = (n: number) => Math.round(n * 100) / 100;
const PLATFORM_NAME: Record<string, string> = {
  shopee: 'Shopee',
  lazada: 'Lazada',
  tiktok: 'TikTok Shop',
  tiki: 'Tiki',
};

@Injectable()
export class MarketplaceService {
  constructor(
    private readonly shops: MarketplaceShopRepo,
    private readonly maps: MarketplaceItemMapRepo,
    private readonly orders: MarketplaceOrderRepo,
    private readonly lines: MarketplaceOrderLineRepo,
    private readonly settlements: MarketplaceSettlementRepo,
    private readonly settlementLines: MarketplaceSettlementLineRepo,
    private readonly customers: CustomerService,
    private readonly i18n: I18nCustomService,
    private readonly wms: WmsLinkService,
  ) {}

  private err(key: string, args?: Record<string, any>): never {
    throw new BusinessException(this.i18n.commonTranslate(key, args));
  }

  private async shopOrFail(id: string) {
    const s = await this.shops.findOne({
      where: { id, isDeleted: false },
      relations: { defaultCustomer: true },
    });
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('mp_shop_not_found'));
    return s;
  }

  // ---------- Gian hàng ----------

  /** Tạo gian hàng kèm một khách chung cho mọi đơn không có thông tin khách (QT-77). */
  @DefTransaction()
  async createShop(user: UserDto, dto: SaveShopDto) {
    if (
      await this.shops.count({
        where: { platform: dto.platform, shopCode: dto.shopCode, isDeleted: false },
      })
    )
      this.err('mp_shop_exists');
    const c = await this.customers.createEntity(
      {
        name: `Khách ${PLATFORM_NAME[dto.platform]} - ${dto.name}`,
        customerType: 'individual',
        channelRole: 'marketplace_buyer',
      } as any,
      user,
    );
    const s = await this.shops.save(
      this.shops.create({ ...dto, defaultCustomerId: c.id, createdBy: user.id }),
    );
    return { message: this.i18n.commonTranslate('create_success'), data: { id: s.id } };
  }

  async updateShop(user: UserDto, id: string, dto: Partial<SaveShopDto>) {
    await this.shopOrFail(id);
    const { platform, shopCode, ...rest } = dto;
    await this.shops.update(id, { ...rest, updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async listShops() {
    const rows = await this.shops.find({
      where: { isDeleted: false },
      order: { platform: 'ASC', name: 'ASC' },
      relations: { defaultCustomer: true },
    });
    const stats: any[] = await this.orders.query(
      `SELECT "shopId", COUNT(*) FILTER (WHERE "needsMapping")::int AS "needsMapping", COUNT(*)::int AS total FROM marketplace_orders WHERE "isDeleted" = false GROUP BY "shopId"`,
    );
    const by = new Map(stats.map(s => [s.shopId, s]));
    return {
      data: rows.map(r => ({
        ...r,
        orderCount: by.get(r.id)?.total ?? 0,
        needsMappingCount: by.get(r.id)?.needsMapping ?? 0,
      })),
    };
  }

  async shopDetail(id: string) {
    const s = await this.shopOrFail(id);
    const maps = await this.maps.find({
      where: { shopId: id, isDeleted: false },
      relations: { product: true },
      order: { platformSku: 'ASC' },
    });
    const unmapped: any[] = await this.lines.query(
      `SELECT l."platformSku", MAX(l."itemName") AS "itemName", COUNT(DISTINCT l."orderId")::int AS orders
         FROM marketplace_order_lines l JOIN marketplace_orders o ON o.id = l."orderId"
        WHERE o."shopId" = $1 AND l."productId" IS NULL AND l."isDeleted" = false GROUP BY l."platformSku"`,
      [id],
    );
    return { data: { ...s, maps, unmapped } };
  }

  /** Ghép mã; ghép xong thì các đơn đang chờ mã này được điền lại (QT-72). */
  @DefTransaction()
  async saveMap(user: UserDto, shopId: string, dto: SaveItemMapDto) {
    await this.shopOrFail(shopId);
    const exists = await this.maps.findOne({
      where: { shopId, platformSku: dto.platformSku, isDeleted: false },
    });
    // Mã sản phẩm trên sàn: ưu tiên số nhập tay, không có thì lấy từ đơn gần nhất đã kéo về.
    const [seen] = await this.lines.query(
      `SELECT l."platformItemId", l."platformModelId" FROM marketplace_order_lines l
         JOIN marketplace_orders o ON o.id = l."orderId"
        WHERE o."shopId" = $1 AND l."platformSku" = $2 AND l."platformItemId" IS NOT NULL
        ORDER BY l."createdDate" DESC LIMIT 1`,
      [shopId, dto.platformSku],
    );
    const ids = dto.platformItemId
      ? { platformItemId: dto.platformItemId, platformModelId: dto.platformModelId || null }
      : {
          platformItemId: seen?.platformItemId ?? exists?.platformItemId,
          platformModelId: seen?.platformModelId ?? exists?.platformModelId,
        };
    if (exists)
      await this.maps.update(exists.id, {
        productId: dto.productId,
        qtyPerSku: dto.qtyPerSku ?? 1,
        ...ids,
        updatedBy: user.id,
      });
    else
      await this.maps.insert({
        shopId,
        ...dto,
        ...ids,
        qtyPerSku: dto.qtyPerSku ?? 1,
        createdBy: user.id,
      } as any);
    const fixed = await this.remap(shopId);
    return { message: this.i18n.commonTranslate('mp_map_saved'), data: { ordersReleased: fixed } };
  }

  async removeMap(user: UserDto, shopId: string, mapId: string) {
    await this.maps.update(
      { id: mapId, shopId },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  private async remap(shopId: string) {
    const maps = await this.maps.find({ where: { shopId, isDeleted: false } });
    const bySku = new Map(maps.map(m => [m.platformSku, m]));
    const waiting = await this.orders.find({
      where: { shopId, needsMapping: true, isDeleted: false },
      relations: { lines: true },
    });
    let released = 0;
    for (const o of waiting) {
      let missing = false;
      for (const l of o.lines!) {
        const m = bySku.get(l.platformSku);
        if (m && !l.productId)
          await this.lines.update(l.id, {
            productId: m.productId,
            baseQty: r2(Number(l.qty) * Number(m.qtyPerSku)),
          });
        if (!m) missing = true;
      }
      if (!missing) {
        await this.orders.update(o.id, { needsMapping: false });
        await this.wms.marketplaceChanged(o.id!);
        released++;
      }
    }
    return released;
  }

  /** Số nhập tay nếu có, không thì lấy tồn bán được từ Kho vận. */
  async stockFor(dto: StockPushDto, productIds: string[]): Promise<Map<string, number>> {
    return dto.items?.length
      ? new Map(dto.items.map(i => [i.productId, i.available]))
      : this.wms.available(productIds);
  }

  /** Số tồn đẩy lên sàn cho từng mã đã ghép (QT-75). */
  async stockPush(id: string, dto: StockPushDto) {
    const s = await this.shopOrFail(id);
    const maps = await this.maps.find({
      where: { shopId: id, isDeleted: false },
      relations: { product: true },
    });
    const avail = await this.stockFor(
      dto,
      maps.map(m => m.productId),
    );
    return {
      data: maps.map(m => ({
        platformSku: m.platformSku,
        product: m.product?.name,
        available: avail.get(m.productId) ?? 0,
        push: stockToPush(
          avail.get(m.productId) ?? 0,
          Number(s.stockSyncPercent),
          Number(s.stockThreshold),
          Number(m.qtyPerSku),
        ),
      })),
    };
  }

  // ---------- Đơn ----------

  private applyStatus(
    o: Pick<MarketplaceOrderEntity, 'status' | 'statusHistory'>,
    raw: string,
    at: Date,
  ) {
    const next = mapPlatformStatus(raw);
    const applied = canApplyStatus(o.status, next);
    const history: StatusEvent[] = [
      ...(o.statusHistory ?? []),
      { status: raw, at: at.toISOString(), applied },
    ];
    return { applied, status: applied ? next : o.status, history };
  }

  /** Nhận đơn từ sàn. Gửi trùng thì trả lại đơn cũ (QT-71); mã chưa ghép thì vào hàng chờ (QT-72). */
  @DefTransaction()
  async ingest(user: UserDto, dto: IngestOrderDto) {
    const shop = await this.shopOrFail(dto.shopId);
    const dup = await this.orders.findOne({
      where: { shopId: shop.id, platformOrderNo: dto.platformOrderNo, isDeleted: false },
    });
    if (dup) {
      if (dto.status)
        await this.status(user, {
          shopId: shop.id,
          platformOrderNo: dto.platformOrderNo,
          status: dto.status,
        });
      return {
        message: this.i18n.commonTranslate('mp_order_duplicate'),
        data: { id: dup.id, duplicate: true },
      };
    }
    const maps = await this.maps.find({ where: { shopId: shop.id, isDeleted: false } });
    const bySku = new Map(maps.map(m => [m.platformSku, m]));
    let items = 0,
      discount = 0,
      missing = false;
    for (const l of dto.lines) {
      const m = bySku.get(l.platformSku);
      if (m && l.platformItemId && !m.platformItemId) {
        m.platformItemId = l.platformItemId;
        await this.maps.update(m.id, {
          platformItemId: l.platformItemId,
          platformModelId: l.platformModelId,
        });
      }
    }
    const rows = dto.lines.map(l => {
      const m = bySku.get(l.platformSku);
      if (!m) missing = true;
      const c = marketplaceLine(l.qty, l.unitPrice, l.sellerDiscount ?? 0);
      items += c.itemsAmount;
      discount += l.sellerDiscount ?? 0;
      return {
        ...l,
        sellerDiscount: l.sellerDiscount ?? 0,
        saleAmount: c.saleAmount,
        productId: m?.productId ?? null,
        baseQty: m ? r2(l.qty * Number(m.qtyPerSku)) : null,
      };
    });
    const id = uuidv4();
    const at = new Date(dto.orderedAt);
    const first = this.applyStatus(
      { status: 'unpaid', statusHistory: [] },
      dto.status ?? 'new',
      at,
    );
    await this.orders.insert({
      id,
      shopId: shop.id,
      platformOrderNo: dto.platformOrderNo,
      customerId: shop.defaultCustomerId,
      buyerName: dto.buyerName,
      orderedAt: at,
      status: first.status,
      statusHistory: first.history,
      needsMapping: missing,
      itemsAmount: r2(items),
      sellerDiscount: r2(discount),
      saleAmount: r2(items - discount),
      deliveredAt: first.status === 'delivered' ? at : null,
      createdBy: user.id,
    } as any);
    for (const r of rows) await this.lines.insert({ orderId: id, ...r, createdBy: user.id } as any);
    await this.wms.marketplaceChanged(id);
    return {
      message: this.i18n.commonTranslate(missing ? 'mp_order_needs_mapping' : 'create_success'),
      data: { id, needsMapping: missing },
    };
  }

  /** Cập nhật trạng thái từ sàn; thông báo đến trễ không kéo đơn lùi lại (QT-73). */
  @DefTransaction()
  async status(user: UserDto, dto: StatusEventDto) {
    const o = await this.orders.findOne({
      where: { shopId: dto.shopId, platformOrderNo: dto.platformOrderNo, isDeleted: false },
    });
    if (!o) throw new NotFoundException(this.i18n.commonTranslate('mp_order_not_found'));
    const at = dto.at ? new Date(dto.at) : new Date();
    const r = this.applyStatus(o, dto.status, at);
    await this.orders.update(o.id, {
      status: r.status,
      statusHistory: r.history,
      ...(r.applied && r.status === 'delivered' ? { deliveredAt: at } : {}),
      updatedBy: user.id,
    });
    if (r.applied) await this.wms.marketplaceChanged(o.id!);
    return {
      message: this.i18n.commonTranslate(r.applied ? 'update_success' : 'mp_status_ignored'),
      data: { status: r.status, applied: r.applied },
    };
  }

  /** Kho nhận và kiểm hàng hoàn: lúc này mới là "đã hoàn" và được cộng tồn (QT-74). */
  async receiveReturn(user: UserDto, id: string, dto: ReceiveReturnDto) {
    const o = await this.orders.findOne({ where: { id, isDeleted: false } });
    if (!o) throw new NotFoundException(this.i18n.commonTranslate('mp_order_not_found'));
    if (!['returning', 'failed_delivery'].includes(o.status)) this.err('mp_not_returning');
    const history = [
      ...o.statusHistory,
      { status: 'returned', at: new Date().toISOString(), applied: true },
    ];
    await this.orders.update(id, {
      status: 'returned',
      returnReceivedAt: new Date(),
      returnCondition: dto.condition,
      statusHistory: history,
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('mp_return_received') };
  }

  /** Kho vận báo đã nhận hàng hoàn. Đã ghi nhận bằng tay thì chỉ cập nhật kết quả kiểm. */
  async returnedByWms(user: UserDto, id: string, note: string) {
    const condition = note.slice(0, 255);
    const o = await this.orders.findOne({ where: { id, isDeleted: false } });
    if (!o) return false;
    if (o.status === 'returned') await this.orders.update(id, { returnCondition: condition });
    else await this.receiveReturn(user, id, { condition });
    return true;
  }

  async orderDetail(id: string) {
    const o = await this.orders.findOne({
      where: { id, isDeleted: false },
      relations: { shop: true, lines: { product: true } },
    });
    if (!o) throw new NotFoundException(this.i18n.commonTranslate('mp_order_not_found'));
    const settlement = o.settlementId
      ? await this.settlements.findOne({ where: { id: o.settlementId } })
      : null;
    return { data: { ...o, settlement } };
  }

  async orderPagination(body: PaginationDto<MpOrderFilterDto>) {
    const { skip = 0, take = 20, where = {} as MpOrderFilterDto } = body;
    const qb = this.orders
      .createQueryBuilder('o')
      .leftJoinAndSelect('o.shop', 's')
      .where('o."isDeleted" = false');
    if (where.shopId) qb.andWhere('o."shopId" = :sid', { sid: where.shopId });
    if (where.status) qb.andWhere('o.status = :st', { st: where.status });
    if (where.needsMapping) qb.andWhere('o."needsMapping" = true');
    if (where.keyword)
      qb.andWhere('(o."platformOrderNo" ILIKE :kw OR o."buyerName" ILIKE :kw)', {
        kw: `%${where.keyword}%`,
      });
    if (where.unpaidOverdue)
      qb.andWhere(
        `o.status = 'delivered' AND o."settlementId" IS NULL AND o."deliveredAt" < now() - (s."settlementDays" || ' days')::interval`,
      );
    const [data, total] = await qb
      .orderBy('o.orderedAt', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }

  async summary() {
    const [r] = await this.orders.query(
      `SELECT COUNT(*) FILTER (WHERE o."needsMapping")::int AS "needsMapping",
              COUNT(*) FILTER (WHERE o.status IN ('new','ready_to_ship'))::int AS "toShip",
              COUNT(*) FILTER (WHERE o.status = 'returning')::int AS returning,
              COUNT(*) FILTER (WHERE o.status = 'delivered' AND o."settlementId" IS NULL AND o."deliveredAt" < now() - (s."settlementDays" || ' days')::interval)::int AS "unpaidOverdue"
         FROM marketplace_orders o JOIN marketplace_shops s ON s.id = o."shopId" WHERE o."isDeleted" = false`,
    );
    return r;
  }

  // ---------- Đối soát ----------

  /** Nhập bảng sàn trả tiền và so từng đơn: giá trị bán, phí, tiền nhận. */
  @DefTransaction()
  async importSettlement(user: UserDto, dto: ImportSettlementDto) {
    await this.shopOrFail(dto.shopId);
    if (
      await this.settlements.count({
        where: { shopId: dto.shopId, settlementNo: dto.settlementNo, isDeleted: false },
      })
    )
      this.err('mp_settlement_exists');
    const id = uuidv4();
    let sale = 0,
      fee = 0,
      net = 0,
      mismatch = 0;
    const result: Record<string, number> = {};
    const lineRows: any[] = [];
    const seen = new Set<string>();
    for (const l of dto.lines) {
      if (seen.has(l.platformOrderNo))
        this.err('mp_settlement_dup_line', { no: l.platformOrderNo });
      seen.add(l.platformOrderNo);
      const o = await this.orders.findOne({
        where: { shopId: dto.shopId, platformOrderNo: l.platformOrderNo, isDeleted: false },
      });
      const full = { ...l, shippingFee: l.shippingFee ?? 0, otherFee: l.otherFee ?? 0 };
      let st = matchSettlement(
        full,
        o ? { saleAmount: Number(o.saleAmount), status: o.status } : null,
      );
      if (st === 'matched' && o!.settlementId) st = 'amount_mismatch';
      result[st] = (result[st] ?? 0) + 1;
      if (st !== 'matched') mismatch++;
      sale += l.saleAmount;
      fee += l.platformFee + full.shippingFee + full.otherFee;
      net += l.netAmount;
      lineRows.push({
        settlementId: id,
        orderId: o?.id ?? null,
        ...full,
        matchStatus: st,
        note: o?.settlementId && st !== 'matched' ? 'Đơn đã có trong kỳ đối soát khác' : null,
        createdBy: user.id,
      });
      if (o && st === 'matched')
        await this.orders.update(o.id, { settlementId: id, settledNet: l.netAmount });
    }
    await this.settlements.insert({
      id,
      shopId: dto.shopId,
      settlementNo: dto.settlementNo,
      periodFrom: dto.periodFrom,
      periodTo: dto.periodTo,
      paidAt: dto.paidAt,
      totalSale: r2(sale),
      totalFee: r2(fee),
      totalNet: r2(net),
      mismatchCount: mismatch,
      createdBy: user.id,
    } as any);
    for (const r of lineRows) await this.settlementLines.insert(r);
    return {
      message: this.i18n.commonTranslate('mp_settlement_imported'),
      data: { id, totalSale: r2(sale), totalFee: r2(fee), totalNet: r2(net), result },
    };
  }

  async settlementDetail(id: string) {
    const s = await this.settlements.findOne({
      where: { id, isDeleted: false },
      relations: { shop: true, lines: true },
    });
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('mp_settlement_not_found'));
    s.lines!.sort(
      (a, b) =>
        (a.matchStatus === 'matched' ? 1 : 0) - (b.matchStatus === 'matched' ? 1 : 0) ||
        a.platformOrderNo.localeCompare(b.platformOrderNo),
    );
    return { data: s };
  }

  async settlementPagination(body: PaginationDto<SettlementFilterDto>) {
    const { skip = 0, take = 20, where = {} as SettlementFilterDto } = body;
    const qb = this.settlements
      .createQueryBuilder('x')
      .leftJoinAndSelect('x.shop', 's')
      .where('x."isDeleted" = false');
    if (where.shopId) qb.andWhere('x."shopId" = :sid', { sid: where.shopId });
    const [data, total] = await qb
      .orderBy('x.periodTo', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data, total };
  }
}
