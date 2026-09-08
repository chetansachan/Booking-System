import { createHash } from 'node:crypto';
import { JwtService } from '@nestjs/jwt';
import { FixedClock } from '@app/common';
import { ERROR_CODES, JWT_AUDIENCE, JWT_ISSUER } from '@app/contracts';
import { InMemoryRefreshTokenStore } from './in-memory-refresh-token.store';
import { TokenService } from './token.service';
import { TEST_PRIVATE_KEY, TEST_PUBLIC_KEY } from '../../../../test/support/keys';
import { NOW } from '../../../../test/support/fixtures';

describe('TokenService', () => {
  let clock: FixedClock;
  let store: InMemoryRefreshTokenStore;
  let service: TokenService;
  let verifier: JwtService;

  const user = {
    id: 'user-1',
    email: 'user@example.com',
    displayName: 'Test User',
    role: 'USER' as const,
  };

  beforeEach(() => {
    clock = new FixedClock(NOW);
    store = new InMemoryRefreshTokenStore();
    verifier = new JwtService();
    const signer = new JwtService({
      privateKey: TEST_PRIVATE_KEY,
      signOptions: { algorithm: 'RS256' },
    });
    service = new TokenService(signer, store, clock, {
      accessTokenTtlSeconds: 900,
      refreshTokenTtlSeconds: 3600,
    });
  });

  async function decode(accessToken: string): Promise<Record<string, unknown>> {
    return verifier.verifyAsync<Record<string, unknown>>(accessToken, {
      publicKey: TEST_PUBLIC_KEY,
      algorithms: ['RS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
  }

  it('issues an RS256 access token with the expected claims', async () => {
    const tokens = await service.issuePair(user);

    const payload = await decode(tokens.accessToken);
    expect(payload).toMatchObject({
      sub: 'user-1',
      email: 'user@example.com',
      role: 'USER',
      typ: 'access',
    });
    expect(tokens.tokenType).toBe('Bearer');
    expect(tokens.accessTokenExpiresIn).toBe(900);
  });

  it('stores only a hash of the refresh token', async () => {
    const tokens = await service.issuePair(user);

    const record = await store.findByHash(hash(tokens.refreshToken));
    expect(record).not.toBeNull();
    expect(record?.tokenHash).not.toBe(tokens.refreshToken);
    expect(record?.tokenHash).toBe(hash(tokens.refreshToken));
    expect(tokens.refreshToken.length).toBeGreaterThan(40);
  });

  it('rotates the refresh token and returns a new pair', async () => {
    const first = await service.issuePair(user);
    const firstHash = hash(first.refreshToken);

    const second = await service.refresh(first.refreshToken);

    expect(second.refreshToken).not.toBe(first.refreshToken);
    expect(second.accessToken).not.toBe(first.accessToken);
    const oldRecord = await store.findByHash(firstHash);
    expect(oldRecord?.revokedAt).not.toBeNull();
    expect(oldRecord?.replacedBy).toBeTruthy();

    const payload = await decode(second.accessToken);
    expect(payload.sub).toBe('user-1');
  });

  it('revokes the whole family when a rotated token is replayed', async () => {
    const first = await service.issuePair(user);
    const second = await service.refresh(first.refreshToken);

    await expect(service.refresh(first.refreshToken)).rejects.toMatchObject({
      code: ERROR_CODES.REFRESH_TOKEN_REUSED,
      status: 401,
    });

    // The legitimate replacement is revoked as a theft response.
    await expect(service.refresh(second.refreshToken)).rejects.toMatchObject({
      code: ERROR_CODES.REFRESH_TOKEN_REUSED,
    });

    const familyId = (await store.findByHash(hash(second.refreshToken)))?.familyId;
    expect(familyId).toBeTruthy();
    const records = await store.listFamily(familyId ?? '');
    expect(records).toHaveLength(2);
    expect(records.every((record) => record.revokedAt !== null)).toBe(true);
  });

  it('rejects an unknown refresh token', async () => {
    await expect(service.refresh('not-a-real-token')).rejects.toMatchObject({
      code: ERROR_CODES.INVALID_REFRESH_TOKEN,
      status: 401,
    });
  });

  it('rejects an expired refresh token and revokes it', async () => {
    const tokens = await service.issuePair(user);
    const tokenHash = hash(tokens.refreshToken);
    clock.advanceMs(3_600_001);

    await expect(service.refresh(tokens.refreshToken)).rejects.toMatchObject({
      code: ERROR_CODES.INVALID_REFRESH_TOKEN,
    });

    expect((await store.findByHash(tokenHash))?.revokedAt).not.toBeNull();
  });

  it('allows only one of several concurrent refreshes to succeed', async () => {
    const tokens = await service.issuePair(user);

    const results = await Promise.allSettled(
      Array.from({ length: 10 }, () => service.refresh(tokens.refreshToken)),
    );
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(9);
    for (const result of rejected) {
      expect((result.reason as { code?: string }).code).toBe(ERROR_CODES.REFRESH_TOKEN_RACE);
    }

    // The winner's token stays valid: a race is not treated as theft.
    const winner = fulfilled[0];
    if (winner?.status !== 'fulfilled') throw new Error('expected a winner');
    await expect(service.refresh(winner.value.refreshToken)).resolves.toBeDefined();
  });

  it('revokes a refresh token on logout', async () => {
    const tokens = await service.issuePair(user);

    await service.logout(tokens.refreshToken);

    const record = await store.findByHash(hash(tokens.refreshToken));
    expect(record?.revokedAt).not.toBeNull();
    await expect(service.refresh(tokens.refreshToken)).rejects.toMatchObject({
      code: ERROR_CODES.REFRESH_TOKEN_REUSED,
    });
  });

  it('is idempotent when logging out twice', async () => {
    const tokens = await service.issuePair(user);

    await service.logout(tokens.refreshToken);
    await expect(service.logout(tokens.refreshToken)).resolves.toBeUndefined();
  });
});

function hash(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}
