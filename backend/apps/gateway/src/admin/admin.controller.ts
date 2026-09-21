import {
  Body,
  Controller,
  Delete,
  Get,
  Inject,
  Param,
  Patch,
} from '@nestjs/common';
import type { ClientProxy } from '@nestjs/microservices';
import {
  BOOKING_PATTERNS,
  type AuthJwtPayload,
  type BookingDto,
  type ResourceDto,
  type UpdateResourceRequest,
} from '@app/contracts';
import { BOOKING_SERVICE } from '../common/clients';
import { callRpc } from '../common/rpc';
import { CorrelationId, CurrentUser, Roles } from '../auth/decorators';
import { UpdateResourceDto } from '../dto';

@Controller('admin')
@Roles('ADMIN')
export class AdminController {
  constructor(@Inject(BOOKING_SERVICE) private readonly booking: ClientProxy) {}

  @Get('bookings')
  listBookings(
    @CurrentUser() user: AuthJwtPayload,
    @CorrelationId() correlationId: string,
  ): Promise<BookingDto[]> {
    return callRpc<BookingDto[]>(this.booking, BOOKING_PATTERNS.LIST_ALL, {
      role: user.role,
      correlationId,
    });
  }

  @Get('resources')
  listResources(
    @CurrentUser() user: AuthJwtPayload,
    @CorrelationId() correlationId: string,
  ): Promise<ResourceDto[]> {
    return callRpc<ResourceDto[]>(this.booking, BOOKING_PATTERNS.LIST_ALL_RESOURCES, {
      role: user.role,
      correlationId,
    });
  }

  @Patch('resources/:id')
  updateResource(
    @Param('id') resourceId: string,
    @Body() dto: UpdateResourceDto,
    @CorrelationId() correlationId: string,
  ): Promise<ResourceDto> {
    const payload: UpdateResourceRequest = {
      resourceId,
      ...dto,
      correlationId,
    };
    return callRpc<ResourceDto>(this.booking, BOOKING_PATTERNS.UPDATE_RESOURCE, payload);
  }

  @Delete('resources/:id')
  deactivateResource(
    @Param('id') resourceId: string,
    @CorrelationId() correlationId: string,
  ): Promise<ResourceDto> {
    return callRpc<ResourceDto>(this.booking, BOOKING_PATTERNS.DEACTIVATE_RESOURCE, {
      resourceId,
      correlationId,
    });
  }
}
