import { COUNTED_INVOICE } from '~/modules/finance/finance.rules';
import { Injectable } from '@nestjs/common';
import { DefTransaction } from '~/common/core/decorator';
import { scopeOf } from '~/common/helpers/scope.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { SalesTargetRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { SaveTargetsDto } from '../dto';
import { pacing, periodRange } from '../performance.rules';

const vnDate = (d = new Date()) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(d);

/** Số thực tế theo người phụ trách đơn, tách ba loại (QT-40). Tiền đều là trước thuế. */
export async function actualsByEmployee(
  manager: any,
  metric: string,
  from: string,
  to: string,
): Promise<Map<string, number>> {
  let sql = '';
  if (metric === 'booked')
    sql = `SELECT o."ownerEmployeeId" AS e, SUM(o."netAmount") AS v FROM sales_orders o
            WHERE o."isDeleted" = false AND o."confirmedAt" IS NOT NULL AND o.status <> 'cancelled'
              AND (o."confirmedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh')::date BETWEEN $1 AND $2 GROUP BY 1`;
  else if (metric === 'revenue')
    sql = `SELECT o."ownerEmployeeId" AS e, SUM(CASE WHEN i.kind = 'invoice' THEN i.subtotal ELSE -i.subtotal END) AS v
             FROM invoices i JOIN sales_orders o ON o.id = i."salesOrderId"
            WHERE i."isDeleted" = false AND ${COUNTED_INVOICE} AND i."deliveryDate" BETWEEN $1 AND $2 GROUP BY 1`;
  else
    sql = `SELECT o."ownerEmployeeId" AS e, SUM(a.amount * i.subtotal / NULLIF(i.total, 0)) AS v
             FROM payment_allocations a JOIN invoices i ON i.id = a."invoiceId" JOIN sales_orders o ON o.id = i."salesOrderId"
            WHERE a."isDeleted" = false AND a."allocatedDate" BETWEEN $1 AND $2 GROUP BY 1`;
  const rows: { e: string; v: string }[] = await manager.query(sql, [from, to]);
  return new Map(rows.map(r => [r.e, Math.round(Number(r.v))]));
}

/** Mục tiêu từ công ty xuống nhóm, cá nhân; theo dõi % đạt so với thời gian đã qua (NV-11). */
@Injectable()
export class TargetService {
  constructor(
    private readonly repo: SalesTargetRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  @DefTransaction()
  async save(user: UserDto, dto: SaveTargetsDto) {
    for (const it of dto.items) {
      if (it.level === 'team' && !it.teamId)
        throw new BusinessException(this.i18n.commonTranslate('target_team_required'));
      if (it.level === 'employee' && !it.employeeId)
        throw new BusinessException(this.i18n.commonTranslate('target_employee_required'));
      const key = {
        period: dto.period,
        metric: dto.metric,
        level: it.level,
        teamId: it.level === 'team' ? it.teamId : undefined,
        employeeId: it.level === 'employee' ? it.employeeId : undefined,
      };
      const qb = this.repo
        .createQueryBuilder('t')
        .where('t.period = :p AND t.metric = :m AND t.level = :l AND t."isDeleted" = false', {
          p: key.period,
          m: key.metric,
          l: key.level,
        });
      qb.andWhere(key.teamId ? 't."teamId" = :tid' : 't."teamId" IS NULL', { tid: key.teamId });
      qb.andWhere(key.employeeId ? 't."employeeId" = :eid' : 't."employeeId" IS NULL', {
        eid: key.employeeId,
      });
      const ex = await qb.getOne();
      if (ex) await this.repo.update(ex.id, { targetAmount: it.targetAmount, updatedBy: user.id });
      else
        await this.repo.insert({
          ...key,
          targetAmount: it.targetAmount,
          createdBy: user.id,
        } as any);
    }
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Tiến độ mục tiêu kỳ: thực tế, % đạt, % thời gian, đúng nhịp hay chậm. */
  async progress(user: UserDto, period: string, metric = 'revenue') {
    const { from, to } = periodRange(period);
    const today = vnDate();
    const targets = await this.repo.find({
      where: { period, metric, isDeleted: false },
      relations: { team: true, employee: true },
    });
    const actual = await actualsByEmployee(this.repo.manager, metric, from, to);
    const members: { teamId: string; employeeId: string }[] = await this.repo.query(
      `SELECT "teamId", "employeeId" FROM sales_team_members WHERE "isDeleted" = false`,
    );
    const scope = await scopeOf(this.repo.manager, user);
    const sum = (ids: string[]) => ids.reduce((s, e) => s + (actual.get(e) ?? 0), 0);
    const rows = targets
      .map(t => {
        const a =
          t.level === 'company'
            ? [...actual.values()].reduce((s, v) => s + v, 0)
            : t.level === 'team'
              ? sum(members.filter(m => m.teamId === t.teamId).map(m => m.employeeId))
              : (actual.get(t.employeeId!) ?? 0);
        return {
          id: t.id,
          level: t.level,
          name:
            t.level === 'company'
              ? 'Toàn công ty'
              : t.level === 'team'
                ? t.team?.name
                : t.employee?.fullName,
          teamId: t.teamId,
          employeeId: t.employeeId,
          target: Number(t.targetAmount),
          actual: a,
          ...pacing(a, Number(t.targetAmount), period, today),
        };
      })
      .filter(
        r =>
          scope.all ||
          (r.level === 'employee' && scope.employeeIds.includes(r.employeeId!)) ||
          (r.level === 'team' &&
            members.some(m => m.teamId === r.teamId && scope.employeeIds.includes(m.employeeId))),
      );
    const order = { company: 0, team: 1, employee: 2 } as Record<string, number>;
    return {
      data: {
        period,
        metric,
        from,
        to,
        rows: rows.sort((a, b) => order[a.level] - order[b.level] || b.actual - a.actual),
      },
    };
  }

  async remove(user: UserDto, id: string) {
    await this.repo.update(id, { isDeleted: true, deletedAt: new Date(), deletedBy: user.id });
    return { message: this.i18n.commonTranslate('delete_success') };
  }
}
