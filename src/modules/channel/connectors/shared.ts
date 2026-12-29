import axios, { AxiosRequestConfig } from 'axios';
import { createHmac } from 'crypto';
import { ConnectorError, StockPushItem, StockPushResult } from './types';

export const env = (k: string) => process.env[k]?.trim() || '';
export const missing = (...keys: string[]) => keys.filter(k => !env(k));
export const hmac = (secret: string, text: string) =>
  createHmac('sha256', secret).update(text, 'utf8').digest('hex');
export const chunk = <T>(a: T[], n: number): T[][] =>
  Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
export const num = (v: unknown) => Number(v ?? 0) || 0;
export const r2 = (n: number) => Math.round(n * 100) / 100;
/** Bỏ chuỗi rỗng, 0 và null ở mã sản phẩm. */
export const idOf = (v: unknown) => (v == null || v === '' || v === 0 ? undefined : String(v));

/** Gọi HTTP; lỗi mạng đổi thành ConnectorError không kèm URL (URL có chữ ký và mã truy cập). */
export async function call(platform: string, cfg: AxiosRequestConfig): Promise<any> {
  try {
    const res = await axios.request({ timeout: 30_000, validateStatus: () => true, ...cfg });
    if (res.status === 401) throw new ConnectorError(`${platform}: mã truy cập hết hiệu lực`, true);
    if (res.status >= 400) {
      const d = res.data;
      const m = d?.message || d?.error_description || d?.error || d?.errors?.[0]?.message || '';
      throw new ConnectorError(`${platform} báo lỗi ${res.status}: ${m}`);
    }
    return res.data;
  } catch (e: any) {
    if (e instanceof ConnectorError) throw e;
    throw new ConnectorError(`${platform}: không kết nối được (${e?.code || 'lỗi mạng'})`);
  }
}

/** Đẩy từng mã; một mã lỗi không chặn mã khác, trừ khi mất quyền truy cập. */
export async function pushEach(
  items: StockPushItem[],
  fn: (i: StockPushItem) => Promise<void>,
): Promise<StockPushResult[]> {
  const out: StockPushResult[] = [];
  for (const i of items) {
    try {
      await fn(i);
      out.push({ platformSku: i.platformSku, ok: true });
    } catch (e: any) {
      if (e instanceof ConnectorError && e.unauthorized) throw e;
      out.push({ platformSku: i.platformSku, ok: false, error: String(e?.message ?? e) });
    }
  }
  return out;
}
export const NEED_ID =
  'Chưa có mã sản phẩm trên sàn; kéo một đơn có mã này hoặc nhập tay ở phần ghép mã';
