import {
  Inject,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { JWT_AUDIENCE, JWT_ISSUER, type AuthJwtPayload } from '@app/contracts';
import type { RequestWithCorrelation } from '@app/common';
import { IS_PUBLIC_KEY } from './decorators';
import { JWT_PUBLIC_KEY } from './jwt.constants';

interface RequestWithUser extends RequestWithCorrelation {
  user?: AuthJwtPayload;
}

/**
 * Verifies RS256 access tokens locally with the auth service's public key.
 * No network call is made per request.
 */
@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    @Inject(JWT_PUBLIC_KEY) private readonly publicKey: string,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = extractBearerToken(request.headers.authorization);
    if (!token) {
      throw new UnauthorizedException('A Bearer access token is required');
    }
    if (!this.publicKey.trim()) {
      throw new UnauthorizedException('JWT verification is not configured');
    }

    try {
      const payload = await this.jwt.verifyAsync<AuthJwtPayload>(token, {
        publicKey: this.publicKey,
        algorithms: ['RS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      });
      if (!isValidPayload(payload)) throw new Error('Malformed access token claims');
      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired access token');
    }
  }
}

function extractBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) return null;
  return token;
}

function isValidPayload(payload: AuthJwtPayload): boolean {
  return (
    typeof payload.sub === 'string' &&
    payload.sub.length > 0 &&
    typeof payload.email === 'string' &&
    (payload.role === 'USER' || payload.role === 'ADMIN') &&
    payload.typ === 'access'
  );
}
