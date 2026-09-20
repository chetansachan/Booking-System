import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from '@nestjs/common';
import type { AuthJwtPayload, UserRole } from '@app/contracts';
import type { RequestWithCorrelation } from '@app/common';
import { resolveCorrelationId } from '@app/common';

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = (): MethodDecorator & ClassDecorator =>
  SetMetadata(IS_PUBLIC_KEY, true);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]): MethodDecorator & ClassDecorator =>
  SetMetadata(ROLES_KEY, roles);

interface RequestWithUser extends RequestWithCorrelation {
  user?: AuthJwtPayload;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthJwtPayload => {
    const request = ctx.switchToHttp().getRequest<RequestWithUser>();
    if (!request.user) throw new Error('CurrentUser used on a public route');
    return request.user;
  },
);

export const CorrelationId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string => {
    const request = ctx.switchToHttp().getRequest<RequestWithCorrelation>();
    return resolveCorrelationId(request.correlationId);
  },
);
