import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { randomBytes } from 'crypto';
import { DefTransaction } from '~/common/core/decorator';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { BusinessException } from '~/common/systems/exceptions';
import { PaginationDto, UserDto } from '~/dto';
import { CustomerEntity, NpsSurveyEntity } from '~/entities';
import { NpsInviteRepo, NpsSurveyRepo } from '~/repositories';
import { CompanyProfileService } from '../app-setting/company-profile.service';
import { ActivityService } from '../engagement/services/activity.service';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { NotificationService } from '../notification/services/notification.service';
import { localHm, inWindow, SOFT_BLOCKS } from '../privacy/privacy.rules';
import { MessagingService } from '../privacy/services/messaging.service';
import { SubjectService } from '../privacy/services/subject.service';
import { fillMessage, npsOf } from './nps.rules';

const BATCH = 50;
const LOCK = 7_310_053;

export class SaveSurveyDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(255) name: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) question: string;
  @ApiProperty() @IsIn(['email', 'sms', 'zalo']) channel: string;
  @ApiProperty()
  @IsString()
  @MaxLength(2000)
  @Matches(/\{duong_dan\}/, { message: 'Nội dung tin phải có {duong_dan}' })
  message: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() customerGroupId?: string | null;
  @ApiProperty() @IsInt() @Min(0) @Max(60) boughtWithinMonths: number;
  @ApiProperty() @IsInt() @Min(0) @Max(730) cooldownDays: number;
  @ApiProperty() @IsInt() @Min(0) @Max(8) lowScore: number;
}
export class InviteFilterDto {
  @ApiPropertyOptional() status?: string;
  @ApiPropertyOptional() group?: string;
  @ApiPropertyOptional() customerId?: string;
}

/** K-11: khảo sát NPS theo nhóm khách, điểm thấp thì tự tạo việc chăm sóc. */
@Injectable()
export class NpsService {
  private readonly logger = new Logger(NpsService.name);
  private running = false;

  constructor(
    private readonly surveys: NpsSurveyRepo,
    private readonly invites: NpsInviteRepo,
    private readonly messaging: MessagingService,
    private readonly subjects: SubjectService,
    private readonly activities: ActivityService,
    private readonly notices: NotificationService,
    private readonly company: CompanyProfileService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }
  private async getOrFail(id: string) {
    const s = await this.surveys.findOne({ where: { id, isDeleted: false } });
    if (!s) throw new NotFoundException(this.i18n.commonTranslate('nps_not_found'));
    return s;
  }

  async list(body: PaginationDto<object>) {
    const [rows, total] = await this.surveys.findAndCount({
      where: { isDeleted: false },
      order: { createdDate: 'DESC' },
      skip: body.skip ?? 0,
      take: body.take ?? 20,
    });
    const stats = rows.length ? await this.statsOf(rows.map(r => r.id!)) : new Map();
    return { data: rows.map(r => ({ ...r, stats: stats.get(r.id) })), total };
  }

  private async statsOf(ids: string[]) {
    const rows: { surveyId: string; status: string; score: number | null; n: number }[] =
      await this.invites.query(
        `SELECT "surveyId", status, score, COUNT(*)::int AS n FROM nps_invites
          WHERE "surveyId" = ANY($1::uuid[]) AND "isDeleted" = false GROUP BY 1,2,3`,
        [ids],
      );
    return new Map(
      ids.map(id => {
        const mine = rows.filter(r => r.surveyId === id);
        const by = (st: string) => mine.filter(r => r.status === st).reduce((s, r) => s + r.n, 0);
        const scores = mine.flatMap(r =>
          r.score === null ? [] : Array<number>(r.n).fill(r.score),
        );
        const answered = by('answered');
        const sent = by('sent') + answered;
        return [
          id,
          {
            ...npsOf(scores),
            invited: mine.reduce((s, r) => s + r.n, 0),
            pending: by('pending'),
            blocked: by('blocked'),
            sent,
            answered,
            responseRate: sent ? Math.round((answered / sent) * 1000) / 10 : null,
          },
        ];
      }),
    );
  }

  async save(user: UserDto, dto: SaveSurveyDto, id?: string) {
    const data = { ...dto, customerGroupId: dto.customerGroupId || null };
    if (id) {
      const s = await this.getOrFail(id);
      if (s.status !== 'draft') this.err('nps_not_draft');
      await this.surveys.update(id, { ...data, updatedBy: user.id });
      return { message: this.i18n.commonTranslate('update_success') };
    }
    await this.surveys.insert({ ...data, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('create_success') };
  }

  async remove(user: UserDto, id: string) {
    const s = await this.getOrFail(id);
    if (s.status !== 'draft') this.err('nps_not_draft');
    await this.surveys.update(id, {
      isDeleted: true,
      deletedAt: new Date(),
      deletedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  /** Điều kiện chọn khách: đúng nhóm, có mua gần đây, chưa bị hỏi gần đây. */
  private audience(
    s: Pick<NpsSurveyEntity, 'customerGroupId' | 'boughtWithinMonths' | 'cooldownDays'>,
  ) {
    return {
      sql: `FROM customers c WHERE c."isDeleted" = false AND c."isActive" = true
         AND ($1::uuid IS NULL OR c."customerGroupId" = $1)
         AND ($2::int = 0 OR EXISTS (SELECT 1 FROM sales_orders o WHERE o."customerId" = c.id AND o."isDeleted" = false
                AND o."deliveryStatus" IN ('partial','full') AND o."orderDate" >= current_date - make_interval(months => $2))
              OR EXISTS (SELECT 1 FROM pos_sales p JOIN pos_profiles pp ON pp.id = p."posProfileId"
                WHERE p."customerId" = c.id AND p."customerId" <> pp."walkInCustomerId" AND p."isDeleted" = false
                AND p.status = 'completed' AND p."saleType" = 'sale' AND p."soldAt" >= now() - make_interval(months => $2)))
         AND NOT EXISTS (SELECT 1 FROM nps_invites i WHERE i."customerId" = c.id AND i.status IN ('pending','sent','answered')
                AND i."createdDate" > now() - make_interval(days => $3))`,
      args: [s.customerGroupId || null, s.boughtWithinMonths, s.cooldownDays],
    };
  }

  async preview(
    dto: Pick<SaveSurveyDto, 'customerGroupId' | 'boughtWithinMonths' | 'cooldownDays' | 'channel'>,
  ) {
    const a = this.audience(dto as any);
    const col = dto.channel === 'email' ? 'c.email' : 'c.phone';
    const [r] = await this.surveys.query(
      `SELECT COUNT(*)::int AS total, COUNT(*) FILTER (WHERE COALESCE(${col},'') <> '')::int AS reachable ${a.sql}`,
      a.args,
    );
    return { data: r };
  }

  @DefTransaction()
  async start(user: UserDto, id: string) {
    const s = await this.getOrFail(id);
    if (s.status !== 'draft') this.err('nps_not_draft');
    const a = this.audience(s);
    const rows: { id: string }[] = await this.surveys.query(`SELECT c.id ${a.sql}`, a.args);
    if (!rows.length) this.err('nps_no_audience');
    for (let i = 0; i < rows.length; i += 1000)
      await this.invites.insert(
        rows.slice(i, i + 1000).map(r => ({
          surveyId: id,
          customerId: r.id,
          token: randomBytes(18).toString('base64url'),
          createdBy: user.id,
        })) as any,
      );
    await this.surveys.update(id, {
      status: 'sending',
      startedAt: new Date(),
      updatedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('nps_started', { n: rows.length }) };
  }

  /** Ngừng gửi phần còn lại; khách đã nhận vẫn trả lời được. */
  async stop(user: UserDto, id: string) {
    const s = await this.getOrFail(id);
    if (s.status !== 'sending') this.err('nps_not_sending');
    await this.invites.delete({ surveyId: id, status: 'pending' });
    await this.surveys.update(id, { status: 'done', updatedBy: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  // ---------- Gửi ----------

  @Cron(CronExpression.EVERY_MINUTE)
  async tick() {
    // Không làm phiền khách ngoài 8 giờ tới 20 giờ.
    if (this.running || !inWindow(localHm(new Date()), '08:00', '20:00')) return;
    this.running = true;
    const lock = this.surveys.manager.connection.createQueryRunner();
    try {
      const [{ ok }] = await lock.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK]);
      if (!ok) return;
      try {
        await this.flush();
      } finally {
        await lock.query(`SELECT pg_advisory_unlock($1)`, [LOCK]);
      }
    } catch (e: any) {
      this.logger.warn(`Gửi khảo sát: ${e?.message}`);
    } finally {
      await lock.release();
      this.running = false;
    }
  }

  async flush() {
    const base = (process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '');
    const list = await this.surveys.find({ where: { status: 'sending', isDeleted: false } });
    for (const s of list) {
      const rows = await this.invites.find({
        where: { surveyId: s.id, status: 'pending' },
        order: { updatedDate: 'ASC' },
        take: BATCH,
      });
      if (!rows.length) {
        await this.surveys.update(s.id!, { status: 'done' });
        continue;
      }
      for (const i of rows) {
        const who = await this.subjects.find('customer', i.customerId);
        if (!who) {
          await this.invites.update(i.id!, { status: 'blocked', blockReason: 'no_address' });
          continue;
        }
        const url = `${base}/api/public/nps/${i.token}`;
        const r = await this.messaging.sendTo(
          SYSTEM_USER,
          who,
          s.channel,
          'service',
          fillMessage(s.message, who.name, url),
          { subject: s.name },
        );
        if (r.allowed)
          await this.invites.update(i.id!, {
            status: 'sent',
            sentAt: new Date(),
            blockReason: null,
          });
        else {
          // Nhà cung cấp lỗi thì thử lại trong 24 giờ, quá thì bỏ.
          const soft =
            SOFT_BLOCKS.includes(r.reason!) &&
            Date.now() - (s.startedAt?.getTime() ?? 0) < 86_400_000;
          await this.invites.update(i.id!, {
            status: soft ? 'pending' : 'blocked',
            blockReason: r.reason,
            updatedDate: new Date(),
          });
          if (r.reason === 'provider_error') break;
        }
      }
    }
  }

  // ---------- Kết quả ----------

  async detail(id: string) {
    const s = await this.getOrFail(id);
    const groups = await this.invites.query(
      `SELECT COALESCE(g.name, 'Chưa phân nhóm') AS name, COUNT(*)::int AS total,
              COUNT(*) FILTER (WHERE i.score >= 9)::int AS promoter, COUNT(*) FILTER (WHERE i.score <= 6)::int AS detractor
         FROM nps_invites i JOIN customers c ON c.id = i."customerId" LEFT JOIN customer_groups g ON g.id = c."customerGroupId"
        WHERE i."surveyId" = $1 AND i.score IS NOT NULL GROUP BY 1 ORDER BY 2 DESC`,
      [id],
    );
    return {
      data: {
        ...s,
        stats: (await this.statsOf([id])).get(id),
        groups: groups.map((g: any) => ({
          ...g,
          nps: Math.round(((g.promoter - g.detractor) / g.total) * 100),
        })),
      },
    };
  }

  async responses(id: string, body: PaginationDto<InviteFilterDto>) {
    const { skip = 0, take = 20, where = {} as InviteFilterDto } = body;
    const qb = this.invites
      .createQueryBuilder('i')
      .leftJoin('i.customer', 'c')
      .addSelect(['c.id', 'c.code', 'c.name'])
      .where('i."surveyId" = :id', { id });
    if (where.status) qb.andWhere('i.status = :st', { st: where.status });
    if (where.group === 'detractor') qb.andWhere('i.score <= 6');
    if (where.group === 'passive') qb.andWhere('i.score BETWEEN 7 AND 8');
    if (where.group === 'promoter') qb.andWhere('i.score >= 9');
    const [data, total] = await qb
      .orderBy('i.answeredAt', 'DESC', 'NULLS LAST')
      .addOrderBy('i.createdDate', 'DESC')
      .skip(skip)
      .take(take)
      .getManyAndCount();
    return { data: data.map(({ token: _t, ...i }) => i), total };
  }

  // ---------- Khách ----------

  private async open(token: string) {
    const i =
      token.length <= 64
        ? await this.invites.findOne({
            where: { token, isDeleted: false },
            relations: { survey: true },
          })
        : null;
    if (!i) throw new NotFoundException(this.i18n.commonTranslate('nps_link_gone'));
    return i;
  }

  async publicInfo(token: string) {
    const i = await this.open(token);
    return {
      question: i.survey!.question,
      answered: i.score !== null && i.score !== undefined,
      brand: await this.company.get(),
    };
  }

  @DefTransaction()
  async answer(token: string, score: number, comment?: string) {
    const i = await this.open(token);
    const [rows] = await this.invites.query(
      `UPDATE nps_invites SET score = $2, comment = $3, "answeredAt" = now(), status = 'answered'
        WHERE id = $1 AND score IS NULL RETURNING id`,
      [i.id, score, comment?.trim() || null],
    );
    if (!rows.length) this.err('nps_already_answered');
    if (score > i.survey!.lowScore) return { ok: true };
    const c = await this.invites.manager.findOne(CustomerEntity, { where: { id: i.customerId } });
    if (!c) return { ok: true };
    const title = `Khách chấm ${score}/10: ${c.name}`;
    const body = comment?.trim() || 'Khách không ghi lý do.';
    if (c.ownerEmployeeId)
      await this.activities.createSystemTask({
        ownerEmployeeId: c.ownerEmployeeId,
        customerId: c.id,
        activityType: 'call',
        subject: title.slice(0, 255),
        description: `Khảo sát "${i.survey!.name}". ${body}`,
        dueAt: new Date(Date.now() + 86_400_000),
        priority: 'high',
        source: 'nps',
        refType: 'nps',
        refId: i.id,
      } as any);
    await this.notices.toRoles(['CSKH'], {
      kind: 'task',
      title,
      body,
      refType: 'customer',
      refId: c.id,
    });
    return { ok: true };
  }
}
