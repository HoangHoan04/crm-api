import { classify, fillMessage, npsOf } from './nps.rules';

it('phân loại và tính NPS', () => {
  expect([10, 9, 8, 7, 6, 0].map(classify)).toEqual([
    'promoter',
    'promoter',
    'passive',
    'passive',
    'detractor',
    'detractor',
  ]);
  expect(npsOf([10, 10, 9, 8, 3])).toEqual({
    promoter: 3,
    passive: 1,
    detractor: 1,
    total: 5,
    nps: 40,
  });
  expect(npsOf([]).nps).toBeNull();
});
it('điền tin', () => {
  expect(fillMessage('Chào {ten}, {duong_dan} {ten}', 'An', 'U')).toBe('Chào An, U An');
});
