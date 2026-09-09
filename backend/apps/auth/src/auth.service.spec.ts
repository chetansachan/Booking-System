import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { FixedClock, type EventPublisher } from '@app/common';
import {
  ERROR_CODES,
  EVENT_TYPES,
  type EventEnvelope,
  type UserRegisteredV1,
} from '@app/contracts';
import { AuthService } from './auth.service';
import { DUMMY_PASSWORD_HASH, PasswordHasher } from './password/password.hasher';
import { InMemoryRefreshTokenStore } from './tokens/in-memory-refresh-token.store';
import { TokenService } from './tokens/token.service';
import { InMemoryUserRepository } from './users/in-memory-user.repository';
import { TEST_PRIVATE_KEY } from '../../../test/support/keys';
import { NOW } from '../../../test/support/fixtures';

class RecordingPublisher implements EventPublisher {
  readonly events: EventEnvelope<unknown>[] = [];
  failNext = false;

  async publish(event: EventEnvelope<unknown>): Promise<void> {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('broker down');
    }
    this.events.push(event);
  }
}

describe('AuthService', () => {
  let clock: FixedClock;
  let users: InMemoryUserRepository;
  let publisher: RecordingPublisher;
  let hasher: PasswordHasher;
  let tokens: TokenService;
  let service: AuthService;

  const credentials = {
    email: 'user@example.com',
    password: 'correct-horse-battery',
    displayName: 'Chetan',
  };

  beforeEach(() => {
    clock = new FixedClock(NOW);
    users = new InMemoryUserRepository();
    publisher = new RecordingPublisher();
    hasher = new PasswordHasher();
    const signer = new JwtService({
      privateKey: TEST_PRIVATE_KEY,
      signOptions: { algorithm: 'RS256' },
    });
    tokens = new TokenService(signer, new InMemoryRefreshTokenStore(), clock, {
      accessTokenTtlSeconds: 900,
      refreshTokenTtlSeconds: 3600,
    });
    service = new AuthService(users, clock, publisher, hasher, tokens);
  });

  describe('register', () => {
    it('normalizes the email and hashes the password', async () => {
      const result = await service.register({
        ...credentials,
        email: '  User@Example.COM ',
        displayName: '  Chetan  ',
      });

      expect(result.user.email).toBe('user@example.com');
      expect(result.user.displayName).toBe('Chetan');
      expect(result.user.role).toBe('USER');
      expect(result.tokens.accessToken).toBeTruthy();
      expect(result.tokens.refreshToken).toBeTruthy();

      const stored = await users.findByEmail('user@example.com');
      expect(stored?.passwordHash).not.toBe(credentials.password);
      await expect(hasher.verify(credentials.password, stored?.passwordHash ?? '')).resolves.toBe(
        true,
      );
    });

    it('defaults the display name to the email local part', async () => {
      const result = await service.register({
        email: 'meera@example.com',
        password: 'long-enough-password',
      });

      expect(result.user.displayName).toBe('meera');
    });

    it('publishes user.registered with a correlation id', async () => {
      await service.register({ ...credentials, correlationId: 'corr-42' });

      expect(publisher.events).toHaveLength(1);
      const event = publisher.events[0];
      expect(event?.type).toBe(EVENT_TYPES.USER_REGISTERED);
      expect(event?.correlationId).toBe('corr-42');
      expect(event?.version).toBe(1);
      const data = event?.data as UserRegisteredV1;
      expect(data.email).toBe('user@example.com');
      expect(data.displayName).toBe('Chetan');
      expect(data.role).toBe('USER');
    });

    it('rejects a duplicate email case-insensitively', async () => {
      await service.register(credentials);

      await expect(
        service.register({ ...credentials, email: 'USER@EXAMPLE.COM' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.EMAIL_ALREADY_REGISTERED, status: 409 });
      expect(await users.findByEmail('user@example.com')).not.toBeNull();
    });

    it('rejects an invalid email', async () => {
      await expect(
        service.register({ ...credentials, email: 'not-an-email' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.VALIDATION_FAILED, status: 422 });
    });

    it('rejects a short password', async () => {
      await expect(
        service.register({ ...credentials, password: 'short' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.WEAK_PASSWORD, status: 422 });
    });

    it('rejects an over-long password', async () => {
      await expect(
        service.register({ ...credentials, password: 'x'.repeat(129) }),
      ).rejects.toMatchObject({ code: ERROR_CODES.WEAK_PASSWORD });
    });

    it('still registers when the welcome event cannot be published', async () => {
      publisher.failNext = true;
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);

      const result = await service.register(credentials);

      expect(result.user.email).toBe('user@example.com');
      expect(await users.findByEmail('user@example.com')).not.toBeNull();
    });
  });

  describe('login', () => {
    beforeEach(async () => {
      await service.register(credentials);
    });

    it('returns a new token pair for valid credentials', async () => {
      const result = await service.login({
        email: ' USER@example.com ',
        password: credentials.password,
      });

      expect(result.user.email).toBe('user@example.com');
      expect(result.tokens.accessToken).toBeTruthy();
    });

    it('runs a dummy verification for an unknown email', async () => {
      const verify = jest.spyOn(hasher, 'verify');

      await expect(
        service.login({ email: 'nobody@example.com', password: 'whatever-password' }),
      ).rejects.toMatchObject({ code: ERROR_CODES.INVALID_CREDENTIALS });

      expect(verify).toHaveBeenCalledWith('whatever-password', DUMMY_PASSWORD_HASH);
    });

    it('uses the same error for an unknown email and a wrong password', async () => {
      const unknown = await service
        .login({ email: 'nobody@example.com', password: 'whatever-password' })
        .catch((error: unknown) => error);
      const wrong = await service
        .login({ email: credentials.email, password: 'wrong-password' })
        .catch((error: unknown) => error);

      expect(unknown).toMatchObject({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid email or password',
        status: 401,
      });
      expect(wrong).toMatchObject({
        code: ERROR_CODES.INVALID_CREDENTIALS,
        message: 'Invalid email or password',
        status: 401,
      });
    });
  });

  describe('refresh and logout', () => {
    it('rotates the refresh token', async () => {
      const registered = await service.register(credentials);

      const refreshed = await service.refresh(registered.tokens.refreshToken);

      expect(refreshed.refreshToken).not.toBe(registered.tokens.refreshToken);
      expect(refreshed.accessToken).toBeTruthy();
    });

    it('rejects a revoked refresh token after logout', async () => {
      const registered = await service.register(credentials);
      await service.logout(registered.tokens.refreshToken);

      await expect(service.refresh(registered.tokens.refreshToken)).rejects.toMatchObject({
        code: ERROR_CODES.REFRESH_TOKEN_REUSED,
        status: 401,
      });
    });
  });

  it('runs two registrations in separate token families', async () => {
    const first = await service.register(credentials);
    const second = await service.register({
      email: 'second@example.com',
      password: 'another-long-password',
    });

    const firstRefresh = await service.refresh(first.tokens.refreshToken);

    expect(firstRefresh.refreshToken).not.toBe(second.tokens.refreshToken);
    await expect(service.refresh(second.tokens.refreshToken)).resolves.toBeDefined();
  });
});
