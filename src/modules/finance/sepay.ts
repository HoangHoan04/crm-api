import { createHmac, timingSafeEqual } from 'crypto';

const equal = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};

/** SePay ký theo HMAC (timestamp.thân gốc) hoặc gửi khóa API. Chưa đặt khóa nào thì đóng cổng nhận. */
export function verifySepay(
  headers: Record<string, any>,
  raw: Buffer | undefined,
  now = Date.now(),
): boolean {
  const secret = process.env.SEPAY_WEBHOOK_SECRET || '';
  const apiKey = process.env.SEPAY_API_KEY || '';
  if (secret) {
    const ts = String(headers['x-sepay-timestamp'] ?? '');
    if (!raw || !/^\d+$/.test(ts) || Math.abs(now / 1000 - Number(ts)) > 300) return false;
    const want = `sha256=${createHmac('sha256', secret).update(`${ts}.`).update(raw).digest('hex')}`;
    return equal(want, String(headers['x-sepay-signature'] ?? ''));
  }
  return !!apiKey && equal(`Apikey ${apiKey}`, String(headers.authorization ?? ''));
}
