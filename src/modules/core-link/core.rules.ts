import { createHash, randomBytes } from 'crypto';

export interface CoreConfig {
  /** Địa chỉ công khai của Core, cũng là `iss` của token. */
  url: string;
  /** Địa chỉ máy chủ gọi máy chủ. */
  internalUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

const trim = (v?: string) => (v ?? '').trim().replace(/\/+$/, '');

/** Thiếu địa chỉ, mã hoặc khóa là coi như chưa bật; CRM chạy như trước. */
export function coreConfig(env: NodeJS.ProcessEnv = process.env): CoreConfig | null {
  const url = trim(env.CORE_URL);
  const clientId = (env.CORE_CLIENT_ID ?? '').trim();
  const clientSecret = (env.CORE_CLIENT_SECRET ?? '').trim();
  if (!url || !clientId || !clientSecret) return null;
  return {
    url,
    internalUrl: trim(env.CORE_INTERNAL_URL) || url,
    clientId,
    clientSecret,
    redirectUri:
      (env.CORE_REDIRECT_URI ?? '').trim() || `${trim(env.PUBLIC_BASE_URL)}/api/auth/core/callback`,
  };
}

export const adminWebUrl = () => trim(process.env.ADMIN_WEB_URL) || 'http://localhost:3056';

/** Chỉ nhận đường dẫn nội bộ, để không ai mượn trang đăng nhập đưa người dùng sang trang khác. */
export function safeReturnUrl(v?: string | null): string {
  if (!v || !/^\/(?![/\\])/.test(v) || /[\\\u0000-\u001f]/.test(v)) return '/';
  return v.slice(0, 500);
}

export const randomToken = () => randomBytes(32).toString('base64url');
export const s256 = (v: string) => createHash('sha256').update(v).digest('base64url');

/** Kết quả đăng nhập trong token của Core. */
export interface CoreIdentity {
  sub: string;
  sid?: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
}

export type CoreStatus = 'ACTIVE' | 'LOCKED' | 'DISABLED';
/** Khóa mới khi Core báo khác ACTIVE; chỉ mở lại khi chính Core đã khóa, không mở người bị khóa ở CRM. */
export function lockChange(
  status: string,
  user: { isActive: boolean; coreLocked: boolean },
): 'lock' | 'unlock' | null {
  if (status !== 'ACTIVE') return user.isActive || !user.coreLocked ? 'lock' : null;
  return user.coreLocked ? 'unlock' : null;
}

/**
 * Vai trò cần thêm và cần gỡ. `wanted = null` là không đụng vào.
 * Chỉ gỡ vai trò Core đã gán, giữ vai trò gán tay.
 */
export function roleChanges(
  wanted: string[] | null | undefined,
  current: { code: string; fromCore: boolean }[],
  known: string[],
) {
  if (!wanted) return { add: [], remove: [], unknown: [] };
  const want = [...new Set(wanted)];
  const has = new Set(current.map(c => c.code));
  return {
    add: want.filter(c => known.includes(c) && !has.has(c)),
    remove: current.filter(c => c.fromCore && !want.includes(c.code)).map(c => c.code),
    unknown: want.filter(c => !known.includes(c)),
  };
}
