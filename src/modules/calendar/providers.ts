import axios from 'axios';
import { ProviderError } from '../inbox/providers/facebook';
import { EventBody } from './calendar.rules';

export interface CalendarToken {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}
export interface ChangedEvent {
  externalId: string;
  deleted: boolean;
  /** Trống khi sự kiện đã xóa hoặc đã đổi thành cả ngày. */
  start?: Date;
  end?: Date;
}
export interface CalendarProvider {
  missing(): string[];
  authorizeUrl(state: string, redirect: string): string;
  exchange(code: string, redirect: string): Promise<CalendarToken>;
  refresh(refreshToken: string): Promise<CalendarToken>;
  email(token: string): Promise<string>;
  /** `key` cố định cho mỗi lần tạo, để gọi lại không sinh hai sự kiện. */
  create(token: string, key: string, e: EventBody): Promise<string>;
  /** false: sự kiện không còn trên lịch. */
  update(token: string, id: string, e: EventBody): Promise<boolean>;
  remove(token: string, id: string): Promise<void>;
  changes(token: string, since: Date): Promise<ChangedEvent[]>;
}

const env = (k: string) => process.env[k] || '';

async function http(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  url: string,
  token: string,
  data?: unknown,
  headers: Record<string, string> = {},
): Promise<{ status: number; data: any }> {
  let r: { status: number; data: any };
  try {
    r = await axios.request({
      method,
      url,
      data,
      headers: { Authorization: `Bearer ${token}`, ...headers },
      timeout: 15_000,
      validateStatus: () => true,
    });
  } catch {
    throw new ProviderError('Không gọi được dịch vụ lịch', false, true);
  }
  if (r.status < 400 || [404, 409, 410].includes(r.status)) return r;
  const msg = r.data?.error?.message || `lỗi ${r.status}`;
  const reason = r.data?.error?.errors?.[0]?.reason ?? '';
  throw new ProviderError(
    `Lịch: ${msg}`.slice(0, 450),
    r.status === 401,
    r.status === 429 || r.status >= 500 || /rateLimit|quota/i.test(reason),
  );
}
const need = (r: { status: number; data: any }) => {
  if (r.status >= 400)
    throw new ProviderError(`Lịch: ${r.data?.error?.message || `lỗi ${r.status}`}`.slice(0, 450));
  return r.data;
};

async function token(url: string, form: Record<string, string>, old = ''): Promise<CalendarToken> {
  let r: { status: number; data: any };
  try {
    r = await axios.post(url, new URLSearchParams(form), {
      timeout: 15_000,
      validateStatus: () => true,
    });
  } catch {
    throw new ProviderError('Không gọi được dịch vụ lịch', false, true);
  }
  const d = r.data;
  if (!d?.access_token)
    throw new ProviderError(
      `Cấp quyền lịch: ${d?.error_description || d?.error || r.status}`.slice(0, 450),
      d?.error === 'invalid_grant' || d?.error === 'interaction_required',
      r.status >= 500 || r.status === 429,
    );
  const refreshToken = d.refresh_token || old;
  if (!refreshToken) throw new ProviderError('Nhà cung cấp không trả mã làm mới', true);
  return {
    accessToken: d.access_token,
    refreshToken,
    expiresAt: Date.now() + Number(d.expires_in || 3600) * 1000,
  };
}

const G_API = () => env('GOOGLE_API_URL') || 'https://www.googleapis.com';
const G_TOKEN = () => env('GOOGLE_TOKEN_URL') || 'https://oauth2.googleapis.com/token';
const G_EVENTS = () => `${G_API()}/calendar/v3/calendars/primary/events`;
const gBody = (e: EventBody) => ({
  summary: e.title,
  description: e.description,
  location: e.location,
  start: { dateTime: e.start.toISOString() },
  end: { dateTime: e.end.toISOString() },
  extendedProperties: { private: { thohoCrm: '1' } },
});
const gApp = () => ({
  client_id: env('GOOGLE_CLIENT_ID'),
  client_secret: env('GOOGLE_CLIENT_SECRET'),
});

const google: CalendarProvider = {
  missing: () => ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].filter(k => !env(k)),
  authorizeUrl: (state, redirect) =>
    `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({
      client_id: env('GOOGLE_CLIENT_ID'),
      redirect_uri: redirect,
      response_type: 'code',
      scope: 'openid email https://www.googleapis.com/auth/calendar.events',
      // Phải hỏi lại sự đồng ý thì Google mới trả mã làm mới ở lần nối sau.
      access_type: 'offline',
      prompt: 'consent',
      state,
    })}`,
  exchange: (code, redirect) =>
    token(G_TOKEN(), {
      ...gApp(),
      code,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
    }),
  refresh: rt =>
    token(G_TOKEN(), { ...gApp(), refresh_token: rt, grant_type: 'refresh_token' }, rt),
  email: async t => need(await http('GET', `${G_API()}/oauth2/v3/userinfo`, t)).email ?? '',
  async create(t, key, e) {
    // Mã sự kiện của Google chỉ nhận chữ a-v và số, nên bỏ gạch nối của uuid là dùng được.
    const id = `crm${key.replace(/-/g, '')}`;
    const r = await http('POST', G_EVENTS(), t, { id, ...gBody(e) });
    if (r.status === 409)
      need(await http('PATCH', `${G_EVENTS()}/${id}`, t, { status: 'confirmed', ...gBody(e) }));
    else need(r);
    return id;
  },
  async update(t, id, e) {
    const r = await http('PATCH', `${G_EVENTS()}/${encodeURIComponent(id)}`, t, gBody(e));
    if (r.status === 404 || r.status === 410) return false;
    need(r);
    return true;
  },
  async remove(t, id) {
    await http('DELETE', `${G_EVENTS()}/${encodeURIComponent(id)}`, t);
  },
  async changes(t, since) {
    const out: ChangedEvent[] = [];
    let page = '';
    for (let i = 0; i < 10; i++) {
      const q = new URLSearchParams({
        updatedMin: since.toISOString(),
        privateExtendedProperty: 'thohoCrm=1',
        showDeleted: 'true',
        maxResults: '250',
        ...(page && { pageToken: page }),
      });
      const d = need(await http('GET', `${G_EVENTS()}?${q}`, t));
      for (const e of d.items ?? [])
        out.push({
          externalId: e.id,
          deleted: e.status === 'cancelled',
          ...(e.start?.dateTime &&
            e.end?.dateTime && {
              start: new Date(e.start.dateTime),
              end: new Date(e.end.dateTime),
            }),
        });
      page = d.nextPageToken || '';
      if (!page) return out;
    }
    throw new ProviderError('Lịch có quá nhiều thay đổi, sẽ đọc tiếp lần sau', false, true);
  },
};

const M_API = () => env('MS_GRAPH_URL') || 'https://graph.microsoft.com/v1.0';
const M_LOGIN = () =>
  `${env('MS_LOGIN_URL') || 'https://login.microsoftonline.com'}/${env('MS_TENANT') || 'common'}/oauth2/v2.0`;
const M_SCOPE = 'offline_access User.Read Calendars.ReadWrite';
// Mã sự kiện của Outlook đổi khi chuyển lịch, trừ khi xin mã cố định.
const M_HEAD = { Prefer: 'IdType="ImmutableId", outlook.timezone="UTC"' };
const mTime = (d: Date) => ({ dateTime: d.toISOString().slice(0, 19), timeZone: 'UTC' });
const mDate = (v: { dateTime: string }) => new Date(`${v.dateTime.slice(0, 19)}Z`);
const mBody = (e: EventBody) => ({
  subject: e.title,
  body: { contentType: 'text', content: e.description },
  location: { displayName: e.location },
  start: mTime(e.start),
  end: mTime(e.end),
});
const mApp = () => ({
  client_id: env('MS_CLIENT_ID'),
  client_secret: env('MS_CLIENT_SECRET'),
  scope: M_SCOPE,
});

const outlook: CalendarProvider = {
  missing: () => ['MS_CLIENT_ID', 'MS_CLIENT_SECRET'].filter(k => !env(k)),
  authorizeUrl: (state, redirect) =>
    `${M_LOGIN()}/authorize?${new URLSearchParams({
      client_id: env('MS_CLIENT_ID'),
      redirect_uri: redirect,
      response_type: 'code',
      response_mode: 'query',
      scope: M_SCOPE,
      prompt: 'select_account',
      state,
    })}`,
  exchange: (code, redirect) =>
    token(`${M_LOGIN()}/token`, {
      ...mApp(),
      code,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
    }),
  refresh: rt =>
    token(`${M_LOGIN()}/token`, { ...mApp(), refresh_token: rt, grant_type: 'refresh_token' }, rt),
  async email(t) {
    const d = need(await http('GET', `${M_API()}/me?$select=mail,userPrincipalName`, t));
    return d.mail || d.userPrincipalName || '';
  },
  async create(t, key, e) {
    const body = { ...mBody(e), transactionId: key };
    return need(await http('POST', `${M_API()}/me/events`, t, body, M_HEAD)).id;
  },
  async update(t, id, e) {
    const r = await http(
      'PATCH',
      `${M_API()}/me/events/${encodeURIComponent(id)}`,
      t,
      mBody(e),
      M_HEAD,
    );
    if (r.status === 404 || r.status === 410) return false;
    need(r);
    return true;
  },
  async remove(t, id) {
    await http('DELETE', `${M_API()}/me/events/${encodeURIComponent(id)}`, t, undefined, M_HEAD);
  },
  /** Outlook không báo sự kiện đã xóa ở đây; lần cập nhật sau sẽ biết. */
  async changes(t, since) {
    const out: ChangedEvent[] = [];
    let url = `${M_API()}/me/events?${new URLSearchParams({
      $filter: `lastModifiedDateTime ge ${since.toISOString()}`,
      $select: 'id,start,end,isAllDay',
      $top: '100',
    })}`;
    for (let i = 0; i < 20; i++) {
      const d = need(await http('GET', url, t, undefined, M_HEAD));
      for (const e of d.value ?? [])
        out.push({
          externalId: e.id,
          deleted: false,
          ...(!e.isAllDay && { start: mDate(e.start), end: mDate(e.end) }),
        });
      const next: string = d['@odata.nextLink'] || '';
      if (!next) return out;
      // Chỉ đi tiếp trong đúng máy chủ đang gọi, vì có gửi kèm mã truy cập.
      if (new URL(next).origin !== new URL(M_API()).origin)
        throw new ProviderError('Đường dẫn trang sau không hợp lệ');
      url = next;
    }
    throw new ProviderError('Lịch có quá nhiều thay đổi, sẽ đọc tiếp lần sau', false, true);
  },
};

export const PROVIDERS: Record<string, CalendarProvider> = { google, outlook };
