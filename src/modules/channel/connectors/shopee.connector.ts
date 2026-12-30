import { call, chunk, env, hmac, idOf, missing, NEED_ID, num, pushEach, r2 } from './shared';
import { shopeeSettlementLine, vnDay, vnStart } from './settlement';
import {
  ConnectorError,
  MarketplaceConnector,
  PulledOrder,
  PulledSettlement,
  ShopCredentials,
} from './types';

const DAY = 86_400;
const STATUS: Record<string, string> = {
  UNPAID: 'unpaid',
  READY_TO_SHIP: 'new',
  RETRY_SHIP: 'ready_to_ship',
  PROCESSED: 'ready_to_ship',
  SHIPPED: 'shipped',
  TO_CONFIRM_RECEIVE: 'delivered',
  COMPLETED: 'delivered',
  TO_RETURN: 'returned',
  CANCELLED: 'cancelled',
};

/** Chữ ký Shopee v2: partner_id + đường dẫn + timestamp [+ access_token + shop_id]. */
export const shopeeSign = (key: string, partnerId: string, path: string, ts: number, extra = '') =>
  hmac(key, `${partnerId}${path}${ts}${extra}`);

export function mapShopeeOrder(o: any): PulledOrder {
  return {
    platformOrderNo: String(o.order_sn),
    orderedAt: new Date(num(o.create_time) * 1000).toISOString(),
    buyerName: o.buyer_username || undefined,
    status: STATUS[o.order_status],
    lines: (o.item_list ?? []).map((i: any) => {
      const qty = num(i.model_quantity_purchased) || 1;
      const listed = num(i.model_original_price) || num(i.model_discounted_price);
      const sold = num(i.model_discounted_price) || listed;
      return {
        platformSku: String(i.model_sku || i.item_sku || `${i.item_id}-${i.model_id ?? 0}`),
        itemName: [i.item_name, i.model_name].filter(Boolean).join(' - ').slice(0, 255) || 'Hàng',
        qty,
        unitPrice: listed,
        sellerDiscount: r2(Math.max(0, listed - sold) * qty),
        platformItemId: idOf(i.item_id),
        platformModelId: idOf(i.model_id),
      };
    }),
  };
}

/** Shopee Open Platform v2. */
export class ShopeeConnector implements MarketplaceConnector {
  readonly mode = 'oauth' as const;
  missingConfig = () => missing('SHOPEE_PARTNER_ID', 'SHOPEE_PARTNER_KEY');
  private host = () => env('SHOPEE_API_URL') || 'https://partner.shopeemobile.com';

  private signed(path: string, c?: ShopCredentials) {
    const ts = Math.floor(Date.now() / 1000);
    const pid = env('SHOPEE_PARTNER_ID');
    const extra = c ? `${c.accessToken}${c.externalShopId}` : '';
    return {
      partner_id: pid,
      timestamp: ts,
      sign: shopeeSign(env('SHOPEE_PARTNER_KEY'), pid, path, ts, extra),
      ...(c ? { access_token: c.accessToken, shop_id: c.externalShopId } : {}),
    };
  }

  authorizeUrl(state: string, callbackBase: string) {
    const path = '/api/v2/shop/auth_partner';
    // Shopee không trả lại tham số state, nên gắn vào chính địa chỉ quay về.
    const q = new URLSearchParams({
      ...Object.fromEntries(Object.entries(this.signed(path)).map(([k, v]) => [k, String(v)])),
      redirect: `${callbackBase}/${state}`,
    });
    return `${this.host()}${path}?${q}`;
  }

  private async request(
    method: 'GET' | 'POST',
    path: string,
    c?: ShopCredentials,
    params: object = {},
    data?: object,
  ) {
    const d = await call('Shopee', {
      method,
      url: this.host() + path,
      params: { ...params, ...this.signed(path, c) },
      data,
    });
    if (d?.error)
      throw new ConnectorError(
        `Shopee: ${d.message || d.error}`,
        /acceess_token|access_token|error_auth|refresh_token/.test(String(d.error)),
      );
    return d;
  }

  private tokens(d: any, shopId: string): ShopCredentials {
    return {
      accessToken: d.access_token,
      refreshToken: d.refresh_token,
      accessExpiresAt: Date.now() + num(d.expire_in) * 1000,
      refreshExpiresAt: Date.now() + 30 * DAY * 1000,
      externalShopId: shopId,
    };
  }

  async exchange(q: Record<string, string>) {
    if (!q.code || !q.shop_id) throw new ConnectorError('Shopee: thiếu code hoặc shop_id');
    const d = await this.request(
      'POST',
      '/api/v2/auth/token/get',
      undefined,
      {},
      {
        code: q.code,
        shop_id: Number(q.shop_id),
        partner_id: Number(env('SHOPEE_PARTNER_ID')),
      },
    );
    return this.tokens(d, String(q.shop_id));
  }

  async refresh(c: ShopCredentials) {
    const d = await this.request(
      'POST',
      '/api/v2/auth/access_token/get',
      undefined,
      {},
      {
        refresh_token: c.refreshToken,
        shop_id: Number(c.externalShopId),
        partner_id: Number(env('SHOPEE_PARTNER_ID')),
      },
    );
    return this.tokens(d, c.externalShopId!);
  }

  async fetchOrders(c: ShopCredentials, from: Date, to: Date) {
    const end = Math.floor(to.getTime() / 1000);
    const ids = new Set<string>();
    // Mỗi lần hỏi tối đa 15 ngày.
    for (let a = Math.floor(from.getTime() / 1000); a < end; a += 14 * DAY) {
      let cursor = '';
      do {
        const { response: r } = await this.request('GET', '/api/v2/order/get_order_list', c, {
          time_range_field: 'update_time',
          time_from: a,
          time_to: Math.min(a + 14 * DAY, end),
          page_size: 100,
          cursor,
        });
        (r?.order_list ?? []).forEach((o: any) => ids.add(o.order_sn));
        cursor = r?.more ? r.next_cursor : '';
      } while (cursor);
    }
    const out: PulledOrder[] = [];
    for (const part of chunk([...ids], 50)) {
      const { response: r } = await this.request('GET', '/api/v2/order/get_order_detail', c, {
        order_sn_list: part.join(','),
        response_optional_fields: 'buyer_username,item_list',
      });
      out.push(...(r?.order_list ?? []).map(mapShopeeOrder));
    }
    return out;
  }

  /** Shopee trả tiền từng đơn, nên gom các đơn được trả trong một ngày thành một kỳ. Hôm nay chưa hết nên chưa lấy. */
  async fetchSettlements(c: ShopCredentials, from: Date, known: Set<string>) {
    const out: PulledSettlement[] = [];
    const today = vnDay(new Date());
    for (let day = vnDay(from); day < today;) {
      const start = vnStart(day);
      const next = new Date(start.getTime() + DAY * 1000);
      const settlementNo = `SPE ${day}`;
      if (!known.has(settlementNo)) {
        const paid = new Map<string, number>();
        for (let page = 1; ; page++) {
          const { response: r } = await this.request('GET', '/api/v2/payment/get_escrow_list', c, {
            release_time_from: start.getTime() / 1000,
            release_time_to: next.getTime() / 1000 - 1,
            page_size: 100,
            page_no: page,
          });
          for (const e of r?.escrow_list ?? []) paid.set(String(e.order_sn), num(e.payout_amount));
          if (!r?.more) break;
        }
        const lines: PulledSettlement['lines'] = [];
        for (const part of chunk([...paid.keys()], 20)) {
          const { response: r } = await this.request(
            'POST',
            '/api/v2/payment/get_escrow_detail_batch',
            c,
            {},
            { order_sn_list: part },
          );
          for (const x of r ?? []) {
            const sn = String(x.escrow_detail?.order_sn);
            if (paid.has(sn) && x.escrow_detail.order_income)
              lines.push(shopeeSettlementLine(sn, x.escrow_detail.order_income, paid.get(sn)));
          }
        }
        // Thiếu chi tiết một đơn mà vẫn ghi kỳ thì đơn đó mất luôn, vì kỳ đã ghi không đọc lại.
        if (lines.length < paid.size)
          throw new ConnectorError(
            `Shopee: thiếu chi tiết ${paid.size - lines.length} đơn trả tiền ngày ${day}`,
          );
        if (lines.length)
          out.push({ settlementNo, periodFrom: day, periodTo: day, paidAt: day, lines });
      }
      day = vnDay(next);
    }
    return out;
  }

  pushStock(c: ShopCredentials, items: Parameters<MarketplaceConnector['pushStock']>[1]) {
    return pushEach(items, async i => {
      if (!i.platformItemId) throw new ConnectorError(NEED_ID);
      const { response: r } = await this.request(
        'POST',
        '/api/v2/product/update_stock',
        c,
        {},
        {
          item_id: Number(i.platformItemId),
          stock_list: [
            { model_id: Number(i.platformModelId ?? 0), seller_stock: [{ stock: i.quantity }] },
          ],
        },
      );
      const f = r?.failure_list?.[0];
      if (f) throw new ConnectorError(`Shopee: ${f.failed_reason}`);
    });
  }
}
