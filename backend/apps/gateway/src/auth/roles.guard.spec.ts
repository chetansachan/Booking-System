import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Reflector } from '@nestjs/core';
import type { ExecutionContext } from '@nestjs/common';
import { RolesGuard } from './roles.guard';

function contextWithUser(role?: 'USER' | 'ADMIN'): ExecutionContext {
  return {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({
      getRequest: () => ({ user: role ? { sub: 'u1', email: 'u@e.com', role, typ: 'access' } : undefined }),
    }),
  } as unknown as ExecutionContext;
}

function reflectorWith(roles?: ('USER' | 'ADMIN')[]): Reflector {
  return {
    getAllAndOverride: jest.fn().mockReturnValue(roles),
  } as unknown as Reflector;
}

describe('RolesGuard', () => {
  it('allows routes without role metadata', () => {
    expect(new RolesGuard(reflectorWith(undefined)).canActivate(contextWithUser())).toBe(true);
  });

  it('allows an admin-only route for an admin', () => {
    expect(new RolesGuard(reflectorWith(['ADMIN'])).canActivate(contextWithUser('ADMIN'))).toBe(
      true,
    );
  });

  it('rejects an admin-only route for a regular user', () => {
    expect(() =>
      new RolesGuard(reflectorWith(['ADMIN'])).canActivate(contextWithUser('USER')),
    ).toThrow(ForbiddenException);
  });

  it('rejects an authenticated route with no user attached', () => {
    expect(() =>
      new RolesGuard(reflectorWith(['ADMIN'])).canActivate(contextWithUser()),
    ).toThrow(UnauthorizedException);
  });
});
