import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { SYSTEM_USER_ID } from '~/common/constants';
import { openJson, sealJson, secretReady } from '~/common/helpers/secret-box.helper';
import { BusinessException } from '~/common/systems/exceptions';
import { UserDto } from '~/dto';
import { MarketplaceConnectionEntity, MarketplaceShopEntity } from '~/entities';
import {
  MarketplaceConnectionRepo,
  MarketplaceItemMapRepo,
  MarketplaceSettlementRepo,
  MarketplaceShopRepo,
} from '~/repositories';
import { stockToPush } from '../channel.rules';
import { ConnectorError, CONNECTORS, ShopCredentials } from '../connectors';
import { readState, signState } from '../connect-state';
import { wmsEnabled } from '../../wms/wms.rules';
import { StockPushDto, UpdateConnectionDto } from '../dto';
import { NotificationService } from '../../notification/services/notification.service';
import { MarketplaceService } from './marketplace.service';

const MIN = 60_000;
const DAY = 86_400_000;
const FIRST_PULL_DAYS = 7;
/** Kỳ trả tiền dài nhất 14 ngày và có thể trả chậm, nên mỗi lượt đọc lùi 30 ngày trước lượt trước. */
const SETTLE_BACK_DAYS = 30;
const SETTLE_MAX_DAYS = 90;
/** Đọc lùi lại một đoạn để không sót đơn đổi đúng lúc lượt trước đang chạy. */
const OVERLAP = 10 * MIN;
const SYSTEM = { id: SYSTEM_USER_ID, name: 'Hệ thống', code: 'SYSTEM' } as unknown as UserDto;

/** Nối gian hàng với API của sàn: cấp quyền, làm mới mã truy cập, kéo đơn, đẩy tồn (NV-13). */
@Injectable()
export class MarketplaceSyncService {
  private readonly logger = new Logger(MarketplaceSyncService.name);
  /** Mã làm mới của Shopee, TikTok chỉ dùng được một lần, nên mỗi gian hàng chỉ làm mới một lượt tại một thời điểm. */
  private readonly refreshing = new Map<string, Promise<ShopCredentials>>();
  private readonly pulling = new Set<string>();

  constructor(
    private readonly shops: MarketplaceShopRepo,
    private readonly maps: MarketplaceItemMapRepo,
    private readonly connections: MarketplaceConnectionRepo,
    private readonly marketplace: MarketplaceService,
    private readonly settlements: MarketplaceSettlementRepo,
    private readonly notices: NotificationService,
  ) {}

  private async shop(id: string) {
    const s = await this.shops.findOne({ where: { id, isDeleted: false } });
    if (!s) throw new NotFoundException('Không tìm thấy gian hàng');
    return s;
  }
  private find(shopId: string) {
    return this.connections.findOne({ where: { shopId, isDeleted: false } });
  }
  private async connected(shopId: string) {
    const c = await this.find(shopId);
    if (!c) throw new BusinessException('Gian hàng chưa kết nối với sàn');
    return c;
  }
  private callbackBase = () =>
    `${(process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '')}/api/public/marketplace/callback`;
  private stateSecret = () => process.env.JWT_SECRET || '';

  // ---------- Cấp quyền ----------

  async connection(shopId: string) {
    const s = await this.shop(shopId);
    const c = await this.find(shopId);
    const k = CONNECTORS[s.platform];
    const missing = k.missingConfig();
    if (!secretReady()) missing.push('INTEGRATION_SECRET');
    return {
      data: {
        mode: k.mode,
        missing,
        callbackUrl: this.callbackBase(),
        connected: !!c,
        status: c?.status ?? null,
        externalShopId: c?.externalShopId ?? null,
        autoPull: c?.autoPull ?? null,
        autoPushStock: c?.autoPushStock ?? null,
        canSettle: !!k.fetchSettlements,
        autoSettle: c?.autoSettle ?? null,
        lastSettleAt: c?.lastSettleAt ?? null,
        settleError: c?.settleError ?? null,
        lastStockPushAt: c?.lastStockPushAt ?? null,
        wmsEnabled: wmsEnabled(),
        pulledUntil: c?.pulledUntil ?? null,
        lastPullAt: c?.lastPullAt ?? null,
        lastError: c?.lastError ?? null,
      },
    };
  }

  private assertReady(s: MarketplaceShopEntity) {
    const missing = CONNECTORS[s.platform].missingConfig();
    if (!secretReady()) missing.push('INTEGRATION_SECRET');
    if (missing.length)
      throw new BusinessException(`Máy chủ chưa đặt biến môi trường: ${missing.join(', ')}`);
  }

  async connectUrl(shopId: string) {
    const s = await this.shop(shopId);
    this.assertReady(s);
    const k = CONNECTORS[s.platform];
    if (!k.authorizeUrl)
      throw new BusinessException('Sàn này nhập mã ứng dụng, không bấm cấp quyền');
    return {
      data: { url: k.authorizeUrl(signState(shopId, this.stateSecret()), this.callbackBase()) },
    };
  }

  /** Sàn gọi về sau khi người bán đồng ý. */
  async callback(state: string, query: Record<string, string>) {
    const shopId = readState(state, this.stateSecret());
    if (!shopId) throw new BusinessException('Yêu cầu cấp quyền không hợp lệ hoặc đã quá 15 phút');
    const s = await this.shop(shopId);
    await this.save(SYSTEM_USER_ID, s, { ...query, shopCode: s.shopCode });
    return s.name;
  }

  async connectWithCredentials(
    user: UserDto,
    shopId: string,
    dto: { clientId: string; clientSecret: string },
  ) {
    const s = await this.shop(shopId);
    this.assertReady(s);
    if (CONNECTORS[s.platform].mode !== 'credentials')
      throw new BusinessException('Sàn này phải bấm cấp quyền');
    await this.save(user.id, s, { clientId: dto.clientId, clientSecret: dto.clientSecret });
    return { message: 'Đã kết nối gian hàng' };
  }

  private async save(userId: string, s: MarketplaceShopEntity, q: Record<string, string>) {
    const cred = await this.guard(() => CONNECTORS[s.platform].exchange(q));
    if (cred.externalShopId) {
      // Hai gian hàng trong CRM cùng trỏ vào một gian hàng thật thì đơn bị nhân đôi.
      const other = await this.connections
        .createQueryBuilder('c')
        .innerJoin(MarketplaceShopEntity, 's', 's.id = c."shopId" AND s."isDeleted" = false')
        .where(
          'c."externalShopId" = :e AND s.platform = :p AND c."shopId" <> :id AND c."isDeleted" = false',
          { e: cred.externalShopId, p: s.platform, id: s.id },
        )
        .getCount();
      if (other) throw new BusinessException('Gian hàng thật này đã nối với một gian hàng khác');
    }
    const row = {
      credentials: sealJson(cred),
      externalShopId: cred.externalShopId,
      status: 'connected',
      lastError: null,
    };
    const old = await this.find(s.id);
    if (old) await this.connections.update(old.id, { ...row, updatedBy: userId });
    else await this.connections.insert({ shopId: s.id, ...row, createdBy: userId });
  }

  async updateConnection(user: UserDto, shopId: string, dto: UpdateConnectionDto) {
    const c = await this.connected(shopId);
    await this.connections.update(c.id, {
      autoPull: dto.autoPull,
      autoPushStock: dto.autoPushStock ?? c.autoPushStock,
      autoSettle: dto.autoSettle ?? c.autoSettle,
      updatedBy: user.id,
    });
    return { message: 'Đã lưu' };
  }

  /** Ngắt kết nối: xóa hẳn mã truy cập, không chỉ ẩn dòng. */
  async disconnect(shopId: string) {
    const c = await this.connected(shopId);
    await this.connections.delete(c.id);
    return { message: 'Đã ngắt kết nối' };
  }

  // ---------- Gọi sàn ----------

  private async guard<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof ConnectorError) throw new BusinessException(e.message);
      throw e;
    }
  }

  private open(c: MarketplaceConnectionEntity): ShopCredentials {
    try {
      return openJson<ShopCredentials>(c.credentials);
    } catch {
      throw new ConnectorError('Không đọc được mã truy cập (INTEGRATION_SECRET đã đổi?)', true);
    }
  }

  private refresh(s: MarketplaceShopEntity, c: MarketplaceConnectionEntity) {
    const running = this.refreshing.get(s.id);
    if (running) return running;
    const p = (async () => {
      // Đọc lại: lượt khác có thể vừa làm mới xong.
      const fresh = this.open((await this.find(s.id)) ?? c);
      if (fresh.accessExpiresAt > Date.now() + 5 * MIN) return fresh;
      const next = await CONNECTORS[s.platform].refresh(fresh);
      await this.connections.update(c.id, { credentials: sealJson(next), status: 'connected' });
      return next;
    })().finally(() => this.refreshing.delete(s.id));
    this.refreshing.set(s.id, p);
    return p;
  }

  /** Chạy một việc với mã truy cập còn hạn; ghi lỗi vào kết nối để người dùng thấy. */
  private async withAccess<T>(
    s: MarketplaceShopEntity,
    c: MarketplaceConnectionEntity,
    fn: (cred: ShopCredentials) => Promise<T>,
  ): Promise<T> {
    try {
      let cred = this.open(c);
      if (cred.accessExpiresAt <= Date.now() + 5 * MIN) cred = await this.refresh(s, c);
      return await fn(cred);
    } catch (e: any) {
      if (e instanceof ConnectorError)
        await this.connections.update(c.id, {
          lastError: e.message,
          ...(e.unauthorized ? { status: 'expired' } : {}),
        });
      throw e;
    }
  }

  // ---------- Kéo đơn ----------

  /** Mốc chỉ tiến khi mọi đơn trong khoảng đã ghi xong, nên lỗi giữa chừng không làm sót đơn. */
  async pull(shopId: string, user: UserDto = SYSTEM) {
    const s = await this.shop(shopId);
    const c = await this.connected(shopId);
    if (this.pulling.has(shopId)) throw new BusinessException('Đang kéo đơn của gian hàng này');
    this.pulling.add(shopId);
    try {
      const to = new Date();
      const from = new Date(
        c.pulledUntil
          ? new Date(c.pulledUntil).getTime() - OVERLAP
          : to.getTime() - FIRST_PULL_DAYS * DAY,
      );
      const orders = await this.guard(() =>
        this.withAccess(s, c, cred => CONNECTORS[s.platform].fetchOrders(cred, from, to)),
      );
      let created = 0,
        updated = 0;
      const errors: string[] = [];
      for (const o of orders) {
        try {
          if (!o.lines.length) throw new Error('đơn không có dòng hàng');
          const r: any = await this.marketplace.ingest(user, { shopId, ...o });
          if (r.data.duplicate) updated++;
          else created++;
        } catch (e: any) {
          errors.push(`${o.platformOrderNo}: ${e?.message ?? e}`);
        }
      }
      await this.connections.update(c.id, {
        lastPullAt: to,
        lastError: errors.length
          ? `${errors.length} đơn chưa ghi được. ${errors[0]}`.slice(0, 500)
          : null,
        ...(errors.length ? {} : { pulledUntil: to }),
      });
      return {
        message: errors.length
          ? `Đã kéo ${created} đơn mới, ${errors.length} đơn lỗi`
          : `Đã kéo ${created} đơn mới, cập nhật ${updated} đơn`,
        data: { created, updated, errors: errors.slice(0, 20) },
      };
    } finally {
      this.pulling.delete(shopId);
    }
  }

  @Cron('*/10 * * * *')
  async pullAll() {
    if (process.env.MARKETPLACE_SYNC_DISABLED === 'true' || !secretReady()) return;
    const rows = await this.connections.find({
      where: { autoPull: true, status: 'connected', isDeleted: false },
    });
    for (const c of rows)
      await this.pull(c.shopId).catch(e =>
        this.logger.warn(`Kéo đơn gian hàng ${c.shopId}: ${e?.message}`),
      );
  }

  // ---------- Bảng sàn trả tiền (K-18) ----------

  /** Mã kỳ cố định nên đọc chồng khoảng cũ không ghi trùng; kỳ nào lỗi thì lượt sau đọc lại. */
  async pullSettlements(shopId: string, user: UserDto = SYSTEM) {
    const s = await this.shop(shopId);
    const c = await this.connected(shopId);
    const k = CONNECTORS[s.platform];
    if (!k.fetchSettlements)
      throw new BusinessException('Sàn này không cho lấy bảng trả tiền tự động, hãy nhập tay');
    const key = `settle:${shopId}`;
    if (this.pulling.has(key)) throw new BusinessException('Đang lấy bảng trả tiền của gian hàng');
    this.pulling.add(key);
    try {
      const now = Date.now();
      // Đơn trước ngày kết nối không có trong CRM, lấy về chỉ tạo dòng lệch giả.
      const from = new Date(
        Math.max(
          new Date(c.createdDate).getTime(),
          (c.lastSettleAt ? new Date(c.lastSettleAt).getTime() : now) - SETTLE_BACK_DAYS * DAY,
          now - SETTLE_MAX_DAYS * DAY,
        ),
      );
      const known = new Set(
        (
          await this.settlements.find({
            where: { shopId, isDeleted: false },
            select: { settlementNo: true },
          })
        ).map(x => x.settlementNo),
      );
      const periods = await this.guard(() =>
        this.withAccess(s, c, cred => k.fetchSettlements!(cred, from, known)),
      );
      let created = 0,
        mismatch = 0;
      const errors: string[] = [];
      for (const p of periods) {
        try {
          const r = await this.marketplace.importSettlement(user, { shopId, ...p });
          created++;
          mismatch += p.lines.length - (r.data.result.matched ?? 0);
        } catch (e: any) {
          errors.push(`${p.settlementNo}: ${e?.message ?? e}`);
        }
      }
      await this.connections.update(c.id, {
        settleError: errors.length ? errors[0].slice(0, 500) : null,
        ...(errors.length ? {} : { lastSettleAt: new Date(now) }),
      });
      if (mismatch)
        await this.notices.toRoles(['NV_SAN_TMDT', 'GIAM_DOC'], {
          kind: 'system',
          title: `${s.name}: ${mismatch} đơn lệch khi sàn trả tiền`,
          body: `CRM vừa lấy ${created} kỳ trả tiền. Mở phần đối soát sàn để xem từng đơn.`,
          refType: 'marketplace_settlement',
        });
      return {
        message: errors.length
          ? `Đã lấy ${created} kỳ, ${errors.length} kỳ lỗi`
          : created
            ? `Đã lấy ${created} kỳ trả tiền, ${mismatch} đơn lệch`
            : 'Chưa có kỳ trả tiền mới',
        data: { created, mismatch, errors: errors.slice(0, 20) },
      };
    } catch (e: any) {
      if (e instanceof BusinessException)
        await this.connections.update(c.id, { settleError: e.message.slice(0, 500) });
      throw e;
    } finally {
      this.pulling.delete(key);
    }
  }

  @Cron('0 20 6 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async pullAllSettlements() {
    if (process.env.MARKETPLACE_SYNC_DISABLED === 'true' || !secretReady()) return;
    const rows = await this.connections.find({
      where: { autoSettle: true, status: 'connected', isDeleted: false },
    });
    for (const c of rows) {
      const s = await this.shops.findOne({ where: { id: c.shopId, isDeleted: false } });
      if (!s || !CONNECTORS[s.platform].fetchSettlements) continue;
      await this.pullSettlements(c.shopId).catch(e =>
        this.logger.warn(`Bảng trả tiền gian hàng ${c.shopId}: ${e?.message}`),
      );
    }
  }

  // ---------- Đẩy tồn ----------

  /** Tự đẩy lại khi Kho vận báo tồn của hàng đã ghép mã thay đổi, hoặc có mã mới ghép. */
  @Cron('5-59/10 * * * *')
  async pushAll() {
    if (process.env.MARKETPLACE_SYNC_DISABLED === 'true' || !secretReady() || !wmsEnabled()) return;
    const rows: { shopId: string }[] = await this.connections.query(
      `SELECT c."shopId" FROM marketplace_connections c
        WHERE c."autoPushStock" AND c.status = 'connected' AND c."isDeleted" = false AND EXISTS (
          SELECT 1 FROM marketplace_item_maps m JOIN stock_availability s ON s."productId" = m."productId"
           WHERE m."shopId" = c."shopId" AND m."isDeleted" = false
             AND (c."lastStockPushAt" IS NULL OR GREATEST(s."updatedDate", m."updatedDate") > c."lastStockPushAt"))`,
    );
    for (const r of rows)
      await this.sendStock(r.shopId, {}).catch(e =>
        this.logger.warn(`Đẩy tồn gian hàng ${r.shopId}: ${e?.message}`),
      );
  }

  /** Chỉ đẩy những mặt hàng có số tồn gửi lên; mặt hàng không nhắc tới thì giữ nguyên trên sàn. */
  async sendStock(shopId: string, dto: StockPushDto) {
    const started = new Date();
    const s = await this.shop(shopId);
    const c = await this.connected(shopId);
    const all = await this.maps.find({ where: { shopId, isDeleted: false } });
    const avail = await this.marketplace.stockFor(
      dto,
      all.map(m => m.productId),
    );
    const maps = all.filter(m => avail.has(m.productId));
    if (!maps.length) throw new BusinessException('Chưa có số tồn cho mặt hàng nào đã ghép mã');
    const items = maps.map(m => ({
      platformSku: m.platformSku,
      platformItemId: m.platformItemId ?? undefined,
      platformModelId: m.platformModelId ?? undefined,
      quantity: stockToPush(
        avail.get(m.productId)!,
        Number(s.stockSyncPercent),
        Number(s.stockThreshold),
        Number(m.qtyPerSku),
      ),
    }));
    const res = await this.guard(() =>
      this.withAccess(s, c, cred =>
        CONNECTORS[s.platform].pushStock(cred, items, s.warehouseCode?.trim() || undefined),
      ),
    );
    if (!dto.items?.length) await this.connections.update(c.id, { lastStockPushAt: started });
    const failed = res.filter(r => !r.ok).length;
    const qty = new Map(items.map(i => [i.platformSku, i.quantity]));
    return {
      message: failed
        ? `Đã đẩy ${res.length - failed} mã, ${failed} mã lỗi`
        : `Đã đẩy tồn ${res.length} mã`,
      data: res.map(r => ({ ...r, push: qty.get(r.platformSku) })),
    };
  }
}
