import { call, env, hmac, idOf, missing, NEED_ID, num, pushEach, r2 } from './shared';
import { mergeLines, tiktokSettlementLine, vnDay } from './settlement';
import {
  ConnectorError,
  MarketplaceConnector,
  PulledOrder,
  PulledSettlement,
  ShopCredentials,
} from './types';

const STATUS: Record<string, string> = {
  UNPAID: 'unpaid',
  ON_HOLD: 'new',
  AWAITING_SHIPMENT: 'new',
  PARTIALLY_SHIPPING: 'ready_to_ship',
  AWAITING_COLLECTION: 'ready_to_ship',
  IN_TRANSIT: 'shipped',
  DELIVERED: 'delivered',
  COMPLETED: 'delivered',
  CANCELLED: 'cancelled',
};

/** TikTok Shop: secret + đường dẫn + cặp tham số xếp theo tên (trừ sign, access_token) + thân + secret. */
export function tiktokSign(
  secret: string,
  path: string,
  params: Record<string, unknown>,
  body = '',
) {
  const text = Object.keys(params)
    .filter(k => k !== 'sign' && k !== 'access_token')
    .sort()
    .map(k => k + String(params[k]))
    .join('');
  return hmac(secret, `${secret}${path}${text}${body}${secret}`);
}

/** Mỗi đơn vị hàng là một dòng; gộp theo mã và giá, bỏ dòng đã hủy khi đơn vẫn còn hàng khác. */
export function mapTiktokOrder(o: any): PulledOrder {
  const items: any[] = o.line_items ?? [];
  const live = items.filter(i => i.display_status !== 'CANCELLED');
  const groups = new Map<string, PulledOrder['lines'][number]>();
  for (const i of live.length ? live : items) {
    const sku = String(i.seller_sku || i.sku_id);
    const price = num(i.original_price) || num(i.sale_price);
    const k = `${sku}|${price}`;
    const g = groups.get(k);
    if (g) {
      g.qty += 1;
      g.sellerDiscount = r2(g.sellerDiscount + num(i.seller_discount));
    } else
      groups.set(k, {
        platformSku: sku,
        itemName: [i.product_name, i.sku_name].filter(Boolean).join(' - ').slice(0, 255) || sku,
        qty: 1,
        unitPrice: price,
        sellerDiscount: num(i.seller_discount),
        platformItemId: idOf(i.product_id),
        platformModelId: idOf(i.sku_id),
      });
  }
  return {
    platformOrderNo: String(o.id),
    orderedAt: new Date(num(o.create_time) * 1000).toISOString(),
    buyerName: o.recipient_address?.name || undefined,
    status: STATUS[o.status],
    lines: [...groups.values()],
  };
}

/** TikTok Shop Open API, bản 202309. */
export class TiktokConnector implements MarketplaceConnector {
  readonly mode = 'oauth' as const;
  missingConfig = () => missing('TIKTOK_APP_KEY', 'TIKTOK_APP_SECRET', 'TIKTOK_SERVICE_ID');
  private host = () => env('TIKTOK_API_URL') || 'https://open-api.tiktokglobalshop.com';
  private authHost = () => env('TIKTOK_AUTH_URL') || 'https://auth.tiktok-shops.com';

  /** Địa chỉ quay về khai trong ứng dụng ở TikTok Shop Partner Center. */
  authorizeUrl(state: string) {
    const base = env('TIKTOK_AUTHORIZE_URL') || 'https://services.tiktokshop.com/open/authorize';
    return `${base}?${new URLSearchParams({ service_id: env('TIKTOK_SERVICE_ID'), state })}`;
  }

  private check(d: any) {
    if (num(d?.code) !== 0)
      throw new ConnectorError(
        `TikTok Shop: ${d.message || d.code}`,
        // 105xxx là nhóm lỗi mã truy cập; 36004004 là mã làm mới không hợp lệ.
        /^105\d{3}$|^36004004$/.test(String(d.code)),
      );
    return d.data;
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    token: string,
    params: Record<string, unknown> = {},
    body?: object,
  ) {
    const p: Record<string, unknown> = {
      ...params,
      app_key: env('TIKTOK_APP_KEY'),
      timestamp: Math.floor(Date.now() / 1000),
    };
    const raw = body ? JSON.stringify(body) : '';
    p.sign = tiktokSign(env('TIKTOK_APP_SECRET'), path, p, raw);
    return this.check(
      await call('TikTok Shop', {
        method,
        url: this.host() + path,
        params: p,
        // Gửi đúng chuỗi đã ký, không để axios chuyển đổi lại.
        data: raw || undefined,
        headers: { 'content-type': 'application/json', 'x-tts-access-token': token },
      }),
    );
  }

  private async token(kind: 'get' | 'refresh', params: Record<string, string>) {
    const d = this.check(
      await call('TikTok Shop', {
        method: 'GET',
        url: `${this.authHost()}/api/v2/token/${kind}`,
        params: { app_key: env('TIKTOK_APP_KEY'), app_secret: env('TIKTOK_APP_SECRET'), ...params },
      }),
    );
    // Hai trường hết hạn là mốc thời gian tính bằng giây.
    return {
      accessToken: d.access_token,
      refreshToken: d.refresh_token,
      accessExpiresAt: num(d.access_token_expire_in) * 1000,
      refreshExpiresAt: num(d.refresh_token_expire_in) * 1000,
    };
  }

  async exchange(q: Record<string, string>) {
    if (!q.code) throw new ConnectorError('TikTok Shop: thiếu code');
    const t = await this.token('get', { auth_code: q.code, grant_type: 'authorized_code' });
    const d = await this.request('GET', '/authorization/202309/shops', t.accessToken);
    const shops: any[] = d?.shops ?? [];
    // Một tài khoản có thể có nhiều gian hàng: chọn theo mã gian hàng đã khai trong CRM.
    const s =
      shops.length === 1 ? shops[0] : shops.find(x => [x.id, x.code, x.name].includes(q.shopCode));
    if (!s)
      throw new ConnectorError(
        shops.length
          ? `TikTok Shop: tài khoản có ${shops.length} gian hàng, không có mã nào trùng "${q.shopCode}"`
          : 'TikTok Shop: tài khoản chưa có gian hàng nào được cấp quyền',
      );
    return { ...t, externalShopId: String(s.id), shopCipher: s.cipher };
  }

  async refresh(c: ShopCredentials) {
    const t = await this.token('refresh', {
      refresh_token: c.refreshToken!,
      grant_type: 'refresh_token',
    });
    return { ...c, ...t };
  }

  async fetchOrders(c: ShopCredentials, from: Date, to: Date) {
    const out = new Map<string, PulledOrder>();
    let token = '';
    do {
      const d = await this.request(
        'POST',
        '/order/202309/orders/search',
        c.accessToken,
        {
          shop_cipher: c.shopCipher,
          page_size: 100,
          sort_field: 'update_time',
          sort_order: 'ASC',
          ...(token ? { page_token: token } : {}),
        },
        {
          update_time_ge: Math.floor(from.getTime() / 1000),
          update_time_lt: Math.floor(to.getTime() / 1000),
        },
      );
      for (const o of d?.orders ?? []) out.set(String(o.id), mapTiktokOrder(o));
      token = d?.next_page_token || '';
    } while (token);
    return [...out.values()];
  }

  /** Mỗi bản kê của TikTok Shop là một kỳ; chỉ lấy bản đã trả tiền. */
  async fetchSettlements(c: ShopCredentials, from: Date, known: Set<string>) {
    const page = async (path: string, params: Record<string, unknown>, key: string) => {
      const rows: any[] = [];
      let token = '';
      do {
        const d = await this.request('GET', path, c.accessToken, {
          shop_cipher: c.shopCipher,
          page_size: 100,
          ...params,
          ...(token ? { page_token: token } : {}),
        });
        rows.push(...(d?.[key] ?? []));
        token = d?.next_page_token || '';
      } while (token);
      return rows;
    };
    const statements = await page(
      '/finance/202309/statements',
      {
        statement_time_ge: Math.floor(from.getTime() / 1000),
        statement_time_lt: Math.floor(Date.now() / 1000),
        payment_status: 'PAID',
        sort_field: 'statement_time',
        sort_order: 'ASC',
      },
      'statements',
    );
    const out: PulledSettlement[] = [];
    for (const s of statements) {
      const settlementNo = `TTS ${s.id}`;
      if (known.has(settlementNo)) continue;
      const rows = await page(
        `/finance/202501/statements/${encodeURIComponent(s.id)}/statement_transactions`,
        { sort_field: 'order_create_time', sort_order: 'ASC' },
        'transactions',
      );
      if (!rows.length) continue;
      const day = vnDay(new Date(num(s.statement_time) * 1000));
      out.push({
        settlementNo,
        periodFrom: day,
        periodTo: day,
        lines: mergeLines(rows.map(tiktokSettlementLine)),
      });
    }
    return out;
  }

  pushStock(
    c: ShopCredentials,
    items: Parameters<MarketplaceConnector['pushStock']>[1],
    warehouse?: string,
  ) {
    return pushEach(items, async i => {
      if (!i.platformItemId || !i.platformModelId) throw new ConnectorError(NEED_ID);
      const d = await this.request(
        'POST',
        `/product/202309/products/${encodeURIComponent(i.platformItemId)}/inventory/update`,
        c.accessToken,
        { shop_cipher: c.shopCipher },
        {
          skus: [
            {
              id: i.platformModelId,
              inventory: [
                { quantity: i.quantity, ...(warehouse ? { warehouse_id: warehouse } : {}) },
              ],
            },
          ],
        },
      );
      const e = d?.errors?.[0];
      if (e) throw new ConnectorError(`TikTok Shop: ${e.message || e.code}`);
    });
  }
}
