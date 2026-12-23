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
