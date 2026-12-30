import { createHash, createHmac, timingSafeEqual } from 'crypto';
import { InboxAttachment } from '~/entities';

const HOUR = 3600_000;

/** Sự kiện đã đưa về một dạng chung, không phụ thuộc nền tảng. */
export interface InboundEvent {
  kind: 'message' | 'lead';
  channelType: 'facebook' | 'zalo';
  /** Mã trang hoặc mã OA. */
  accountId: string;
  key: string;
  userId?: string;
  direction?: 'in' | 'out';
  messageId?: string;
  text?: string;
  attachments?: InboxAttachment[];
  at: number;
  leadId?: string;
  formId?: string;
}

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Facebook ký HMAC SHA-256 trên thân gốc bằng App Secret. */
export function verifyFacebook(raw: Buffer | undefined, header: unknown, appSecret?: string) {
  if (!raw || !appSecret || typeof header !== 'string') return false;
  return same(header, `sha256=${createHmac('sha256', appSecret).update(raw).digest('hex')}`);
}

/** Zalo: mac = sha256(appId + thân gốc + timestamp + khóa OA). */
export function verifyZalo(
  raw: Buffer | undefined,
  header: unknown,
  body: any,
  appId?: string,
  secret?: string,
) {
  if (!raw || !appId || !secret || typeof header !== 'string') return false;
  const mac = createHash('sha256')
    .update(appId)
    .update(raw)
    .update(String(body?.timestamp ?? ''))
    .update(secret)
    .digest('hex');
  return same(header.replace(/^mac=/, ''), mac);
}

const link = (u: unknown) => (typeof u === 'string' && /^https?:\/\//i.test(u) ? u : undefined);

export function parseFacebook(body: any): InboundEvent[] {
  if (body?.object !== 'page') return [];
  const out: InboundEvent[] = [];
  for (const e of Array.isArray(body.entry) ? body.entry : []) {
    for (const m of Array.isArray(e.messaging) ? e.messaging : []) {
      const msg = m.message;
      const text = msg?.text ?? m.postback?.title;
      const mid = msg?.mid ?? m.postback?.mid;
      if (!mid || msg?.is_deleted) continue;
      const echo = !!msg?.is_echo;
      out.push({
        kind: 'message',
        channelType: 'facebook',
        accountId: String(e.id),
        key: `fb:${mid}`,
        userId: String(echo ? m.recipient?.id : m.sender?.id),
        direction: echo ? 'out' : 'in',
        messageId: String(mid),
        text: String(text ?? ''),
        attachments: (msg?.attachments ?? []).map((a: any) => ({
          type: String(a.type ?? 'file'),
          url: link(a.payload?.url),
          name: a.payload?.title,
        })),
        at: Number(m.timestamp) || Number(e.time) || Date.now(),
      });
    }
    for (const c of Array.isArray(e.changes) ? e.changes : [])
      if (c.field === 'leadgen' && c.value?.leadgen_id)
        out.push({
          kind: 'lead',
          channelType: 'facebook',
          accountId: String(c.value.page_id ?? e.id),
          key: `fblead:${c.value.leadgen_id}`,
          leadId: String(c.value.leadgen_id),
          formId: c.value.form_id ? String(c.value.form_id) : undefined,
          at: (Number(c.value.created_time) || Date.now() / 1000) * 1000,
        });
  }
  return out;
}

export function parseZalo(body: any): InboundEvent[] {
  const name = String(body?.event_name ?? '');
  const inbound = /^(user|anonymous)_send_/.test(name);
  if ((!inbound && !/^oa_send_/.test(name)) || /_group_/.test(name)) return [];
  const msg = body.message ?? {};
  if (!msg.msg_id) return [];
  const user = inbound ? body.sender?.id : body.recipient?.id;
  const oa = inbound ? body.recipient?.id : body.sender?.id;
  if (!user || !oa) return [];
  return [
    {
      kind: 'message',
      channelType: 'zalo',
      accountId: String(oa),
      key: `zalo:${msg.msg_id}`,
      userId: String(user),
      direction: inbound ? 'in' : 'out',
      messageId: String(msg.msg_id),
      text: String(msg.text ?? ''),
      attachments: (Array.isArray(msg.attachments) ? msg.attachments : []).map((a: any) => ({
        type: String(a.type ?? 'file'),
        url: link(a.payload?.url) ?? link(a.payload?.thumbnail),
        name: a.payload?.name ?? a.payload?.description,
      })),
      at: Number(body.timestamp) || Date.now(),
    },
  ];
}

/**
 * Facebook: trong 24 giờ kể từ tin cuối của khách thì trả lời thường; tới 7 ngày thì phải là người thật trả lời;
 * quá 7 ngày thì không gửi được.
 */
export function facebookWindow(lastInboundAt: Date | null | undefined, now = Date.now()) {
  if (!lastInboundAt) return 'closed' as const;
  const age = now - lastInboundAt.getTime();
  return age < 24 * HOUR ? 'open' : age < 7 * 24 * HOUR ? 'human_agent' : 'closed';
}

/** Số điện thoại Việt Nam đầu tiên khách gõ trong tin. */
export function findPhone(text: string): string | null {
  const m = /(?<![\d.])(?:\+?84|0)(?:[ .-]?\d){8,10}(?!\d)/.exec(text);
  if (!m) return null;
  const d = m[0].replace(/\D/g, '').replace(/^84/, '0');
  return /^0[35789]\d{8}$/.test(d) || /^02\d{9}$/.test(d) ? d : null;
}

const plain = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
const FIELD: [RegExp, 'fullName' | 'phone' | 'email' | 'companyName' | 'jobTitle'][] = [
  [/^(full_name|ho_ten|ho_va_ten|ten|name|ten_cua_ban|ten_khach_hang)$/, 'fullName'],
  [/(phone|dien_thoai|sdt|so_dt|whatsapp)/, 'phone'],
  [/(email|thu_dien_tu)/, 'email'],
  [/(company|cong_ty|doanh_nghiep)/, 'companyName'],
  [/(job_title|chuc_vu|chuc_danh)/, 'jobTitle'],
];

/** Câu trả lời trong biểu mẫu quảng cáo thành thông tin tiềm năng; câu không nhận ra thì đưa vào nhu cầu. */
export function mapLeadFields(fields: { name: string; values?: unknown[] }[]) {
  const out: Record<string, string> = {};
  const rest: string[] = [];
  let first = '';
  let last = '';
  for (const f of fields ?? []) {
    const v = (f.values ?? []).map(String).join(', ').trim();
    if (!v) continue;
    const k = plain(f.name);
    if (k === 'first_name') first = v;
    else if (k === 'last_name') last = v;
    else {
      const hit = FIELD.find(([re, to]) => re.test(k) && !out[to]);
      if (hit) out[hit[1]] = v.slice(0, 255);
      else rest.push(`${f.name.replace(/_/g, ' ')}: ${v}`);
    }
  }
  // Tên Việt đọc họ trước, tên sau.
  out.fullName ||=
    [last, first].filter(Boolean).join(' ') || out.companyName || 'Khách từ Facebook';
  if (out.phone) out.phone = out.phone.replace(/[^\d+]/g, '').slice(0, 20);
  if (out.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) {
    rest.push(`email: ${out.email}`);
    delete out.email;
  }
  if (rest.length) out.need = rest.join('\n').slice(0, 5000);
  return out as {
    fullName: string;
    phone?: string;
    email?: string;
    companyName?: string;
    jobTitle?: string;
    need?: string;
  };
}

export const preview = (text: string, attachments: InboxAttachment[] = []) =>
  (
    text.trim() ||
    ({ image: '[Hình ảnh]', audio: '[Ghi âm]', video: '[Video]', sticker: '[Nhãn dán]' }[
      attachments[0]?.type
    ] ??
      (attachments.length ? '[Tệp đính kèm]' : ''))
  ).slice(0, 300);
