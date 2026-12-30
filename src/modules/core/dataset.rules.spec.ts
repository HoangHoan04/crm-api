import { buildDatasetQuery, DATASETS } from './dataset.rules';

const orders = DATASETS.find(d => d.code === 'orders')!;
const run = (b: any, scope: string[] | null = null) => buildDatasetQuery(orders, b, scope);

describe('bộ dữ liệu cho Core', () => {
  it('nhóm theo tháng, tính tổng, lọc bằng tham số', () => {
    const r = run({
      groupBy: [{ field: 'orderDate', interval: 'MONTH' }],
      aggregates: [{ field: 'total', fn: 'SUM', as: 'revenue' }],
      filters: [{ field: 'orderDate', op: 'BETWEEN', value: ['2026-12-01', '2026-12-31'] }],
      sort: [{ field: 'revenue', dir: 'DESC' }],
    });
    expect(r.sql).toContain(`date_trunc('month'`);
    expect(r.sql).toContain('ORDER BY 2 DESC');
    expect(r.params).toEqual(['2026-12-01', '2026-12-31']);
    expect(r.columns.map(c => c.type)).toEqual(['date', 'money']);
  });
  it('áp phạm vi người phụ trách', () => {
    const r = run({ select: ['code'] }, ['e1']);
    expect(r.params[0]).toEqual(['e1']);
    expect(r.sql).toContain('o."ownerEmployeeId" = ANY($1::uuid[])');
  });
  it('không cho chữ lạ lọt vào SQL', () => {
    const evil = `x"; DROP TABLE users; --`;
    const bad = [
      { select: [evil] },
      { groupBy: [{ field: 'orderDate', interval: evil }], aggregates: [{ fn: 'COUNT' }] },
      { aggregates: [{ fn: evil }] },
      { aggregates: [{ fn: 'COUNT', as: evil }] },
      { filters: [{ field: evil, op: 'EQ', value: 1 }] },
      { filters: [{ field: 'total', op: evil, value: 1 }] },
      { filters: [{ field: 'total', op: 'EQ', value: evil }] },
      { sort: [{ field: evil }] },
      { limit: evil },
      { offset: -1 },
    ];
    for (const b of bad) expect(() => run(b)).toThrow();
    const r = run({ filters: [{ field: 'customerName', op: 'CONTAINS', value: evil }] });
    expect(r.sql).not.toContain('DROP');
    expect(run({ select: ['code'], sort: [{ field: 'code', dir: evil }] }).sql).not.toContain(
      'DROP',
    );
  });
  it('không cộng hay nhóm sai loại trường', () => {
    expect(() => run({ aggregates: [{ field: 'code', fn: 'SUM' }] })).toThrow();
    expect(() => run({ groupBy: [{ field: 'total' }], aggregates: [{ fn: 'COUNT' }] })).toThrow();
    expect(() => run({ aggregates: [{ fn: 'SUM' }] })).toThrow();
  });
  it('giới hạn 5000 dòng', () => {
    expect(run({ limit: 99999 }).sql).toContain('LIMIT 5000');
  });
  it('mã trường trong mỗi bộ không trùng', () => {
    for (const d of DATASETS) expect(new Set(d.fields.map(f => f.code)).size).toBe(d.fields.length);
  });
});
