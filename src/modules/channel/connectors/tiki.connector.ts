import { call, env, idOf, num, pushEach } from './shared';
import { ConnectorError, MarketplaceConnector, PulledOrder, ShopCredentials } from './types';

const DAY = 86_400_000;
const STATUS: Record<string, string> = {
  waiting_payment: 'unpaid',
  payment_review: 'unpaid',
  queueing: 'new',
  paid: 'new',
  processing: 'new',
  holded: 'new',
  picking: 'ready_to_ship',
  packaging: 'ready_to_ship',
  finished_packing: 'ready_to_ship',
  ready_to_ship: 'ready_to_ship',
  handover_to_partner: 'shipped',
  shipping: 'shipped',
  delivered: 'delivered',
  successful_delivery: 'delivered',
  complete: 'delivered',
  returned: 'returned',
  canceled: 'cancelled',
};

/** Tiki ghi giờ Việt Nam không kèm múi giờ: "2026-12-29 10:00:00". */
export const tikiTime = (s: string) =>
  new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(s) ? s : `${s.replace(' ', 'T')}+07:00`);
export const tikiStamp = (d: Date) =>
  new Date(d.getTime() + 7 * 3_600_000).toISOString().slice(0, 19).replace('T', ' ');

export function mapTikiOrder(o: any): PulledOrder {
  return {
    platformOrderNo: String(o.code),
    orderedAt: tikiTime(String(o.created_at)).toISOString(),
    buyerName: o.customer?.full_name || o.shipping?.address?.full_name || undefined,
    status: STATUS[o.status],
    lines: (o.items ?? []).map((i: any) => {
      const p = i.product ?? {};
      const sku = String(p.seller_product_code || p.sku || p.id);
      return {
        platformSku: sku,
        itemName: String(p.name || sku).slice(0, 255),
        qty: num(i.qty ?? i.invoice?.quantity) || 1,
        // Tài liệu Tiki không tách phần người bán giảm; phần chênh sẽ hiện ra khi đối soát.
        unitPrice: num(i.invoice?.price ?? i.price),
        sellerDiscount: 0,
        platformItemId: idOf(p.id),
      };
    }),
  };
}

/** Tiki Open API: mỗi người bán tạo ứng dụng riêng, nhập mã ứng dụng vào gian hàng. */
export class TikiConnector implements MarketplaceConnector {
  readonly mode = 'credentials' as const;
  missingConfig = () => [];
  private host = () => env('TIKI_API_URL') || 'https://api.tiki.vn';

  async exchange(q: Record<string, string>): Promise<ShopCredentials> {
    if (!q.clientId || !q.clientSecret) throw new ConnectorError('Tiki: thiếu mã ứng dụng');
    const d = await call('Tiki', {
      method: 'POST',
      url: `${this.host()}/sc/oauth2/token`,
      data: new URLSearchParams({ grant_type: 'client_credentials' }),
      auth: { username: q.clientId, password: q.clientSecret },
    });
    if (!d?.access_token) throw new ConnectorError('Tiki: không nhận được mã truy cập', true);
    return {
      accessToken: d.access_token,
      accessExpiresAt: Date.now() + (num(d.expires_in) || 3600) * 1000,
      externalShopId: q.clientId,
      clientId: q.clientId,
      clientSecret: q.clientSecret,
    };
  }
  refresh = (c: ShopCredentials) =>
    this.exchange({ clientId: c.clientId!, clientSecret: c.clientSecret! });

  /** Tiki đã bỏ bộ lọc theo ngày cập nhật: đọc đơn tạo trong 45 ngày, mới sửa trước, dừng khi gặp đơn cũ hơn mốc. */
  async fetchOrders(c: ShopCredentials, from: Date, to: Date) {
    const out = new Map<string, PulledOrder>();
    const since = new Date(Math.min(from.getTime(), to.getTime() - 45 * DAY));
    for (let page = 1; ; page++) {
      const d = await call('Tiki', {
        method: 'GET',
        url: `${this.host()}/integration/v2/orders`,
        params: {
          page,
          limit: 50,
          created_from_date: tikiStamp(since),
          order_by: 'updated_at|desc',
        },
        headers: { Authorization: `Bearer ${c.accessToken}` },
      });
      const rows: any[] = d?.data ?? [];
      let old = false;
      for (const o of rows) {
        if (o.updated_at && tikiTime(String(o.updated_at)) < from) {
          old = true;
          break;
        }
        out.set(String(o.code), mapTikiOrder(o));
      }
      if (old || rows.length < 50) return [...out.values()];
    }
  }

  pushStock(
    c: ShopCredentials,
    items: Parameters<MarketplaceConnector['pushStock']>[1],
    warehouse?: string,
  ) {
    return pushEach(items, async i => {
      if (!warehouse || !/^\d+$/.test(warehouse))
        throw new ConnectorError('Tiki: gian hàng chưa khai mã kho (số) trên Tiki');
      await call('Tiki', {
        method: 'PUT',
        url: `${this.host()}/integration/v2.1/products/updateSku`,
        data: {
          ...(i.platformItemId
            ? { product_id: Number(i.platformItemId) }
            : { original_sku: i.platformSku }),
          seller_warehouse: warehouse,
          warehouse_quantities: [{ warehouse_id: Number(warehouse), qty_available: i.quantity }],
        },
        headers: { Authorization: `Bearer ${c.accessToken}` },
      });
    });
  }
}
