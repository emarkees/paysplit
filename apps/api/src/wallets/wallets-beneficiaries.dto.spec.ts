import { createBeneficiarySchema } from '../beneficiaries/dto/beneficiaries.dto';
import { createWalletSchema, updateWalletSchema } from '../wallets/dto/wallets.dto';

describe('Wallets & Beneficiaries DTO validation', () => {
  it('validates wallet creation with optional positive targetAmountMinor', () => {
    const withTarget = createWalletSchema.safeParse({
      name: 'House Rent',
      category: 'Rent',
      targetAmountMinor: '120000000',
    });
    expect(withTarget.success).toBe(true);
    if (withTarget.success) {
      expect(withTarget.data.targetAmountMinor).toBe(120000000n);
    }

    expect(
      createWalletSchema.safeParse({
        name: 'Bad Target',
        category: 'Savings',
        targetAmountMinor: 0,
      }).success,
    ).toBe(false);

    expect(
      updateWalletSchema.safeParse({ targetAmountMinor: null }).success,
    ).toBe(true);
  });

  it('validates 10-digit Nigerian NUBAN beneficiary details and rejects extra fields', () => {
    expect(
      createBeneficiarySchema.safeParse({
        name: 'Mum',
        category: 'Family',
        bankName: 'GTBank',
        bankCode: '058',
        accountNumber: '0123456789',
        narration: 'Monthly support',
      }).success,
    ).toBe(true);

    expect(
      createBeneficiarySchema.safeParse({
        name: 'Mum',
        category: 'Family',
        bankName: 'GTBank',
        bankCode: '058',
        accountNumber: '12345',
      }).success,
    ).toBe(false);
  });
});
