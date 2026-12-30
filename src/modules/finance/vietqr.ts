/** Mã VietQR (chuẩn EMVCo của NAPAS): khách quét là điền sẵn tài khoản, số tiền, nội dung. */
export interface QrAccount {
  /** Mã BIN 6 số của ngân hàng do NAPAS cấp, ví dụ 970436 (Vietcombank). */
  bankBin: string;
  accountNo: string;
  accountName: string;
  /** Tiền vào ghi đúng mã chứng từ thì tự lập phiếu thu. */
  autoConfirm: boolean;
}

const tlv = (id: string, v: string) => `${id}${String(v.length).padStart(2, '0')}${v}`;

/** CRC-16/CCITT-FALSE, 4 chữ số hex viết hoa. */
export function crc16(s: string) {
  let crc = 0xffff;
  for (const b of Buffer.from(s, 'utf8')) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++)
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

/** Nội dung chuyển khoản: chỉ chữ không dấu và số, tối đa 25 ký tự theo chuẩn. */
export const qrContent = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9 ]/g, '')
    .slice(0, 25)
    .trim();

export function vietQr(
  a: Pick<QrAccount, 'bankBin' | 'accountNo'>,
  amount: number,
  content: string,
) {
  const dong = Math.round(amount);
  const body =
    tlv('00', '01') +
    tlv('01', '12') +
    tlv(
      '38',
      tlv('00', 'A000000727') +
        tlv('01', tlv('00', a.bankBin) + tlv('01', a.accountNo)) +
        tlv('02', 'QRIBFTTA'),
    ) +
    tlv('53', '704') +
    (dong > 0 ? tlv('54', String(dong)) : '') +
    tlv('58', 'VN') +
    tlv('62', tlv('08', qrContent(content))) +
    '6304';
  return body + crc16(body);
}
