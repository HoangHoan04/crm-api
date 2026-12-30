import { distanceMeters } from './engagement.rules';

export interface PlanStop {
  id: string;
  lat: number;
  lng: number;
  /** Giờ mở và đóng cửa, tính bằng phút trong ngày. */
  open?: number | null;
  close?: number | null;
}
export interface PlanOptions {
  start?: { lat: number; lng: number } | null;
  startAt: number;
  speedKmh: number;
  stayMinutes: number;
}
export interface PlanResult {
  order: string[];
  km: number;
  stops: { id: string; km: number; arrive: number; wait: number; late: number }[];
}

/** Đường đi thật dài hơn đường chim bay chừng này lần. */
const ROAD = 1.3;
/** Một phút tới sau giờ đóng cửa nặng bằng từng này phút đi đường. */
const LATE_WEIGHT = 10;

export const toMinutes = (hm?: string | null) => {
  const m = /^(\d{1,2}):(\d{2})/.exec(hm ?? '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Xếp thứ tự ghé: chèn vào chỗ tốn ít nhất, rồi đảo đoạn và dời điểm tới khi không tốt hơn được. */
export function planRoute(
  stops: PlanStop[],
  o: PlanOptions,
): { before: PlanResult; after: PlanResult } {
  const n = stops.length;
  const km: number[][] = stops.map(a =>
    stops.map(b => (distanceMeters(a.lat, a.lng, b.lat, b.lng) / 1000) * ROAD),
  );
  const first = stops.map(s =>
    o.start ? (distanceMeters(o.start.lat, o.start.lng, s.lat, s.lng) / 1000) * ROAD : 0,
  );
  const perKm = 60 / o.speedKmh;

  const cost = (seq: number[]) => {
    let t = o.startAt;
    let c = 0;
    for (let i = 0; i < seq.length; i++) {
      const s = stops[seq[i]];
      const drive = (i ? km[seq[i - 1]][seq[i]] : first[seq[i]]) * perKm;
      t += drive;
      c += drive;
      if (s.open != null && t < s.open) {
        c += s.open - t;
        t = s.open;
      }
      if (s.close != null && t > s.close) c += (t - s.close) * LATE_WEIGHT;
      t += o.stayMinutes;
    }
    return c;
  };
  const describe = (seq: number[]): PlanResult => {
    let t = o.startAt;
    let total = 0;
    const out = seq.map((x, i) => {
      const s = stops[x];
      const d = i ? km[seq[i - 1]][x] : first[x];
      total += d;
      t += d * perKm;
      const arrive = t;
      const wait = s.open != null && t < s.open ? s.open - t : 0;
      t += wait;
      const late = s.close != null && t > s.close ? t - s.close : 0;
      t += o.stayMinutes;
      return {
        id: s.id,
        km: Math.round(d * 10) / 10,
        arrive: Math.round(arrive),
        wait: Math.round(wait),
        late: Math.round(late),
      };
    });
    return { order: seq.map(x => stops[x].id), km: Math.round(total * 10) / 10, stops: out };
  };

  const original = stops.map((_, i) => i);
  let best: number[] = [];
  for (const x of original) {
    let pick: number[] = [];
    let min = Infinity;
    for (let p = 0; p <= best.length; p++) {
      const s = [...best.slice(0, p), x, ...best.slice(p)];
      const c = cost(s);
      if (c < min) [min, pick] = [c, s];
    }
    best = pick;
  }
  // Thứ tự đang dùng có khi đã tốt hơn; lấy bên tốt hơn làm điểm xuất phát.
  let min = cost(best);
  if (cost(original) <= min) [best, min] = [original, cost(original)];
  const deadline = Date.now() + 1500;
  for (let improved = true; improved && Date.now() < deadline;) {
    improved = false;
    for (let i = 0; i < n && Date.now() < deadline; i++)
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const moved = best.filter((_, k) => k !== i);
        moved.splice(j, 0, best[i]);
        const tries = [moved];
        if (i < j)
          tries.push([
            ...best.slice(0, i),
            ...best.slice(i, j + 1).reverse(),
            ...best.slice(j + 1),
          ]);
        for (const s of tries) {
          const c = cost(s);
          if (c < min - 1e-6) {
            best = s;
            min = c;
            improved = true;
          }
        }
      }
  }
  return { before: describe(original), after: describe(best) };
}
