import { createHmac, timingSafeEqual } from 'crypto';

/** Nối Kho vận: để trống một trong hai biến là chạy riêng, mọi thứ như khi chưa có Kho vận. */
export const wmsEnabled = () => !!(process.env.WMS_API_URL?.trim() && process.env.WMS_SECRET);

/** HMAC-SHA256 của "thời điểm.nội dung", dạng hex. Kho vận ký và kiểm đúng cách này. */
export const signEvent = (secret: string, timestamp: string, body: Buffer | string) =>
  createHmac('sha256', secret).update(`${timestamp}.`).update(body).digest('hex');

export function verifyEvent(
  headers: Record<string, any>,
  raw: Buffer | undefined,
  now = Date.now(),
): boolean {
  const secret = process.env.WMS_SECRET || '';
  const ts = String(headers['x-event-timestamp'] ?? '');
  if (!secret || !raw || !/^\d+$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
  const want = Buffer.from(signEvent(secret, ts, raw));
  const got = Buffer.from(String(headers['x-event-signature'] ?? '').toLowerCase());
  return want.length === got.length && timingSafeEqual(want, got);
}

/** Giãn cách thử lại: gấp đôi sau mỗi lần, tối đa `max` giây. */
export const backoffSeconds = (attempts: number, first: number, max: number) =>
  Math.min(max, first * 2 ** Math.min(Math.max(attempts - 1, 0), 20));

const r4 = (n: number) => Math.round(n * 10000) / 10000;

export interface DeliverableLine {
  id?: string;
  qty: number;
  deliveredQty: number;
  isService: boolean;
}

/**
 * Kho vận báo số đã giao cộng dồn, nên gửi trùng hay sai thứ tự vẫn ra đúng số.
 * Giao đủ hàng thì các dòng dịch vụ đi kèm coi như xong.
 */
export function applyCumulative(
  lines: DeliverableLine[],
  reported: { lineId: string; delivered: number }[],
) {
  const by = new Map(reported.map(r => [r.lineId, Number(r.delivered)]));
  const next = lines.map(l => ({
    id: l.id!,
    isService: l.isService,
    qty: Number(l.qty),
    before: Number(l.deliveredQty),
    after: !l.isService && by.has(l.id!) ? r4(by.get(l.id!)!) : Number(l.deliveredQty),
  }));
  const goods = next.filter(l => !l.isService);
  if (goods.length && goods.every(l => l.after >= l.qty))
    for (const l of next) if (l.isService) l.after = Math.max(l.after, l.qty);
  return next
    .map(l => ({ id: l.id, after: l.after, change: r4(l.after - l.before) }))
    .filter(l => l.change !== 0);
}

/** Trạng thái đơn sau khi số giao đổi. Đơn đã đóng không mở lại; đơn đã hủy mà kho lỡ giao thì thành đóng phần còn lại. */
export function orderStatusAfter(current: string, delivery: 'none' | 'partial' | 'full') {
  if (current === 'closed') return 'closed';
  if (current === 'cancelled') return delivery === 'none' ? 'cancelled' : 'closed';
  return delivery === 'full' ? 'completed' : delivery === 'partial' ? 'in_progress' : 'confirmed';
}

/** Kết quả kiểm hàng trả, ghi vào phiếu trả. */
export function returnNote(d: {
  documents?: string[];
  concluded?: boolean;
  lines?: {
    code: string;
    qty: number;
    resale: number;
    repair: number;
    supplier: number;
    scrap: number;
  }[];
}) {
  const f = (n: number) => Number(n).toLocaleString('vi-VN');
  const lines = (d.lines ?? []).map(l => {
    const parts = [
      l.resale > 0 && `bán lại ${f(l.resale)}`,
      l.repair > 0 && `sửa ${f(l.repair)}`,
      l.supplier > 0 && `trả nhà cung cấp ${f(l.supplier)}`,
      l.scrap > 0 && `hủy ${f(l.scrap)}`,
    ].filter(Boolean);
    return `${l.code}: nhận ${f(l.qty)}${parts.length ? ` (${parts.join(', ')})` : ''}`;
  });
  const head = `Kho vận nhận hàng${d.documents?.length ? `, phiếu ${d.documents.join(', ')}` : ''}${d.concluded ? '' : ', đang kiểm'}`;
  return [head, ...lines].join('. ');
}
