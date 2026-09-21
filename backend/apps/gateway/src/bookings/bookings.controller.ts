import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import type {
  AuthJwtPayload,
  BookingDto,
  CancelBookingRequest,
  CreateBookingRequest,
  RescheduleBookingRequest,
} from '@app/contracts';
import { BOOKING_PATTERNS } from '@app/contracts';
import type { ClientProxy } from '@nestjs/microservices';
import { BOOKING_SERVICE } from '../common/clients';
import { callRpc } from '../common/rpc';
import { CorrelationId, CurrentUser } from '../auth/decorators';
import { CancelBookingDto, CreateBookingDto, RescheduleBookingDto } from '../dto';

@Controller('bookings')
export class BookingsController {
  constructor(@Inject(BOOKING_SERVICE) private readonly bookings: ClientProxy) {}

  @Post()
  create(
    @CurrentUser() user: AuthJwtPayload,
    @Body() dto: CreateBookingDto,
    @CorrelationId() correlationId: string,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<BookingDto> {
    const payload: CreateBookingRequest = {
      ...dto,
      userId: user.sub,
      userEmail: user.email,
      ...(idempotencyKey ? { idempotencyKey } : {}),
      correlationId,
    };
    return callRpc<BookingDto>(this.bookings, BOOKING_PATTERNS.CREATE, payload);
  }

  @Get('me')
  listMine(
    @CurrentUser() user: AuthJwtPayload,
    @CorrelationId() correlationId: string,
  ): Promise<BookingDto[]> {
    return callRpc<BookingDto[]>(this.bookings, BOOKING_PATTERNS.LIST_MINE, {
      userId: user.sub,
      correlationId,
    });
  }

  @Patch(':id/reschedule')
  reschedule(
    @Param('id') bookingId: string,
    @CurrentUser() user: AuthJwtPayload,
    @Body() dto: RescheduleBookingDto,
    @CorrelationId() correlationId: string,
  ): Promise<BookingDto> {
    const payload: RescheduleBookingRequest = {
      bookingId,
      ...dto,
      userId: user.sub,
      role: user.role,
      correlationId,
    };
    return callRpc<BookingDto>(this.bookings, BOOKING_PATTERNS.RESCHEDULE, payload);
  }

  @Delete(':id')
  cancel(
    @Param('id') bookingId: string,
    @CurrentUser() user: AuthJwtPayload,
    @Body() dto: CancelBookingDto = {},
    @CorrelationId() correlationId: string,
  ): Promise<BookingDto> {
    const payload: CancelBookingRequest = {
      bookingId,
      userId: user.sub,
      role: user.role,
      ...(dto.reason ? { reason: dto.reason } : {}),
      correlationId,
    };
    return callRpc<BookingDto>(this.bookings, BOOKING_PATTERNS.CANCEL, payload);
  }
}
