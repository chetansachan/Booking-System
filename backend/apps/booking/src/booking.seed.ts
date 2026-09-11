import type { Resource } from './resources/resource';

/**
 * Demo data used by the in-memory adapter. The IDs are stable so the README's
 * curl examples keep working across restarts.
 */
export function seedResources(): Resource[] {
  return [
    {
      id: '11111111-1111-4111-8111-111111111111',
      name: 'Dr. Meera Nair',
      type: 'DOCTOR',
      timezone: 'Asia/Kolkata',
      slotMinutes: 30,
      maxBookingMinutes: 120,
      active: true,
      availabilityRules: [
        { dayOfWeek: 1, start: '09:00', end: '12:00' },
        { dayOfWeek: 2, start: '09:00', end: '12:00' },
        { dayOfWeek: 3, start: '09:00', end: '12:00' },
        { dayOfWeek: 4, start: '09:00', end: '12:00' },
        { dayOfWeek: 5, start: '09:00', end: '12:00' },
        { dayOfWeek: 1, start: '14:00', end: '17:00' },
        { dayOfWeek: 2, start: '14:00', end: '17:00' },
        { dayOfWeek: 3, start: '14:00', end: '17:00' },
        { dayOfWeek: 4, start: '14:00', end: '17:00' },
        { dayOfWeek: 5, start: '14:00', end: '17:00' },
      ],
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      name: 'Focus Room 2',
      type: 'ROOM',
      timezone: 'UTC',
      slotMinutes: 60,
      maxBookingMinutes: 240,
      active: true,
      availabilityRules: [
        { dayOfWeek: 1, start: '08:00', end: '18:00' },
        { dayOfWeek: 2, start: '08:00', end: '18:00' },
        { dayOfWeek: 3, start: '08:00', end: '18:00' },
        { dayOfWeek: 4, start: '08:00', end: '18:00' },
        { dayOfWeek: 5, start: '08:00', end: '18:00' },
      ],
    },
  ];
}
