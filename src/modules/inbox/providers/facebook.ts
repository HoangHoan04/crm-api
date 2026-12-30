import axios, { AxiosError } from 'axios';
import { createHmac } from 'crypto';

export class ProviderError extends Error {
  constructor(
    message: string,
    /** Mã truy cập hỏng, phải nối lại. */
    readonly auth = false,
    /** Thử lại sau có thể được. */
    readonly retry = false,
  ) {
    super(message);
  }
}

const base = () =>
  `${process.env.FB_GRAPH_URL || 'https://graph.facebook.com'}/${process.env.FB_GRAPH_VERSION || 'v26.0'}`;

async function call<T = any>(
  method: 'GET' | 'POST',
  path: string,
  token: string,
  params: Record<string, string> = {},
  data?: unknown,
): Promise<T> {
  const secret = process.env.FB_APP_SECRET;
  try {
    const r = await axios.request({
      method,
      url: `${base()}/${path}`,
      params: {
        ...params,
        ...(secret && {
          appsecret_proof: createHmac('sha256', secret).update(token).digest('hex'),
        }),
      },
      headers: { Authorization: `Bearer ${token}` },
      data,
      timeout: 10_000,
    });
    return r.data;
  } catch (e) {
    const x = e as AxiosError<any>;
    const err = x.response?.data?.error;
    if (!err) throw new ProviderError('Không gọi được Facebook', false, true);
    // 190: mã truy cập hỏng; 4, 17, 32, 613: gọi quá nhiều; 1, 2: lỗi tạm thời của Facebook.
    throw new ProviderError(
      `Facebook: ${err.error_user_msg || err.message || 'lỗi không rõ'}`.slice(0, 450),
      err.code === 190,
      [1, 2, 4, 17, 32, 613].includes(err.code),
    );
  }
}

export const facebook = {
  /** Kiểm mã truy cập của trang và lấy tên trang. */
  page: (token: string) =>
    call<{ id: string; name: string }>('GET', 'me', token, { fields: 'id,name' }),

  subscribe: (pageId: string, token: string, fields: string[]) =>
    call('POST', `${pageId}/subscribed_apps`, token, { subscribed_fields: fields.join(',') }),

  profile: async (psid: string, token: string) => {
    const r = await call('GET', psid, token, { fields: 'first_name,last_name,profile_pic' });
    return {
      name: [r.last_name, r.first_name].filter(Boolean).join(' ') || r.name || '',
      avatar: (r.profile_pic as string) || null,
    };
  },

  send: async (pageId: string, token: string, psid: string, text: string, humanAgent: boolean) => {
    const r = await call(
      'POST',
      `${pageId}/messages`,
      token,
      {},
      {
        recipient: { id: psid },
        ...(humanAgent
          ? { messaging_type: 'MESSAGE_TAG', tag: 'HUMAN_AGENT' }
          : { messaging_type: 'RESPONSE' }),
        message: { text },
      },
    );
    return String(r.message_id);
  },

  lead: (leadId: string, token: string) =>
    call<{ id: string; field_data?: { name: string; values: string[] }[]; form_id?: string }>(
      'GET',
      leadId,
      token,
      { fields: 'id,created_time,form_id,field_data' },
    ),
};
