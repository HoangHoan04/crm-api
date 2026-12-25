import {
  canTransition,
  DEFAULT_SIGNAL_POINTS,
  firstContactDue,
  leadScore,
  leastBusy,
  nextRoundRobin,
  ratingOf,
  ruleMatches,
} from './lead.rules';

describe('Trạng thái tiềm năng (NV-02)', () => {
  it('đã chuyển đổi thì không đi đâu được nữa', () => {
    for (const to of ['new', 'contacted', 'qualified', 'nurturing', 'disqualified', 'converted']) {
      expect(canTransition('converted', to)).toBe(false);
    }
  });
  it('đã loại chỉ có thể liên hệ lại', () => {
    expect(canTransition('disqualified', 'contacted')).toBe(true);
    expect(canTransition('disqualified', 'converted')).toBe(false);
  });
  it('mới có thể chuyển đổi ngay', () => expect(canTransition('new', 'converted')).toBe(true));
});

describe('Hạn liên hệ lần đầu (QT-15)', () => {
  it('cộng đúng số giờ', () => {
    const t = new Date('2026-12-23T08:00:00Z');
    expect(firstContactDue(t, 24).toISOString()).toBe('2026-12-24T08:00:00.000Z');
  });
});

describe('Chấm điểm tiềm năng', () => {
  it('cộng dấu hiệu, không tính trùng, chặn trong 0–100', () => {
    expect(leadScore(['quote_requested', 'timeline_3m'], DEFAULT_SIGNAL_POINTS)).toBe(50);
    expect(leadScore(['quote_requested', 'quote_requested'], DEFAULT_SIGNAL_POINTS)).toBe(30);
    expect(leadScore(['bad_contact'], DEFAULT_SIGNAL_POINTS)).toBe(0);
    expect(leadScore(['quote_requested'], DEFAULT_SIGNAL_POINTS, 500)).toBe(100);
  });
  it('xếp loại theo ngưỡng 60 và 30', () => {
    expect([60, 59, 30, 29].map(ratingOf)).toEqual(['hot', 'warm', 'warm', 'cold']);
  });
});

describe('Phân người phụ trách', () => {
  it('tiêu chí trống khớp mọi tiềm năng', () => {
    expect(ruleMatches({}, { territoryId: 'a' })).toBe(true);
    expect(ruleMatches({ territoryId: 'b' }, { territoryId: 'a' })).toBe(false);
    expect(ruleMatches({ territoryId: 'a', productId: 'p' }, { territoryId: 'a' })).toBe(false);
  });
  it('xoay vòng bỏ qua người nghỉ', () => {
    const ids = ['a', 'b', 'c'];
    expect(nextRoundRobin(ids, null, new Set(ids))).toBe('a');
    expect(nextRoundRobin(ids, 'a', new Set(['a', 'c']))).toBe('c');
    expect(nextRoundRobin(ids, 'c', new Set(ids))).toBe('a');
    expect(nextRoundRobin(ids, 'a', new Set())).toBeNull();
  });
  it('chọn người ít việc nhất', () => {
    expect(leastBusy(['a', 'b', 'c'], { a: 3, b: 1, c: 1 }, new Set(['a', 'b', 'c']))).toBe('b');
    expect(leastBusy(['a', 'b'], { a: 3 }, new Set(['a']))).toBe('a');
  });
});
