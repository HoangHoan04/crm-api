import { crc16, qrContent, vietQr } from './vietqr';

describe('VietQR', () => {
  it('CRC theo véc-tơ chuẩn', () => expect(crc16('123456789')).toBe('29B1'));
  it('nội dung bỏ dấu, bỏ ký tự lạ, tối đa 25 ký tự', () => {
    expect(qrContent('HDN2612-00001')).toBe('HDN261200001');
    expect(qrContent('Đặt cọc đơn hàng số một hai ba bốn')).toBe('Dat coc don hang so mot h');
  });
  it('đúng cấu trúc, tự kiểm được', () => {
    const s = vietQr({ bankBin: '970436', accountNo: '0123456789' }, 1250000, 'HDN2612-00001');
    expect(s).toBe(
      '00020101021238540010A00000072701240006970436011001234567890208QRIBFTTA53037045407125000' +
        '05802VN62160812HDN2612000016304' +
        s.slice(-4),
    );
    expect(crc16(s.slice(0, -4))).toBe(s.slice(-4));
  });
});
