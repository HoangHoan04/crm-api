/** CRM-10: mục tiêu và hoa hồng (NV-11). */
const r2 = (n: number) => Math.round(n * 100) / 100;

/** Tổng tỷ lệ chia trên một đơn = 100% (QT-53). */
export function validateSplits(splits: { employeeId: string; sharePercent: number }[]) {
  if (!splits.length) return 'splits_empty';
  if (new Set(splits.map(s => s.employeeId)).size !== splits.length) return 'splits_duplicate';
  if (splits.some(s => s.sharePercent <= 0)) return 'splits_positive';
  const total = Math.round(splits.reduce((s, x) => s + Number(x.sharePercent), 0) * 100) / 100;
  return total === 100 ? null : 'splits_not_100';
}

/** Tiền thu trước thuế: chia theo tỷ lệ tiền hàng / tổng tiền của hóa đơn (đúng cả khi nhiều thuế suất). */
export const preTaxOf = (allocated: number, invoice: { subtotal: number; total: number }) =>
  Number(invoice.total)
    ? (Number(allocated) * Number(invoice.subtotal)) / Number(invoice.total)
    : 0;

/** Hoa hồng từng người của một khoản thu. Làm tròn từng dòng đến đồng. */
export function commissionLines(
  base: number,
  ratePercent: number,
  splits: { employeeId: string; sharePercent: number }[],
) {
  const total = (base * ratePercent) / 100;
  return splits.map(s => ({
    employeeId: s.employeeId,
    sharePercent: Number(s.sharePercent),
    amount: Math.round((total * Number(s.sharePercent)) / 100),
  }));
}

/** Kỳ của một ngày (YYYY-MM) và kỳ quý (YYYY-Qn). */
export const monthOf = (ymd: string) => ymd.slice(0, 7);
export const quarterOf = (ymd: string) =>
  `${ymd.slice(0, 4)}-Q${Math.floor((Number(ymd.slice(5, 7)) - 1) / 3) + 1}`;

/** Khoảng ngày của kỳ. */
export function periodRange(period: string): { from: string; to: string } {
  const y = Number(period.slice(0, 4));
  if (period[5] === 'Q') {
    const q = Number(period[6]);
    const from = `${y}-${String((q - 1) * 3 + 1).padStart(2, '0')}-01`;
    const end = new Date(Date.UTC(y, q * 3, 0)).toISOString().slice(0, 10);
    return { from, to: end };
  }
  const m = Number(period.slice(5, 7));
  return { from: `${period}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
}

/** Tiến độ: % đạt và % thời gian đã qua để so (đạt 40% khi đã qua 60% thời gian là chậm). */
export function pacing(actual: number, target: number, period: string, today: string) {
  const { from, to } = periodRange(period);
  const total = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  const passed = Math.min(
    Math.max((Date.parse(today) - Date.parse(from)) / 86_400_000 + 1, 0),
    total,
  );
  const achieved = target ? r2((actual / target) * 100) : null;
  const timePercent = r2((passed / total) * 100);
  return {
    achievedPercent: achieved,
    timePercent,
    onTrack: achieved === null ? null : achieved >= timePercent,
  };
}

/** Kỳ ghi nhận cho khoản thu: kỳ của ngày thu, hoặc kỳ mở đầu tiên sau nếu kỳ đó đã khóa (QT-54). */
export function entryPeriod(receivedDate: string, lockedPeriods: Set<string>) {
  let p = monthOf(receivedDate);
  while (lockedPeriods.has(p)) {
    const y = Number(p.slice(0, 4));
    const m = Number(p.slice(5, 7));
    p = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`;
  }
  return p;
}
