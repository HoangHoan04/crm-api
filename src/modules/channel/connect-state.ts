import { createHmac, randomBytes, timingSafeEqual } from 'crypto';

const STATE_TTL = 15 * 60_000;

/** Mã trạng thái gửi sang sàn khi cấp quyền: gian hàng nào, hết hạn lúc nào, có chữ ký. */
export function signState(shopId: string, secret: string, now = Date.now()) {
  const body = `${shopId}.${now + STATE_TTL}.${randomBytes(8).toString('hex')}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('hex')}`;
}
export function readState(state: string, secret: string, now = Date.now()): string | null {
  const i = (state || '').lastIndexOf('.');
  if (i < 0 || !secret) return null;
  const body = state.slice(0, i);
  const want = Buffer.from(createHmac('sha256', secret).update(body).digest('hex'));
  const got = Buffer.from(state.slice(i + 1));
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  const [shopId, exp] = body.split('.');
  return Number(exp) > now ? shopId : null;
}
