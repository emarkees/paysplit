import { ConfigService } from '@nestjs/config';
import { EncryptionService } from './encryption.service';

describe('EncryptionService', () => {
  const validHexKey =
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

  const makeService = (key = validHexKey): EncryptionService => {
    const mockConfig = {
      getOrThrow: () => key,
    } as unknown as ConfigService;
    return new EncryptionService(mockConfig);
  };

  it('rejects keys that are not 32 bytes', () => {
    expect(() => makeService('abcd')).toThrow(
      'PII_ENCRYPTION_KEY must decode to exactly 32 bytes',
    );
  });

  it('encrypts and decrypts sensitive values with unique IVs', () => {
    const service = makeService();
    const plaintext = '22345678901';

    const first = service.encrypt(plaintext);
    const second = service.encrypt(plaintext);

    expect(first).not.toBe(plaintext);
    expect(first).not.toBe(second);
    expect(service.decrypt(first)).toBe(plaintext);
    expect(service.decrypt(second)).toBe(plaintext);
  });

  it('throws when ciphertext or auth tag is tampered with', () => {
    const service = makeService();
    const encrypted = service.encrypt('12345678901');
    const [iv, tag, cipher] = encrypted.split(':');
    const tampered = `${iv}:${tag}:ff${cipher?.slice(2) ?? ''}`;

    expect(() => service.decrypt(tampered)).toThrow();
  });
});
