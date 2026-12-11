import {
  statementQuerySchema,
  transactionHistoryQuerySchema,
} from './dto/reporting.dto';

describe('Reporting DTOs', () => {
  it('validates statement CSV/PDF query parameters and date formats', () => {
    expect(
      statementQuerySchema.safeParse({
        format: 'pdf',
        from: '2026-01-01',
        to: '2026-01-31',
      }).success,
    ).toBe(true);

    expect(
      statementQuerySchema.safeParse({
        format: 'xlsx',
        from: '2026-01-01',
        to: '2026-01-31',
      }).success,
    ).toBe(false);
  });

  it('validates transaction filter queries and clamps page/limit bounds', () => {
    const parsed = transactionHistoryQuerySchema.safeParse({
      page: '2',
      limit: '50',
      txType: 'salary_receipt',
      status: 'posted',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.page).toBe(2);
      expect(parsed.data.limit).toBe(50);
    }

    expect(
      transactionHistoryQuerySchema.safeParse({ limit: 500 }).success,
    ).toBe(false);
  });
});
