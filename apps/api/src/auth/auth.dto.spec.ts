import {
  changePasswordSchema,
  expectedSalaryDateSchema,
  normalizeCountryPhone,
  registerSchema,
  resetPasswordSchema,
  setupProfileSchema,
  updateCustomerProfileSchema,
  verifyEmailSchema,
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

  it('validates profile updates and password change payloads', () => {
    expect(
      updateCustomerProfileSchema.safeParse({
        firstName: 'Paul',
        countryCode: 'NG',
        phoneNumber: '08034567890',
        expectedSalaryDay: 28,
      }).success,
    ).toBe(true);

    expect(updateCustomerProfileSchema.safeParse({}).success).toBe(false);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'OldPassword!2025',
        newPassword: 'NewPassword!2026',
      }).success,
    ).toBe(true);

    expect(
      changePasswordSchema.safeParse({
        currentPassword: 'SamePassword!2026',
        newPassword: 'SamePassword!2026',
      }).success,
    ).toBe(false);

    expect(
      verifyEmailSchema.safeParse({
        email: 'Progress@Gmail.com',
        token: '141234',
      }).success,
    ).toBe(true);

    expect(
      verifyEmailSchema.safeParse({
        token: '14123',
      }).success,
    ).toBe(false);

    expect(
      resetPasswordSchema.safeParse({
        email: 'progress@gmail.com',
        token: '141234',
        newPassword: 'NewPassword!2026',
        confirmPassword: 'NewPassword!2026',
      }).success,
    ).toBe(true);
  });
});
