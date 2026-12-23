import { Injectable } from '@nestjs/common';
import { BusinessException } from '~/common/systems/exceptions';
import { SlaPolicyEntity, TicketEntity } from '~/entities';
import { SlaPolicyRepo } from '~/repositories';
import { ActionLogService } from '../../action-log/action-log.service';
import { BaseCatalogService } from '../../catalog/base-catalog.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';

@Injectable()
export class SlaPolicyService extends BaseCatalogService<SlaPolicyEntity> {
  protected readonly entityType = 'SlaPolicyEntity';
  protected readonly label = 'cam kết SLA';
  protected readonly extraFields = [
    'priority',
    'firstResponseMinutes',
    'resolutionMinutes',
    'warnAtPercent',
    'businessCalendarId',
  ];

  constructor(repo: SlaPolicyRepo, i18n: I18nCustomService, actionLog: ActionLogService) {
    super(repo, i18n, actionLog);
  }

  protected async validate(data: Partial<SlaPolicyEntity>, id?: string) {
    const current = id ? await this.repo.findOne({ where: { id } }) : null;
    const first = data.firstResponseMinutes ?? current?.firstResponseMinutes;
    const res = data.resolutionMinutes ?? current?.resolutionMinutes;
    if (first != null && res != null && res < first)
      throw new BusinessException(this.i18n.commonTranslate('sla_resolution_before_response'));
    const priority = data.priority ?? current?.priority;
    if (priority) {
      const other = await this.repo.findOne({
        where: { priority, isDeleted: false, isActive: true },
      });
      if (other && other.id !== id)
        throw new BusinessException(this.i18n.commonTranslate('sla_priority_exists'));
    }
  }

  protected async assertDeletable(id: string) {
    const used = await this.repo.manager.count(TicketEntity, { where: { slaPolicyId: id } });
    if (used) throw new BusinessException(this.i18n.commonTranslate('catalog_in_use'));
  }

  async forPriority(priority: string) {
    const p = await this.repo.findOne({ where: { priority, isDeleted: false, isActive: true } });
    if (!p) throw new BusinessException(this.i18n.commonTranslate('sla_policy_missing'));
    return p;
  }

  async listAll() {
    return this.repo.find({
      where: { isDeleted: false },
      relations: { calendar: true },
      order: { firstResponseMinutes: 'ASC' },
    });
  }
}
