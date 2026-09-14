import { FixedClock } from '@app/common';
import { DomainError, ERROR_CODES } from '@app/contracts';
import { AvailabilityService } from '../availability/availability.service';
import { InMemoryBookingStore } from './in-memory-booking.store';
import { BookingService } from './booking.service';
import { DEFAULT_BOOKING_POLICY } from './booking.policy';
import { InMemoryResourceRepository } from '../resources/in-memory-resource.repository';
import { NOW, RESOURCE_ID, SLOT_0900, kolkataResource } from '../../../../test/support/fixtures';

describe('BookingService concurrency', () => {
  let store: InMemoryBookingStore;
  let service: BookingService;

  beforeEach(() => {
    const clock = new FixedClock(NOW);
    store = new InMemoryBookingStore();
    const resources = new InMemoryResourceRepository([kolkataResource()]);
    service = new BookingService(
      store,
      resources,
      DEFAULT_BOOKING_POLICY,
      clock,
      new AvailabilityService(clock),
    );
  });

  it('lets exactly one of 20 parallel requests win the same slot', async () => {
    const attempts = Array.from({ length: 20 }, (_, index) =>
      service.create({
        resourceId: RESOURCE_ID,
        startAt: SLOT_0900.startAt,
        endAt: SLOT_0900.endAt,
        userId: `user-${index}`,
        userEmail: `user-${index}@example.com`,
      }),
    );

    const results = await Promise.allSettled(attempts);
    const fulfilled = results.filter((result) => result.status === 'fulfilled');
    const rejected = results.filter(
      (result): result is PromiseRejectedResult => result.status === 'rejected',
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(19);
    for (const result of rejected) {
      expect(result.reason).toBeInstanceOf(DomainError);
      expect((result.reason as DomainError).code).toBe(ERROR_CODES.BOOKING_CONFLICT);
    }
    expect(store.count()).toBe(1);
    expect(store.snapshot()).toHaveLength(1);
  });

  it('collapses 20 parallel retries with the same idempotency key into one booking', async () => {
    const attempts = Array.from({ length: 20 }, () =>
      service.create({
        resourceId: RESOURCE_ID,
        startAt: SLOT_0900.startAt,
        endAt: SLOT_0900.endAt,
        userId: 'user-1',
        userEmail: 'user@example.com',
        idempotencyKey: 'checkout-retry',
      }),
    );

    const results = await Promise.all(attempts);

    expect(new Set(results.map((booking) => booking.id)).size).toBe(1);
    expect(store.count()).toBe(1);
    expect(store.snapshot()).toHaveLength(1);
  });

  it('accepts adjacent requests', async () => {
    const slots = [
      { startAt: SLOT_0900.startAt, endAt: SLOT_0900.endAt },
      { startAt: '2026-11-02T04:00:00.000Z', endAt: '2026-11-02T04:30:00.000Z' },
      { startAt: '2026-11-02T04:30:00.000Z', endAt: '2026-11-02T05:00:00.000Z' },
    ];

    const results = await Promise.all(
      slots.map((slot, index) =>
        service.create({
          resourceId: RESOURCE_ID,
          ...slot,
          userId: `user-${index}`,
          userEmail: `user-${index}@example.com`,
        }),
      ),
    );

    expect(results).toHaveLength(3);
    expect(store.count()).toBe(3);
  });
});
