import { Injectable } from '@nestjs/common';
import { BusinessException } from '~/common/systems/exceptions';
import {
  CustomerEntity,
  CustomerGroupEntity,
  LeadEntity,
  LeadSourceEntity,
  OpportunityEntity,
  ReasonCodeEntity,
  SalesStageEntity,
  TerritoryEntity,
} from '~/entities';
import {
  CustomerGroupRepo,
  LeadSourceRepo,
  ReasonCodeRepo,
  SalesStageRepo,
  TerritoryRepo,
} from '~/repositories';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { BaseCatalogService } from './base-catalog.service';
import { validateStageProbability } from './catalog.rules';

@Injectable()
export class LeadSourceService extends BaseCatalogService<LeadSourceEntity> {
  protected readonly entityType = 'LeadSourceEntity';
  protected readonly label = 'nguồn tiềm năng';
  protected readonly extraFields = ['channel'];
  constructor(repo: LeadSourceRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }
  protected async assertDeletable(id: string) {
    const used = await this.repo.manager.count(LeadEntity, { where: { leadSourceId: id } });
    if (used) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }
}

@Injectable()
export class ReasonCodeService extends BaseCatalogService<ReasonCodeEntity> {
  protected readonly entityType = 'ReasonCodeEntity';
  protected readonly label = 'lý do';
  protected readonly extraFields = ['appliesTo'];
  protected readonly uniqueScope = ['appliesTo'];
  constructor(repo: ReasonCodeRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }
  protected async assertDeletable(id: string) {
    const [leads, opps] = await Promise.all([
      this.repo.manager.count(LeadEntity, { where: { disqualifyReasonId: id } }),
      this.repo.manager.count(OpportunityEntity, { where: { lostReasonId: id } }),
    ]);
    if (leads + opps) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }
}

@Injectable()
export class CustomerGroupService extends BaseCatalogService<CustomerGroupEntity> {
  protected readonly entityType = 'CustomerGroupEntity';
  protected readonly label = 'loại khách hàng';
  constructor(repo: CustomerGroupRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }
  protected async assertDeletable(id: string) {
    const used = await this.repo.manager.count(CustomerEntity, { where: { customerGroupId: id } });
    if (used) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }
}

@Injectable()
export class TerritoryService extends BaseCatalogService<TerritoryEntity> {
  protected readonly entityType = 'TerritoryEntity';
  protected readonly label = 'khu vực';
  protected readonly extraFields = ['parentId', 'managerEmployeeId'];
  constructor(repo: TerritoryRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }
  /** Không cho chọn khu vực cha là chính nó hoặc một khu vực con của nó. */
  protected async validate(data: Partial<TerritoryEntity>, id?: string) {
    let parentId = data.parentId;
    const seen = new Set<string>();
    while (parentId) {
      if (parentId === id || seen.has(parentId)) {
        throw new BusinessException(this.i18n.commonTranslate('territory_cycle'));
      }
      seen.add(parentId);
      const parent = await this.repo.findOne({ where: { id: parentId, isDeleted: false } });
      if (!parent) this.notFound();
      parentId = parent.parentId;
    }
  }
  protected async assertDeletable(id: string) {
    const [children, customers] = await Promise.all([
      this.repo.count({ where: { parentId: id, isDeleted: false } }),
      this.repo.manager.count(CustomerEntity, { where: { territoryId: id } }),
    ]);
    if (children + customers)
      throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }
}

@Injectable()
export class SalesStageService extends BaseCatalogService<SalesStageEntity> {
  protected readonly entityType = 'SalesStageEntity';
  protected readonly label = 'giai đoạn cơ hội';
  protected readonly extraFields = ['stageOrder', 'stageType', 'probability', 'entryCriteria'];
  constructor(repo: SalesStageRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }
  protected async validate(data: Partial<SalesStageEntity>, id?: string) {
    const error = validateStageProbability(data.stageType, Number(data.probability));
    if (error) throw new BusinessException(this.i18n.commonTranslate(error));
    const sameOrder = await this.repo.findOne({
      where: { stageOrder: data.stageOrder, isDeleted: false },
    });
    if (sameOrder && sameOrder.id !== id) {
      throw new BusinessException(this.i18n.commonTranslate('stage_order_existing'));
    }
  }
  async selectBox() {
    const rows: any[] = await this.repo.find({
      where: { isDeleted: false, isActive: true },
      order: { stageOrder: 'ASC' },
    });
    return rows.map(r => ({ ...r, label: `${r.name} (${Number(r.probability)}%)`, value: r.id }));
  }
  protected async assertDeletable(id: string) {
    const used = await this.repo.manager.count(OpportunityEntity, { where: { salesStageId: id } });
    if (used) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }
}
