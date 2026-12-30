import { createHash, createHmac } from 'crypto';
import {
  facebookWindow,
  findPhone,
  mapLeadFields,
  parseFacebook,
  parseZalo,
  verifyFacebook,
  verifyZalo,
} from './inbox.rules';

describe('chữ ký', () => {
  it('Facebook', () => {
    const raw = Buffer.from('{"a":1}');
    const sig = 'sha256=' + createHmac('sha256', 's').update(raw).digest('hex');
    expect(verifyFacebook(raw, sig, 's')).toBe(true);
    expect(verifyFacebook(raw, sig, 'khac')).toBe(false);
    expect(verifyFacebook(raw, sig, '')).toBe(false);
    expect(verifyFacebook(Buffer.from('{"a":2}'), sig, 's')).toBe(false);
  });
  it('Zalo', () => {
    const raw = Buffer.from('{"timestamp":"12"}');
    const mac = createHash('sha256').update('app{"timestamp":"12"}12key').digest('hex');
    expect(verifyZalo(raw, `mac=${mac}`, { timestamp: '12' }, 'app', 'key')).toBe(true);
    expect(verifyZalo(raw, `mac=${mac}`, { timestamp: '13' }, 'app', 'key')).toBe(false);
  });
});

describe('đọc sự kiện', () => {
  it('Facebook: tin vào, tin gửi từ trang, khách để lại thông tin', () => {
    const r = parseFacebook({
      object: 'page',
      entry: [
        {
          id: 'P',
          messaging: [
            {
              sender: { id: 'U' },
              recipient: { id: 'P' },
              timestamp: 5,
              message: { mid: 'm1', text: 'chào' },
            },
            {
              sender: { id: 'P' },
              recipient: { id: 'U' },
              message: { mid: 'm2', is_echo: true, text: 'vâng' },
            },
            { sender: { id: 'U' }, recipient: { id: 'P' }, read: { watermark: 1 } },
          ],
          changes: [
            {
              field: 'leadgen',
              value: { leadgen_id: 9, page_id: 'P', form_id: 7, created_time: 10 },
            },
          ],
        },
      ],
    });
    expect(r.map(x => [x.kind, x.userId, x.direction])).toEqual([
      ['message', 'U', 'in'],
      ['message', 'U', 'out'],
      ['lead', undefined, undefined],
    ]);
    expect(r[2]).toMatchObject({ leadId: '9', formId: '7', at: 10_000 });
    expect(parseFacebook({ object: 'user' })).toEqual([]);
  });
  it('Zalo: tin vào, tin OA gửi; bỏ qua nhóm và sự kiện khác', () => {
    const b = (event_name: string) => ({
      event_name,
      timestamp: '7',
      sender: { id: 'A' },
      recipient: { id: 'B' },
      message: { msg_id: 'z', attachments: [{ type: 'image', payload: { url: 'javascript:1' } }] },
    });
    expect(parseZalo(b('user_send_image'))[0]).toMatchObject({
      userId: 'A',
      accountId: 'B',
      direction: 'in',
      attachments: [{ type: 'image', url: undefined }],
    });
    expect(parseZalo(b('oa_send_text'))[0]).toMatchObject({ userId: 'B', accountId: 'A' });
    expect(parseZalo(b('user_send_group_text'))).toEqual([]);
    expect(parseZalo(b('follow'))).toEqual([]);
  });
});

it('hạn trả lời của Facebook', () => {
  const now = Date.now();
  const ago = (h: number) => new Date(now - h * 3600_000);
  expect([
    facebookWindow(ago(1), now),
    facebookWindow(ago(30), now),
    facebookWindow(ago(200), now),
  ]).toEqual(['open', 'human_agent', 'closed']);
});

it('tìm số điện thoại trong tin', () => {
  expect(findPhone('gọi em 0901 234 567 nhé')).toBe('0901234567');
  expect(findPhone('+84 90.123.4567')).toBe('0901234567');
  expect(findPhone('đơn 20270123456 giá 1.500.000')).toBeNull();
});

it('đổi câu trả lời biểu mẫu thành tiềm năng', () => {
  expect(
    mapLeadFields([
      { name: 'Họ và tên', values: ['Lê An'] },
      { name: 'phone_number', values: ['+84901234567'] },
      { name: 'email', values: ['sai'] },
      { name: 'bạn_cần_gì', values: ['Máy lọc'] },
    ]),
  ).toEqual({
    fullName: 'Lê An',
    phone: '+84901234567',
    need: 'bạn cần gì: Máy lọc\nemail: sai',
  });
  expect(
    mapLeadFields([
      { name: 'first_name', values: ['An'] },
      { name: 'last_name', values: ['Lê'] },
    ]).fullName,
  ).toBe('Lê An');
});
