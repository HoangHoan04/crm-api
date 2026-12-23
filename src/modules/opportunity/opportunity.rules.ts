/** Giá trị gia quyền = giá trị × xác suất (QT-09). Làm tròn 2 chữ số. */
export function weightedAmount(amount: number, probability: number): number {
  return Math.round(Number(amount) * Number(probability)) / 100;
}

/**
 * Nhóm dự báo mặc định theo xác suất, khi người bán chưa chọn tay.
 * ≥ 90%: commit · ≥ 50%: best_case · còn lại: pipeline.
 */
export function defaultForecastCategory(probability: number): string {
  const p = Number(probability);
  if (p >= 90) return 'commit';
  if (p >= 50) return 'best_case';
  return 'pipeline';
}

export interface ForecastRow {
  amount: number;
  probability: number;
  forecastCategory: string;
  status: string;
  expectedCloseDate: string;
}

export interface ForecastBucket {
  month: string;
  count: number;
  pipeline: number;
  weighted: number;
  commit: number;
  bestCase: number;
  won: number;
}

/** Gộp theo tháng dự kiến chốt. Cơ hội thua và nhóm omitted không tính. */
export function buildForecast(rows: ForecastRow[]): {
  months: ForecastBucket[];
  total: ForecastBucket;
} {
  const map = new Map<string, ForecastBucket>();
  const empty = (month: string): ForecastBucket => ({
    month,
    count: 0,
    pipeline: 0,
    weighted: 0,
    commit: 0,
    bestCase: 0,
    won: 0,
  });
  const total = empty('total');
  for (const r of rows) {
    if (r.status === 'lost' || r.forecastCategory === 'omitted') continue;
    const month = String(r.expectedCloseDate).slice(0, 7);
    const b = map.get(month) ?? empty(month);
    const amount = Number(r.amount);
    for (const t of [b, total]) {
      t.count++;
      if (r.status === 'won') {
        t.won += amount;
        continue;
      }
      t.pipeline += amount;
      t.weighted += weightedAmount(amount, r.probability);
      if (r.forecastCategory === 'commit') t.commit += amount;
      if (r.forecastCategory === 'commit' || r.forecastCategory === 'best_case')
        t.bestCase += amount;
    }
    map.set(month, b);
  }
  const round = (b: ForecastBucket) => {
    for (const k of ['pipeline', 'weighted', 'commit', 'bestCase', 'won'])
      b[k] = Math.round(b[k] * 100) / 100;
    return b;
  };
  return {
    months: [...map.values()].sort((a, b) => a.month.localeCompare(b.month)).map(round),
    total: round(total),
  };
}
