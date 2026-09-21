import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AuthJwtPayload, AuthResultDto, AuthTokensDto } from '@app/contracts';
import { AUTH_PATTERNS } from '@app/contracts';
import type { ClientProxy } from '@nestjs/microservices';
import { AUTH_SERVICE } from '../common/clients';
import { callRpc } from '../common/rpc';
import { CorrelationId, CurrentUser, Public } from '../auth/decorators';
import { clearRefreshCookie, readRefreshCookie, setRefreshCookie } from '../auth/refresh-cookie';
import { LoginDto, RefreshDto, RegisterDto } from '../dto';

@Controller('auth')
export class AuthController {
  constructor(@Inject(AUTH_SERVICE) private readonly auth: ClientProxy) {}

  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @CorrelationId() correlationId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResultDto> {
    const result = await callRpc<AuthResultDto>(this.auth, AUTH_PATTERNS.REGISTER, {
      ...dto,
      correlationId,
    });
    setRefreshCookie(response, result.tokens.refreshToken, result.tokens.refreshTokenExpiresAt);
    return result;
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(
    @Body() dto: LoginDto,
    @CorrelationId() correlationId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthResultDto> {
    const result = await callRpc<AuthResultDto>(this.auth, AUTH_PATTERNS.LOGIN, {
      ...dto,
      correlationId,
    });
    setRefreshCookie(response, result.tokens.refreshToken, result.tokens.refreshTokenExpiresAt);
    return result;
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(
    @Body() dto: RefreshDto,
    @Req() request: Request,
    @CorrelationId() correlationId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<AuthTokensDto> {
    const refreshToken = dto?.refreshToken ?? readRefreshCookie(request.headers.cookie);
    if (!refreshToken) {
      clearRefreshCookie(response);
      throw new UnauthorizedException('No refresh token was provided');
    }

    const tokens = await callRpc<AuthTokensDto>(this.auth, AUTH_PATTERNS.REFRESH, {
      refreshToken,
      correlationId,
    });
    setRefreshCookie(response, tokens.refreshToken, tokens.refreshTokenExpiresAt);
    return tokens;
  }

  @Post('logout')
  @HttpCode(204)
  async logout(
    @Body() dto: RefreshDto,
    @Req() request: Request,
    @CurrentUser() user: AuthJwtPayload,
    @CorrelationId() correlationId: string,
    @Res({ passthrough: true }) response: Response,
  ): Promise<void> {
    const refreshToken = dto?.refreshToken ?? readRefreshCookie(request.headers.cookie);
    if (refreshToken) {
      await callRpc<void>(this.auth, AUTH_PATTERNS.LOGOUT, {
        refreshToken,
        userId: user.sub,
        correlationId,
      });
    }
    clearRefreshCookie(response);
  }

  @Get('me')
  me(@CurrentUser() user: AuthJwtPayload): {
    id: string;
    email: string;
    displayName: string;
    role: AuthJwtPayload['role'];
  } {
    return {
      id: user.sub,
      email: user.email,
      displayName: user.displayName ?? user.email.split('@')[0] ?? 'User',
      role: user.role,
    };
  }
}
