/**
 * QT-08: giai đoạn Thắng là 100%, Thua là 0%, giai đoạn mở nằm trong khoảng 0–100.
 * Trả về khóa thông báo lỗi, hoặc null nếu hợp lệ.
 */
export function validateStageProbability(stageType: string, probability: number): string | null {
  if (Number.isNaN(probability) || probability < 0 || probability > 100) {
    return 'stage_probability_range';
  }
  if (stageType === 'won' && probability !== 100) return 'stage_won_must_be_100';
  if (stageType === 'lost' && probability !== 0) return 'stage_lost_must_be_0';
  return null;
}
