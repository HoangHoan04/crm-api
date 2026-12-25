import { Injectable } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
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
import { SaveApprovalRulesDto } from '../dto';

@Injectable()
export class ProductService extends BaseCatalogService<ProductEntity> {
  protected readonly entityType = 'ProductEntity';
  protected readonly label = 'hàng hóa';
  protected readonly extraFields = ['uomCode', 'vatRate', 'standardCost', 'warrantyMonths'];
  constructor(repo: ProductRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }
  async selectBox() {
    const rows: any[] = await this.repo.find({
      where: { isDeleted: false, isActive: true },
      order: { name: 'ASC' },
    });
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
