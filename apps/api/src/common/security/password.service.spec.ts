import { PasswordService } from './password.service';

describe('PasswordService', () => {
  const service = new PasswordService();

  it('hashes with Argon2id and verifies matching password', async () => {
    const hash = await service.hash('StrongPass!2026');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    await expect(service.verify(hash, 'StrongPass!2026')).resolves.toBe(true);
    await expect(service.verify(hash, 'WrongPass!2026')).resolves.toBe(false);
  });
});
