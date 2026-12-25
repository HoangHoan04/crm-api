import { Injectable, NotFoundException } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { BaseEnum } from '~/common/enums';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { EmployeeRepo } from '~/repositories';
import { ActionLogService } from '../action-log/action-log.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { HandoverDto } from './dto';

/** Việc một nhân viên đang giữ. `block` = còn thì chưa được khóa tài khoản (QT-21). */
const HOLDINGS: { key: string; table: string; column: string; where: string; block: boolean }[] = [
  {
    key: 'customers',
    table: 'customers',
    column: 'ownerEmployeeId',
    where: '"isActive" = true',
    block: true,
  },
  {
    key: 'leads',
    table: 'leads',
    column: 'ownerEmployeeId',
    where: `status IN ('new','contacted','qualified','nurturing')`,
    block: true,
  },
  {
    key: 'opportunities',
    table: 'opportunities',
    column: 'ownerEmployeeId',
    where: `status = 'open'`,
    block: true,
  },
  {
    key: 'activities',
    table: 'activities',
    column: 'ownerEmployeeId',
    where: `status = 'planned'`,
    block: true,
  },
  {
    key: 'tickets',
    table: 'tickets',
    column: 'assigneeEmployeeId',
    where: `status IN ('new','in_progress','waiting_customer')`,
    block: true,
  },
  { key: 'teams', table: 'sales_teams', column: 'leaderEmployeeId', where: 'true', block: true },
  { key: 'routes', table: 'routes', column: 'employeeId', where: '"isActive" = true', block: true },
  {
    key: 'quotations',
    table: 'quotations',
    column: 'ownerEmployeeId',
    where: `status IN ('draft','pending','approved','sent')`,
    block: false,
  },
  {
    key: 'orders',
    table: 'sales_orders',
    column: 'ownerEmployeeId',
    where: `status NOT IN ('completed','closed','cancelled')`,
    block: false,
  },
  {
    key: 'contracts',
    table: 'contracts',
    column: 'ownerEmployeeId',
    where: '"isActive" = true',
    block: false,
  },
  {
    key: 'callItems',
    table: 'call_list_items',
    column: 'assigneeEmployeeId',
    where: `status = 'pending'`,
    block: false,
  },
];

/** Bàn giao toàn bộ việc đang giữ trước khi nhân viên nghỉ (QT-21). */
@Injectable()
export class HandoverService {
  constructor(
    private readonly repo: EmployeeRepo,
    private readonly i18n: I18nCustomService,
    private readonly actionLog: ActionLogService,
  ) {}

  async holdings(employeeId: string) {
    const out: Record<string, number> = {};
    for (const h of HOLDINGS) {
      const [r] = await this.repo.query(
        `SELECT COUNT(*)::int AS n FROM ${h.table} WHERE "${h.column}" = $1 AND "isDeleted" = false AND ${h.where}`,
        [employeeId],
      );
      out[h.key] = r.n;
    }
    const blocking = HOLDINGS.filter(h => h.block).reduce((s, h) => s + out[h.key], 0);
    return { data: { ...out, blocking } };
  }

  async assertNothingHeld(employeeId: string) {
    const { data } = await this.holdings(employeeId);
    if (data.blocking)
      throw new BusinessException(
        this.i18n.commonTranslate('employee_has_holdings', { count: data.blocking } as any),
      );
  }

  @DefTransaction()
  async handover(user: UserDto, fromId: string, dto: HandoverDto) {
    if (dto.toEmployeeId === fromId)
      throw new BusinessException(this.i18n.commonTranslate('handover_same_employee'));
    const [from, to] = await Promise.all([
      this.repo.findOne({ where: { id: fromId } }),
      this.repo.findOne({ where: { id: dto.toEmployeeId, isDeleted: false, isActive: true } }),
    ]);
    if (!from || !to) throw new NotFoundException(this.i18n.commonTranslate('entity_not_found'));
    const moved: Record<string, number> = {};
    for (const h of HOLDINGS) {
      const res = await this.repo.query(
        `UPDATE ${h.table} SET "${h.column}" = $2, "updatedBy" = $3, "updatedDate" = now()
          WHERE "${h.column}" = $1 AND "isDeleted" = false AND ${h.where}`,
        [fromId, dto.toEmployeeId, user.id],
      );
      moved[h.key] = Number(res?.[1] ?? 0);
    }
    await this.actionLog.create({
      entityId: fromId,
      entityType: 'EmployeeEntity',
      actionType: BaseEnum.ACTION_LOG.UPDATE.code,
      createdBy: user.id,
      actorCode: user.code,
      actorName: user.name,
      description: `Bàn giao công việc của ${from.code} cho ${to.code}`,
      dataBefore: JSON.stringify({ from: fromId }),
      dataAfter: JSON.stringify({ to: dto.toEmployeeId, moved }),
    } as any);
    return { message: this.i18n.commonTranslate('update_success'), data: moved };
  }
}
