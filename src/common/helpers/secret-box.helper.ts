import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

const key = (own?: string) => {
  const raw = own || process.env.INTEGRATION_SECRET || process.env.KEY_SECRET;
  return raw ? createHash('sha256').update(raw).digest() : null;
};

/** Có khóa mã hóa thì mới được lưu mã truy cập của đối tác. */
export const secretReady = () => !!key();

/** Mã hóa AES-256-GCM để mã truy cập của đối tác không nằm dạng chữ thường trong CSDL. */
export function sealJson(value: unknown, own?: string): string {
  const k = key(own);
  if (!k) throw new Error('Chưa đặt INTEGRATION_SECRET');
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', k, iv);
  const data = Buffer.concat([c.update(JSON.stringify(value), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), data]).toString('base64');
}

/** Giải mã; sai khóa hoặc dữ liệu bị sửa thì ném lỗi. */
export function openJson<T>(sealed: string, own?: string): T {
  const k = key(own);
  if (!k) throw new Error('Chưa đặt INTEGRATION_SECRET');
  const b = Buffer.from(sealed, 'base64');
  const d = createDecipheriv('aes-256-gcm', k, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return JSON.parse(Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8'));
}
