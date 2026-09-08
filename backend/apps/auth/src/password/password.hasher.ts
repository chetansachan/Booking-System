import { randomBytes, scrypt as scryptCallback, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Injectable } from '@nestjs/common';

const scrypt = promisify(scryptCallback) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number,
) => Promise<Buffer>;

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;
const PREFIX = 'scrypt';

/**
 * Password hashing with Node's built-in scrypt.
 *
 * Argon2id is the production preference; scrypt is used here so the reference
 * project has no native build dependency. The stored format is versioned:
 *   scrypt$<salt-base64url>$<hash-base64url>
 */
@Injectable()
export class PasswordHasher {
  async hash(password: string): Promise<string> {
    const salt = randomBytes(SALT_LENGTH);
    const derived = await scrypt(password, salt, KEY_LENGTH);
    return `${PREFIX}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
  }

  async verify(password: string, stored: string): Promise<boolean> {
    const parts = stored.split('$');
    if (parts.length !== 3 || parts[0] !== PREFIX) return false;
    const saltPart = parts[1];
    const hashPart = parts[2];
    if (!saltPart || !hashPart) return false;

    try {
      const salt = Buffer.from(saltPart, 'base64url');
      const expected = Buffer.from(hashPart, 'base64url');
      if (expected.length !== KEY_LENGTH) return false;
      const actual = await scrypt(password, salt, expected.length);
      return timingSafeEqual(actual, expected);
    } catch {
      return false;
    }
  }
}

/**
 * Valid hash of an unguessable value. Used to spend the same CPU time when the
 * email does not exist, so login cannot be used as an account-enumeration
 * oracle.
 */
export const DUMMY_PASSWORD_HASH = (() => {
  const salt = Buffer.alloc(SALT_LENGTH, 7);
  const derived = scryptSync('this-password-is-never-valid', salt, KEY_LENGTH);
  return `${PREFIX}$${salt.toString('base64url')}$${derived.toString('base64url')}`;
})();
