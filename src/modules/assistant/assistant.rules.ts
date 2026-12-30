import { plainText } from '~/common/helpers/plain-text';

/** Che số điện thoại và email trong phần chữ tự do trước khi gửi ra ngoài. */
export const redact = (s?: string | null, max = 500) =>
  String(s ?? '')
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[email]')
    .replace(/(?<!\d)(?:\+?84|0)(?:[ .-]?\d){8,10}(?!\d)/g, '[số điện thoại]')
    .trim()
    .slice(0, max);

/** Model đôi khi bọc JSON trong khối mã hoặc thêm lời dẫn. */
export function parseJson(content: string): any {
  const [a, b] = [content.indexOf('{'), content.lastIndexOf('}')];
  if (a < 0 || b <= a) return null;
  try {
    return JSON.parse(content.slice(a, b + 1));
  } catch {
    return null;
  }
}

const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const list = (v: unknown, n: number, max = 300) =>
  Array.isArray(v)
    ? v
        .map(x => text(x, max))
        .filter(Boolean)
        .slice(0, n)
    : [];

const STEP_TYPES = ['call', 'meeting', 'task', 'email', 'visit'];
export function readBrief(j: any) {
  const n = j?.nextStep;
  const summary = text(j?.summary, 1500);
  if (!summary) return null;
  const subject = text(n?.subject, 255);
  return {
    summary,
    highlights: list(j.highlights, 5),
    risks: list(j.risks, 5),
    nextStep: subject
      ? {
          activityType: STEP_TYPES.includes(n.activityType) ? n.activityType : 'task',
          subject,
          reason: text(n.reason, 500),
          dueInDays: Math.min(60, Math.max(0, Math.round(Number(n.dueInDays) || 0))),
        }
      : null,
  };
}

export interface Candidate {
  id: string;
  code: string;
  name: string;
  uomCode: string;
}

/** Chọn mặt hàng có thể khớp để gửi kèm: khách từng mua xếp trước, rồi tới số từ trùng. */
export function rankCandidates<T extends Candidate>(
  message: string,
  all: T[],
  bought: Set<string>,
  max: number,
): T[] {
  const words = [
    ...new Set(
      plainText(message)
        .split(/[^a-z0-9]+/)
        .filter(w => w.length > 1),
    ),
  ];
  if (all.length <= max) return all;
  return all
    .map(p => {
      const hay = plainText(`${p.code} ${p.name}`);
      return { p, n: words.filter(w => hay.includes(w)).length };
    })
    .filter(x => x.n > 0 || bought.has(x.p.id))
    .sort((a, b) => b.n - a.n || +bought.has(b.p.id) - +bought.has(a.p.id))
    .slice(0, max)
    .map(x => x.p);
}

/** Đối chiếu bằng số thứ tự, vì mã toàn chữ số có thể bị Core che như số thẻ. Số lạ đưa về phần chưa khớp để người dùng tự chọn. */
export function readDraft(j: any, candidates: Candidate[]) {
  const lines = new Map<string, { product: Candidate; qty: number; source: string }>();
  const unmatched = list(j?.unmatched, 20, 200);
  for (const l of Array.isArray(j?.lines) ? j.lines.slice(0, 100) : []) {
    const p = candidates[Number(l?.no) - 1];
    const qty = Number(l?.qty);
    const source = text(l?.source, 200);
    if (!p || !(qty > 0) || qty > 1e9) {
      unmatched.push(source || 'Một dòng không đọc được');
      continue;
    }
    const g = lines.get(p.id);
    if (g) g.qty += qty;
    else lines.set(p.id, { product: p, qty, source });
  }
  return {
    lines: [...lines.values()],
    unmatched: [...new Set(unmatched)],
    note: text(j?.note, 500),
  };
}

export interface Criterion {
  name: string;
  weight: number;
}
/** Điểm từng tiêu chí 0-10, tổng quy về 100 theo trọng số. Tiêu chí không áp dụng thì bỏ khỏi tổng. */
export function readScore(j: any, criteria: Criterion[]) {
  const got: any[] = Array.isArray(j?.criteria) ? j.criteria : [];
  const rows = criteria.map((c, i) => {
    const g = got.find(x => Number(x?.no) === i + 1);
    const raw = g?.score === null || g?.score === undefined ? NaN : Number(g.score);
    return {
      name: c.name,
      weight: c.weight,
      score: Number.isFinite(raw) ? Math.min(10, Math.max(0, Math.round(raw * 10) / 10)) : null,
      comment: text(g?.comment, 500),
    };
  });
  const used = rows.filter(r => r.score !== null && r.weight > 0);
  const summary = text(j?.summary, 1500);
  if (!used.length || !summary) return null;
  const w = used.reduce((s, r) => s + r.weight, 0);
  return {
    score: Math.round((used.reduce((s, r) => s + r.score! * r.weight, 0) / w) * 10),
    criteria: rows,
    summary,
    sentiment: ['positive', 'neutral', 'negative'].includes(j?.sentiment) ? j.sentiment : 'neutral',
    advice: list(j?.advice, 5),
  };
}

/** Địa chỉ trong mạng nội bộ; máy chủ không tự tải về trừ khi quản trị khai rõ tên máy. */
export function isPrivateIp(ip: string) {
  const v4 = ip.replace(/^::ffff:/i, '');
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(v4);
  if (m) {
    const [a, b] = [Number(m[1]), Number(m[2])];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      a >= 224 ||
      (a === 100 && b >= 64 && b < 128) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b < 32) ||
      (a === 192 && b === 168)
    );
  }
  return !/^[23]/.test(ip); // IPv6 công cộng nằm trong 2000::/3
}
