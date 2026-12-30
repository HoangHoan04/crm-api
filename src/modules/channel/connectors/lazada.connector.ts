import { call, chunk, env, hmac, idOf, missing, num, pushEach, r2 } from './shared';
import { lazadaSettlements, vnDay } from './settlement';
import { ConnectorError, MarketplaceConnector, PulledOrder, ShopCredentials } from './types';

const STATUS: Record<string, string> = {
  unpaid: 'unpaid',
  pending: 'new',
  topack: 'new',
  packed: 'ready_to_ship',
  repacked: 'ready_to_ship',
  toship: 'ready_to_ship',
  ready_to_ship: 'ready_to_ship',
  ready_to_ship_pending: 'ready_to_ship',
  shipping: 'shipped',
  shipped: 'shipped',
  delivered: 'delivered',
  confirmed: 'delivered',
  failed: 'failed_delivery',
  failed_delivery: 'failed_delivery',
  lost_by_3pl: 'failed_delivery',
  damaged_by_3pl: 'failed_delivery',
  shipped_back: 'returned',
  shipped_back_success: 'returned',
  returned: 'returned',
  canceled: 'cancelled',
};
const ORDER = [
  'unpaid',
  'new',
  'ready_to_ship',
  'shipped',
  'delivered',
  'failed_delivery',
  'returned',
  'cancelled',
];

/** Lazada: đường dẫn + các cặp tham số xếp theo tên, HMAC-SHA256, viết hoa. */
export function lazadaSign(secret: string, path: string, params: Record<string, unknown>) {
  const text = Object.keys(params)
    .sort()
    .map(k => k + String(params[k]))
    .join('');
  return hmac(secret, path + text).toUpperCase();
}

/** "2026-12-29 10:00:00 +0700" → ISO. */
export const lazadaTime = (s: string) =>
  new Date(String(s).replace(/^(\S+) (\S+) ([+-]\d{2}):?(\d{2})$/, '$1T$2$3:$4')).toISOString();

/** Các dòng của một đơn có thể ở trạng thái khác nhau: đơn lấy bước chậm nhất của những dòng chưa hủy. */
export function lazadaStatus(statuses: string[]) {
  const s = statuses.map(x => STATUS[x]).filter(Boolean);
  const live = s.filter(x => x !== 'cancelled');
  return (live.length ? live : s).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b))[0];
}

/** Lazada trả mỗi đơn vị hàng một dòng; gộp lại theo mã và giá. Dòng đã hủy không tính vào giá trị bán. */
export function mapLazadaOrder(o: any, items: any[]): PulledOrder {
  const all = items.length > 0 && items.every(i => STATUS[i.status] === 'cancelled');
  const groups = new Map<string, PulledOrder['lines'][number]>();
  for (const i of items) {
    if (!all && STATUS[i.status] === 'cancelled') continue;
    const sku = String(i.sku || i.shop_sku || i.sku_id);
    const k = `${sku}|${i.item_price}`;
    const g = groups.get(k);
    if (g) {
      g.qty += 1;
      g.sellerDiscount = r2(g.sellerDiscount + num(i.voucher_seller));
    } else
      groups.set(k, {
        platformSku: sku,
        itemName: String(i.name || sku).slice(0, 255),
        qty: 1,
        unitPrice: num(i.item_price),
        sellerDiscount: num(i.voucher_seller),
        platformItemId: idOf(i.product_id),
        platformModelId: idOf(i.sku_id),
      });
  }
  return {
    platformOrderNo: String(o.order_number ?? o.order_id),
    orderedAt: lazadaTime(o.created_at),
    buyerName:
      [o.customer_first_name, o.customer_last_name].filter(Boolean).join(' ').trim() || undefined,
    status: lazadaStatus(items.length ? items.map(i => i.status) : (o.statuses ?? [])),
    lines: [...groups.values()],
  };
}

const xml = (v: unknown) =>
  String(v).replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!,
  );

/** Lazada Open Platform, máy chủ Việt Nam. */
export class LazadaConnector implements MarketplaceConnector {
  readonly mode = 'oauth' as const;
  missingConfig = () => missing('LAZADA_APP_KEY', 'LAZADA_APP_SECRET');
  private host = () => env('LAZADA_API_URL') || 'https://api.lazada.vn/rest';
  private authHost = () => env('LAZADA_AUTH_URL') || 'https://auth.lazada.com';

  authorizeUrl(state: string, callbackBase: string) {
    const q = new URLSearchParams({
      response_type: 'code',
      force_auth: 'true',
      redirect_uri: callbackBase,
      client_id: env('LAZADA_APP_KEY'),
      state,
    });
    return `${this.authHost()}/oauth/authorize?${q}`;
  }

  private async request(
    method: 'GET' | 'POST',
    base: string,
    path: string,
    params: Record<string, unknown>,
    token?: string,
  ) {
    const p: Record<string, unknown> = {
      ...params,
      app_key: env('LAZADA_APP_KEY'),
      timestamp: Date.now(),
      sign_method: 'sha256',
      ...(token ? { access_token: token } : {}),
    };
    p.sign = lazadaSign(env('LAZADA_APP_SECRET'), path, p);
    const form = new URLSearchParams(Object.entries(p).map(([k, v]) => [k, String(v)]));
    const d = await call(
      'Lazada',
      method === 'GET'
        ? { method, url: base + path, params: form }
        : { method, url: base + path, data: form },
    );
    if (d?.code !== undefined && String(d.code) !== '0')
      throw new ConnectorError(
        `Lazada: ${d.message || d.code}`,
        /IllegalAccessToken|InvalidAccessToken|IllegalRefreshToken/.test(String(d.code)),
      );
    return d;
  }

  private tokens(d: any): ShopCredentials {
    return {
      accessToken: d.access_token,
      refreshToken: d.refresh_token,
      accessExpiresAt: Date.now() + num(d.expires_in) * 1000,
      refreshExpiresAt: Date.now() + num(d.refresh_expires_in) * 1000,
      externalShopId: idOf(d.country_user_info?.[0]?.seller_id ?? d.account_id ?? d.account),
    };
  }

  async exchange(q: Record<string, string>) {
    if (!q.code) throw new ConnectorError('Lazada: thiếu code');
    return this.tokens(
      await this.request('GET', `${this.authHost()}/rest`, '/auth/token/create', { code: q.code }),
    );
  }

  async refresh(c: ShopCredentials) {
    const t = this.tokens(
      await this.request('GET', `${this.authHost()}/rest`, '/auth/token/refresh', {
        refresh_token: c.refreshToken,
      }),
    );
    return { ...t, externalShopId: c.externalShopId };
  }

  async fetchOrders(c: ShopCredentials, from: Date, to: Date) {
    const orders = new Map<string, any>();
    for (let offset = 0; ; offset += 100) {
      const d = await this.request(
        'GET',
        this.host(),
        '/orders/get',
        {
          update_after: from.toISOString(),
          update_before: to.toISOString(),
          sort_by: 'updated_at',
          sort_direction: 'ASC',
          limit: 100,
          offset,
        },
        c.accessToken,
      );
      const rows: any[] = d.data?.orders ?? [];
      rows.forEach(o => orders.set(String(o.order_id), o));
      if (rows.length < 100) break;
    }
    const out: PulledOrder[] = [];
    for (const part of chunk([...orders.keys()], 50)) {
      const d = await this.request(
        'GET',
        this.host(),
        '/orders/items/get',
        { order_ids: `[${part.join(',')}]` },
        c.accessToken,
      );
      for (const x of d.data ?? []) {
        const o = orders.get(String(x.order_id));
        if (o) out.push(mapLazadaOrder(o, x.order_items ?? []));
      }
    }
    return out;
  }

  async fetchSettlements(c: ShopCredentials, from: Date, known: Set<string>) {
    const today = vnDay(new Date());
    const rows: any[] = [];
    for (let offset = 0; ; offset += 500) {
      const d = await this.request(
        'GET',
        this.host(),
        '/finance/transaction/details/get',
        { start_time: vnDay(from), end_time: today, trans_type: -1, limit: 500, offset },
        c.accessToken,
      );
      const part: any[] = d.data ?? [];
      rows.push(...part);
      if (part.length < 500) break;
    }
    return lazadaSettlements(rows, vnDay(from), today).filter(s => !known.has(s.settlementNo));
  }

  pushStock(c: ShopCredentials, items: Parameters<MarketplaceConnector['pushStock']>[1]) {
    return pushEach(items, async i => {
      const payload =
        '<Request><Product><Skus><Sku>' +
        (i.platformItemId ? `<ItemId>${xml(i.platformItemId)}</ItemId>` : '') +
        (i.platformModelId ? `<SkuId>${xml(i.platformModelId)}</SkuId>` : '') +
        `<SellerSku>${xml(i.platformSku)}</SellerSku>` +
        `<SellableQuantity>${i.quantity}</SellableQuantity></Sku></Skus></Product></Request>`;
      await this.request(
        'POST',
        this.host(),
        '/product/stock/sellable/update',
        { payload },
        c.accessToken,
      );
    });
  }
}
