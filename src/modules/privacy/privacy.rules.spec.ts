import {
  checkSend,
  dsrDueAt,
  dsrGroup,
  dsrMaxExtensionDays,
  inWindow,
  localHm,
} from './privacy.rules';

const at = (iso: string) => new Date(iso);
const base = {
  purpose: 'marketing',
  address: '0912345678',
  consentStatus: 'granted',
  onDoNotContact: false,
  openComplaint: false,
  sentLast24h: 0,
  rule: { maxPer24h: 3, allowedFrom: '07:00', allowedTo: '22:00' },
  now: at('2026-12-23T03:00:00Z'), // 10:00 giờ Việt Nam
};

describe('checkSend (QT-09, QT-10, QT-49, QT-60)', () => {
  it('cho gửi khi đủ điều kiện', () => expect(checkSend(base)).toEqual({ allowed: true }));
  it('chưa đồng ý thì chặn (QT-09); im lặng không phải đồng ý', () =>
    expect(checkSend({ ...base, consentStatus: null }).reason).toBe('no_consent'));
  it('đã rút đồng ý thì chặn (QT-10)', () =>
    expect(checkSend({ ...base, consentStatus: 'revoked' }).reason).toBe('revoked'));
  it('trong danh sách không quảng cáo thì chặn', () =>
    expect(checkSend({ ...base, onDoNotContact: true }).reason).toBe('do_not_contact'));
  it('đang khiếu nại thì tạm ngừng (QT-49)', () =>
    expect(checkSend({ ...base, openComplaint: true }).reason).toBe('open_complaint'));
  it('tin thứ 4 trong 24 giờ bị chặn', () =>
    expect(checkSend({ ...base, sentLast24h: 3 }).reason).toBe('limit_24h'));
  it('22:00 là ngoài giờ tin nhắn', () =>
    expect(checkSend({ ...base, now: at('2026-12-23T15:00:00Z') }).reason).toBe('outside_hours'));
  it('6:59 là ngoài giờ', () =>
    expect(checkSend({ ...base, now: at('2026-12-22T23:59:00Z') }).reason).toBe('outside_hours'));
  it('không có số thì chặn', () =>
    expect(checkSend({ ...base, address: null }).reason).toBe('no_address'));
  it('tin giao dịch không cần đồng ý quảng cáo và không giới hạn (QT-59)', () =>
    expect(
      checkSend({
        ...base,
        purpose: 'service',
        consentStatus: null,
        sentLast24h: 10,
        onDoNotContact: true,
      }),
    ).toEqual({ allowed: true }));
  it('email không có khung giờ', () =>
    expect(checkSend({ ...base, rule: { maxPer24h: 3 }, now: at('2026-12-23T16:30:00Z') })).toEqual(
      { allowed: true },
    ));
  it('gọi quảng cáo: 1 cuộc, 8:00–17:00', () => {
    const rule = { maxPer24h: 1, allowedFrom: '08:00', allowedTo: '17:00' };
    expect(checkSend({ ...base, rule }).allowed).toBe(true);
    expect(checkSend({ ...base, rule, sentLast24h: 1 }).reason).toBe('limit_24h');
    expect(checkSend({ ...base, rule, now: at('2026-12-23T10:00:00Z') }).reason).toBe(
      'outside_hours',
    );
  });
});

describe('giờ địa phương', () => {
  it('UTC 03:00 là 10:00 ở Việt Nam', () =>
    expect(localHm(at('2026-12-23T03:00:00Z'))).toBe('10:00'));
  it('khung giờ không chứa giờ kết thúc', () => {
    expect(inWindow('21:59', '07:00', '22:00')).toBe(true);
    expect(inWindow('22:00', '07:00', '22:00')).toBe(false);
  });
});

describe('hạn yêu cầu dữ liệu (Nghị định 356/2025)', () => {
  const r = at('2026-12-01T02:00:00Z');
  const days = (d: Date) => Math.round((d.getTime() - r.getTime()) / 86_400_000);
  it('xóa: 20 ngày, có bên thứ ba 30 ngày, gia hạn tối đa 20', () => {
    expect(days(dsrDueAt('delete', r, false))).toBe(20);
    expect(days(dsrDueAt('delete', r, true))).toBe(30);
    expect(dsrMaxExtensionDays('delete')).toBe(20);
  });
  it('xem/sửa/bản sao: 10 ngày', () => {
    expect(dsrGroup('correct')).toBe('access');
    expect(days(dsrDueAt('copy', r, false))).toBe(10);
  });
  it('rút đồng ý/hạn chế/phản đối: 15 ngày, có bên thứ ba 20', () => {
    expect(days(dsrDueAt('object', r, false))).toBe(15);
    expect(days(dsrDueAt('withdraw', r, true))).toBe(20);
  });
});
