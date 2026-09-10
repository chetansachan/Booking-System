import { FixedClock } from '@app/common';
import { DomainError, type CreateResourceRequest } from '@app/contracts';
import { AvailabilityService } from '../availability/availability.service';
import { AvailabilityQueryService } from '../availability/availability-query.service';
import { InMemoryBookingStore } from '../bookings/in-memory-booking.store';
import { InMemoryResourceRepository } from './in-memory-resource.repository';
import { ResourceService } from './resource.service';
import { kolkataResource, NOW, RESOURCE_ID, SLOT_0900 } from '../../../../test/support/fixtures';

describe('ResourceService', () => {
  let repository: InMemoryResourceRepository;
  let service: ResourceService;

  const input: CreateResourceRequest = {
    name: '  New Room  ',
    type: 'ROOM',
    timezone: 'Europe/London',
    slotMinutes: 30,
    maxBookingMinutes: 120,
    availabilityRules: [{ dayOfWeek: 1, start: '09:00', end: '10:00' }],
  };

  beforeEach(() => {
    repository = new InMemoryResourceRepository([kolkataResource()]);
    service = new ResourceService(repository);
  });

  it('creates a resource with a generated id and trims its name', async () => {
    const created = await service.create(input);

    expect(created.id).toMatch(/^[0-9a-f-]{36}$/);
    expect(created.name).toBe('New Room');
    expect(created.active).toBe(true);
    expect(await repository.findById(created.id)).not.toBeNull();
  });

  it('lists only active resources', async () => {
    await repository.save(kolkataResource({ id: 'inactive', active: false }));

    const resources = await service.list();

    expect(resources.map((resource) => resource.id)).toEqual([RESOURCE_ID]);
  });

  it('rejects an invalid IANA timezone', async () => {
    await expect(service.create({ ...input, timezone: 'Mars/Olympus' })).rejects.toBeInstanceOf(
      DomainError,
    );
  });

  it('rejects an empty availability rule set', async () => {
    await expect(service.create({ ...input, availabilityRules: [] })).rejects.toMatchObject({
      message: expect.stringContaining('At least one') as unknown as string,
    });
  });

  it('rejects a rule whose end is not after its start', async () => {
    await expect(
      service.create({
        ...input,
        availabilityRules: [{ dayOfWeek: 1, start: '10:00', end: '09:00' }],
      }),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it('updates a resource name and slot size', async () => {
    const updated = await service.update({
      resourceId: RESOURCE_ID,
      name: '  Renamed Doctor  ',
      slotMinutes: 45,
    });

    expect(updated.name).toBe('Renamed Doctor');
    expect(updated.slotMinutes).toBe(45);
    expect((await repository.findById(RESOURCE_ID))?.name).toBe('Renamed Doctor');
  });

  it('deactivates a resource and keeps it visible to admins only', async () => {
    const deactivated = await service.deactivate(RESOURCE_ID);

    expect(deactivated.active).toBe(false);
    await expect(service.list()).resolves.toEqual([]);
    await expect(service.listAll('ADMIN')).resolves.toHaveLength(1);
    await expect(service.listAll('USER')).rejects.toMatchObject({ status: 403 });
  });

  it('rejects an update for an unknown resource', async () => {
    await expect(service.update({ resourceId: 'missing', name: 'x' })).rejects.toMatchObject({
      status: 404,
    });
  });

  it('rejects an update with invalid rules', async () => {
    await expect(
      service.update({
        resourceId: RESOURCE_ID,
        availabilityRules: [{ dayOfWeek: 1, start: '11:00', end: '10:00' }],
      }),
    ).rejects.toBeInstanceOf(DomainError);
  });
});

describe('AvailabilityQueryService', () => {
  let service: AvailabilityQueryService;

  beforeEach(() => {
    const clock = new FixedClock(NOW);
    service = new AvailabilityQueryService(
      new InMemoryResourceRepository([kolkataResource()]),
      new InMemoryBookingStore(),
      new AvailabilityService(clock),
    );
  });

  it('returns slots for a resource date', async () => {
    const result = await service.getForDate(RESOURCE_ID, '2026-11-02');

    expect(result.resourceId).toBe(RESOURCE_ID);
    expect(result.timezone).toBe('Asia/Kolkata');
    expect(result.slots).toHaveLength(4);
    expect(result.slots[0]).toEqual({ ...SLOT_0900, available: true });
  });

  it('rejects an unknown resource', async () => {
    await expect(service.getForDate('missing', '2026-11-02')).rejects.toMatchObject({
      status: 404,
    });
  });

  it('rejects an invalid date', async () => {
    await expect(service.getForDate(RESOURCE_ID, 'not-a-date')).rejects.toBeInstanceOf(
      DomainError,
    );
  });
});
