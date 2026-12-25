/** Ngày cuối còn bảo hành: cộng số tháng vào ngày giao; ngày không có trong tháng thì lấy ngày cuối tháng. */
export function warrantyExpiry(deliveredDate: string, months: number): string {
  const [y, m, d] = deliveredDate.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** Các bước của phiếu bảo hành. */
export const CLAIM_FLOW: Record<string, string[]> = {
  received: ['in_repair', 'rejected'],
  in_repair: ['ready', 'rejected'],
  ready: ['returned'],
  rejected: ['returned'],
  returned: [],
};
