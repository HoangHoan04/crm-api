import { Injectable, NotFoundException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { DefTransaction } from '~/common/core/decorator';
import { openJson, sealJson, secretReady } from '~/common/helpers/secret-box.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { InboxChannelEntity } from '~/entities';
import { InboxChannelRepo } from '~/repositories';
import { readState, signState } from '../channel/connect-state';
import { I18nCustomService } from '../i18n-custom-module/i18n.service';
import { ConnectFacebookDto, CreateWebChatDto, UpdateChannelDto } from './dto';
import { facebook, ProviderError } from './providers/facebook';
import { zalo, ZaloToken } from './providers/zalo';

const stateSecret = () => process.env.INTEGRATION_SECRET || process.env.KEY_SECRET || '';
const publicUrl = (path: string) =>
  `${(process.env.PUBLIC_BASE_URL || '').replace(/\/+$/, '')}/api/public/inbox/${path}`;

/** Nối trang Facebook, Zalo OA, ô chat website; giữ và làm mới mã truy cập. */
@Injectable()
export class InboxChannelService {
  constructor(
    private readonly repo: InboxChannelRepo,
    private readonly i18n: I18nCustomService,
  ) {}

  private err(key: string): never {
    throw new BusinessException(this.i18n.commonTranslate(key));
  }

  async getOrFail(id: string) {
    const c = await this.repo.findOne({ where: { id, isDeleted: false } });
    if (!c) throw new NotFoundException(this.i18n.commonTranslate('inbox_channel_not_found'));
    return c;
  }

  async list() {
    const data = await this.repo.find({
      where: { isDeleted: false },
      order: { createdDate: 'ASC' },
    });
    const pending: { id: string; n: number; error: string }[] = await this.repo.query(
      `SELECT payload->>'accountId' AS id, COUNT(*)::int AS n, MAX(error) AS error FROM channel_events
        WHERE "processedAt" IS NULL AND attempts > 0 GROUP BY 1`,
    );
    return {
      data: data.map(({ credentials: _c, ...c }) => {
        const p = pending.find(x => x.id === c.externalId);
        return { ...c, pending: p?.n ?? 0, pendingError: p?.error ?? null };
      }),
      setup: {
        facebook: !!(process.env.FB_APP_SECRET && process.env.FB_VERIFY_TOKEN && secretReady()),
        zalo: !!(
          process.env.ZALO_APP_ID &&
          process.env.ZALO_APP_SECRET &&
          process.env.ZALO_OA_SECRET &&
          secretReady()
        ),
        facebookWebhook: publicUrl('facebook'),
        zaloWebhook: publicUrl('zalo'),
        zaloCallback: publicUrl('zalo/callback'),
        widget: publicUrl('widget.js'),
      },
    };
  }

  /** Danh sách ngắn cho người trực hộp thư lọc theo kênh. */
  async options() {
    return this.repo.find({
      where: { isDeleted: false },
      select: { id: true, name: true, channelType: true, status: true },
      order: { name: 'ASC' },
    });
  }

  private async upsert(
    userId: string,
    channelType: string,
    account: { id: string; name: string },
    credentials: unknown,
    extra: Partial<InboxChannelEntity> = {},
  ) {
    const old = await this.repo.findOne({
      where: { channelType, externalId: account.id, isDeleted: false },
    });
    const data = {
      ...extra,
      name: account.name.slice(0, 255),
      credentials: sealJson(credentials),
      status: 'connected',
      lastError: null,
      isActive: true,
    };
    if (old) {
      await this.repo.update(old.id!, { ...data, updatedBy: userId });
      await this.retryPending(account.id);
      return old.id!;
    }
    const id = uuidv4();
    await this.repo.insert({
      ...data,
      id,
      channelType,
      externalId: account.id,
      createdBy: userId,
    } as any);
    return id;
  }

  /** Sự kiện lỗi do mã truy cập hỏng hoặc thiếu cấu hình: sửa xong thì chạy lại ngay. */
  private retryPending(accountId: string) {
    return this.repo.query(
      `UPDATE channel_events SET "nextAttemptAt" = now() WHERE "processedAt" IS NULL AND payload->>'accountId' = $1`,
      [accountId],
    );
  }

  async connectFacebook(user: UserDto, dto: ConnectFacebookDto) {
    if (!secretReady() || !process.env.FB_APP_SECRET) this.err('inbox_facebook_setup');
    const token = dto.pageAccessToken.trim();
    try {
      const page = await facebook.page(token);
      await facebook.subscribe(page.id, token, ['messages', 'message_echoes', 'leadgen']);
      const id = await this.upsert(
        user.id!,
        'facebook',
        page,
        { accessToken: token },
        {
          ...(dto.config && { config: dto.config }),
          ...(dto.employeeIds && { employeeIds: dto.employeeIds }),
        },
      );
      return {
        message: this.i18n.commonTranslate('update_success'),
        data: { id, name: page.name },
      };
    } catch (e) {
      if (e instanceof ProviderError) throw new BusinessException(e.message);
      throw e;
    }
  }

  zaloConnectUrl(user: UserDto) {
    if (!secretReady() || !process.env.ZALO_APP_ID || !process.env.ZALO_APP_SECRET)
      this.err('inbox_zalo_setup');
    return {
      data: {
        url: zalo.authorizeUrl(publicUrl('zalo/callback'), signState(user.id!, stateSecret())),
      },
    };
  }

  /** Zalo gọi về sau khi quản trị viên OA cấp quyền. */
  async zaloCallback(q: Record<string, string>) {
    const userId = readState(q.state, stateSecret());
    if (!userId || !q.code) this.err('inbox_connect_expired');
    const token = await zalo.exchange(q.code);
    const oa = await zalo.oa(token.accessToken);
    await this.upsert(userId, 'zalo', oa, token);
    return oa.name;
  }

  async createWeb(user: UserDto, dto: CreateWebChatDto) {
    const id = uuidv4();
    const externalId = randomBytes(12).toString('base64url');
    await this.repo.insert({
      id,
      channelType: 'web',
      name: dto.name,
      externalId,
      status: 'connected',
      config: dto.config ?? {},
      employeeIds: dto.employeeIds ?? [],
      createdBy: user.id,
    } as any);
    return { message: this.i18n.commonTranslate('create_success'), data: { id, externalId } };
  }

  async update(user: UserDto, id: string, dto: UpdateChannelDto) {
    const c = await this.getOrFail(id);
    await this.repo.update(id, {
      ...(dto.name && { name: dto.name }),
      ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      ...(dto.employeeIds && { employeeIds: dto.employeeIds }),
      ...(dto.config && { config: { ...c.config, ...dto.config } }),
      updatedBy: user.id,
    });
    await this.retryPending(c.externalId);
    return { message: this.i18n.commonTranslate('update_success') };
  }

  /** Ngắt kênh: xóa mã truy cập, giữ lại hội thoại cũ để tra cứu. */
  async remove(user: UserDto, id: string) {
    await this.getOrFail(id);
    await this.repo.update(id, {
      isDeleted: true,
      isActive: false,
      credentials: null,
      deletedAt: new Date(),
      deletedBy: user.id,
    });
    return { message: this.i18n.commonTranslate('delete_success') };
  }

  findActive(channelType: string, externalId: string) {
    return this.repo.findOne({
      where: { channelType, externalId, isActive: true, isDeleted: false },
    });
  }

  /** Khóa dòng để hai tiến trình không cùng dùng một mã làm mới của Zalo. */
  @DefTransaction()
  private async refreshZalo(id: string, stale: string): Promise<string> {
    const [r] = await this.repo.query(
      `SELECT credentials FROM inbox_channels WHERE id = $1 FOR UPDATE`,
      [id],
    );
    const cur = openJson<ZaloToken>(r.credentials);
    if (cur.accessToken !== stale) return cur.accessToken;
    const next = await zalo.refresh(cur.refreshToken);
    await this.repo.update(id, { credentials: sealJson(next), lastError: null });
    return next.accessToken;
  }

  /** Gọi nền tảng bằng mã truy cập của kênh; mã Zalo hết hạn thì làm mới rồi gọi lại một lần. */
  async withToken<T>(c: InboxChannelEntity, fn: (token: string) => Promise<T>): Promise<T> {
    if (!c.credentials) throw new ProviderError('Kênh chưa được nối', true);
    const cred = openJson<ZaloToken>(c.credentials);
    try {
      if (c.channelType !== 'zalo') return await fn(cred.accessToken);
      let token = cred.accessToken;
      if (cred.expiresAt < Date.now() + 60_000) token = await this.refreshZalo(c.id!, token);
      try {
        return await fn(token);
      } catch (e) {
        if (!(e instanceof ProviderError) || !e.auth) throw e;
        return await fn(await this.refreshZalo(c.id!, token));
      }
    } catch (e) {
      if (e instanceof ProviderError && e.auth)
        await this.repo.update(c.id!, { status: 'expired', lastError: e.message.slice(0, 500) });
      throw e;
    }
  }
}
