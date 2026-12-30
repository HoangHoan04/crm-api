import axios from 'axios';
import { ProviderError } from './facebook';

export interface ZaloToken {
  accessToken: string;
  refreshToken: string;
  /** Mốc hết hạn, tính bằng mili giây. */
  expiresAt: number;
}

const OPENAPI = () => process.env.ZALO_OPENAPI_URL || 'https://openapi.zalo.me';
const OAUTH = () => process.env.ZALO_OAUTH_URL || 'https://oauth.zaloapp.com';

/** Zalo trả lỗi trong thân với mã HTTP 200. */
async function call(method: 'GET' | 'POST', path: string, token: string, params?: any, data?: any) {
  let body: any;
  try {
    const r = await axios.request({
      method,
      url: OPENAPI() + path,
      params,
      data,
      headers: { access_token: token },
      timeout: 10_000,
      validateStatus: () => true,
    });
    body = r.data;
  } catch {
    throw new ProviderError('Không gọi được Zalo', false, true);
  }
  if (!body || typeof body !== 'object' || body.error === undefined)
    throw new ProviderError('Zalo trả lời không đúng dạng', false, true);
  if (body.error !== 0)
    // -216: mã truy cập sai hoặc hết hạn; -32: gọi quá nhiều.
    throw new ProviderError(
      `Zalo: ${body.message || 'lỗi không rõ'} (${body.error})`.slice(0, 450),
      body.error === -216 || body.error === -124,
      body.error === -32,
    );
  return body.data;
}

async function token(form: Record<string, string>): Promise<ZaloToken> {
  let d: any;
  try {
    const r = await axios.post(
      `${OAUTH()}/v4/oa/access_token`,
      new URLSearchParams({ app_id: process.env.ZALO_APP_ID || '', ...form }),
      {
        headers: { secret_key: process.env.ZALO_APP_SECRET || '' },
        timeout: 10_000,
        validateStatus: () => true,
      },
    );
    d = r.data;
  } catch {
    throw new ProviderError('Không gọi được Zalo', false, true);
  }
  if (!d?.access_token)
    throw new ProviderError(
      `Zalo không cấp mã truy cập: ${d?.error_description || d?.error_name || d?.error || ''}`.slice(
        0,
        450,
      ),
      true,
    );
  return {
    accessToken: d.access_token,
    refreshToken: d.refresh_token,
    expiresAt: Date.now() + (Number(d.expires_in) || 3600) * 1000,
  };
}

export const zalo = {
  authorizeUrl: (redirectUri: string, state: string) =>
    `${OAUTH()}/v4/oa/permission?${new URLSearchParams({
      app_id: process.env.ZALO_APP_ID || '',
      redirect_uri: redirectUri,
      state,
    })}`,
  exchange: (code: string) => token({ grant_type: 'authorization_code', code }),
  /** Mã làm mới chỉ dùng được một lần: phải lưu mã mới trả về ngay. */
  refresh: (refreshToken: string) =>
    token({ grant_type: 'refresh_token', refresh_token: refreshToken }),
  oa: async (t: string) => {
    const d = await call('GET', '/v2.0/oa/getoa', t);
    return { id: String(d.oa_id), name: String(d.name) };
  },
  profile: async (userId: string, t: string) => {
    const d = await call('GET', '/v3.0/oa/user/detail', t, {
      data: JSON.stringify({ user_id: userId }),
    });
    return { name: String(d?.display_name ?? ''), avatar: (d?.avatar as string) || null };
  },
  send: async (userId: string, t: string, text: string) => {
    const d = await call('POST', '/v3.0/oa/message/cs', t, undefined, {
      recipient: { user_id: userId },
      message: { text },
    });
    return String(d.message_id);
  },
};
