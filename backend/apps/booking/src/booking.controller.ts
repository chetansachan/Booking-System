import { Controller, Inject } from '@nestjs/common';
import { MessagePattern, Payload } from '@nestjs/microservices';
import {
  BOOKING_PATTERNS,
  type AdminListBookingsRequest,
  type AvailabilityResponseDto,
  type BookingDto,
  type CancelBookingRequest,
  type CreateBookingRequest,
  type CreateResourceRequest,
  type DeactivateResourceRequest,
  type GetAvailabilityRequest,
  type ListBookingsRequest,
  type ListResourcesRequest,
  type RescheduleBookingRequest,
  type ResourceDto,
  type UpdateResourceRequest,
} from '@app/contracts';
import { BookingService } from './bookings/booking.service';
import { AvailabilityQueryService } from './availability/availability-query.service';
import { ResourceService } from './resources/resource.service';

@Controller()
export class BookingController {
  constructor(
    @Inject(BookingService) private readonly bookings: BookingService,
    @Inject(AvailabilityQueryService) private readonly availability: AvailabilityQueryService,
    @Inject(ResourceService) private readonly resources: ResourceService,
  ) {}

  @MessagePattern(BOOKING_PATTERNS.LIST_RESOURCES)
  listResources(@Payload() _payload: ListResourcesRequest): Promise<ResourceDto[]> {
    return this.resources.list();
  }

  @MessagePattern(BOOKING_PATTERNS.LIST_ALL_RESOURCES)
  listAllResources(@Payload() payload: AdminListBookingsRequest): Promise<ResourceDto[]> {
    return this.resources.listAll(payload.role);
  }

  @MessagePattern(BOOKING_PATTERNS.CREATE_RESOURCE)
  createResource(@Payload() payload: CreateResourceRequest): Promise<ResourceDto> {
    return this.resources.create(payload);
  }

  @MessagePattern(BOOKING_PATTERNS.UPDATE_RESOURCE)
  updateResource(@Payload() payload: UpdateResourceRequest): Promise<ResourceDto> {
    return this.resources.update(payload);
  }

  @MessagePattern(BOOKING_PATTERNS.DEACTIVATE_RESOURCE)
  deactivateResource(@Payload() payload: DeactivateResourceRequest): Promise<ResourceDto> {
    return this.resources.deactivate(payload.resourceId);
  }

  @MessagePattern(BOOKING_PATTERNS.GET_AVAILABILITY)
  getAvailability(
    @Payload() payload: GetAvailabilityRequest,
  ): Promise<AvailabilityResponseDto> {
    return this.availability.getForDate(payload.resourceId, payload.date);
  }

  @MessagePattern(BOOKING_PATTERNS.CREATE)
  createBooking(@Payload() payload: CreateBookingRequest): Promise<BookingDto> {
    return this.bookings.create(payload);
  }

  @MessagePattern(BOOKING_PATTERNS.LIST_MINE)
  listMine(@Payload() payload: ListBookingsRequest): Promise<BookingDto[]> {
    return this.bookings.listMine(payload.userId);
  }

  @MessagePattern(BOOKING_PATTERNS.LIST_ALL)
  listAll(@Payload() payload: AdminListBookingsRequest): Promise<BookingDto[]> {
    return this.bookings.listAll(payload.role);
  }

  @MessagePattern(BOOKING_PATTERNS.CANCEL)
  cancel(@Payload() payload: CancelBookingRequest): Promise<BookingDto> {
    return this.bookings.cancel(payload);
  }

  @MessagePattern(BOOKING_PATTERNS.RESCHEDULE)
  reschedule(@Payload() payload: RescheduleBookingRequest): Promise<BookingDto> {
    return this.bookings.reschedule(payload);
  }
}
