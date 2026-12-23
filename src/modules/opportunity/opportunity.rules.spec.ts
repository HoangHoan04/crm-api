import { buildForecast, defaultForecastCategory, weightedAmount } from './opportunity.rules';

describe('Giá trị gia quyền', () => {
  it('giá trị × xác suất', () => {
    expect(weightedAmount(100_000_000, 25)).toBe(25_000_000);
    expect(weightedAmount(1234.56, 50)).toBe(617.28);
  });
});

describe('Nhóm dự báo mặc định', () => {
  it.each([
    [10, 'pipeline'],
    [49.99, 'pipeline'],
    [50, 'best_case'],
    [89, 'best_case'],
    [90, 'commit'],
  ])('%s%% → %s', (p, c) => expect(defaultForecastCategory(p)).toBe(c));
});

describe('buildForecast', () => {
  const rows = [
    {
      amount: 100,
      probability: 50,
      forecastCategory: 'best_case',
      status: 'open',
      expectedCloseDate: '2027-01-10',
    },
    {
      amount: 200,
      probability: 90,
      forecastCategory: 'commit',
      status: 'open',
      expectedCloseDate: '2027-01-20',
    },
    {
      amount: 300,
      probability: 100,
      forecastCategory: 'commit',
      status: 'won',
      expectedCloseDate: '2027-02-01',
    },
    {
      amount: 999,
      probability: 0,
      forecastCategory: 'omitted',
      status: 'lost',
      expectedCloseDate: '2027-02-02',
    },
    {
      amount: 50,
      probability: 10,
      forecastCategory: 'omitted',
      status: 'open',
      expectedCloseDate: '2027-02-03',
    },
  ];
  const { months, total } = buildForecast(rows);

  it('gộp theo tháng, bỏ thua và omitted', () => {
    expect(months.map(m => m.month)).toEqual(['2027-01', '2027-02']);
    expect(total.count).toBe(3);
  });
  it('tính đúng các tổng', () => {
    expect(months[0]).toMatchObject({
      pipeline: 300,
      weighted: 230,
      commit: 200,
      bestCase: 300,
      won: 0,
    });
    expect(months[1]).toMatchObject({ pipeline: 0, weighted: 0, won: 300 });
    expect(total).toMatchObject({ pipeline: 300, weighted: 230, won: 300 });
  });
});
