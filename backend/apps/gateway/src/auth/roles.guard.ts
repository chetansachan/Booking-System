import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthJwtPayload, UserRole } from '@app/contracts';
import type { RequestWithCorrelation } from '@app/common';
import { ROLES_KEY } from './decorators';

interface RequestWithUser extends RequestWithCorrelation {
  user?: AuthJwtPayload;
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required || required.length === 0) return true;

    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const user = request.user;
    if (!user) throw new UnauthorizedException('Authentication is required');
    if (!required.includes(user.role)) {
      throw new ForbiddenException(`This route requires one of: ${required.join(', ')}`);
    }
    return true;
  }
}
