import { Injectable } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import {
  PaymentTermEntity,
  ProductEntity,
  QuotationLineEntity,
  SalesOrderEntity,
  SalesOrderLineEntity,
} from '~/entities';
import { DiscountApprovalRuleRepo, PaymentTermRepo, ProductRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { BaseCatalogService } from '../../catalog/base-catalog.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { WmsLinkService } from '../../wms/services/wms-link.service';
import { CatalogFilterDto } from '../../catalog/dto';
import { CreateProductDto, SaveApprovalRulesDto, UpdateProductDto } from '../dto';

@Injectable()
export class ProductService extends BaseCatalogService<ProductEntity> {
  protected readonly entityType = 'ProductEntity';
  protected readonly label = 'hàng hóa';
  protected readonly extraFields = ['uomCode', 'vatRate', 'standardCost', 'warrantyMonths'];
  constructor(
    repo: ProductRepo,
    i18n: I18nCustomService,
    actionLog: ActionLogService,
    private readonly wms: WmsLinkService,
  ) {
    super(repo, i18n, actionLog);
  }

  private lock(): never {
    throw new BusinessException(this.i18n.commonTranslate('product_managed_by_wms'));
  }
  private linked(p: ProductEntity) {
    return this.wms.enabled && !!p.wmsItemId;
  }

  /** Nối Kho vận rồi thì hàng mới tạo ở Kho vận; CRM chỉ giữ thuế suất, giá vốn chuẩn, bảo hành. */
  async create(dto: CreateProductDto, user: UserDto) {
    if (this.wms.enabled) this.lock();
    return super.create(dto, user);
  }
  async update(user: UserDto, id: string, dto: UpdateProductDto) {
    const p = await this.getOrFail(id);
    if (
      this.linked(p) &&
      (['code', 'name', 'uomCode'] as const).some(f => dto[f] !== undefined && dto[f] !== p[f])
    )
      this.lock();
    return super.update(user, id, dto);
  }
  async setActive(user: UserDto, id: string, isActive: boolean) {
    if (this.linked(await this.getOrFail(id))) this.lock();
    return super.setActive(user, id, isActive);
  }
  async softDelete(user: UserDto, id: string) {
    if (this.linked(await this.getOrFail(id))) this.lock();
    return super.softDelete(user, id);
  }

  private async withStock(rows: any[]) {
    const stock = await this.wms.available(rows.map(r => r.id));
    for (const r of rows) {
      r.available = stock.get(r.id) ?? null;
      r.managedByWms = this.linked(r);
    }
    return rows;
  }
  async pagination(body: PaginationDto<CatalogFilterDto>) {
    const r = await super.pagination(body);
    return { ...r, data: await this.withStock(r.data), wmsEnabled: this.wms.enabled };
  }
  async findOne(id: string) {
    const r = await super.findOne(id);
    await this.withStock([r.data]);
    return r;
  }
  async stock(id: string) {
    await this.getOrFail(id);
    return { data: { enabled: this.wms.enabled, warehouses: await this.wms.stockOf(id) } };
  }

  async selectBox() {
    const rows: any[] = await this.repo.find({
      where: { isDeleted: false, isActive: true },
      order: { name: 'ASC' },
    });
    await this.withStock(rows);
    return rows.map(r => ({ ...r, label: `${r.code} - ${r.name}`, value: r.id }));
  }
  protected async assertDeletable(id: string) {
    const [q, o] = await Promise.all([
      this.repo.manager.count(QuotationLineEntity, { where: { productId: id } }),
      this.repo.manager.count(SalesOrderLineEntity, { where: { productId: id } }),
    ]);
    if (q + o) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }
}

@Injectable()
export class PaymentTermService extends BaseCatalogService<PaymentTermEntity> {
  protected readonly entityType = 'PaymentTermEntity';
  protected readonly label = 'điều khoản thanh toán';
  protected readonly extraFields = ['depositPercent', 'creditDays', 'dueBasis'];
  constructor(repo: PaymentTermRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }
  protected async assertDeletable(id: string) {
    const used = await this.repo.manager.count(SalesOrderEntity, { where: { paymentTermId: id } });
    if (used) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }
}

/** Ma trận duyệt chiết khấu (QT-29): đọc và ghi đè cả bảng một lần. */
@Injectable()
export class ApprovalRuleService {
  constructor(
    private readonly repo: DiscountApprovalRuleRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLogService: ActionLogService,
  ) {}

  list() {
    return this.repo.find({ where: { isDeleted: false }, order: { level: 'ASC' } });
  }

  @DefTransaction()
  async save(user: UserDto, dto: SaveApprovalRulesDto) {
    const rules = [...dto.rules].sort((a, b) => a.level - b.level);
    if (rules[0].level !== 0)
      throw new BusinessException(this.i18n.commonTranslate('approval_rule_need_level_0'));
    for (let i = 1; i < rules.length; i++) {
      if (rules[i].level === rules[i - 1].level)
        throw new BusinessException(this.i18n.commonTranslate('approval_rule_duplicate_level'));
      if (rules[i].maxDiscountPercent <= rules[i - 1].maxDiscountPercent)
        throw new BusinessException(this.i18n.commonTranslate('approval_rule_must_increase'));
      if (!rules[i].approverRoleCode)
        throw new BusinessException(this.i18n.commonTranslate('approval_rule_need_role'));
    }
    const before = await this.list();
    const now = new Date();
    await this.repo.update(
      { isDeleted: false },
      { isDeleted: true, deletedAt: now, deletedBy: user.id, updatedBy: user.id },
    );
    await this.repo.insert(
      rules.map(r =>
        this.repo.create({
          ...r,
          approverRoleCode: r.level === 0 ? null : r.approverRoleCode,
          createdBy: user.id,
        }),
      ),
    );
    await this.actionLogService.create({
      entityId: user.id,
      entityType: 'DiscountApprovalRuleEntity',
      actionType: 'UPDATE',
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: 'Cập nhật ma trận duyệt chiết khấu',
      dataBefore: JSON.stringify(before),
      dataAfter: JSON.stringify(rules),
    } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
