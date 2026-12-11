import {
  adminInitiatePayInSchema,
  adminUsersQuerySchema,
} from './dto/admin.dto';

describe('Admin Dashboard DTOs', () => {
  it('validates test salary pay-in payload with RFC UUID and positive minor units', () => {
    const parsed = adminInitiatePayInSchema.safeParse({
      userId: '11111111-1111-4111-8111-111111111111',
      amountMinor: '60000000',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.amountMinor).toBe(60000000n);
    }

    expect(
      adminInitiatePayInSchema.safeParse({
        userId: '11111111-1111-4111-8111-111111111111',
        amountMinor: 0,
      }).success,
    ).toBe(false);
  });

  it('transforms eligibleForPayIn boolean query string', () => {
    const parsed = adminUsersQuerySchema.safeParse({
      eligibleForPayIn: 'true',
      kycStatus: 'approved',
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.eligibleForPayIn).toBe(true);
    }
  });
});
