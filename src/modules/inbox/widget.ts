/** Mã nhúng ô chat: <script src=".../api/public/inbox/widget.js" data-key="..." async></script> */
export const WIDGET_JS = `(function () {
  var s = document.currentScript;
  if (!s || !s.dataset.key) return;
  var api = s.src.replace(/\\/widget\\.js.*$/, '') + '/web/' + encodeURIComponent(s.dataset.key);
  var store = 'crm-chat-' + s.dataset.key;
  var token = null, open = false, timer = null, seen = 0, last = '', info;
  try { token = localStorage.getItem(store); } catch (e) {}
  function req(method, path, body) {
    var h = { 'content-type': 'application/json' };
    if (token) h['x-chat-token'] = token;
    return fetch(api + path, { method: method, headers: h, body: body && JSON.stringify(body) }).then(function (r) {
      if (!r.ok) { var e = new Error('chat'); e.status = r.status; throw e; }
      return r.json();
    });
  }
  function el(tag, cls, text) {
    var x = document.createElement(tag);
    if (cls) x.className = cls;
    if (text != null) x.textContent = text;
    return x;
  }
  function setup() {
    var host = el('div');
    var root = host.attachShadow({ mode: 'open' });
    var css = el('style', '', [
      ':host{all:initial}',
      '*{box-sizing:border-box;font-family:system-ui,sans-serif;font-size:14px;line-height:1.45}',
      '.b{position:fixed;right:20px;bottom:20px;width:56px;height:56px;border:0;border-radius:50%;background:var(--c);color:#fff;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.25);z-index:2147483000}',
      '.b svg{width:26px;height:26px;vertical-align:middle}',
      '.n{position:absolute;top:0;right:0;width:14px;height:14px;border-radius:50%;background:#dc2626;border:2px solid #fff}',
      '.p{position:fixed;right:20px;bottom:88px;width:340px;max-width:calc(100vw - 24px);height:460px;max-height:calc(100vh - 110px);display:flex;flex-direction:column;background:#fff;color:#111827;border-radius:12px;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.25);z-index:2147483000}',
      '[hidden]{display:none!important}',
      '.h{padding:12px 16px;background:var(--c);color:#fff;font-weight:600}',
      '.m{flex:1;overflow-y:auto;padding:12px;display:flex;flex-direction:column;gap:8px}',
      '.t{max-width:82%;padding:8px 11px;border-radius:12px;background:#f3f4f6;align-self:flex-start;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.t.me{background:var(--c);color:#fff;align-self:flex-end}',
      'form{display:flex;flex-wrap:wrap;gap:8px;padding:10px;border-top:1px solid #e5e7eb}',
      'input,textarea{width:100%;padding:8px 10px;border:1px solid #d1d5db;border-radius:8px;resize:none;color:#111827;background:#fff}',
      '.s{margin-left:auto;padding:8px 16px;border:0;border-radius:8px;background:var(--c);color:#fff;cursor:pointer}',
      '.s:disabled{opacity:.6}',
      '.e{width:100%;color:#b91c1c}'
    ].join(''));
    host.style.setProperty('--c', info.color);
    var btn = el('button', 'b');
    btn.setAttribute('aria-label', 'Chat với chúng tôi');
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>';
    var dot = el('span', 'n'); dot.hidden = true; btn.appendChild(dot);
    var panel = el('div', 'p'); panel.hidden = true;
    panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', info.name);
    var list = el('div', 'm'); list.setAttribute('aria-live', 'polite');
    var form = el('form');
    var name = el('input'); name.placeholder = 'Tên của bạn'; name.maxLength = 100; name.required = true;
    var phone = el('input'); phone.placeholder = 'Số điện thoại (không bắt buộc)'; phone.type = 'tel'; phone.maxLength = 20;
    var text = el('textarea'); text.placeholder = 'Nhập tin nhắn'; text.rows = 2; text.maxLength = 2000; text.required = true;
    [name, phone, text].forEach(function (x) { x.setAttribute('aria-label', x.placeholder); });
    var err = el('div', 'e'); err.hidden = true;
    var send = el('button', 's', 'Gửi');
    [name, phone, text, err, send].forEach(function (x) { form.appendChild(x); });
    panel.appendChild(el('div', 'h', info.name)); panel.appendChild(list); panel.appendChild(form);
    [css, btn, panel].forEach(function (x) { root.appendChild(x); });
    document.body.appendChild(host);

    function fields() { name.hidden = !!token; name.required = !token; phone.hidden = !!token || !info.askPhone; }
    function draw(rows) {
      var key = rows.map(function (r) { return r.id; }).join();
      if (key === last && list.childNodes.length) return;
      last = key;
      list.textContent = '';
      if (info.greeting) list.appendChild(el('div', 't', info.greeting));
      rows.forEach(function (r) { list.appendChild(el('div', r.mine ? 't me' : 't', r.text || '[Tệp đính kèm]')); });
      list.scrollTop = list.scrollHeight;
      var n = rows.filter(function (r) { return !r.mine; }).length;
      if (!open && n > seen) dot.hidden = false;
      seen = n;
    }
    function forget() { token = null; try { localStorage.removeItem(store); } catch (e) {} fields(); draw([]); }
    function poll() {
      clearTimeout(timer);
      if (!token) return Promise.resolve();
      return req('GET', '/messages').then(function (r) { draw(r.messages); }, function (e) { if (e.status === 404) forget(); })
        .then(function () { clearTimeout(timer); timer = setTimeout(poll, open ? 4000 : 30000); });
    }
    btn.onclick = function () {
      open = !open; panel.hidden = !open;
      if (open) { dot.hidden = true; if (!token) draw([]); poll(); (token ? text : name).focus(); }
    };
    text.onkeydown = function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); form.requestSubmit(); } };
    form.onsubmit = function (e) {
      e.preventDefault();
      if (!text.value.trim() || send.disabled) return;
      send.disabled = true; err.hidden = true;
      var p = token
        ? req('POST', '/messages', { text: text.value })
        : req('POST', '/start', { name: name.value, phone: phone.value || undefined, text: text.value }).then(function (r) {
            token = r.token; try { localStorage.setItem(store, token); } catch (x) {} fields();
          });
      p.then(function () { text.value = ''; return poll(); }).catch(function (x) {
        if (x.status === 404 && token) forget();
        err.textContent = x.status === 429 ? 'Bạn gửi hơi nhanh, chờ một chút nhé.' : 'Chưa gửi được, vui lòng thử lại.';
        err.hidden = false;
      }).then(function () { send.disabled = false; text.focus(); });
    };
    fields(); poll();
  }
  req('GET', '').then(function (r) { info = r; if (document.body) setup(); else addEventListener('DOMContentLoaded', setup); }).catch(function () {});
})();
`;
