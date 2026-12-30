import { esc, POST_JS } from '../public/page';
import type { QuoteLinkService } from './services/quote-link.service';

type Data = Awaited<ReturnType<QuoteLinkService['publicData']>>;
const vnd = (n: number) => `${Math.round(n).toLocaleString('vi-VN')} đ`;
const num = (n: number) => n.toLocaleString('vi-VN', { maximumFractionDigits: 4 });
const dmy = (d: string) => String(d).slice(0, 10).split('-').reverse().join('/');
const time = (d: Date) =>
  new Date(d).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
    dateStyle: 'short',
    timeStyle: 'short',
  });

function banner(d: Data) {
  switch (d.status) {
    case 'accepted':
      return `<div class="note ok">Báo giá đã được chấp nhận${d.decidedName ? ` bởi ${esc(d.decidedName)}` : ''}. Chúng tôi sẽ liên hệ để lên đơn hàng.</div>`;
    case 'rejected':
      return `<div class="note bad">Báo giá này đã bị từ chối. Bạn vẫn có thể để lại câu hỏi bên dưới.</div>`;
    case 'expired':
      return `<div class="note bad">Báo giá đã hết hiệu lực ngày ${dmy(d.validUntil)}. Hãy để lại lời nhắn nếu bạn muốn báo giá mới.</div>`;
    case 'superseded':
      return `<div class="note bad">Đã có phiên bản mới thay cho báo giá này. Vui lòng liên hệ người bán để nhận đường dẫn mới.</div>`;
    case 'sent':
    case 'approved':
      return '';
    default:
      return `<div class="note">Báo giá đang được chỉnh sửa lại.</div>`;
  }
}

/** Nội dung trang báo giá cho khách. Trạng thái nháp thì không hiện giá. */
export function quoteBody(d: Data): string {
  const p = d.party;
  const hidden = ['draft', 'pending'].includes(d.status);
  const t = d.totals;
  const seller = [p.sellerName, p.sellerPhone, p.sellerEmail].filter(Boolean).map(esc).join(', ');
  const total = (k: string, v: number, minus = false) =>
    `<tr><td>${k}</td><td class="r">${minus ? '-' : ''}${vnd(v)}</td></tr>`;
  const doc = `
<section class="card">
  <h1>Báo giá ${esc(d.code)}${d.revision > 1 ? `, lần ${d.revision}` : ''}</h1>
  <p class="soft">Ngày ${dmy(d.quoteDate)}, hiệu lực đến hết ${dmy(d.validUntil)}</p>
  <p><strong>${esc(p.customerName)}</strong>${p.contactName ? `<br>Người nhận: ${esc(p.contactName)}` : ''}${p.address ? `<br>${esc(p.address)}` : ''}${p.taxCode ? `<br>Mã số thuế ${esc(p.taxCode)}` : ''}</p>
  ${seller ? `<p class="soft">Người phụ trách: ${seller}</p>` : ''}
  <div class="wrap"><table><thead><tr><th>Hàng hóa</th><th class="r">Số lượng</th><th class="r">Đơn giá</th><th class="r">Giảm</th><th class="r">Thành tiền</th><th class="r">Thuế</th></tr></thead><tbody>
  ${d.lines
    .map(
      (l: any) =>
        `<tr><td>${esc(l.description)}</td><td class="r">${num(l.qty)} ${esc(l.uomCode)}</td><td class="r">${vnd(l.listPrice)}</td><td class="r">${l.lineDiscountPercent ? `${num(l.lineDiscountPercent)}%` : ''}</td><td class="r">${vnd(l.lineAmount)}</td><td class="r">${num(l.taxRate)}%</td></tr>`,
    )
    .join('')}
  </tbody></table></div>
  <table class="tot"><tbody>
  ${t.orderDiscount ? total('Giảm trên đơn', t.orderDiscount, true) : ''}${t.redeem ? total('Đổi điểm', t.redeem, true) : ''}
  ${total('Tiền hàng', t.net)}${total('Thuế', t.tax)}${total('Tổng cộng', t.grand)}
  </tbody></table>
  ${d.terms ? `<h2>Điều khoản</h2><p class="body">${esc(d.terms)}</p>` : ''}
  <button type="button" class="alt noprint" id="print">In hoặc lưu PDF</button>
</section>`;
  const decide =
    d.status === 'sent'
      ? `<section class="card noprint"><h2>Trả lời báo giá</h2><form id="decide">
<label>Họ tên người trả lời<input name="name" required maxlength="100" autocomplete="name"></label>
<label>Lý do nếu từ chối<textarea name="text" rows="2" maxlength="500"></textarea></label>
<p class="soft">Bấm chấp nhận là bạn đồng ý với hàng hóa, giá và điều khoản ở trên. Chúng tôi lưu lại thời điểm và thiết bị xác nhận.</p>
<div class="row"><button value="accepted">Chấp nhận báo giá</button><button class="alt" value="rejected">Từ chối</button></div><p class="err" role="alert"></p></form></section>`
      : '';
  const chat = `<section class="card noprint"><h2>Hỏi người bán</h2>
${d.comments.map(c => `<div class="msg"><strong>${esc(c.name)}</strong> <span class="soft">${c.side === 'staff' ? 'người bán, ' : ''}${time(c.at as Date)}</span>\n${esc(c.text)}</div>`).join('')}
<form id="ask"><label>Tên của bạn<input name="name" required maxlength="100" autocomplete="name"></label><label>Câu hỏi<textarea name="text" rows="3" required maxlength="2000"></textarea></label><button>Gửi câu hỏi</button><p class="err" role="alert"></p></form></section>`;
  return banner(d) + (hidden ? '' : doc + decide) + chat;
}

export const QUOTE_JS = `${POST_JS}
if(location.hash!=='#xem-thu')post('/view').catch(function(){});
var p=document.getElementById('print');if(p)p.onclick=function(){print()};
var ask=document.getElementById('ask');busy(ask,function(){return post('/ask',{name:ask.elements.name.value,text:ask.elements.text.value}).then(function(){location.reload()})});
var d=document.getElementById('decide');if(d)busy(d,function(b){var x=b?b.value:'accepted';if(x==='rejected'&&!d.elements.text.value.trim())return Promise.reject(new Error('Vui lòng cho biết lý do từ chối'));return post('/decide',{decision:x,name:d.elements.name.value,text:d.elements.text.value}).then(function(){location.reload()})});`;
