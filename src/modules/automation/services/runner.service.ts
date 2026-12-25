import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DefTransaction } from '~/common/core/decorator';
import { vnDate } from '~/common/helpers';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import {
  AutomationCondition,
  AutomationEnrollmentEntity,
  AutomationStep,
  AutomationTrigger,
  AutomationVersionEntity,
  CustomerEntity,
  LeadEntity,
  MessageLogEntity,
} from '~/entities';
import {
  AbTestRepo,
  AutomationEnrollmentRepo,
  AutomationScenarioRepo,
  AutomationStepLogRepo,
  AutomationVersionRepo,
} from '~/repositories';
import { ActivityService } from '../../engagement/services/activity.service';
import { LoyaltyService } from '../../engagement/services/loyalty.service';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import { LeadService } from '../../lead/lead.service';
import { SOFT_BLOCKS } from '../../privacy/privacy.rules';
import { ConsentService } from '../../privacy/services/consent.service';
import { MessagingService } from '../../privacy/services/messaging.service';
import { SubjectInfo, SubjectService } from '../../privacy/services/subject.service';
import { pickVariant, render, shouldRun, waitMs } from '../automation.rules';
import { EnrollDto } from '../dto';

interface Candidate {
  type: string;
  id: string;
  ref: string;
}

const BATCH = 200;
/** Bị chặn tạm (ngoài giờ, đủ số lần) thì thử lại sau từng này. */
const RETRY_MS = 3_600_000;
/** Đơn tính là đã mua. */
const SOLD = `o."isDeleted" = false AND o.status IN ('confirmed','in_progress','completed','closed')`;

/** NV-16. Đưa người vào kịch bản khi có sự kiện và chạy từng bước. */
@Injectable()
export class AutomationRunner {
  private readonly logger = new Logger(AutomationRunner.name);

  constructor(
    private readonly scenarios: AutomationScenarioRepo,
    private readonly versions: AutomationVersionRepo,
    private readonly enrollments: AutomationEnrollmentRepo,
    private readonly logs: AutomationStepLogRepo,
    private readonly tests: AbTestRepo,
    private readonly subjects: SubjectService,
    private readonly consents: ConsentService,
    private readonly messaging: MessagingService,
    private readonly activities: ActivityService,
    private readonly loyalty: LoyaltyService,
    private readonly leads: LeadService,
    private readonly i18n: I18nCustomService,
  ) {}

  private get off() {
    return process.env.AUTOMATION_DISABLED === 'true';
  }

  // ---------- Vào kịch bản ----------

  @Cron('*/5 * * * *')
  async scan() {
    if (this.off) return 0;
    let n = 0;
    for (const s of await this.scenarios.find({ where: { status: 'active', isDeleted: false } })) {
      try {
        const v = await this.versions.findOne({ where: { id: s.activeVersionId } });
        if (!v || v.trigger.type === 'manual') continue;
        for (const c of await this.candidates(s.id!, s.activatedAt!, v.trigger))
          if (await this.enroll(v, c)) n++;
      } catch (e) {
        this.logger.error(`Kịch bản ${s.code}: ${(e as Error).message}`);
      }
    }
    return n;
  }

  /** Người có sự kiện mà chưa từng vào kịch bản này vì chính sự kiện đó. */
  private async candidates(
    scenarioId: string,
    since: Date,
    t: AutomationTrigger,
  ): Promise<Candidate[]> {
    const days = Number(t.days ?? 0);
    const today = vnDate();
    const q: Record<string, [sql: string, params: any[]]> = {
      lead_created: [
        `SELECT 'lead' AS type, l.id, 'lead:' || l.id AS ref FROM leads l
          WHERE l."isDeleted" = false AND l.status NOT IN ('converted','disqualified') AND l."createdDate" >= $2 AND ($3::uuid IS NULL OR l."leadSourceId" = $3)`,
        [since, t.leadSourceId ?? null],
      ],
      first_order: [
        `SELECT 'customer' AS type, x."customerId" AS id, 'order:' || x.id AS ref FROM (
           SELECT DISTINCT ON (o."customerId") o.id, o."customerId", o."confirmedAt" FROM sales_orders o WHERE ${SOLD} ORDER BY o."customerId", o."confirmedAt") x
          WHERE x."confirmedAt" >= $2`,
        [since],
      ],
      no_purchase_days: [
        `SELECT 'customer' AS type, x."customerId" AS id, 'order:' || x.id AS ref FROM (
           SELECT DISTINCT ON (o."customerId") o.id, o."customerId", o."orderDate" FROM sales_orders o WHERE ${SOLD} ORDER BY o."customerId", o."orderDate" DESC, o."createdDate" DESC) x
          WHERE x."orderDate" <= $2::date - $3::int`,
        [today, days],
      ],
      order_delivered: [
        `SELECT 'customer' AS type, i."customerId" AS id, 'order:' || i."salesOrderId" AS ref FROM (
           SELECT "customerId", "salesOrderId", MAX("deliveryDate") AS d FROM invoices WHERE kind = 'invoice' AND "salesOrderId" IS NOT NULL AND "isDeleted" = false GROUP BY 1, 2) i
          WHERE i.d + $3::int <= $4::date AND i.d + $3::int >= ($2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::date`,
        [since, days, today],
      ],
      contract_expiring: [
        `SELECT 'customer' AS type, c."customerId" AS id, 'contract:' || c.id || ':' || c."endDate" AS ref FROM contracts c
          WHERE c."isDeleted" = false AND c.status = 'signed' AND c."endDate" BETWEEN $2::date AND $2::date + $3::int`,
        [today, days],
      ],
      warranty_expiring: [
        `SELECT DISTINCT ON (w."customerId") 'customer' AS type, w."customerId" AS id, 'warranty:' || w.id AS ref FROM warranties w
          WHERE w."isDeleted" = false AND w."isActive" = true AND w."expiresAt" BETWEEN $2::date AND $2::date + $3::int`,
        [today, days],
      ],
      quotation_no_response: [
        `SELECT 'customer' AS type, q."customerId" AS id, 'quotation:' || q.id AS ref FROM quotations q
          WHERE q."isDeleted" = false AND q.status = 'sent' AND q."sentAt" <= now() - make_interval(days => $3::int) AND q."sentAt" >= $2::timestamptz - make_interval(days => $3::int)`,
        [since, days],
      ],
    };
    const def = q[t.type];
    if (!def) return [];
    return this.scenarios.query(
      `SELECT * FROM (${def[0]}) z WHERE NOT EXISTS (
         SELECT 1 FROM automation_enrollments e WHERE e."scenarioId" = $1 AND e."triggerRef" = z.ref AND e."isDeleted" = false) LIMIT 2000`,
      [scenarioId, ...def[1]],
    );
  }

  /** Đưa một người vào; không đủ điều kiện, đã rút đồng ý hoặc đang trong kịch bản này thì bỏ qua. */
  private async enroll(v: AutomationVersionEntity, c: Candidate): Promise<boolean> {
    const s = await this.subjects.find(c.type, c.id);
    if (!s || !(await this.meets(v.conditions, s))) return false;
    const now = new Date();
    // Chỉ mục duy nhất chặn hai lượt chạy song song cùng đưa một người vào.
    const r = await this.enrollments
      .createQueryBuilder()
      .insert()
      .values({
        scenarioId: v.scenarioId,
        versionId: v.id,
        subjectType: s.type,
        subjectId: s.id,
        displayName: s.name,
        triggerRef: c.ref,
        status: 'running',
        stepIndex: 0,
        enrolledAt: now,
        nextRunAt: now,
        createdBy: SYSTEM_USER.id,
      } as any)
      .orIgnore()
      .execute();
    return !!r.raw?.length;
  }

  async enrollManual(user: UserDto, scenarioId: string, dto: EnrollDto) {
    const s = await this.scenarios.findOne({ where: { id: scenarioId, isDeleted: false } });
    if (s?.status !== 'active')
      throw new BusinessException(this.i18n.commonTranslate('automation_not_active'));
    const v = (await this.versions.findOne({ where: { id: s.activeVersionId } }))!;
    let added = 0;
    for (const id of dto.subjectIds)
      if (
        await this.enroll(v, { type: dto.subjectType, id, ref: `manual:${user.id}:${Date.now()}` })
      )
        added++;
    return {
      message: this.i18n.commonTranslate('update_success'),
      data: { added, skipped: dto.subjectIds.length - added },
    };
  }

  private async meets(conditions: AutomationCondition[], s: SubjectInfo): Promise<boolean> {
    const m = this.scenarios.manager;
    for (const c of conditions) {
      if (c.type === 'consent') {
        const st = await this.consents.status(s.type, s.id, String(c.value), 'marketing');
        if (st !== 'granted') return false;
      } else if (c.type === 'lead_score_min') {
        const l = s.type === 'lead' ? await m.findOne(LeadEntity, { where: { id: s.id } }) : null;
        if (!l || l.score < Number(c.value)) return false;
      } else {
        const cus = s.customerId
          ? await m.findOne(CustomerEntity, { where: { id: s.customerId } })
          : null;
        const got = c.type === 'customer_type' ? cus?.customerType : cus?.customerGroupId;
        if (!got || got !== c.value) return false;
      }
    }
    return true;
  }

  // ---------- Chạy bước ----------

  @Cron('* * * * *')
  async tick() {
    if (this.off) return 0;
    // Giữ chỗ trước 10 phút để hai máy chủ không cùng chạy một lượt; máy chết giữa chừng thì lượt sau chạy lại.
    const [claimed]: [{ id: string }[], number] = await this.enrollments.query(
      `UPDATE automation_enrollments SET "nextRunAt" = now() + interval '10 minutes'
        WHERE id IN (SELECT e.id FROM automation_enrollments e JOIN automation_scenarios s ON s.id = e."scenarioId"
                      WHERE e.status = 'running' AND e."nextRunAt" <= now() AND e."isDeleted" = false AND s.status = 'active'
                      ORDER BY e."nextRunAt" LIMIT ${BATCH} FOR UPDATE OF e SKIP LOCKED) RETURNING id`,
    );
    for (const { id } of claimed) {
      try {
        await this.advance(id);
      } catch (e) {
        this.logger.error(`Lượt ${id}: ${(e as Error).message}`);
      }
    }
    return claimed.length;
  }

  private log(e: AutomationEnrollmentEntity, action: string, result: string, detail?: string) {
    return this.logs.insert({
      enrollmentId: e.id,
      stepIndex: e.stepIndex,
      action,
      result,
      detail: detail?.slice(0, 500),
      createdBy: SYSTEM_USER.id,
    } as any);
  }

  private finish(e: AutomationEnrollmentEntity, status: 'completed' | 'exited', reason?: string) {
    return this.enrollments.update(e.id!, {
      status,
      exitReason: reason,
      finishedAt: new Date(),
      nextRunAt: null as any,
      stepIndex: e.stepIndex,
    });
  }

  /**
   * Chạy liên tiếp tới khi gặp bước chờ. Trước mỗi bước đều xét lại điều kiện thoát (QT-89).
   * Mỗi bước là một giao dịch và tiến vị trí ngay, để chạy lại không gửi trùng tin.
   */
  private async advance(id: string) {
    for (let guard = 0; guard < 60; guard++) if (!(await this.step(id))) return;
  }

  @DefTransaction()
  private async step(id: string): Promise<boolean> {
    const e = await this.enrollments.findOne({
      where: { id },
      lock: { mode: 'pessimistic_write' },
    });
    if (!e || e.status !== 'running') return false;
    const v = (await this.versions.findOne({ where: { id: e.versionId } }))!;
    const s = await this.subjects.find(e.subjectType, e.subjectId);
    const out = s ? await this.exitReason(v.exitConditions, e, s) : 'subject_gone';
    if (out) {
      await this.log(e, 'exit', 'exited', out);
      await this.finish(e, 'exited', out);
      return false;
    }
    const step = v.steps[e.stepIndex];
    if (!step) {
      await this.finish(e, 'completed');
      return false;
    }
    if (step.type === 'wait') {
      await this.log(e, 'wait', 'waiting');
      await this.enrollments.update(id, {
        stepIndex: e.stepIndex + 1,
        nextRunAt: new Date(Date.now() + waitMs(step)),
      });
      return false;
    }
    if (step.onlyIf && step.onlyIf !== 'always') {
      const last = e.lastMessageId
        ? await this.enrollments.manager.findOne(MessageLogEntity, {
            where: { id: e.lastMessageId },
          })
        : null;
      if (!shouldRun(step.onlyIf, !!last?.clickedAt)) {
        await this.log(e, step.type, 'skipped', step.onlyIf);
        await this.enrollments.update(id, { stepIndex: e.stepIndex + 1 });
        return true;
      }
    }
    const next = await this.run(e, step, s!);
    if (next === 'retry') {
      await this.enrollments.update(id, { nextRunAt: new Date(Date.now() + RETRY_MS) });
      return false;
    }
    if (next === 'exit') return false;
    await this.enrollments.update(id, {
      stepIndex: e.stepIndex + 1,
      lastMessageId: e.lastMessageId,
    });
    return true;
  }

  /** Lý do phải ra khỏi kịch bản; người đã rút đồng ý hoàn toàn thì luôn ra. */
  private async exitReason(
    exits: AutomationCondition[],
    e: AutomationEnrollmentEntity,
    s: SubjectInfo,
  ): Promise<string | null> {
    const m = this.enrollments.manager;
    const [{ n: revoked }] = await m.query(
      `SELECT COUNT(*)::int AS n FROM consents WHERE "subjectType" = $1 AND "subjectId" = $2 AND purpose = 'marketing' AND status = 'revoked' AND "revokedAt" >= $3 AND "isDeleted" = false`,
      [s.type, s.id, e.enrolledAt],
    );
    if (revoked) return 'opted_out';
    const lead = s.type === 'lead' ? await m.findOne(LeadEntity, { where: { id: s.id } }) : null;
    for (const x of exits) {
      if (x.type === 'purchased' && s.customerId) {
        const [{ n }] = await m.query(
          `SELECT COUNT(*)::int AS n FROM sales_orders o WHERE o."customerId" = $1 AND ${SOLD} AND o."confirmedAt" > $2 AND 'order:' || o.id <> $3`,
          [s.customerId, e.enrolledAt, e.triggerRef],
        );
        if (n) return 'purchased';
      }
      if (x.type === 'contacted_by_sales') {
        if (lead?.firstContactedAt && lead.firstContactedAt > e.enrolledAt)
          return 'contacted_by_sales';
        const [{ n }] = await m.query(
          `SELECT COUNT(*)::int AS n FROM activities WHERE "isDeleted" = false AND status = 'done' AND "activityType" IN ('call','meeting','visit') AND "completedAt" > $2
            AND ("leadId" = $1 OR "customerId" = $3)`,
          [s.id, e.enrolledAt, s.customerId],
        );
        if (n) return 'contacted_by_sales';
      }
      if (x.type === 'score_reached' && lead && lead.score >= Number(x.value))
        return 'score_reached';
      if (x.type === 'converted' && lead?.status === 'converted') return 'converted';
    }
    return null;
  }

  private async run(
    e: AutomationEnrollmentEntity,
    step: AutomationStep,
    s: SubjectInfo,
  ): Promise<'next' | 'retry' | 'exit'> {
    if (step.type === 'exit') {
      await this.log(e, 'exit', 'done');
      await this.finish(e, 'exited', 'step');
      return 'exit';
    }
    if (step.type === 'send') return this.send(e, step, s);
    if (step.type === 'task') {
      const owner = await this.ownerOf(s);
      if (owner)
        await this.activities.createSystemTask({
          ownerEmployeeId: owner,
          subject: render(step.subject!, { ten: s.name }).slice(0, 255),
          description: step.body,
          customerId: s.customerId ?? undefined,
          leadId: s.type === 'lead' ? s.id : undefined,
          dueAt: new Date(Date.now() + 86_400_000),
          source: 'automation',
          refType: 'automation',
          refId: e.id,
        });
      await this.log(e, 'task', owner ? 'done' : 'skipped', owner ? undefined : 'no_owner');
      return 'next';
    }
    if (step.type === 'score') {
      const r =
        s.type === 'lead' ? await this.leads.adjustScore(s.id, { delta: step.delta }) : null;
      await this.log(e, 'score', r ? 'done' : 'skipped', r ? `${r.score}` : 'not_lead');
      return 'next';
    }
    // Điểm thưởng chỉ dành cho khách hàng và chỉ cộng.
    const program = await this.loyalty.activeProgram();
    const ok = !!s.customerId && !!program && step.delta! > 0;
    if (ok)
      await this.loyalty.adjust(SYSTEM_USER, {
        customerId: s.customerId!,
        points: step.delta!,
        note: 'Tặng điểm theo kịch bản tiếp thị',
      });
    await this.log(e, 'points', ok ? 'done' : 'skipped');
    return 'next';
  }

  /** Mỗi lần gửi đều qua cổng kiểm đồng ý, khung giờ, số lần (QT-90, QT-91). */
  private async send(
    e: AutomationEnrollmentEntity,
    step: AutomationStep,
    s: SubjectInfo,
  ): Promise<'next' | 'retry'> {
    let { body, subject } = step;
    let variant: string | undefined;
    if (step.abTestId) {
      const t = await this.tests.findOne({ where: { id: step.abTestId, isDeleted: false } });
      if (t) {
        variant =
          t.status === 'concluded' && ['A', 'B'].includes(t.winner ?? '')
            ? t.winner!
            : pickVariant(t.id!, s.id);
        body = variant === 'A' ? t.bodyA : t.bodyB;
        subject = (variant === 'A' ? t.subjectA : t.subjectB) ?? subject;
        // Đã kết luận thì tin gửi thêm không tính vào phép so sánh.
        if (t.status === 'concluded') variant = undefined;
      }
    }
    if (!body?.trim()) {
      await this.log(e, 'send', 'skipped', 'empty');
      return 'next';
    }
    const vars = { ten: s.name };
    const r = await this.messaging.sendTo(
      SYSTEM_USER,
      s,
      step.channel!,
      'marketing',
      render(body, vars),
      {
        subject: subject ? render(subject, vars) : undefined,
        enrollmentId: e.id,
        abTestId: variant ? step.abTestId : undefined,
        variant,
      },
    );
    if (r.allowed) {
      e.lastMessageId = r.messageId;
      await this.log(e, 'send', 'done', step.channel);
      return 'next';
    }
    await this.log(e, 'send', 'blocked', r.reason);
    return SOFT_BLOCKS.includes(r.reason!) ? 'retry' : 'next';
  }

  private async ownerOf(s: SubjectInfo): Promise<string | null> {
    const [r] =
      s.type === 'lead'
        ? await this.scenarios.query(`SELECT "ownerEmployeeId" AS id FROM leads WHERE id = $1`, [
            s.id,
          ])
        : await this.scenarios.query(
            `SELECT "ownerEmployeeId" AS id FROM customers WHERE id = $1`,
            [s.customerId],
          );
    return r?.id ?? null;
  }
}
