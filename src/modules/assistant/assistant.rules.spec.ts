import {
  isPrivateIp,
  parseJson,
  rankCandidates,
  readBrief,
  readDraft,
  readScore,
  redact,
} from './assistant.rules';

const P = (code: string, name: string) => ({ id: code, code, name, uomCode: 'Cái' });

describe('Trợ lý AI', () => {
  it('che số điện thoại và email, giữ số tiền và số lượng', () => {
    expect(redact('Gọi 0912 345 678 hoặc a.b@c.vn, +84912345678, lấy 1000 bộ giá 12.000.000')).toBe(
      'Gọi [số điện thoại] hoặc [email], [số điện thoại], lấy 1000 bộ giá 12.000.000',
    );
  });
  it('đọc JSON có lời dẫn; hỏng thì trả null', () => {
    expect(parseJson('Đây:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJson('{"a":')).toBeNull();
  });
  it('tóm tắt: thiếu phần chính thì bỏ, loại việc lạ về "task"', () => {
    expect(readBrief({ highlights: ['x'] })).toBeNull();
    expect(
      readBrief({
        summary: 's',
        nextStep: { subject: 'Gọi', activityType: 'hack', dueInDays: 999 },
      }),
    ).toMatchObject({ highlights: [], nextStep: { activityType: 'task', dueInDays: 60 } });
  });
  it('chọn mặt hàng theo từ trùng không dấu', () => {
    const all = [P('A', 'Lõi lọc nước'), P('B', 'Máy bơm'), P('C', 'Vòi sen')];
    expect(rankCandidates('cho anh 5 loi loc', all, new Set(['C']), 2).map(x => x.id)).toEqual([
      'A',
      'C',
    ]);
  });
  it('báo giá nháp: gộp mã trùng, mã bịa và số lượng sai đưa ra ngoài', () => {
    const r = readDraft(
      {
        lines: [
          { no: 1, qty: 2 },
          { no: '1', qty: 3 },
          { no: 7, qty: 1, source: 'cái kia' },
          { no: 1, qty: -1, source: 'sai' },
        ],
        unmatched: ['ống đồng'],
      },
      [P('A', 'Lõi')],
    );
    expect(r.lines).toEqual([{ product: P('A', 'Lõi'), qty: 5, source: '' }]);
    expect(r.unmatched).toEqual(['ống đồng', 'cái kia', 'sai']);
  });
  it('chấm điểm theo trọng số, bỏ tiêu chí không áp dụng, chặn điểm ngoài khoảng', () => {
    const c = [
      { name: 'Chào', weight: 1 },
      { name: 'Hỏi', weight: 3 },
      { name: 'Từ chối', weight: 6 },
    ];
    const r = readScore(
      {
        summary: 's',
        criteria: [
          { no: 1, score: 15 },
          { no: 2, score: 6 },
          { no: 3, score: null },
        ],
      },
      c,
    )!;
    expect(r.score).toBe(70);
    expect(r.criteria[0].score).toBe(10);
    expect(readScore({ summary: 's', criteria: [] }, c)).toBeNull();
  });
  it('địa chỉ nội bộ', () => {
    for (const ip of [
      '127.0.0.1',
      '10.1.1.1',
      '169.254.169.254',
      '::1',
      'fd00::1',
      '::ffff:10.0.0.1',
    ])
      expect(isPrivateIp(ip)).toBe(true);
    for (const ip of ['8.8.8.8', '172.32.0.1', '2606:4700::1']) expect(isPrivateIp(ip)).toBe(false);
  });
});
