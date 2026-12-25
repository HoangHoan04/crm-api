import type { AutomationCondition, AutomationStep } from '~/entities';

export const TRIGGERS = [
  'lead_created',
  'first_order',
  'no_purchase_days',
  'order_delivered',
  'contract_expiring',
  'warranty_expiring',
  'quotation_no_response',
  'manual',
] as const;
/** Sự kiện cần số ngày đi kèm. */
export const TRIGGERS_WITH_DAYS = [
  'no_purchase_days',
  'order_delivered',
  'contract_expiring',
  'warranty_expiring',
  'quotation_no_response',
];
export const CONDITIONS = ['consent', 'customer_type', 'customer_group', 'lead_score_min'] as const;
export const EXITS = ['purchased', 'contacted_by_sales', 'score_reached', 'converted'] as const;
export const STEP_TYPES = ['wait', 'send', 'task', 'score', 'points', 'exit'] as const;

export interface VersionDraft {
  trigger: { type: string; days?: number };
  exitConditions: AutomationCondition[];
  steps: AutomationStep[];
}

/** Kiểm nội dung trước khi phát hành; trả khóa thông báo lỗi hoặc null. */
export function validateVersion(v: VersionDraft): string | null {
  if (TRIGGERS_WITH_DAYS.includes(v.trigger.type) && !(Number(v.trigger.days) > 0))
    return 'automation_trigger_days_required';
  // QT-89: kịch bản nào cũng phải có điều kiện thoát.
  if (!v.exitConditions.length) return 'automation_exit_required';
  if (v.exitConditions.some(x => x.type === 'score_reached' && !(Number(x.value) > 0)))
    return 'automation_exit_score_required';
  if (!v.steps.some(s => !['wait', 'exit'].includes(s.type))) return 'automation_steps_required';
  for (const s of v.steps) {
    if (s.type === 'wait' && !((s.days ?? 0) * 24 + (s.hours ?? 0) > 0))
      return 'automation_wait_required';
    if (s.type === 'send' && (!s.channel || (!s.body?.trim() && !s.abTestId)))
      return 'automation_send_incomplete';
    if (s.type === 'task' && !s.subject?.trim()) return 'automation_task_incomplete';
    if ((s.type === 'score' || s.type === 'points') && !s.delta) return 'automation_delta_required';
  }
  return null;
}

export const waitMs = (s: AutomationStep) => ((s.days ?? 0) * 24 + (s.hours ?? 0)) * 3_600_000;

/** Bước chỉ chạy khi khách có (hoặc không) bấm vào tin gửi trước đó. */
export function shouldRun(onlyIf: string | undefined, clickedLast: boolean): boolean {
  if (onlyIf === 'clicked_last') return clickedLast;
  if (onlyIf === 'not_clicked_last') return !clickedLast;
  return true;
}

/** Thay {{ten}}, {{ma}}… bằng dữ liệu; biến không có thì để trống, không gửi ra dấu ngoặc. */
export const render = (tpl: string, vars: Record<string, string | null | undefined>) =>
  tpl.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => vars[k] ?? '');

/** Chia nhóm A/B cố định theo người: cùng một người luôn nhận cùng một mẫu. */
export function pickVariant(testId: string, subjectId: string): 'A' | 'B' {
  let h = 2166136261;
  for (const c of `${testId}:${subjectId}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  h ^= h >>> 15;
  return h & 1 ? 'B' : 'A';
}

/** Hàm phân phối chuẩn tích lũy (xấp xỉ Abramowitz–Stegun 26.2.17, sai số dưới 1e-7). */
function normalCdf(x: number): number {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989422804 * Math.exp((-x * x) / 2);
  const p =
    d *
    t *
    (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return x > 0 ? 1 - p : p;
}

export interface Arm {
  sent: number;
  success: number;
}

/**
 * QT-93: chỉ kết luận khi cả hai mẫu đủ cỡ đã chốt trước. So sánh hai tỷ lệ bằng kiểm định z hai phía, mức 5%.
 */
export function abResult(a: Arm, b: Arm, sampleSize: number) {
  if (a.sent < sampleSize || b.sent < sampleSize)
    return { ready: false as const, sentA: a.sent, sentB: b.sent };
  const pa = a.success / a.sent;
  const pb = b.success / b.sent;
  const pool = (a.success + b.success) / (a.sent + b.sent);
  const se = Math.sqrt(pool * (1 - pool) * (1 / a.sent + 1 / b.sent));
  const z = se ? (pa - pb) / se : 0;
  const pValue = se ? 2 * (1 - normalCdf(Math.abs(z))) : 1;
  return {
    ready: true as const,
    sentA: a.sent,
    sentB: b.sent,
    rateA: Math.round(pa * 1e4) / 100,
    rateB: Math.round(pb * 1e4) / 100,
    pValue: Math.round(pValue * 1e4) / 1e4,
    winner: (pValue < 0.05 ? (pa > pb ? 'A' : 'B') : 'none') as 'A' | 'B' | 'none',
  };
}

export interface Touch {
  key: string;
  at: Date | string;
}

/** Ghi công doanh thu một đơn cho các lần chạm trước đơn (QT-94). Tổng luôn đúng bằng doanh thu. */
export function attribute(
  touches: Touch[],
  revenue: number,
  model: 'first' | 'last' | 'even',
): Record<string, number> {
  if (!touches.length) return {};
  const t = [...touches].sort((a, b) => +new Date(a.at) - +new Date(b.at));
  if (model === 'first') return { [t[0].key]: revenue };
  if (model === 'last') return { [t[t.length - 1].key]: revenue };
  const out: Record<string, number> = {};
  const share = Math.floor(revenue / t.length);
  t.forEach((x, i) => {
    out[x.key] =
      (out[x.key] ?? 0) + (i === t.length - 1 ? revenue - share * (t.length - 1) : share);
  });
  return out;
}
