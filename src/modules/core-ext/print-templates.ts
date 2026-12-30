const head = `<style>body{font-family:Arial,sans-serif;font-size:13px;color:#111}h1{font-size:20px;text-align:center;margin:8px 0}table{width:100%;border-collapse:collapse;margin:12px 0}th,td{border:1px solid #999;padding:5px 6px}th{background:#f2f2f2}.r{text-align:right}.c{text-align:center}</style>`;
const lines = `<table><thead><tr><th>STT</th><th>Hàng hóa, dịch vụ</th><th>ĐVT</th><th>SL</th><th>Đơn giá</th><th>Thuế</th><th>Thành tiền</th></tr></thead><tbody>
{{#each items}}<tr><td class="c">{{@index}}</td><td>{{description}}</td><td class="c">{{uom}}</td><td class="r">{{qty}}</td><td class="r">{{unitPrice|money}}</td><td class="r">{{taxRate}}%</td><td class="r">{{netAmount|money}}</td></tr>{{/each}}
</tbody></table>
<p class="r">Tiền hàng: {{netAmount|money}}<br>Thuế: {{taxAmount|money}}<br><b>Tổng cộng: {{total|money}}</b></p>
<p>Bằng chữ: <i>{{total|words}}</i></p>`;
const customer = `<p><b>Khách hàng:</b> {{customer.name}}<br>{{#if customer.taxCode}}<b>Mã số thuế:</b> {{customer.taxCode}}<br>{{/if}}<b>Địa chỉ:</b> {{customer.address}}<br><b>Điện thoại:</b> {{customer.phone}}</p>`;
const item = {
  description: 'Máy lọc nước',
  uom: 'Cái',
  qty: 2,
  unitPrice: 5000000,
  taxRate: 10,
  netAmount: 10000000,
};
const common = {
  customer: {
    name: 'Công ty An Phát',
    taxCode: '0312345678',
    address: '1 Lê Lợi, Quận 1',
    phone: '0901234567',
  },
  seller: { name: 'Nguyễn An', phone: '0912345678' },
  items: [item],
  netAmount: 10000000,
  taxAmount: 1000000,
  total: 11000000,
  note: '',
};

/** Mẫu gốc CRM khai với Core; quản trị viên sửa lại ở Core. */
export const PRINT_TEMPLATES = [
  {
    code: 'crm.quotation',
    name: 'Báo giá',
    paper: 'A4',
    html: `${head}<h1>BÁO GIÁ</h1><p class="c">Số {{code}} · Ngày {{date|date}} · Có hiệu lực đến {{validUntil|date}}</p>${customer}${lines}{{#if terms}}<p><b>Điều khoản:</b> {{terms}}</p>{{/if}}{{#if note}}<p>{{note}}</p>{{/if}}<p class="r">Người báo giá<br><br><br>{{seller.name}}<br>{{seller.phone}}</p>`,
    sample: { code: 'BG-001', date: '2026-12-30', validUntil: '2027-01-15', terms: '', ...common },
  },
  {
    code: 'crm.order',
    name: 'Đơn hàng',
    paper: 'A4',
    html: `${head}<h1>ĐƠN HÀNG</h1><p class="c">Số {{code}} · Ngày {{date|date}}</p>${customer}{{#if shipTo}}<p><b>Giao tới:</b> {{shipTo}}</p>{{/if}}${lines}{{#if note}}<p>{{note}}</p>{{/if}}<table><tr><td class="c" style="height:90px;vertical-align:top">Khách hàng</td><td class="c" style="vertical-align:top">Người bán<br><br><br>{{seller.name}}</td></tr></table>`,
    sample: { code: 'DH-001', date: '2026-12-30', shipTo: '1 Lê Lợi, Quận 1', ...common },
  },
];
