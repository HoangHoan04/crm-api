import { Injectable, NotFoundException } from '@nestjs/common';
import { In } from 'typeorm';
import { DefTransaction } from '~/common/core/decorator';
import { UserDto } from '~/dto';
import { EmployeeEntity } from '~/entities';
import { LeadAssignmentRuleRepo, LeadScoringRuleRepo } from '~/repositories';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { SaveAssignmentRuleDto, SaveScoringDto } from './dto';
import {
  AssignCriteria,
  DEFAULT_SIGNAL_POINTS,
  leadScore,
  leastBusy,
  nextRoundRobin,
  ratingOf,
  ruleMatches,
} from './lead.rules';

/** Quy tắc phân người và chấm điểm tiềm năng. */
@Injectable()
export class LeadRulesService {
  constructor(
    private readonly assignment: LeadAssignmentRuleRepo,
    private readonly scoring: LeadScoringRuleRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  // ---------- Chấm điểm ----------

  async points(): Promise<Record<string, number>> {
    const rows = await this.scoring.find({ where: { isDeleted: false } });
    if (!rows.length) return DEFAULT_SIGNAL_POINTS;
    return Object.fromEntries(rows.map(r => [r.signal, r.isActive ? r.points : 0]));
  }

  async evaluate(signals: string[], bonus: number) {
    const score = leadScore(signals, await this.points(), bonus);
    return { score, rating: ratingOf(score) };
  }

  /** Điểm thêm cần có để tổng đúng bằng số người dùng gõ tay. */
  async bonusFor(score: number, signals: string[]) {
    const p = await this.points();
    return score - signals.reduce((s, k) => s + (p[k] ?? 0), 0);
  }

  async listScoring() {
    return {
      data: await this.scoring.find({ where: { isDeleted: false }, order: { points: 'DESC' } }),
    };
  }

  @DefTransaction()
  async saveScoring(user: UserDto, dto: SaveScoringDto) {
    for (const r of dto.rules)
      await this.scoring.update(
        { signal: r.signal, isDeleted: false },
        { points: r.points, isActive: r.isActive ?? true, updatedBy: user.id },
      );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Phân người ----------

  async listAssignment() {
    return {
      data: await this.assignment.find({ where: { isDeleted: false }, order: { priority: 'ASC' } }),
    };
  }

  async saveAssignment(user: UserDto, dto: SaveAssignmentRuleDto, id?: string) {
    if (!id) {
      await this.assignment.insert({ ...dto, createdBy: user.id } as any);
      return { message: this.i18n.commonTranslate('create_success') };
    }
    const data = { leadSourceId: null, territoryId: null, productId: null, ...dto };
    const r = await this.assignment.update({ id, isDeleted: false }, {
      ...data,
      updatedBy: user.id,
    } as any);
    if (!r.affected) throw new NotFoundException();
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async removeAssignment(user: UserDto, id: string) {
    await this.assignment.update(
      { id, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  /** Chọn người theo quy tắc khớp đầu tiên còn người nhận; không có thì trả null. */
  @DefTransaction()
  async pick(lead: AssignCriteria, exclude: string[] = []): Promise<string | null> {
    const rules = await this.assignment
      .createQueryBuilder('r')
      .setLock('pessimistic_write')
      .where('r."isDeleted" = false AND r."isActive" = true')
      .orderBy('r.priority', 'ASC')
      .getMany();
    for (const r of rules) {
      if (!ruleMatches(r, lead) || !r.employeeIds.length) continue;
      const active = await this.assignment.manager.find(EmployeeEntity, {
        where: { id: In(r.employeeIds), isDeleted: false, isActive: true },
        select: { id: true },
      });
      const eligible = new Set(active.map(e => e.id!).filter(id => !exclude.includes(id)));
      let who: string | null;
      if (r.method === 'least_busy') {
        const load: { id: string; n: number }[] = await this.assignment.query(
          `SELECT "ownerEmployeeId" AS id, COUNT(*)::int AS n FROM leads
            WHERE "ownerEmployeeId" = ANY($1::uuid[]) AND status IN ('new','contacted','qualified') AND "isDeleted" = false GROUP BY 1`,
          [r.employeeIds],
        );
        who = leastBusy(r.employeeIds, Object.fromEntries(load.map(x => [x.id, x.n])), eligible);
      } else who = nextRoundRobin(r.employeeIds, r.lastEmployeeId, eligible);
      if (!who) continue;
      await this.assignment.update(r.id!, { lastEmployeeId: who });
      return who;
    }
    return null;
  }
}
