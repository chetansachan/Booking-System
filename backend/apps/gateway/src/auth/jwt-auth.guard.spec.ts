import { UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ExecutionContext } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import { JwtAuthGuard } from './jwt-auth.guard';
import { TEST_PRIVATE_KEY, TEST_PUBLIC_KEY, signAccessToken, signExpiredAccessToken } from '../../../../test/support/keys';

interface TestRequest {
  headers: Record<string, string | undefined>;
  user?: unknown;
}

function contextFor(request: TestRequest): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
}

function reflectorWith(isPublic: boolean): Reflector {
  return {
    getAllAndOverride: jest.fn().mockReturnValue(isPublic),
  } as unknown as Reflector;
}

describe('JwtAuthGuard', () => {
  const jwt = new JwtService();

  function guard(isPublic = false, publicKey = TEST_PUBLIC_KEY): JwtAuthGuard {
    return new JwtAuthGuard(reflectorWith(isPublic), jwt, publicKey);
  }

  it('allows routes marked @Public without a token', async () => {
    await expect(guard(true).canActivate(contextFor({ headers: {} }))).resolves.toBe(true);
  });

  it('rejects a request without an Authorization header', async () => {
    await expect(guard().canActivate(contextFor({ headers: {} }))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a non-Bearer scheme', async () => {
    await expect(
      guard().canActivate(contextFor({ headers: { authorization: 'Basic abc' } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('accepts a valid access token and attaches the claims', async () => {
    const request: TestRequest = {
      headers: { authorization: `Bearer ${signAccessToken()}` },
    };

    await expect(guard().canActivate(contextFor(request))).resolves.toBe(true);
    expect(request.user).toMatchObject({
      sub: 'user-1',
      email: 'user@example.com',
      role: 'USER',
    });
  });

  it('rejects an expired token', async () => {
    await expect(
      guard().canActivate(
        contextFor({ headers: { authorization: `Bearer ${signExpiredAccessToken()}` } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token signed by a different key', async () => {
    const { generateKeyPairSync } = await import('node:crypto');
    const { privateKey } = generateKeyPairSync('rsa', {
      modulusLength: 2048,
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    const attacker = new JwtService({
      privateKey,
      signOptions: { algorithm: 'RS256' },
    });
    const token = attacker.sign(
      { sub: 'attacker', email: 'evil@example.com', role: 'ADMIN', typ: 'access' },
      { algorithm: 'RS256', issuer: 'booking-platform', audience: 'booking-platform-clients' },
    );

    await expect(
      guard().canActivate(contextFor({ headers: { authorization: `Bearer ${token}` } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token with the wrong issuer', async () => {
    await expect(
      guard().canActivate(
        contextFor({
          headers: { authorization: `Bearer ${signAccessToken({ issuer: 'someone-else' })}` },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a token with the wrong audience', async () => {
    await expect(
      guard().canActivate(
        contextFor({
          headers: { authorization: `Bearer ${signAccessToken({ audience: 'other-api' })}` },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects a non-access token type', async () => {
    const token = new JwtService({
      privateKey: TEST_PRIVATE_KEY,
      signOptions: { algorithm: 'RS256' },
    }).sign(
      { sub: 'user-1', email: 'user@example.com', role: 'USER', typ: 'refresh' },
      {
        algorithm: 'RS256',
        expiresIn: 900,
        issuer: 'booking-platform',
        audience: 'booking-platform-clients',
      },
    );

    await expect(
      guard().canActivate(contextFor({ headers: { authorization: `Bearer ${token}` } })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('fails closed when no public key is configured', async () => {
    await expect(
      guard(false, '').canActivate(
        contextFor({ headers: { authorization: `Bearer ${signAccessToken()}` } }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
