import { Controller } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  AUTH_PATTERNS,
  type AuthResultDto,
  type AuthTokensDto,
  type LoginRequest,
  type LogoutRequest,
  type RefreshRequest,
  type RegisterRequest,
} from '@app/contracts';
import { AuthService } from './auth.service';

@Controller()
export class AuthRpcController {
  constructor(private readonly auth: AuthService) {}

  @MessagePattern(AUTH_PATTERNS.REGISTER)
  register(@Payload() payload: RegisterRequest): Promise<AuthResultDto> {
    return this.auth.register(payload);
  }

  @MessagePattern(AUTH_PATTERNS.LOGIN)
  login(@Payload() payload: LoginRequest): Promise<AuthResultDto> {
    return this.auth.login(payload);
  }

  @MessagePattern(AUTH_PATTERNS.REFRESH)
  refresh(@Payload() payload: RefreshRequest): Promise<AuthTokensDto> {
    return this.auth.refresh(payload.refreshToken);
  }

  @MessagePattern(AUTH_PATTERNS.LOGOUT)
  async logout(@Payload() payload: LogoutRequest): Promise<void> {
    await this.auth.logout(payload.refreshToken);
  }
}
