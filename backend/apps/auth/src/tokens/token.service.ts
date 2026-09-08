import { Inject, Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes } from 'node:crypto';
import {
  DomainError,
  ERROR_CODES,
  JWT_AUDIENCE,
  JWT_ISSUER,
  type AuthJwtPayload,
  type AuthTokensDto,
  type UserRole,
} from '@app/contracts';
import { CLOCK, newId, type Clock } from '@app/common';
import {
  AUTH_OPTIONS,
  REFRESH_TOKEN_STORE,
  type AuthOptions,
  type RefreshTokenRecord,
  type RefreshTokenStore,
} from './refresh-token';

export interface TokenUser {
  id: string;
  email: string;
  displayName: string;
  role: UserRole;
}

interface NewRefreshToken {
  record: RefreshTokenRecord;
  rawToken: string;
}

/**
 * Access tokens are short-lived RS256 JWTs; refresh tokens are opaque random
 * strings of which only a SHA-256 hash is stored.
 *
 * Rotation: every refresh revokes the presented token and issues a replacement
 * in the same family. Presenting an already-revoked token revokes the whole
 * family (the standard refresh-token-theft response).
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    @Inject(REFRESH_TOKEN_STORE) private readonly store: RefreshTokenStore,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(AUTH_OPTIONS) private readonly options: AuthOptions,
  ) {}

  async issuePair(user: TokenUser, familyId: string = newId()): Promise<AuthTokensDto> {
    const newToken = this.buildRefreshToken(user, familyId);
    await this.store.create(newToken.record);
    return this.createAccessToken(user, newToken);
  }

  async refresh(rawRefreshToken: string): Promise<AuthTokensDto> {
    const now = this.clock.now();
    const tokenHash = hashToken(rawRefreshToken);
    const current = await this.store.findByHash(tokenHash);

    if (!current) {
      throw new DomainError(
        ERROR_CODES.INVALID_REFRESH_TOKEN,
        'Refresh token is invalid or expired',
        401,
      );
    }

    if (current.revokedAt) {
      await this.store.revokeFamily(current.familyId, now);
      throw new DomainError(
        ERROR_CODES.REFRESH_TOKEN_REUSED,
        'Refresh token reuse detected; the session has been revoked',
        401,
      );
    }

    if (current.expiresAt.getTime() <= now.getTime()) {
      await this.store.revoke(current.id, now);
      throw new DomainError(
        ERROR_CODES.INVALID_REFRESH_TOKEN,
        'Refresh token is invalid or expired',
        401,
      );
    }

    const user: TokenUser = {
      id: current.userId,
      email: current.email,
      displayName: current.displayName,
      role: current.role,
    };
    const replacement = this.buildRefreshToken(user, current.familyId);
    const rotated = await this.store.rotate(current.id, replacement.record, now);
    if (!rotated) {
      // A concurrent request rotated the token between the read and the write.
      // Do not revoke the family here: the winner already issued a valid token.
      throw new DomainError(
        ERROR_CODES.REFRESH_TOKEN_RACE,
        'Refresh token was used concurrently. Retry with the newest token.',
        409,
      );
    }

    return this.createAccessToken(user, replacement);
  }

  async logout(rawRefreshToken: string): Promise<void> {
    const record = await this.store.findByHash(hashToken(rawRefreshToken));
    if (!record || record.revokedAt) return;
    await this.store.revoke(record.id, this.clock.now());
  }

  private buildRefreshToken(user: TokenUser, familyId: string): NewRefreshToken {
    const now = this.clock.now();
    const rawToken = randomBytes(48).toString('base64url');
    return {
      rawToken,
      record: {
        id: newId(),
        userId: user.id,
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        familyId,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(now.getTime() + this.options.refreshTokenTtlSeconds * 1000),
        revokedAt: null,
        replacedBy: null,
        createdAt: now,
      },
    };
  }

  private async createAccessToken(
    user: TokenUser,
    refresh: NewRefreshToken,
  ): Promise<AuthTokensDto> {
    const payload: AuthJwtPayload = {
      sub: user.id,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      typ: 'access',
      jti: newId(),
    };
    const accessToken = await this.jwt.signAsync(payload, {
      algorithm: 'RS256',
      expiresIn: this.options.accessTokenTtlSeconds,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    return {
      accessToken,
      refreshToken: refresh.rawToken,
      tokenType: 'Bearer',
      accessTokenExpiresIn: this.options.accessTokenTtlSeconds,
      refreshTokenExpiresAt: refresh.record.expiresAt.toISOString(),
    };
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('base64url');
}
