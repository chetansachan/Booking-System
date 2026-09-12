import { Inject, Injectable } from '@nestjs/common';
import { DomainError, type AvailabilityResponseDto } from '@app/contracts';
import { DateTime } from 'luxon';
import type { Booking } from '../bookings/booking.entity';
import { BOOKING_STORE, type BookingStore } from '../bookings/booking.store';
import { RESOURCE_REPOSITORY, type ResourceRepository } from '../resources/resource';
import { AvailabilityService } from './availability.service';

@Injectable()
export class AvailabilityQueryService {
  constructor(
    @Inject(RESOURCE_REPOSITORY) private readonly resources: ResourceRepository,
    @Inject(BOOKING_STORE) private readonly bookings: BookingStore,
    private readonly availability: AvailabilityService,
  ) {}

  async getForDate(resourceId: string, date: string): Promise<AvailabilityResponseDto> {
    const resource = await this.resources.findById(resourceId);
    if (!resource) throw DomainError.notFound(`Resource "${resourceId}" was not found`);

    const day = DateTime.fromISO(date, { zone: resource.timezone });
    if (!day.isValid) throw DomainError.validation('Invalid date');

    const from = day.startOf('day').toUTC().toJSDate();
    const to = day.plus({ days: 1 }).startOf('day').toUTC().toJSDate();
    const bookings: Booking[] = await this.bookings.listConfirmedBetween(resourceId, from, to);

    return {
      resourceId: resource.id,
      date,
      timezone: resource.timezone,
      slotMinutes: resource.slotMinutes,
      slots: this.availability.getSlots(resource, date, bookings),
    };
  }
}
