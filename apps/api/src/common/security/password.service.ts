import { Injectable } from '@nestjs/common';
import * as argon2 from 'argon2';

/**
 * OWASP-aligned Argon2id password hashing helper for customer and admin credentials.
 */
@Injectable()
export class PasswordService {
  async hash(plainPassword: string): Promise<string> {
    return argon2.hash(plainPassword, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }

  async verify(hash: string, plainPassword: string): Promise<boolean> {
    if (!hash || !plainPassword) {
      return false;
    }
    try {
      return await argon2.verify(hash, plainPassword);
    } catch {
      return false;
    }
  }
}
