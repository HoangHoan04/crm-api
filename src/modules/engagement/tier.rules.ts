export interface Tier {
  id: string;
  minRevenue: number;
}

export type TierMove = 'up' | 'down' | 'keep' | 'renew';

/**
 * Xét hạng: lên hạng ngay khi đủ doanh số; xuống hạng chỉ khi đã hết thời gian giữ hạng.
 * `tiers` xếp theo doanh số tối thiểu tăng dần.
 */
export function decideTier(
  tiers: Tier[],
  revenue: number,
  currentId: string | null | undefined,
  holdUntil: string | null | undefined,
  today: string,
): { tierId: string | null; move: TierMove } {
  const at = (id?: string | null) => tiers.findIndex(t => t.id === id);
  let target = -1;
  tiers.forEach((t, i) => {
    if (revenue >= t.minRevenue) target = i;
  });
  const cur = at(currentId);
  const id = target < 0 ? null : tiers[target].id;
  if (target > cur) return { tierId: id, move: 'up' };
  // Hạng cũ đã bị xóa khỏi danh sách thì xếp lại ngay.
  if (currentId && cur < 0) return { tierId: id, move: 'down' };
  if (cur < 0) return { tierId: null, move: 'keep' };
  const over = !holdUntil || today > holdUntil;
  if (!over) return { tierId: currentId!, move: 'keep' };
  return target === cur ? { tierId: id, move: 'renew' } : { tierId: id, move: 'down' };
}

/** Doanh số còn thiếu để lên hạng kế tiếp. */
export function nextTier(tiers: Tier[], revenue: number, currentId?: string | null) {
  const cur = tiers.findIndex(t => t.id === currentId);
  const next = tiers.slice(cur + 1).find(t => t.minRevenue > revenue);
  return next
    ? { id: next.id, missing: Math.round((next.minRevenue - revenue) * 100) / 100 }
    : null;
}
