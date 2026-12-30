import { plainText } from '~/common/helpers/plain-text';
import { esc } from '../public/page';

export const slugify = (title: string) =>
  plainText(title)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120)
    .replace(/-+$/, '');

const inline = (s: string) =>
  esc(s)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/https?:\/\/[^\s<]+/g, u => {
      const tail = /(?:[.,;:!?)]|&quot;|&#39;|&gt;)+$/.exec(u)?.[0] ?? '';
      const href = u.slice(0, u.length - tail.length);
      return `<a href="${href}" rel="noopener nofollow" target="_blank">${href}</a>${tail}`;
    });

/** Đánh dấu nhẹ thành HTML; mọi chữ người dùng gõ đều được thoát trước. */
export function renderArticle(text: string): string {
  const out: string[] = [];
  let list: string[] = [];
  let para: string[] = [];
  const flush = () => {
    if (list.length) out.push(`<ul>${list.map(x => `<li>${x}</li>`).join('')}</ul>`);
    if (para.length) out.push(`<p>${para.join('<br>')}</p>`);
    list = [];
    para = [];
  };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const s = raw.trim();
    if (!s) flush();
    else if (s.startsWith('## ')) {
      flush();
      out.push(`<h2>${inline(s.slice(3))}</h2>`);
    } else if (/^[-*] /.test(s)) {
      if (para.length) flush();
      list.push(inline(s.slice(2)));
    } else {
      if (list.length) flush();
      para.push(inline(s));
    }
  }
  flush();
  return out.join('\n');
}

/** Câu mẫu gửi khách là chữ thường, bỏ ký hiệu đánh dấu. */
export const asPlainMessage = (text: string) =>
  text
    .replace(/\r/g, '')
    .replace(/^## /gm, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .trim();
