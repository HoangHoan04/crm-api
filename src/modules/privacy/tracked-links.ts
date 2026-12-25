const URL_RE = /https?:\/\/[^\s<>"']+/g;
/** Dấu câu cuối câu không thuộc đường dẫn. */
const trimUrl = (u: string) => u.replace(/[.,;:!?)\]]+$/, '');

export const extractUrls = (body: string): string[] => (body.match(URL_RE) ?? []).map(trimUrl);

/**
 * Thay từng đường dẫn trong tin quảng cáo bằng đường dẫn đếm bấm. Địa chỉ thật tra lại từ nội dung đã lưu
 * nên không ai sửa đường dẫn để chuyển hướng sang nơi khác được.
 */
export function withTrackedLinks(body: string, base: string, messageId: string): string {
  if (!base) return body;
  let i = 0;
  return body.replace(URL_RE, m => {
    const url = trimUrl(m);
    return `${base}/api/public/t/${messageId}/${i++}${m.slice(url.length)}`;
  });
}
