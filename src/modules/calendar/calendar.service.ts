import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { ApiProperty } from '@nestjs/swagger';
import { ArrayNotEmpty, IsArray, IsIn, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { openJson, sealJson, secretReady } from '~/common/helpers/secret-box.helper';
import { SYSTEM_USER } from '~/common/helpers/system-user';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { ActivityEntity, CalendarAccountEntity } from '~/entities';
import { CalendarAccountRepo, CalendarEventRepo } from '~/repositories';
import { readState, signState } from '../channel/connect-state';
import { adminWebUrl } from '../core-link/core.rules';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { ProviderError } from '../inbox/providers/facebook';
import { NotificationService } from '../notification/services/notification.service';
import { ActivityRow, hashOf, pulledTime, toEvent } from './calendar.rules';
import { CalendarToken, PROVIDERS } from './providers';

const LOCK = 7_310_055;
/** Số sự kiện ghi tối đa cho mỗi người trong một lượt, để không vượt hạn mức gọi. */
const MAX_WRITES = 60;

export class ProviderDto {
  @ApiProperty({ enum: ['google', 'outlook'] }) @IsIn(['google', 'outlook']) provider: string;
}
export class ExchangeDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(4000) code: string;
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(500) state: string;
}
export class CalendarOptionsDto {
  @ApiProperty()
  @IsArray()
  @ArrayNotEmpty()
  @IsIn(['call', 'meeting', 'task', 'email', 'visit'], { each: true })
  activityTypes: string[];
}

/** K-08: đưa lịch hẹn trong CRM sang Google hoặc Outlook, và nhận lại giờ khi nhân viên dời hẹn ở đó. */
@Injectable()
export class CalendarService {
  private readonly logger = new Logger(CalendarService.name);
  private running = false;

  constructor(
    private readonly accounts: CalendarAccountRepo,
    private readonly events: CalendarEventRepo,
    private readonly notices: NotificationService,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }
  private me(user: UserDto): string {
    if (!user.employeeId) this.err('employee_required');
    return user.employeeId!;
  }
  /** Quay về trang quản trị để biết chắc người đồng ý là người đang đăng nhập. */
  private redirect = () => `${adminWebUrl()}/engagement/calendar`;
  private secret = () => process.env.INTEGRATION_SECRET || process.env.KEY_SECRET || '';

  private missing(provider: string) {
    return [...PROVIDERS[provider].missing(), ...(secretReady() ? [] : ['INTEGRATION_SECRET'])];
  }
  private mine(employeeId: string) {
    return this.accounts.findOne({ where: { employeeId, isDeleted: false } });
  }

  async status(user: UserDto) {
    const a = await this.mine(this.me(user));
    return {
      data: {
        redirectUri: this.redirect(),
        missing: { google: this.missing('google'), outlook: this.missing('outlook') },
        account: a && {
          provider: a.provider,
          email: a.email,
          status: a.status,
          activityTypes: a.activityTypes,
          lastError: a.lastError,
          lastSyncAt: a.lastSyncAt,
        },
      },
    };
  }

  connect(user: UserDto, provider: string) {
    const id = this.me(user);
    const missing = this.missing(provider);
    if (missing.length)
      throw new BusinessException(`Máy chủ chưa đặt biến môi trường: ${missing.join(', ')}`);
    const state = signState(`calendar:${provider}:${id}`, this.secret());
    return { data: { url: PROVIDERS[provider].authorizeUrl(state, this.redirect()) } };
  }

  async exchange(user: UserDto, dto: ExchangeDto) {
    const id = this.me(user);
    const [kind, provider, who] = (readState(dto.state, this.secret()) ?? '').split(':');
    if (kind !== 'calendar' || who !== id || !PROVIDERS[provider]) this.err('calendar_bad_state');
    const old = await this.mine(id);
    if (old?.status === 'leaving') this.err('calendar_leaving');
    let cred: CalendarToken;
    let email: string;
    try {
      cred = await PROVIDERS[provider].exchange(dto.code, this.redirect());
      email = await PROVIDERS[provider].email(cred.accessToken);
    } catch (e) {
      if (e instanceof ProviderError) throw new BusinessException(e.message);
      throw e;
    }
    const same = old && old.provider === provider && old.email === email;
    // Đổi sang lịch khác thì phải ngắt lịch cũ trước, để sự kiện cũ được dọn.
    if (old && !same) this.err('calendar_other_connected');
    const row = { credentials: sealJson(cred), status: 'connected', lastError: null };
    if (old) await this.accounts.update(old.id!, { ...row, updatedBy: user.id });
    else
      await this.accounts.insert({
        employeeId: id,
        provider,
        email,
        lastPullAt: new Date(),
        ...row,
        createdBy: user.id,
      } as any);
    void this.tick();
    return { message: this.i18n.commonTranslate('calendar_connected') };
  }

  async options(user: UserDto, dto: CalendarOptionsDto) {
    const a = await this.mine(this.me(user));
    if (!a) this.err('calendar_not_connected');
    await this.accounts.update(a!.id!, {
      activityTypes: [...new Set(dto.activityTypes)],
      updatedBy: user.id,
    });
    void this.tick();
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Ngắt lịch: dọn các sự kiện sắp tới do CRM tạo rồi xóa mã truy cập. */
  async disconnect(user: UserDto) {
    const a = await this.mine(this.me(user));
    if (!a) this.err('calendar_not_connected');
    await this.accounts.update(a!.id!, { status: 'leaving', updatedBy: user.id });
    void this.tick();
    return { message: this.i18n.commonTranslate('calendar_disconnected') };
  }

  // ---------- Đồng bộ ----------

  @Cron('15 */2 * * * *')
  async tick() {
    if (this.running) return;
    this.running = true;
    const lock = this.accounts.manager.connection.createQueryRunner();
    try {
      const [{ ok }] = await lock.query(`SELECT pg_try_advisory_lock($1) AS ok`, [LOCK]);
      if (!ok) return;
      try {
        await this.accounts.query(
          `UPDATE calendar_accounts a SET status = 'leaving' FROM employees e
            WHERE e.id = a."employeeId" AND a."isDeleted" = false AND (e."isDeleted" = true OR e."isActive" = false)`,
        );
        const list = await this.accounts.find({ where: { isDeleted: false } });
        for (const a of list) if (a.status !== 'expired') await this.syncOne(a);
      } finally {
        await lock.query(`SELECT pg_advisory_unlock($1)`, [LOCK]);
      }
    } catch (e: any) {
      this.logger.warn(`Đồng bộ lịch: ${e?.message}`);
    } finally {
      await lock.release();
      this.running = false;
    }
  }

  private async token(a: CalendarAccountEntity) {
    const cred = openJson<CalendarToken>(a.credentials!);
    if (cred.expiresAt > Date.now() + 120_000) return cred.accessToken;
    const next = await PROVIDERS[a.provider].refresh(cred.refreshToken);
    await this.accounts.update(a.id!, { credentials: sealJson(next) });
    return next.accessToken;
  }

  private async syncOne(a: CalendarAccountEntity) {
    try {
      const token = await this.token(a);
      if (a.status === 'leaving') return await this.leave(a, token);
      await this.pull(a, token);
      const failed = await this.push(a, token);
      await this.accounts.update(a.id!, { lastSyncAt: new Date(), lastError: failed });
    } catch (e: any) {
      const auth = e instanceof ProviderError && e.auth;
      if (a.status === 'leaving') {
        // Mất quyền thì không dọn được nữa; lỗi tạm thời thì để lượt sau.
        if (auth || !(e instanceof ProviderError)) await this.drop(a);
        return;
      }
      if (!(e instanceof ProviderError)) this.logger.error(`Đồng bộ lịch ${a.id}: ${e?.message}`);
      await this.accounts.update(a.id!, {
        lastError: (e instanceof ProviderError ? e.message : 'Lỗi máy chủ CRM').slice(0, 500),
        ...(auth && { status: 'expired' }),
      });
      if (auth)
        await this.notices.toEmployees([a.employeeId], {
          kind: 'system',
          title: 'Lịch đã mất kết nối',
          body: 'Vào Chăm sóc & đi tuyến, Lịch Google và Outlook để nối lại.',
          refType: 'calendar',
        });
    }
  }

  private async drop(a: CalendarAccountEntity) {
    await this.events.delete({ accountId: a.id });
    await this.accounts.update(a.id!, {
      isDeleted: true,
      credentials: null,
      deletedAt: new Date(),
      deletedBy: SYSTEM_USER.id,
    });
  }

  private async leave(a: CalendarAccountEntity, token: string) {
    const rows = await this.events
      .createQueryBuilder('e')
      .where('e."accountId" = :a AND e."externalId" IS NOT NULL AND e.removed = false', { a: a.id })
      .andWhere('e."startAt" > now()')
      .limit(MAX_WRITES)
      .getMany();
    for (const r of rows) {
      await PROVIDERS[a.provider].remove(token, r.externalId!);
      await this.events.delete(r.id!);
    }
    if (rows.length < MAX_WRITES) await this.drop(a);
  }

  /** Nhận giờ mà nhân viên đã dời trên lịch của họ. */
  private async pull(a: CalendarAccountEntity, token: string) {
    const started = new Date();
    // Lùi 5 phút phòng đồng hồ hai bên lệch nhau.
    const since = new Date((a.lastPullAt ?? started).getTime() - 300_000);
    const changed = await PROVIDERS[a.provider].changes(token, since);
    for (const c of changed) {
      const link = await this.events.findOne({
        where: { accountId: a.id, externalId: c.externalId },
      });
      if (!link || link.removed) continue;
      if (c.deleted) {
        await this.events.update(link.id!, { removed: true });
        continue;
      }
      if (!c.start || !c.end) continue;
      const act = await this.events.manager.findOne(ActivityEntity, {
        where: { id: link.activityId },
      });
      if (!act || act.status !== 'planned' || act.isDeleted) continue;
      const t = pulledTime(link, { start: c.start, end: c.end }, act as any);
      if (!t) continue;
      await this.events.manager.update(ActivityEntity, act.id, {
        ...t,
        updatedBy: SYSTEM_USER.id,
      } as any);
      const [row] = await this.rows(a, act.id);
      await this.events.update(link.id!, {
        startAt: c.start,
        endAt: c.end,
        ...(row && { hash: hashOf(toEvent(row, this.link())) }),
      });
    }
    await this.accounts.update(a.id!, { lastPullAt: started });
  }

  private link = () => `${adminWebUrl()}/engagement/activities`;

  private rows(a: CalendarAccountEntity, only?: string): Promise<ActivityRow[]> {
    return this.events.query(
      `SELECT x.id, x."activityType", x.subject, x.description, x.location, x."dueAt", x."durationMinutes",
              COALESCE(c.name, l."fullName") AS "customerName"
         FROM activities x LEFT JOIN customers c ON c.id = x."customerId" LEFT JOIN leads l ON l.id = x."leadId"
        WHERE x."ownerEmployeeId" = $1 AND x."isDeleted" = false AND x.status = 'planned'
          AND x."activityType" = ANY($2) AND x."dueAt" > now() - interval '1 day' AND x."dueAt" < now() + interval '180 days'
          AND ($3::uuid IS NULL OR x.id = $3)
        ORDER BY x."dueAt"`,
      [a.employeeId, a.activityTypes, only ?? null],
    );
  }

  /** Đưa việc mới và việc đã đổi sang lịch. Trả lời nhắn lỗi của sự kiện hỏng, nếu có. */
  private async push(a: CalendarAccountEntity, token: string): Promise<string | null> {
    const p = PROVIDERS[a.provider];
    let left = MAX_WRITES;
    let failed: string | null = null;
    // Một sự kiện sai không được chặn các sự kiện khác; mất quyền hoặc quá tải thì dừng cả lượt.
    const attempt = async (fn: () => Promise<void>) => {
      left--;
      try {
        await fn();
      } catch (e) {
        if (!(e instanceof ProviderError) || e.auth || e.retry) throw e;
        failed = e.message.slice(0, 500);
      }
    };

    const gone: { id: string; externalId: string | null; removed: boolean }[] =
      await this.events.query(
        `SELECT v.id, v."externalId", v.removed FROM calendar_events v LEFT JOIN activities x ON x.id = v."activityId"
          WHERE v."accountId" = $1 AND (x.id IS NULL OR x."isDeleted" = true OR x.status = 'cancelled' OR x."dueAt" IS NULL
             OR x."ownerEmployeeId" <> $2 OR (x.status = 'planned' AND NOT (x."activityType" = ANY($3))))`,
        [a.id, a.employeeId, a.activityTypes],
      );
    for (const g of gone) {
      if (left <= 0) return failed;
      await attempt(async () => {
        if (g.externalId && !g.removed) await p.remove(token, g.externalId);
        await this.events.delete(g.id);
      });
    }

    const links = new Map(
      (await this.events.find({ where: { accountId: a.id } })).map(l => [l.activityId, l]),
    );
    for (const x of await this.rows(a)) {
      if (left <= 0) return failed;
      const e = toEvent(x, this.link());
      const hash = hashOf(e);
      const done = { hash, startAt: e.start, endAt: e.end };
      let link = links.get(x.id);
      if (link?.removed || (link?.externalId && link.hash === hash)) continue;
      await attempt(async () => {
        // Ghi dòng nối trước, để gọi lại sau khi rớt mạng vẫn dùng đúng một khóa.
        link ??= await this.events.save(
          this.events.create({
            accountId: a.id,
            activityId: x.id,
            createdBy: SYSTEM_USER.id,
          } as any) as any,
        );
        if (!link!.externalId) {
          const externalId = await p.create(token, link!.id!, e);
          await this.events.update(link!.id!, { externalId, ...done });
        } else if (await p.update(token, link!.externalId, e))
          await this.events.update(link!.id!, done);
        else await this.events.update(link!.id!, { removed: true });
      });
    }
    return failed;
  }
}
