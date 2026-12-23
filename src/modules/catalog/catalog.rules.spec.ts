import { validateStageProbability } from './catalog.rules';

describe('validateStageProbability (QT-08)', () => {
  it('giai đoạn mở nhận 0–100', () => {
    expect(validateStageProbability('open', 0)).toBeNull();
    expect(validateStageProbability('open', 55.5)).toBeNull();
    expect(validateStageProbability('open', 100)).toBeNull();
  });
  it('ngoài khoảng 0–100 bị từ chối', () => {
    expect(validateStageProbability('open', -1)).toBe('stage_probability_range');
    expect(validateStageProbability('open', 101)).toBe('stage_probability_range');
    expect(validateStageProbability('open', NaN)).toBe('stage_probability_range');
  });
  it('Thắng phải 100, Thua phải 0', () => {
    expect(validateStageProbability('won', 90)).toBe('stage_won_must_be_100');
    expect(validateStageProbability('won', 100)).toBeNull();
    expect(validateStageProbability('lost', 10)).toBe('stage_lost_must_be_0');
    expect(validateStageProbability('lost', 0)).toBeNull();
  });
});
