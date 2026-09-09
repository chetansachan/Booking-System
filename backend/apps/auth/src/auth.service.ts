import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  DomainError,
  ERROR_CODES,
  EVENT_TYPES,
  type AuthResultDto,
  type AuthTokensDto,
  type LoginRequest,
  type RegisterRequest,
  type UserRegisteredV1,
} from '@app/contracts';
import {
  CLOCK,
  EVENT_PUBLISHER,
  newId,
  resolveCorrelationId,
  type Clock,
  type EventPublisher,
} from '@app/common';
import { PasswordHasher, DUMMY_PASSWORD_HASH } from './password/password.hasher';
import { TokenService } from './tokens/token.service';
import {
  EmailAlreadyRegisteredError,
  USER_REPOSITORY,
  normalizeEmail,
  toUserDto,
  type User,
  type UserRepository,
} from './users/user';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(EVENT_PUBLISHER) private readonly publisher: EventPublisher,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterRequest): Promise<AuthResultDto> {
    const email = normalizeEmail(input.email);
    if (!EMAIL_PATTERN.test(email)) {
      throw DomainError.validation('email must be a valid email address');
    }
    this.assertPasswordStrength(input.password);

    const existing = await this.users.findByEmail(email);
    if (existing) throw this.emailTaken(email);

    const now = this.clock.now();
    const user: User = {
      id: newId(),
      email,
      passwordHash: await this.hasher.hash(input.password),
      displayName: input.displayName?.trim() || email.split('@')[0] || 'User',
      role: 'USER',
      createdAt: now,
    };

    try {
      await this.users.create(user);
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) throw this.emailTaken(email);
      throw error;
    }

    const tokens = await this.tokens.issuePair(user);
    await this.publishUserRegistered(user, input.correlationId);
    return { user: toUserDto(user), tokens };
  }

  async login(input: LoginRequest): Promise<AuthResultDto> {
    const email = normalizeEmail(input.email);
    const user = await this.users.findByEmail(email);

    if (!user) {
      // Equalize timing with the existing-user path to avoid user enumeration.
      await this.hasher.verify(input.password, DUMMY_PASSWORD_HASH);
      throw this.invalidCredentials();
    }

    const valid = await this.hasher.verify(input.password, user.passwordHash);
    if (!valid) throw this.invalidCredentials();

    return { user: toUserDto(user), tokens: await this.tokens.issuePair(user) };
  }

  async refresh(rawRefreshToken: string): Promise<AuthTokensDto> {
    return this.tokens.refresh(rawRefreshToken);
  }

  async logout(rawRefreshToken: string): Promise<void> {
    await this.tokens.logout(rawRefreshToken);
  }

  private assertPasswordStrength(password: string): void {
    if (typeof password !== 'string' || password.length < 8) {
      throw new DomainError(
        ERROR_CODES.WEAK_PASSWORD,
        'password must be at least 8 characters long',
        422,
      );
    }
    if (password.length > 128) {
      throw new DomainError(ERROR_CODES.WEAK_PASSWORD, 'password must be at most 128 characters', 422);
    }
  }

  private invalidCredentials(): DomainError {
    // Deliberately identical for unknown email and wrong password.
    return new DomainError(ERROR_CODES.INVALID_CREDENTIALS, 'Invalid email or password', 401);
  }

  private emailTaken(email: string): DomainError {
    return new DomainError(
      ERROR_CODES.EMAIL_ALREADY_REGISTERED,
      `Email "${email}" is already registered`,
      409,
    );
  }

  private async publishUserRegistered(user: User, correlationId?: string): Promise<void> {
    const event = {
      id: newId(),
      type: EVENT_TYPES.USER_REGISTERED,
      version: 1,
      occurredAt: this.clock.now().toISOString(),
      correlationId: resolveCorrelationId(correlationId),
      data: {
        userId: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
      } satisfies UserRegisteredV1,
    };
    try {
      await this.publisher.publish(event);
    } catch (error) {
      // Registration must not fail because the welcome email could not be
      // queued. Production code would write this event to an outbox instead.
      this.logger.warn(
        `Could not publish user.registered for ${user.id}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
