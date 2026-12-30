import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import axios from 'axios';
import { In, IsNull } from 'typeorm';
import { runOnTransactionCommit } from 'typeorm-transactional';
import { PaginationDto, UserDto } from '~/dto';
import { NotificationEntity } from '~/entities';
import { NotificationRepo, UserDeviceRepo, WebPushSubscriptionRepo } from '~/repositories';
import { CoreClientService } from '../../core-link/core-client.service';
import { coreNotice } from '../../core-link/core-events';
import { I18nCustomService } from '../../i18n-custom-module/i18n.service';
import * as webpush from 'web-push';
import { NotificationFilterDto, RegisterDeviceDto, WebPushDto } from '../dto';

const SYSTEM = '00000000-0000-0000-0000-000000000000';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
/** Giới hạn của Expo Push Service cho một lần gọi. */
const BATCH = 100;
const MAX_ATTEMPTS = 5;

export interface Notice {
  kind: 'task' | 'ticket' | 'sla' | 'approval' | 'order' | 'lead' | 'call' | 'message' | 'system';
  title: string;
  body?: string;
  refType?: string;
  refId?: string;
}

/**
 * Thông báo: ghi vào hộp thư của người dùng rồi đẩy ra điện thoại qua Expo Push Service.
 * Ghi trong cùng giao dịch với nghiệp vụ, chỉ đẩy sau khi giao dịch xong; lần đẩy lỗi được thử lại mỗi phút.
 */
@Injectable()
export class NotificationService {
  private readonly logger = new Logger(NotificationService.name);
  private flushing = false;
  private coreBusy = false;

  constructor(
    private readonly repo: NotificationRepo,
    private readonly devices: UserDeviceRepo,
    private readonly webSubs: WebPushSubscriptionRepo,
    private readonly i18n: I18nCustomService,
    private readonly core: CoreClientService,
  ) {}

  // ---------- Thiết bị ----------

  /** Một máy chỉ thuộc người đăng nhập gần nhất trên máy đó. */
  async register(user: UserDto, dto: RegisterDeviceDto) {
    const d = await this.devices.findOne({ where: { pushToken: dto.pushToken, isDeleted: false } });
    const data = { ...dto, userId: user.id, lastSeenAt: new Date() };
    if (d) await this.devices.update(d.id, { ...data, updatedBy: user.id });
    else await this.devices.insert({ ...data, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async unregister(user: UserDto, pushToken: string) {
    await this.devices.update(
      { pushToken, userId: user.id, isDeleted: false },
      { isDeleted: true, deletedAt: new Date(), deletedBy: user.id },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Chưa đặt VAPID_* thì không bật thông báo trình duyệt. */
  webPushKey() {
    return (process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY) || null;
  }

  async subscribeWeb(user: UserDto, dto: WebPushDto) {
    const s = await this.webSubs.findOne({ where: { endpoint: dto.endpoint, isDeleted: false } });
    if (s) await this.webSubs.update(s.id!, { ...dto, userId: user.id, updatedBy: user.id });
    else await this.webSubs.insert({ ...dto, userId: user.id, createdBy: user.id } as any);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  async unsubscribeWeb(user: UserDto, endpoint: string) {
    await this.webSubs.delete({ endpoint, userId: user.id });
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Đẩy ra trình duyệt một lần, không thử lại: chuông trong trang vẫn còn thông báo. */
  private async pushWeb(rows: NotificationEntity[]) {
    const sent = new Set<string>();
    const publicKey = this.webPushKey();
    if (!publicKey) return sent;
    const subs = await this.webSubs.find({
      where: { userId: In([...new Set(rows.map(r => r.userId))]), isDeleted: false },
    });
    const vapidDetails = {
      subject: process.env.VAPID_SUBJECT || process.env.PUBLIC_BASE_URL || 'https://localhost',
      publicKey,
      privateKey: process.env.VAPID_PRIVATE_KEY!,
    };
    await Promise.all(
      rows.flatMap(r =>
        subs
          .filter(s => s.userId === r.userId)
          .map(async s => {
            try {
              await webpush.sendNotification(
                { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                JSON.stringify({
                  id: r.id,
                  title: r.title,
                  body: r.body ?? '',
                  refType: r.refType,
                  refId: r.refId,
                }),
                { vapidDetails, TTL: 86_400, timeout: 10_000 },
              );
              sent.add(r.id!);
            } catch (e: any) {
              // 404, 410: người dùng đã tắt hoặc gỡ trình duyệt.
              if ([404, 410].includes(e?.statusCode)) await this.webSubs.delete({ id: s.id });
              else this.logger.warn(`Đẩy ra trình duyệt lỗi: ${e?.statusCode ?? e?.message}`);
            }
          }),
      ),
    );
    return sent;
  }

  /**
   * Chuyển sang hộp thông báo chung của Core cho người đã nối tài khoản. Hỏng thì thử lại mỗi phút trong một giờ;
   * Core bỏ bản trùng theo khóa nên gửi lại không sao.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async flushCore() {
    if (this.coreBusy || !this.core.enabled || process.env.PUSH_DISABLED === 'true') return;
    this.coreBusy = true;
    try {
      const rows: any[] = await this.repo.query(
        `SELECT n.id, n.kind, n.title, n.body, n."refType", n."refId", u."coreUserId"
           FROM notifications n JOIN users u ON u.id = n."userId"
          WHERE n."coreSentAt" IS NULL AND n."isDeleted" = false AND u."coreUserId" IS NOT NULL
            AND n."createdDate" > now() - interval '1 hour'
          ORDER BY n."createdDate" LIMIT 200`,
      );
      for (const r of rows) {
        try {
          await this.core.call('POST', '/module/notify', coreNotice(r, r.coreUserId));
        } catch (e: any) {
          this.logger.warn(`Chuyển thông báo sang Core: ${e?.message}`);
          // Nội dung bị từ chối thì bỏ qua dòng này; Core không trả lời thì dừng, để lượt sau.
          if (![400, 409, 422].includes(e?.status)) return;
        }
        await this.repo.update(r.id, { coreSentAt: new Date() });
      }
    } catch (e: any) {
      this.logger.warn(`Chuyển thông báo sang Core: ${e?.message}`);
    } finally {
      this.coreBusy = false;
    }
  }

  // ---------- Gửi ----------

  async toUsers(userIds: string[], n: Notice) {
    const ids = [...new Set(userIds.filter(Boolean))];
    if (!ids.length) return 0;
    await this.repo.insert(
      ids.map(userId => ({
        ...n,
        title: n.title.slice(0, 255),
        body: n.body?.slice(0, 1000),
        userId,
        createdBy: SYSTEM,
      })) as any,
    );
    this.afterCommit(() => {
      void this.flush();
      void this.flushCore();
    });
    return ids.length;
  }

  /** Báo cho nhân viên; bỏ qua chính người đang thao tác. */
  async toEmployees(employeeIds: (string | null | undefined)[], n: Notice, exceptUserId?: string) {
    const ids = [...new Set(employeeIds.filter(Boolean))] as string[];
    if (!ids.length) return 0;
    const rows: { id: string }[] = await this.repo.query(
      `SELECT id FROM users WHERE "employeeId" = ANY($1::uuid[]) AND "isDeleted" = false AND "isActive" = true`,
      [ids],
    );
    return this.toUsers(
      rows.map(r => r.id).filter(id => id !== exceptUserId),
      n,
    );
  }

  /** Báo cho mọi người có một trong các vai trò. */
  async toRoles(roleCodes: string[], n: Notice, exceptUserId?: string) {
    if (!roleCodes.length) return 0;
    const rows: { id: string }[] = await this.repo.query(
      `SELECT DISTINCT u.id FROM users u
         JOIN user_roles ur ON ur."userId" = u.id AND ur."isActive" = true AND ur."isDeleted" = false
         JOIN roles r ON r.id = ur."roleId" AND r."isDeleted" = false
        WHERE r.code = ANY($1::text[]) AND u."isDeleted" = false AND u."isActive" = true`,
      [roleCodes],
    );
    return this.toUsers(
      rows.map(r => r.id).filter(id => id !== exceptUserId),
      n,
    );
  }

  /** Trưởng nhóm của một nhân viên; không có nhóm thì báo giám đốc kinh doanh. */
  async toManagersOf(employeeId: string | null | undefined, n: Notice) {
    const rows: { id: string }[] = employeeId
      ? await this.repo.query(
          `SELECT DISTINCT t."leaderEmployeeId" AS id FROM sales_teams t JOIN sales_team_members m ON m."teamId" = t.id
            WHERE m."employeeId" = $1 AND m."isDeleted" = false AND t."isDeleted" = false AND t."leaderEmployeeId" IS NOT NULL AND t."leaderEmployeeId" <> $1`,
          [employeeId],
        )
      : [];
    if (rows.length)
      return this.toEmployees(
        rows.map(r => r.id),
        n,
      );
    return this.toRoles(['GD_KINH_DOANH'], n);
  }

  private afterCommit(cb: () => void) {
    try {
      runOnTransactionCommit(cb);
    } catch {
      setImmediate(cb);
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async flush() {
    if (this.flushing || process.env.PUSH_DISABLED === 'true') return;
    this.flushing = true;
    try {
      const rows = await this.repo.find({
        where: { pushStatus: 'pending', isDeleted: false },
        order: { createdDate: 'ASC' },
        take: 200,
      });
      if (!rows.length) return;
      const devices = await this.devices.find({
        where: { userId: In([...new Set(rows.map(r => r.userId))]), isDeleted: false },
      });
      // Lần thử lại chỉ dành cho điện thoại, trình duyệt đã nhận ở lần đầu.
      const web = await this.pushWeb(rows.filter(r => !r.pushAttempts));
      const messages: { noticeId: string; token: string; payload: object }[] = [];
      for (const r of rows) {
        const mine = devices.filter(d => d.userId === r.userId);
        if (!mine.length)
          await this.repo.update(r.id!, {
            pushStatus: web.has(r.id!) ? 'sent' : 'no_device',
          });
        for (const d of mine)
          messages.push({
            noticeId: r.id!,
            token: d.pushToken,
            payload: {
              to: d.pushToken,
              title: r.title,
              body: r.body ?? '',
              sound: 'default',
              priority: 'high',
              channelId: 'default',
              data: { kind: r.kind, refType: r.refType, refId: r.refId, notificationId: r.id },
            },
          });
      }
      for (let i = 0; i < messages.length; i += BATCH)
        await this.push(messages.slice(i, i + BATCH));
    } catch (e) {
      this.logger.warn(`Đẩy thông báo lỗi: ${(e as Error).message}`);
    } finally {
      this.flushing = false;
    }
  }

  private async push(batch: { noticeId: string; token: string; payload: object }[]) {
    const ids = [...new Set(batch.map(b => b.noticeId))];
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (process.env.EXPO_ACCESS_TOKEN)
        headers.Authorization = `Bearer ${process.env.EXPO_ACCESS_TOKEN}`;
      const res = await axios.post(
        process.env.EXPO_PUSH_URL || EXPO_PUSH_URL,
        batch.map(b => b.payload),
        { headers, timeout: 10_000 },
      );
      const tickets: any[] = res.data?.data ?? [];
      const ok = new Set<string>();
      for (const [i, t] of tickets.entries()) {
        if (t?.status === 'ok') ok.add(batch[i].noticeId);
        else if (t?.details?.error === 'DeviceNotRegistered')
          await this.devices.update(
            { pushToken: batch[i].token, isDeleted: false },
            { isDeleted: true, deletedAt: new Date(), deletedBy: SYSTEM },
          );
      }
      await this.repo.update({ id: In(ids) }, { pushStatus: 'failed' });
      if (ok.size) await this.repo.update({ id: In([...ok]) }, { pushStatus: 'sent' });
    } catch (e) {
      this.logger.warn(`Expo Push chưa nhận: ${(e as Error).message}`);
      await this.repo.increment({ id: In(ids) }, 'pushAttempts', 1);
      await this.repo
        .createQueryBuilder()
        .update()
        .set({ pushStatus: 'failed' })
        .where('id IN (:...ids) AND "pushAttempts" >= :m', { ids, m: MAX_ATTEMPTS })
        .execute();
    }
  }

  // ---------- Hộp thông báo ----------

  async pagination(user: UserDto, body: PaginationDto<NotificationFilterDto>) {
    const { skip = 0, take = 20, where = {} as NotificationFilterDto } = body;
    const [data, total] = await this.repo.findAndCount({
      where: {
        userId: user.id,
        isDeleted: false,
        ...(where.unreadOnly ? { readAt: IsNull() } : {}),
      },
      order: { createdDate: 'DESC' },
      skip,
      take,
    });
    return { data, total };
  }

  async unreadCount(user: UserDto) {
    return {
      data: await this.repo.count({
        where: { userId: user.id, readAt: IsNull(), isDeleted: false },
      }),
    };
  }

  async markRead(user: UserDto, id?: string) {
    await this.repo.update(
      { userId: user.id, readAt: IsNull(), isDeleted: false, ...(id ? { id } : {}) },
      { readAt: new Date() },
    );
    return { message: this.i18n.commonTranslate('update_success') };
  }
}
