import { mergeCustomData } from './custom-field.rules';

const f = (type: string, x = {}) => ({ code: 'a', label: 'A', type, ...x });
const run = (field: any, v: unknown, cur: any = null) => mergeCustomData([field], cur, { a: v });

describe('trường tùy chỉnh', () => {
  it('kiểm theo loại', () => {
    expect(run(f('number', { min: 1 }), '5').data).toEqual({ a: 5 });
    expect(run(f('number', { min: 1 }), 0).errors).toHaveLength(1);
    expect(run(f('number'), 'x').errors).toHaveLength(1);
    expect(run(f('url'), 'javascript:alert(1)').errors).toHaveLength(1);
    expect(run(f('select', { options: [{ value: 'x', label: 'X' }] }), 'y').errors).toHaveLength(1);
    expect(run(f('multiselect', { options: ['x', 'y'] }), ['x', 'x']).data).toEqual({ a: ['x'] });
    expect(run(f('email'), 'a@b.vn').errors).toEqual([]);
    expect(run(f('date'), '30/12/2026').errors).toHaveLength(1);
  });
  it('bắt buộc, bỏ khóa lạ, giữ trường đã ngừng', () => {
    expect(run(f('text', { required: true }), '').errors).toEqual(['A là bắt buộc']);
    const r = mergeCustomData(
      [f('text'), { code: 'old', label: 'O', type: 'text', isActive: false }],
      { old: '1', a: '2' },
      { a: '3', old: '9', la: 1 },
    );
    expect(r.data).toEqual({ old: '1', a: '3' });
  });
  it('để trống thì xóa giá trị', () => {
    expect(run(f('text'), '', { a: 'x' }).data).toEqual({});
  });
});
