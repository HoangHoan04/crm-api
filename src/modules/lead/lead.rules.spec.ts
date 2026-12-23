import { canTransition, firstContactDue } from './lead.rules';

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
