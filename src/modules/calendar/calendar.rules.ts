import { createHash } from 'crypto';

export const DEFAULT_MINUTES = 30;

export interface ActivityRow {
  id: string;
  activityType: string;
  subject: string;
  description?: string | null;
  location?: string | null;
  dueAt: Date;
  durationMinutes?: number | null;
  customerName?: string | null;
}
export interface EventBody {
  title: string;
  description: string;
  location: string;
  start: Date;
  end: Date;
}

const LABEL: Record<string, string> = {
  call: 'Gọi điện',
  meeting: 'Gặp mặt',
  visit: 'Ghé thăm',
  email: 'Email',
  task: 'Việc',
};

/** Nội dung sự kiện. Không đưa số điện thoại của khách ra lịch ngoài. */
export function toEvent(a: ActivityRow, url: string): EventBody {
  const start = new Date(a.dueAt);
  return {
    title: `${LABEL[a.activityType] ?? 'Việc'}: ${a.subject}`,
    description: [a.customerName && `Khách: ${a.customerName}`, a.description, url]
      .filter(Boolean)
      .join('\n'),
    location: a.location ?? '',
    start,
    end: new Date(start.getTime() + (a.durationMinutes || DEFAULT_MINUTES) * 60_000),
  };
}

export const hashOf = (e: EventBody) =>
  createHash('sha256').update(JSON.stringify(e)).digest('hex');

export interface Link {
  startAt?: Date | null;
  endAt?: Date | null;
}

/**
 * Giờ trên lịch ngoài có thay cho giờ trong CRM không.
 * Hai bên cùng đổi thì giữ giờ trong CRM.
 */
export function pulledTime(
  link: Link,
  ext: { start: Date; end: Date },
  crm: { dueAt: Date | null; durationMinutes?: number | null },
): { dueAt: Date; durationMinutes: number } | null {
  if (!link.startAt || !link.endAt || !crm.dueAt) return null;
  const same = (a: Date, b: Date) => a.getTime() === b.getTime();
  if (same(link.startAt, ext.start) && same(link.endAt, ext.end)) return null;
  const crmEnd = new Date(crm.dueAt.getTime() + (crm.durationMinutes || DEFAULT_MINUTES) * 60_000);
  if (!same(crm.dueAt, link.startAt) || !same(crmEnd, link.endAt)) return null;
  const minutes = Math.round((ext.end.getTime() - ext.start.getTime()) / 60_000);
  return { dueAt: ext.start, durationMinutes: Math.max(1, minutes) };
}
