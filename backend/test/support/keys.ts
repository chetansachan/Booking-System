import { generateKeyPairSync } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { JWT_AUDIENCE, JWT_ISSUER, type UserRole } from '@app/contracts';

const { privateKey, publicKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
});

export const TEST_PRIVATE_KEY = privateKey;
export const TEST_PUBLIC_KEY = publicKey;

const signer = new JwtService({
  privateKey: TEST_PRIVATE_KEY,
  signOptions: { algorithm: 'RS256' },
});

export interface AccessTokenOptions {
  sub?: string;
  email?: string;
  displayName?: string;
  role?: UserRole;
  expiresInSeconds?: number;
  issuer?: string;
  audience?: string;
}

export function signAccessToken(options: AccessTokenOptions = {}): string {
  return signer.sign(
    {
      sub: options.sub ?? 'user-1',
      email: options.email ?? 'user@example.com',
      displayName: options.displayName ?? 'Test User',
      role: options.role ?? 'USER',
      typ: 'access',
    },
    {
      algorithm: 'RS256',
      expiresIn: options.expiresInSeconds ?? 900,
      issuer: options.issuer ?? JWT_ISSUER,
      audience: options.audience ?? JWT_AUDIENCE,
    },
  );
}

export function signExpiredAccessToken(): string {
  return signer.sign(
    {
      sub: 'user-1',
      email: 'user@example.com',
      role: 'USER',
      typ: 'access',
    },
    {
      algorithm: 'RS256',
      expiresIn: -1,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    },
  );
}
