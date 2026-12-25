import { Injectable, NotFoundException } from '@nestjs/common';
import { getRoleCodes } from '~/common/helpers/role.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { AbTestEntity } from '~/entities';
import { AbTestRepo, AttributionSettingRepo } from '~/repositories';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { abResult, attribute, Touch } from '../automation.rules';
import { ChooseAttributionDto, SaveAbTestDto } from '../dto';

/** Số ngày trước đơn mà một lần chạm còn được ghi công. */
const LOOKBACK_DAYS = 90;
/** Số ngày sau khi gửi mà đơn hàng tính là do tin đó. */
const CONVERSION_DAYS = 14;

/** Đo hiệu quả: so sánh hai mẫu tin (QT-93) và ghi công doanh thu (QT-94). */
@Injectable()
export class MeasureService {
  constructor(
    private readonly tests: AbTestRepo,
    private readonly settings: AttributionSettingRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  // ---------- A/B ----------

  private async arms(t: AbTestEntity) {
    // Một người nhận nhiều lần vẫn tính một.
    const rows: { variant: string; sent: number; success: number }[] = await this.tests.query(
      `SELECT m.variant, COUNT(DISTINCT m."subjectId")::int AS sent,
              COUNT(DISTINCT m."subjectId") FILTER (WHERE ${
                t.metric === 'click_rate'
                  ? 'm."clickedAt" IS NOT NULL'
                  : `EXISTS (SELECT 1 FROM sales_orders o
                       WHERE o."customerId" = COALESCE(
                               (SELECT l."convertedCustomerId" FROM leads l WHERE m."subjectType" = 'lead' AND l.id = m."subjectId"),
                               (SELECT k."customerId" FROM contacts k WHERE m."subjectType" = 'contact' AND k.id = m."subjectId"), m."subjectId")
                         AND o."isDeleted" = false AND o.status IN ('confirmed','in_progress','completed','closed')
                         AND o."confirmedAt" BETWEEN m."sentAt" AND m."sentAt" + interval '${CONVERSION_DAYS} days')`
              })::int AS success
         FROM message_logs m WHERE m."abTestId" = $1 AND m.status = 'sent' AND m."isDeleted" = false GROUP BY m.variant`,
      [t.id],
    );
    const of = (v: string) => rows.find(r => r.variant === v) ?? { sent: 0, success: 0 };
    return { a: of('A'), b: of('B') };
  }

  /** Chưa đủ mẫu thì chỉ cho biết đã gửi bao nhiêu, không lộ tỷ lệ để khỏi dừng sớm. */
  private async view(t: AbTestEntity) {
    if (t.status === 'concluded') return { ...t, progress: t.result };
    const { a, b } = await this.arms(t);
    const r = abResult(a, b, t.sampleSize);
    return { ...t, progress: { ready: r.ready, sentA: r.sentA, sentB: r.sentB } };
  }

  async listTests() {
    const rows = await this.tests.find({
      where: { isDeleted: false },
      order: { createdDate: 'DESC' },
    });
    return { data: await Promise.all(rows.map(t => this.view(t))) };
  }

  async createTest(user: UserDto, dto: SaveAbTestDto) {
    const r = await this.tests.insert({ ...dto, status: 'running', createdBy: user.id } as any);
    return {
      message: this.i18n.commonTranslate('create_success'),
      data: { id: r.identifiers[0].id },
    };
  }

  async concludeTest(user: UserDto, id: string) {
    const t = await this.tests.findOne({ where: { id, isDeleted: false } });
    if (!t) throw new NotFoundException(this.i18n.commonTranslate('ab_test_not_found'));
    if (t.status === 'concluded') this.err('ab_test_concluded');
    const { a, b } = await this.arms(t);
    const r = abResult(a, b, t.sampleSize);
    if (!r.ready) this.err('ab_test_not_enough');
    await this.tests.update(id, {
      status: 'concluded',
      winner: (r as any).winner,
      result: r,
      concludedAt: new Date(),
      updatedBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('update_success'), data: r };
  }

  // ---------- Ghi công ----------

  async attributionSettings() {
    return {
      data: await this.settings.find({ where: { isDeleted: false }, order: { year: 'DESC' } }),
    };
  }

  /** Mỗi năm chọn một lần; đổi giữa chừng thì số liệu trong năm không so được với nhau. */
  async chooseModel(user: UserDto, dto: ChooseAttributionDto) {
    const roles = await getRoleCodes(this.settings.manager, user.id);
    if (!user.isAdmin && !['GIAM_DOC', 'GD_KINH_DOANH', 'MARKETING'].some(r => roles.has(r)))
      this.err('bonus_role_required');
    if (await this.settings.count({ where: { year: dto.year, isDeleted: false } }))
      this.err('attribution_already_chosen');
    await this.settings.insert({
      ...dto,
      chosenByName: user.name ?? user.username,
      createdBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async attributionReport(year: number) {
    const setting = await this.settings.findOne({ where: { year, isDeleted: false } });
    const model = (setting?.model ?? 'last') as 'first' | 'last' | 'even';
    const orders: { id: string; customerId: string; confirmedAt: Date; revenue: number }[] =
      await this.settings.query(
        `SELECT id, "customerId", "confirmedAt", "netAmount"::float AS revenue FROM sales_orders
          WHERE "isDeleted" = false AND status IN ('confirmed','in_progress','completed','closed')
            AND EXTRACT(YEAR FROM "confirmedAt" AT TIME ZONE 'Asia/Ho_Chi_Minh') = $1`,
        [year],
      );
    // Lần chạm: tin quảng cáo đã gửi (chiến dịch, kịch bản) và chiến dịch mang tiềm năng về.
    const touches: { customerId: string; key: string; at: Date }[] = await this.settings.query(
      `SELECT x."customerId", x.key, x.at FROM (
         SELECT COALESCE(l."convertedCustomerId", k."customerId", CASE WHEN m."subjectType" = 'customer' THEN m."subjectId" END) AS "customerId",
                CASE WHEN m."campaignId" IS NOT NULL THEN 'campaign:' || m."campaignId" ELSE 'scenario:' || e."scenarioId" END AS key, m."sentAt" AS at
           FROM message_logs m
           LEFT JOIN leads l ON m."subjectType" = 'lead' AND l.id = m."subjectId"
           LEFT JOIN contacts k ON m."subjectType" = 'contact' AND k.id = m."subjectId"
           LEFT JOIN automation_enrollments e ON e.id = m."enrollmentId"
          WHERE m.status = 'sent' AND m.purpose = 'marketing' AND (m."campaignId" IS NOT NULL OR m."enrollmentId" IS NOT NULL)
         UNION ALL
         SELECT "convertedCustomerId", 'campaign:' || "campaignId", "createdDate" FROM leads
          WHERE "campaignId" IS NOT NULL AND "convertedCustomerId" IS NOT NULL AND "isDeleted" = false) x
        WHERE x."customerId" IS NOT NULL AND x.key IS NOT NULL
          AND x.at >= make_date($1::int, 1, 1) - $2::int AND x.at < make_date($1::int + 1, 1, 2)`,
      [year, LOOKBACK_DAYS],
    );
    const byCustomer = new Map<string, Touch[]>();
    for (const t of touches)
      byCustomer.set(t.customerId, [...(byCustomer.get(t.customerId) ?? []), t]);
    const sum: Record<string, { revenue: number; orders: number }> = {};
    let total = 0;
    let unattributed = 0;
    for (const o of orders) {
      total += o.revenue;
      const at = +new Date(o.confirmedAt);
      const mine = (byCustomer.get(o.customerId) ?? []).filter(t => {
        const d = at - +new Date(t.at);
        return d >= 0 && d <= LOOKBACK_DAYS * 86_400_000;
      });
      const parts = attribute(mine, o.revenue, model);
      if (!mine.length) unattributed += o.revenue;
      for (const [k, v] of Object.entries(parts)) {
        sum[k] ??= { revenue: 0, orders: 0 };
        sum[k].revenue += v;
        sum[k].orders += 1;
      }
    }
    const names: { key: string; name: string }[] = await this.settings.query(
      `SELECT 'campaign:' || id AS key, code || ' - ' || name AS name FROM campaigns
       UNION ALL SELECT 'scenario:' || id, code || ' - ' || name FROM automation_scenarios`,
    );
    const label = new Map(names.map(n => [n.key, n.name]));
    return {
      data: {
        year,
        model,
        chosen: !!setting,
        lookbackDays: LOOKBACK_DAYS,
        total,
        unattributed,
        rows: Object.entries(sum)
          .map(([key, v]) => ({ key, kind: key.split(':')[0], name: label.get(key) ?? key, ...v }))
          .sort((a, b) => b.revenue - a.revenue),
      },
    };
  }
}
