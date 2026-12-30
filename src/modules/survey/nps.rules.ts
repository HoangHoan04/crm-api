export type NpsClass = 'promoter' | 'passive' | 'detractor';
export const classify = (score: number): NpsClass =>
  score >= 9 ? 'promoter' : score >= 7 ? 'passive' : 'detractor';

/** NPS = tỷ lệ người sẵn lòng giới thiệu trừ tỷ lệ người không hài lòng, từ -100 tới 100. */
export function npsOf(scores: number[]) {
  const n = { promoter: 0, passive: 0, detractor: 0 };
  for (const s of scores) n[classify(s)]++;
  const total = scores.length;
  return {
    ...n,
    total,
    nps: total ? Math.round(((n.promoter - n.detractor) / total) * 100) : null,
  };
}

export const fillMessage = (t: string, name: string, url: string) =>
  t.replace(/\{ten\}/g, name).replace(/\{duong_dan\}/g, url);
