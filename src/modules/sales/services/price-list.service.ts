import { Injectable, NotFoundException } from '@nestjs/common';
import { In, IsNull, LessThanOrEqual, MoreThanOrEqual } from 'typeorm';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { CRM_ROLES, getRoleCodes } from '~/common/helpers';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, PriceListEntity, PriceListItemEntity, ProductEntity } from '~/entities';
import { PriceListItemRepo, PriceListRepo } from '~/repositories';
import { UnaccentILike } from '~/typeorm/custom-operator';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { SavePriceListDto } from '../dto';
import { SalesLogService } from './sales-log.service';

export interface ResolvedPrice {
  productId: string;
  uomCode: string;
  listPrice: number;
  floorPrice: number | null;
  taxRate: number;
  unitCost: number | null;
  priceListId: string | null;
  source: 'customer' | 'group' | 'general' | 'none';
}

@Injectable()
export class PriceListService {
  constructor(
    private readonly repo: PriceListRepo,
    private readonly itemRepo: PriceListItemRepo,
    private readonly i18n: I18nCustomService,
    private readonly log: SalesLogService,
  ) {}

  async getOrFail(id: string) {
    const pl = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!pl) throw new NotFoundException(this.i18n.commonTranslate('price_list_not_found'));
    return pl;
  }

  private async assertItems(dto: SavePriceListDto) {
    const ids = [...new Set(dto.items.map(i => i.productId))];
    if (!ids.length) return new Map<string, ProductEntity>();
    const products = await this.repo.manager.find(ProductEntity, {
      where: { id: In(ids), isDeleted: false },
    });
    if (products.length !== ids.length)
      throw new BusinessException(this.i18n.commonTranslate('product_not_found'));
    for (const i of dto.items) {
      if (i.floorPrice != null && i.floorPrice > i.unitPrice)
        throw new BusinessException(this.i18n.commonTranslate('floor_above_price'));
    }
    const keys = dto.items.map(i => `${i.productId}|${i.uomCode ?? ''}|${i.minQty ?? 1}`);
    if (new Set(keys).size !== keys.length)
      throw new BusinessException(this.i18n.commonTranslate('price_item_duplicate'));
    return new Map(products.map(p => [p.id, p]));
  }

  private async writeItems(
    user: UserDto,
    priceListId: string,
    dto: SavePriceListDto,
    products: Map<string, ProductEntity>,
  ) {
    const now = new Date();
    await this.itemRepo.update(
      { priceListId, isDeleted: false },
      { isDeleted: true, deletedAt: now, deletedBy: user.id },
    );
    if (!dto.items.length) return;
    await this.itemRepo.insert(
      dto.items.map(i =>
        this.itemRepo.create({
          id: uuidv4(),
          priceListId,
          productId: i.productId,
          uomCode: i.uomCode || products.get(i.productId)!.uomCode,
          minQty: i.minQty ?? 1,
          unitPrice: i.unitPrice,
          floorPrice: i.floorPrice ?? null,
          createdBy: user.id,
        }),
      ),
    );
  }

  @DefTransaction()
  async create(user: UserDto, dto: SavePriceListDto) {
    if (dto.customerId && dto.customerGroupId)
      throw new BusinessException(this.i18n.commonTranslate('price_list_one_scope'));
    const products = await this.assertItems(dto);
    const code = dto.code || `BGIA-${Date.now().toString(36).toUpperCase()}`;
    const exist = await this.repo.findOne({ where: { code, isDeleted: false } });
    if (exist) throw new BusinessException(this.i18n.commonTranslate('code_existing'));
    const pl = this.repo.create({
      id: uuidv4(),
      code,
      name: dto.name,
      validFrom: dto.validFrom,
      validTo: dto.validTo ?? null,
      customerGroupId: dto.customerGroupId ?? null,
      customerId: dto.customerId ?? null,
      status: 'draft',
      createdBy: user.id,
    });
    await this.repo.insert(pl);
    await this.writeItems(user, pl.id, dto, products);
    await this.log.action(
      user,
      'PriceListEntity',
      pl.id,
      'CREATE',
      `Tạo bảng giá ${pl.code}`,
      {},
      dto,
    );
    return { message: this.i18n.commonTranslate('create_success'), data: { id: pl.id } };
  }

  /** Bảng giá đã duyệt muốn sửa thì quay về nháp và duyệt lại. */
  @DefTransaction()
  async update(user: UserDto, id: string, dto: SavePriceListDto) {
    const pl = await this.getOrFail(id);
    if (dto.customerId && dto.customerGroupId)
      throw new BusinessException(this.i18n.commonTranslate('price_list_one_scope'));
    const products = await this.assertItems(dto);
    await this.repo.update(id, {
      name: dto.name,
      validFrom: dto.validFrom,
      validTo: dto.validTo ?? null,
      customerGroupId: dto.customerGroupId ?? null,
      customerId: dto.customerId ?? null,
      status: 'draft',
      approvedAt: null,
      approvedBy: null,
      updatedBy: user.id,
    });
    await this.writeItems(user, id, dto, products);
    await this.log.action(
      user,
      'PriceListEntity',
      id,
      'UPDATE',
      `Sửa bảng giá ${pl.code} (về nháp)`,
      { status: pl.status },
      dto,
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  @DefTransaction()
  async approve(user: UserDto, id: string) {
    const pl = await this.getOrFail(id);
    const roles = await getRoleCodes(this.repo.manager, user.id);
    if (!user.isAdmin && !roles.has(CRM_ROLES.SALES_DIRECTOR) && !roles.has(CRM_ROLES.DIRECTOR))
      throw new BusinessException(this.i18n.commonTranslate('no_approve_permission'));
    const items = await this.itemRepo.count({ where: { priceListId: id, isDeleted: false } });
    if (!items) throw new BusinessException(this.i18n.commonTranslate('price_list_empty'));
    await this.repo.update(id, {
      status: 'approved',
      approvedAt: new Date(),
      approvedBy: user.id,
      updatedBy: user.id,
    });
    await this.log.approval(user, 'price_list', id, 'approve');
    await this.log.action(
      user,
      'PriceListEntity',
      id,
      'UPDATE',
      `Duyệt bảng giá ${pl.code}`,
      { status: pl.status },
      { status: 'approved' },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async softDelete(user: UserDto, id: string) {
    const pl = await this.getOrFail(id);
    if (pl.status === 'approved')
      throw new BusinessException(this.i18n.commonTranslate('price_list_approved_cannot_delete'));
    await this.repo.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
      updatedBy: user.id,
    });
    await this.log.action(user, 'PriceListEntity', id, 'DELETE', `Xóa bảng giá ${pl.code}`);
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  async findOne(id: string) {
    const pl = await this.repo.findOne({
      where: { id, isDeleted: false },
      relations: { customer: true, customerGroup: true },
    });
    if (!pl) throw new NotFoundException(this.i18n.commonTranslate('price_list_not_found'));
    const items = await this.itemRepo.find({
      where: { priceListId: id, isDeleted: false },
      relations: { product: true },
      order: { createdDate: 'ASC' },
    });
    return { message: this.i18n.commonTranslate('find_success'), data: { ...pl, items } };
  }

  async pagination(body: PaginationDto<{ keyword?: string; status?: string }>) {
    const { skip = 0, take = 20, where = {} } = body;
    const base: any = { isDeleted: false };
    if (where.status) base.status = where.status;
    const w = where.keyword
      ? [
          { ...base, name: UnaccentILike(`%${where.keyword}%`) },
          { ...base, code: UnaccentILike(`%${where.keyword}%`) },
        ]
      : base;
    const [data, total] = await this.repo.findAndCount({
      where: w,
      skip,
      take,
      order: { validFrom: 'DESC' },
      relations: { customer: true, customerGroup: true },
    });
    return { data, total };
  }

  /**
   * QT-28: giá theo bảng giá đã duyệt, còn hiệu lực tại ngày; ưu tiên giá riêng của khách → loại khách → chung.
   * Trong cùng bảng, lấy bậc số lượng lớn nhất ≤ qty.
   */
  async resolvePrices(
    customerId: string,
    productIds: string[],
    date: string,
    qtyByProduct: Record<string, number> = {},
  ) {
    const customer = await this.repo.manager.findOne(CustomerEntity, {
      where: { id: customerId, isDeleted: false },
    });
    if (!customer) throw new NotFoundException(this.i18n.commonTranslate('customer_not_found'));
    const ids = [...new Set(productIds)];
    const products = await this.repo.manager.find(ProductEntity, {
      where: { id: In(ids), isDeleted: false },
    });
    const valid = {
      isDeleted: false,
      status: 'approved',
      validFrom: LessThanOrEqual(date),
    };
    const lists = await this.repo.find({
      where: [
        { ...valid, validTo: IsNull() },
        { ...valid, validTo: MoreThanOrEqual(date) },
      ],
    });
    const rank = (pl: PriceListEntity): [number, ResolvedPrice['source']] | null => {
      if (pl.customerId) return pl.customerId === customerId ? [0, 'customer'] : null;
      if (pl.customerGroupId)
        return pl.customerGroupId === customer.customerGroupId ? [1, 'group'] : null;
      return [2, 'general'];
    };
    const usable = lists
      .map(pl => ({ pl, r: rank(pl) }))
      .filter(x => x.r)
      .sort(
        (a, b) => a.r![0] - b.r![0] || String(b.pl.validFrom).localeCompare(String(a.pl.validFrom)),
      );
    const items = usable.length
      ? await this.itemRepo.find({
          where: {
            priceListId: In(usable.map(u => u.pl.id)),
            productId: In(ids),
            isDeleted: false,
          },
        })
      : [];

    const out: Record<string, ResolvedPrice> = {};
    for (const p of products) {
      const qty = qtyByProduct[p.id] ?? 1;
      let found: ResolvedPrice | null = null;
      for (const u of usable) {
        const tiers = items
          .filter(i => i.priceListId === u.pl.id && i.productId === p.id && Number(i.minQty) <= qty)
          .sort((a, b) => Number(b.minQty) - Number(a.minQty));
        if (tiers.length) {
          const t = tiers[0];
          found = {
            productId: p.id,
            uomCode: t.uomCode,
            listPrice: Number(t.unitPrice),
            floorPrice: t.floorPrice == null ? null : Number(t.floorPrice),
            taxRate: Number(p.vatRate),
            unitCost: p.standardCost == null ? null : Number(p.standardCost),
            priceListId: u.pl.id,
            source: u.r![1],
          };
          break;
        }
      }
      out[p.id] = found ?? {
        productId: p.id,
        uomCode: p.uomCode,
        listPrice: 0,
        floorPrice: null,
        taxRate: Number(p.vatRate),
        unitCost: p.standardCost == null ? null : Number(p.standardCost),
        priceListId: null,
        source: 'none',
      };
    }
    return out;
  }
}
