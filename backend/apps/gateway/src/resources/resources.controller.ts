import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import type {
  AvailabilityResponseDto,
  ResourceDto,
} from '@app/contracts';
import { BOOKING_PATTERNS } from '@app/contracts';
import type { ClientProxy } from '@nestjs/microservices';
import { BOOKING_SERVICE } from '../common/clients';
import { callRpc } from '../common/rpc';
import { CorrelationId, Public, Roles } from '../auth/decorators';
import { AvailabilityQueryDto, CreateResourceDto } from '../dto';

@Controller('resources')
export class ResourcesController {
  constructor(@Inject(BOOKING_SERVICE) private readonly booking: ClientProxy) {}

  @Public()
  @Get()
  list(@CorrelationId() correlationId: string): Promise<ResourceDto[]> {
    return callRpc<ResourceDto[]>(this.booking, BOOKING_PATTERNS.LIST_RESOURCES, {
      correlationId,
    });
  }

  @Public()
  @Get(':id/availability')
  availability(
    @Param('id') resourceId: string,
    @Query() query: AvailabilityQueryDto,
    @CorrelationId() correlationId: string,
  ): Promise<AvailabilityResponseDto> {
    return callRpc<AvailabilityResponseDto>(
      this.booking,
      BOOKING_PATTERNS.GET_AVAILABILITY,
      { resourceId, date: query.date, correlationId },
    );
  }

  @Roles('ADMIN')
  @Post()
  create(
    @Body() dto: CreateResourceDto,
    @CorrelationId() correlationId: string,
  ): Promise<ResourceDto> {
    return callRpc<ResourceDto>(this.booking, BOOKING_PATTERNS.CREATE_RESOURCE, {
      ...dto,
      correlationId,
    });
  }
}
