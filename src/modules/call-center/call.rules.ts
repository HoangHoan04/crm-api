export const CALL_OUTCOMES = [
  'reached',
  'no_answer',
  'wrong_number',
  'callback',
  'refused',
] as const;

export interface PhoneMatch {
  subjectType: 'customer' | 'contact' | 'lead';
  subjectId: string;
  name: string;
  customerId: string | null;
  ownerEmployeeId: string | null;
}

/**
 * QT-85: một số khớp nhiều khách thì không tự gắn. Khách và người liên hệ của chính khách đó tính là một;
 * ưu tiên hồ sơ người liên hệ vì biết đích danh ai đang gọi.
 */
export function resolveMatch(matches: PhoneMatch[]): { count: number; auto: PhoneMatch | null } {
  const parties = new Map<string, PhoneMatch[]>();
  for (const m of matches) {
    const key = m.customerId ? `c:${m.customerId}` : `l:${m.subjectId}`;
    parties.set(key, [...(parties.get(key) ?? []), m]);
  }
  if (parties.size !== 1) return { count: parties.size, auto: null };
  const [group] = parties.values();
  const contacts = group.filter(m => m.subjectType === 'contact');
  return {
    count: 1,
    auto:
      contacts.length === 1
        ? contacts[0]
        : (group.find(m => m.subjectType === 'customer') ?? group[0]),
  };
}

export interface AgentLite {
  employeeId: string;
  extension: string;
  groupCode: string;
  presence: string;
}

/** Chuyển tới người phụ trách; người này bận hoặc vắng thì chuyển nhóm. */
export function routeCall(
  ownerId: string | null,
  agents: AgentLite[],
  defaultGroup: string,
): { extensions: string[]; group: string; reason: 'owner' | 'group' | 'nobody' } {
  const owner = agents.find(a => a.employeeId === ownerId);
  if (owner?.presence === 'available')
    return { extensions: [owner.extension], group: owner.groupCode, reason: 'owner' };
  const group = owner?.groupCode ?? defaultGroup;
  const free = agents.filter(a => a.groupCode === group && a.presence === 'available');
  return {
    extensions: free.map(a => a.extension),
    group,
    reason: free.length ? 'group' : 'nobody',
  };
}

export interface CallStat {
  direction: string;
  status: string;
  startedAt: Date | string;
  answeredAt?: Date | string | null;
  endedAt?: Date | string | null;
  wrapSeconds: number;
  outcome?: string | null;
  resolvedFirstCall?: boolean | null;
}

const sec = (a?: Date | string | null, b?: Date | string | null) =>
  a && b ? Math.max(0, (new Date(b).getTime() - new Date(a).getTime()) / 1000) : 0;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** Năm chỉ số tổng đài của NV-15. Thời gian giữ máy đã nằm trong khoảng từ lúc nghe đến lúc kết thúc. */
export function callKpis(calls: CallStat[], answerThresholdSeconds: number) {
  const inbound = calls.filter(c => c.direction === 'inbound' && c.endedAt);
  const missed = inbound.filter(c => !c.answeredAt);
  const inTime = inbound.filter(
    c => c.answeredAt && sec(c.startedAt, c.answeredAt) <= answerThresholdSeconds,
  );
  const answered = calls.filter(c => c.answeredAt && c.endedAt);
  const handle = answered.reduce((s, c) => s + sec(c.answeredAt, c.endedAt) + c.wrapSeconds, 0);
  const requests = calls.filter(
    c =>
      c.direction === 'inbound' &&
      c.resolvedFirstCall !== null &&
      c.resolvedFirstCall !== undefined,
  );
  const outbound = calls.filter(c => c.direction === 'outbound' && c.outcome);
  const reached = outbound.filter(c => ['reached', 'callback', 'refused'].includes(c.outcome!));
  return {
    inbound: inbound.length,
    missed: missed.length,
    missRate: pct(missed.length, inbound.length),
    serviceLevel: pct(inTime.length, inbound.length),
    avgHandleSeconds: answered.length ? Math.round(handle / answered.length) : null,
    firstCallResolution: pct(requests.filter(c => c.resolvedFirstCall).length, requests.length),
    outbound: outbound.length,
    reached: reached.length,
    contactRate: pct(reached.length, outbound.length),
  };
}
