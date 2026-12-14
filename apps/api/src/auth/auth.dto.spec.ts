import {
  expectedSalaryDateSchema,
  normalizeCountryPhone,
  registerSchema,
  setupProfileSchema,
} from './dto/auth.dto';

describe('auth.dto schemas & phone validation', () => {
  it('validates strong registration payloads and rejects mismatched passwords or extra fields', () => {
    const valid = registerSchema.safeParse({
      firstName: 'Adeyemi',
      lastName: 'Olusola',
      email: 'Adeyemi@Example.com',
      password: 'Password!2026',
      confirmPassword: 'Password!2026',
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.email).toBe('adeyemi@example.com');
    }

    const mismatch = registerSchema.safeParse({
      firstName: 'Adeyemi',
      lastName: 'Olusola',
      email: 'adeyemi@example.com',
      password: 'Password!2026',
      confirmPassword: 'OtherPassword!2026',
    });
    expect(mismatch.success).toBe(false);

    const massAssignment = registerSchema.safeParse({
      firstName: 'Adeyemi',
      lastName: 'Olusola',
      email: 'adeyemi@example.com',
      password: 'Password!2026',
      confirmPassword: 'Password!2026',
      kycStatus: 'approved',
    });
    expect(massAssignment.success).toBe(false);
  });

  it('normalizes Nigerian phone numbers and validates international E.164', () => {
    expect(normalizeCountryPhone('NG', '08012345678')).toBe('+2348012345678');
    expect(normalizeCountryPhone('NG', '+2348012345678')).toBe(
      '+2348012345678',
    );
    expect(normalizeCountryPhone('NG', '12345')).toBeNull();
    expect(normalizeCountryPhone('GB', '+447911123456')).toBe('+447911123456');
    expect(
      setupProfileSchema.safeParse({
        countryCode: 'ng',
        phoneNumber: '08012345678',
      }).success,
    ).toBe(true);
  });

  it('enforces expectedSalaryDay between 1 and 31', () => {
    expect(
      expectedSalaryDateSchema.safeParse({ expectedSalaryDay: 25 }).success,
    ).toBe(true);
    expect(
      expectedSalaryDateSchema.safeParse({ expectedSalaryDay: 0 }).success,
    ).toBe(false);
    expect(
      expectedSalaryDateSchema.safeParse({ expectedSalaryDay: 32 }).success,
    ).toBe(false);
  });
});
