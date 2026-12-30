import { randomBytes } from 'crypto';
import { Response } from 'express';

/** Trang HTML nhỏ cho đường dẫn công khai mở bằng trình duyệt. */
export const page = (title: string, body: string) =>
  `<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title>` +
  `<body style="font-family:system-ui,sans-serif;max-width:30rem;margin:15vh auto;padding:0 1rem;line-height:1.5"><h1 style="font-size:1.4rem">${title}</h1>${body}</body></html>`;
export const esc = (s: unknown) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export interface Brand {
  name?: string;
  taxCode?: string;
  address?: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
}

const CSS = `
:root{color-scheme:light;--c:#2563eb;--line:#e5e7eb;--soft:#6b7280}
*{box-sizing:border-box}body{margin:0;background:#f3f4f6;color:#111827;font:16px/1.55 system-ui,sans-serif}
main{max-width:860px;margin:0 auto;padding:24px 16px 64px}
.card{background:#fff;border:1px solid var(--line);border-radius:10px;padding:24px;margin-bottom:16px}
.brand{display:flex;gap:16px;align-items:center;margin-bottom:16px}.brand img{max-height:56px;max-width:160px}
h1{font-size:1.5rem;line-height:1.3;margin:0 0 8px}h2{font-size:1.1rem;margin:0 0 12px}p{margin:0 0 12px}
.soft{color:var(--soft);font-size:.9rem}.wrap{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:.95rem}th,td{padding:8px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
th{font-size:.85rem;color:var(--soft);font-weight:600}.r{text-align:right;white-space:nowrap}
.tot{margin-left:auto;max-width:340px;margin-top:12px}.tot td{border:0;padding:4px 8px}.tot tr:last-child td{font-weight:700;font-size:1.1rem;border-top:1px solid var(--line)}
input,textarea,select{width:100%;padding:9px 11px;border:1px solid #d1d5db;border-radius:8px;font:inherit;background:#fff;color:inherit}
label{display:block;margin-bottom:12px;font-weight:500}label input,label textarea,label select{margin-top:4px;font-weight:400}
button,.btn{display:inline-block;padding:10px 18px;border:1px solid var(--c);border-radius:8px;background:var(--c);color:#fff;font:inherit;font-weight:600;cursor:pointer;text-decoration:none}
button.alt,.btn.alt{background:#fff;color:#111827;border-color:#d1d5db}button:disabled{opacity:.6;cursor:default}
.row{display:flex;gap:10px;flex-wrap:wrap}.note{padding:12px 16px;border-radius:8px;background:#eff6ff;margin-bottom:16px}.note.ok{background:#ecfdf5}.note.bad{background:#fef2f2}
.msg{border-top:1px solid var(--line);padding:10px 0;white-space:pre-wrap;overflow-wrap:anywhere}.err{color:#b91c1c;min-height:1.5em;margin:8px 0 0}
a{color:var(--c)}[hidden]{display:none!important}pre,.body{white-space:pre-wrap;overflow-wrap:anywhere}
@media print{body{background:#fff}.card{border:0;padding:0}.noprint{display:none!important}}`;

/** Trang có nhận diện công ty: chặn mã lạ bằng CSP, không cho nhúng, không lưu đệm. */
export function sendBrandPage(
  res: Response,
  o: { title: string; brand: Brand; body: string; script?: string; status?: number },
) {
  const nonce = randomBytes(16).toString('base64');
  const b = o.brand;
  const line = [
    b.address,
    b.phone && `Điện thoại ${b.phone}`,
    b.email,
    b.taxCode && `Mã số thuế ${b.taxCode}`,
  ]
    .filter(Boolean)
    .join(' | ');
  const head =
    b.name || b.logoUrl
      ? `<div class="brand">${b.logoUrl ? `<img src="${esc(b.logoUrl)}" alt="">` : ''}<div><strong>${esc(b.name)}</strong><div class="soft">${esc(line)}</div></div></div>`
      : '';
  res
    .status(o.status ?? 200)
    .type('html')
    .set({
      'Content-Security-Policy': `default-src 'none'; style-src 'unsafe-inline'; img-src https: data:; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; script-src 'nonce-${nonce}'`,
      'Referrer-Policy': 'no-referrer',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex',
    })
    .send(
      `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.title)}</title><style>${CSS}</style></head><body><main>${head}${o.body}</main>${o.script ? `<script nonce="${nonce}">${o.script}</script>` : ''}</body></html>`,
    );
}

/** Hàm gửi dữ liệu dùng chung cho mã trong trang công khai. */
export const POST_JS = `function post(path,body){return fetch(location.pathname.replace(/\\/$/,'')+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body||{})}).then(function(r){return r.json().catch(function(){return{}}).then(function(j){if(!r.ok)throw new Error(Array.isArray(j.message)?j.message[0]:(j.message||'Chưa gửi được, vui lòng thử lại'));return j})})}
function busy(form,run){var err=form.querySelector('.err');form.addEventListener('submit',function(e){e.preventDefault();var bs=form.querySelectorAll('button');bs.forEach(function(b){b.disabled=true});if(err)err.textContent='';run(e.submitter).catch(function(x){if(err)err.textContent=x.message}).then(function(){bs.forEach(function(b){b.disabled=false})})})}`;
