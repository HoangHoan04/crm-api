/**
 * CRM-07: quy tắc gửi tin và hạn xử lý yêu cầu dữ liệu cá nhân, viết thuần để kiểm thử.
 * Nguồn: Nghị định 91/2020 (Điều 13), Luật 91/2025, Nghị định 356/2025 (Điều 5).
 */

export const SUBJECT_TYPES = ['customer', 'contact', 'lead'] as const;
export const CHANNELS = ['sms', 'call', 'email', 'zalo'] as const;
export const PURPOSES = ['marketing', 'service'] as const;
export const CONSENT_SOURCES = [
  'web_form',
  'phone',
  'paper',
  'in_store',
  'app',
  'email_reply',
  'import',
] as const;

export type BlockReason =
  | 'no_address'
  | 'revoked'
  | 'no_consent'
  | 'do_not_contact'
  | 'open_complaint'
  | 'outside_hours'
  | 'limit_24h'
  | 'provider_error';

/** Chặn tạm thời: để chờ lượt sau. Còn lại là chặn hẳn với người này. */
export const SOFT_BLOCKS: BlockReason[] = ['outside_hours', 'limit_24h', 'provider_error'];

export interface RuleWindow {
  maxPer24h: number;
  allowedFrom?: string | null;
  allowedTo?: string | null;
}

export interface SendCheckInput {
  purpose: string;
  address?: string | null;
  consentStatus?: 'granted' | 'revoked' | string | null;
  onDoNotContact: boolean;
  openComplaint: boolean;
  sentLast24h: number;
  rule?: RuleWindow | null;
  now: Date;
  timezone?: string;
}

/** Giờ phút địa phương dạng "HH:mm". */
export function localHm(now: Date, timezone = 'Asia/Ho_Chi_Minh'): string {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const h = p.find(x => x.type === 'hour')!.value;
  const m = p.find(x => x.type === 'minute')!.value;
  return `${h}:${m}`;
}

/** true nếu hm nằm trong [from, to) — giờ kết thúc không tính, VD 22:00 là ngoài giờ. */
export function inWindow(hm: string, from?: string | null, to?: string | null): boolean {
  if (!from || !to) return true;
  return hm >= from && hm < to;
}

/**
 * Có được gửi tin này không (QT-09, QT-10, QT-49, QT-59, QT-60).
 * Tin phục vụ giao dịch (service) không cần đồng ý quảng cáo và không bị giới hạn số lần,
 * nhưng vẫn cần địa chỉ và không gửi cho người đã rút đồng ý với chính mục đích đó.
 */
export function checkSend(i: SendCheckInput): { allowed: boolean; reason?: BlockReason } {
  if (!i.address) return { allowed: false, reason: 'no_address' };
  if (i.consentStatus === 'revoked') return { allowed: false, reason: 'revoked' };
  if (i.purpose !== 'marketing') return { allowed: true };
  if (i.consentStatus !== 'granted') return { allowed: false, reason: 'no_consent' };
  if (i.onDoNotContact) return { allowed: false, reason: 'do_not_contact' };
  if (i.openComplaint) return { allowed: false, reason: 'open_complaint' };
  if (i.rule) {
    if (!inWindow(localHm(i.now, i.timezone), i.rule.allowedFrom, i.rule.allowedTo))
      return { allowed: false, reason: 'outside_hours' };
    if (i.sentLast24h >= i.rule.maxPer24h) return { allowed: false, reason: 'limit_24h' };
  }
  return { allowed: true };
}

/** Kênh gửi qua số điện thoại hay email. */
export const addressKind = (channel: string): 'phone' | 'email' =>
  channel === 'email' ? 'email' : 'phone';

// ---------- Yêu cầu của chủ thể dữ liệu ----------

export const DSR_TYPES = [
  'withdraw',
  'restrict',
  'object',
  'access',
  'correct',
  'copy',
  'delete',
] as const;
export type DsrType = (typeof DSR_TYPES)[number];

/** Nhóm theo bảng hạn của Nghị định 356/2025: [hạn thường, hạn khi có bên xử lý/bên thứ ba, gia hạn tối đa] (ngày). */
export const DSR_DEADLINES: Record<'withdraw' | 'access' | 'delete', [number, number, number]> = {
  withdraw: [15, 20, 15],
  access: [10, 15, 10],
  delete: [20, 30, 20],
};

export function dsrGroup(t: string): keyof typeof DSR_DEADLINES {
  if (t === 'delete') return 'delete';
  if (t === 'access' || t === 'correct' || t === 'copy') return 'access';
  return 'withdraw';
}

/** Hạn hoàn thành (ngày lịch kể từ lúc nhận). */
export function dsrDueAt(type: string, receivedAt: Date, involvesProcessor: boolean): Date {
  const [normal, withProcessor] = DSR_DEADLINES[dsrGroup(type)];
  const days = involvesProcessor ? withProcessor : normal;
  return new Date(receivedAt.getTime() + days * 86_400_000);
}

export const dsrMaxExtensionDays = (type: string) => DSR_DEADLINES[dsrGroup(type)][2];

/** Hạn phản hồi đầu tiên: 2 ngày làm việc = 2 × giờ làm của một ngày theo lịch. */
export const DSR_ACK_WORKING_DAYS = 2;
