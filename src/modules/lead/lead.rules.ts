/** Các chuyển trạng thái hợp lệ của tiềm năng (NV-02). */
export const LEAD_TRANSITIONS: Record<string, string[]> = {
  new: ['contacted', 'qualified', 'nurturing', 'disqualified', 'converted'],
  contacted: ['qualified', 'nurturing', 'disqualified', 'converted'],
  qualified: ['nurturing', 'disqualified', 'converted'],
  nurturing: ['contacted', 'qualified', 'disqualified', 'converted'],
  disqualified: ['contacted'],
  converted: [],
};

export function canTransition(from: string, to: string): boolean {
  return (LEAD_TRANSITIONS[from] ?? []).includes(to);
}

/** QT-15: hạn liên hệ lần đầu = lúc giao + số giờ cấu hình. */
export function firstContactDue(assignedAt: Date, hours: number): Date {
  return new Date(assignedAt.getTime() + hours * 3600 * 1000);
}

// ---------- Chấm điểm (NV-02) ----------
/** Dấu hiệu chấm điểm; số điểm nằm ở bảng lead_scoring_rules để doanh nghiệp tự chỉnh. */
export const LEAD_SIGNALS = [
  'target_industry',
  'decision_maker',
  'quote_requested',
  'timeline_3m',
  'no_response_3',
  'bad_contact',
] as const;

export const DEFAULT_SIGNAL_POINTS: Record<string, number> = {
  target_industry: 20,
  decision_maker: 20,
  quote_requested: 30,
  timeline_3m: 20,
  no_response_3: -20,
  bad_contact: -50,
};

/** Tổng điểm 0–100 từ các dấu hiệu cộng điểm thêm. */
export function leadScore(signals: string[], points: Record<string, number>, bonus = 0): number {
  const sum = [...new Set(signals)].reduce((s, k) => s + (points[k] ?? 0), 0) + bonus;
  return Math.min(100, Math.max(0, Math.round(sum)));
}

/** Từ 60 là nóng, 30–59 là ấm, dưới 30 là lạnh. */
export const ratingOf = (score: number): 'hot' | 'warm' | 'cold' =>
  score >= 60 ? 'hot' : score >= 30 ? 'warm' : 'cold';

// ---------- Phân người phụ trách (NV-02 bước 3) ----------
export interface AssignCriteria {
  leadSourceId?: string | null;
  territoryId?: string | null;
  productId?: string | null;
}

/** Tiêu chí bỏ trống ở quy tắc thì khớp mọi tiềm năng. */
export function ruleMatches(rule: AssignCriteria, lead: AssignCriteria): boolean {
  return (['leadSourceId', 'territoryId', 'productId'] as const).every(
    k => !rule[k] || rule[k] === lead[k],
  );
}

/** Xoay vòng: người kế tiếp sau người được giao gần nhất, bỏ người không còn nhận việc. */
export function nextRoundRobin(
  ids: string[],
  last: string | null | undefined,
  eligible: Set<string>,
): string | null {
  if (!ids.length) return null;
  const start = last ? ids.indexOf(last) + 1 : 0;
  for (let i = 0; i < ids.length; i++) {
    const id = ids[(start + i) % ids.length];
    if (eligible.has(id)) return id;
  }
  return null;
}

/** Người ít việc nhất; bằng nhau thì theo thứ tự trong quy tắc. */
export function leastBusy(
  ids: string[],
  load: Record<string, number>,
  eligible: Set<string>,
): string | null {
  const ok = ids.filter(id => eligible.has(id));
  if (!ok.length) return null;
  return ok.reduce((best, id) => ((load[id] ?? 0) < (load[best] ?? 0) ? id : best), ok[0]);
}
