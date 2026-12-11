/**
 * Computes the next expected monthly salary date for a day-of-month (1-31).
 * If the selected day does not exist in a month (e.g. 31 in Feb), falls back
 * to the last calendar day of that month (PRD FR-08).
 */
export function computeNextExpectedSalaryDate(
  expectedSalaryDay: number | null,
  fromDate: Date = new Date(),
): string | null {
  if (
    expectedSalaryDay === null ||
    !Number.isInteger(expectedSalaryDay) ||
    expectedSalaryDay < 1 ||
    expectedSalaryDay > 31
  ) {
    return null;
  }

  const year = fromDate.getUTCFullYear();
  const monthIndex = fromDate.getUTCMonth();
  const todayDay = fromDate.getUTCDate();

  const resolveForMonth = (targetYear: number, targetMonthIndex: number): Date => {
    const lastDayOfMonth = new Date(
      Date.UTC(targetYear, targetMonthIndex + 1, 0),
    ).getUTCDate();
    const day = Math.min(expectedSalaryDay, lastDayOfMonth);
    return new Date(Date.UTC(targetYear, targetMonthIndex, day));
  };

  let candidate = resolveForMonth(year, monthIndex);
  if (candidate.getUTCDate() < todayDay) {
    const nextMonthYear = monthIndex === 11 ? year + 1 : year;
    const nextMonthIndex = (monthIndex + 1) % 12;
    candidate = resolveForMonth(nextMonthYear, nextMonthIndex);
  }

  return candidate.toISOString().slice(0, 10);
}
