import { computeNextExpectedSalaryDate } from './salary-date.utils';

describe('computeNextExpectedSalaryDate', () => {
  it('clamps day 31 to the last day of February in non-leap and leap years', () => {
    expect(
      computeNextExpectedSalaryDate(31, new Date('2026-02-10T00:00:00Z')),
    ).toBe('2026-02-28');
    expect(
      computeNextExpectedSalaryDate(31, new Date('2028-02-10T00:00:00Z')),
    ).toBe('2028-02-29');
  });

  it('rolls forward to next month when expected day has already passed', () => {
    expect(
      computeNextExpectedSalaryDate(15, new Date('2026-03-20T00:00:00Z')),
    ).toBe('2026-04-15');
    expect(
      computeNextExpectedSalaryDate(31, new Date('2026-01-31T00:00:00Z')),
    ).toBe('2026-01-31');
  });

  it('returns null when expectedSalaryDay is unset or out of range', () => {
    expect(computeNextExpectedSalaryDate(null)).toBeNull();
    expect(computeNextExpectedSalaryDate(0)).toBeNull();
    expect(computeNextExpectedSalaryDate(32)).toBeNull();
  });
});
