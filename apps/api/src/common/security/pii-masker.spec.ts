import {
  maskAccountNumber,
  maskEmail,
  maskGovernmentId,
  maskPhone,
} from './pii-masker';

describe('pii-masker', () => {
  it('masks bank account numbers keeping only the last 4 digits', () => {
    expect(maskAccountNumber('0123456789')).toBe('******6789');
    expect(maskAccountNumber('1234')).toBe('****');
  });

  it('masks BVN and NIN identifiers keeping only the last 4 digits', () => {
    expect(maskGovernmentId('22345678901')).toBe('*******8901');
  });

  it('masks email addresses while preserving domain', () => {
    expect(maskEmail('adeyemi@example.com')).toBe('a***@example.com');
    expect(maskEmail('a@example.com')).toBe('***');
  });

  it('masks phone numbers keeping prefix and last 4 digits', () => {
    expect(maskPhone('+2348012345678')).toBe('+234******5678');
  });
});
