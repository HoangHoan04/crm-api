import { AgentLite, callKpis, PhoneMatch, resolveMatch, routeCall } from './call.rules';

const m = (p: Partial<PhoneMatch>): PhoneMatch => ({
  subjectType: 'customer',
  subjectId: 'x',
  name: 'n',
  customerId: null,
  ownerEmployeeId: null,
  ...p,
});

describe('resolveMatch (QT-85)', () => {
  it('khách và liên hệ của chính khách đó là một; gắn vào người liên hệ', () => {
    const r = resolveMatch([
      m({ subjectId: 'c1', customerId: 'c1' }),
      m({ subjectType: 'contact', subjectId: 'k1', customerId: 'c1' }),
    ]);
    expect(r.count).toBe(1);
    expect(r.auto?.subjectId).toBe('k1');
  });
  it('khớp hai khách thì không tự gắn', () => {
    const r = resolveMatch([
      m({ subjectId: 'c1', customerId: 'c1' }),
      m({ subjectId: 'c2', customerId: 'c2' }),
    ]);
    expect(r).toEqual({ count: 2, auto: null });
  });
  it('không khớp ai', () => expect(resolveMatch([])).toEqual({ count: 0, auto: null }));
});

describe('routeCall', () => {
  const a = (employeeId: string, groupCode: string, presence: string): AgentLite => ({
    employeeId,
    extension: `ext-${employeeId}`,
    groupCode,
    presence,
  });
  it('người phụ trách rảnh thì chuyển thẳng', () =>
    expect(routeCall('1', [a('1', 'KD', 'available')], 'CSKH').extensions).toEqual(['ext-1']));
  it('bận thì chuyển nhóm của người đó', () => {
    const r = routeCall(
      '1',
      [a('1', 'KD', 'busy'), a('2', 'KD', 'available'), a('3', 'CSKH', 'available')],
      'CSKH',
    );
    expect(r).toEqual({ extensions: ['ext-2'], group: 'KD', reason: 'group' });
  });
  it('khách mới vào nhóm mặc định; không ai rảnh thì báo', () =>
    expect(routeCall(null, [a('3', 'CSKH', 'offline')], 'CSKH').reason).toBe('nobody'));
});

it('callKpis tính đúng năm chỉ số', () => {
  const t = (s: number) => new Date(Date.UTC(2026, 0, 1, 2, 0, s));
  const k = callKpis(
    [
      {
        direction: 'inbound',
        status: 'completed',
        startedAt: t(0),
        answeredAt: t(10),
        endedAt: t(70),
        wrapSeconds: 20,
        resolvedFirstCall: true,
      },
      {
        direction: 'inbound',
        status: 'completed',
        startedAt: t(0),
        answeredAt: t(40),
        endedAt: t(100),
        wrapSeconds: 0,
        resolvedFirstCall: false,
      },
      { direction: 'inbound', status: 'missed', startedAt: t(0), endedAt: t(30), wrapSeconds: 0 },
      {
        direction: 'outbound',
        status: 'completed',
        startedAt: t(0),
        answeredAt: t(5),
        endedAt: t(35),
        wrapSeconds: 10,
        outcome: 'reached',
      },
      {
        direction: 'outbound',
        status: 'no_answer',
        startedAt: t(0),
        endedAt: t(30),
        wrapSeconds: 0,
        outcome: 'no_answer',
      },
    ],
    20,
  );
  expect(k).toMatchObject({
    inbound: 3,
    missed: 1,
    missRate: 33.3,
    serviceLevel: 33.3,
    avgHandleSeconds: 60,
    firstCallResolution: 50,
    contactRate: 50,
  });
});
