/** Nối bảng lương HRM: thiếu địa chỉ hoặc khóa thì tắt, vẫn xuất được tệp Excel. */
export function hrmConfig(env: NodeJS.ProcessEnv = process.env) {
  const url = env.HRM_API_URL?.trim().replace(/\/+$/, '');
  const key = env.HRM_API_KEY?.trim();
  return url && key ? { url, key } : null;
}

export type HrmCommissionRow = {
  coreUserId?: string;
  employeeCode: string;
  email?: string;
  reference: string;
  baseAmount: number;
  amount: number;
};
type HrmReply = { saved: number; totalAmount: number; unmatched: string[] };

/** Mỗi lần gửi thay toàn bộ hoa hồng CRM của tháng đó bên HRM, nên gửi lại không bị cộng đôi. */
export async function sendCommissions(
  cfg: { url: string; key: string },
  period: string,
  rows: HrmCommissionRow[],
): Promise<HrmReply> {
  const [year, month] = period.split('-').map(Number);
  let res: Response;
  try {
    res = await fetch(`${cfg.url}/api/v1/external/commissions`, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(30_000),
      headers: { 'content-type': 'application/json', 'x-api-key': cfg.key },
      body: JSON.stringify({ year, month, rows }),
    });
  } catch {
    throw new Error('không gọi được máy chủ HRM');
  }
  // HRM trả lỗi 400 bằng chữ thuần, các mã khác bằng JSON.
  const text = (await res.text().catch(() => '')).trim();
  let body: any = null;
  try {
    body = JSON.parse(text);
  } catch {
    if (!res.ok && !text.startsWith('<')) body = text;
  }
  if (res.status === 401 || res.status === 403) throw new Error('khóa HRM_API_KEY không đúng');
  if (!res.ok) {
    const why =
      typeof body === 'string'
        ? body
        : (body?.message ?? body?.detail ?? body?.title ?? body?.error);
    throw new Error((typeof why === 'string' && why.slice(0, 300)) || `HRM trả lỗi ${res.status}`);
  }
  // HRM có thể bọc kết quả trong "data".
  const d = body?.data ?? body;
  if (typeof d?.saved !== 'number') throw new Error('HRM trả về nội dung không đúng dạng');
  return {
    saved: d.saved,
    totalAmount: Number(d.totalAmount) || 0,
    unmatched: Array.isArray(d.unmatched) ? d.unmatched.map(String) : [],
  };
}
