import { EVENT_TYPES, type BookingCreatedV1, type EventEnvelope } from '@app/contracts';
import { PoisonMessageError } from '../notifications/errors';
import {
  formatRange,
  escapeHtml,
  TemplateEmailRenderer,
} from './template-email.renderer';

describe('TemplateEmailRenderer', () => {
  const renderer = new TemplateEmailRenderer();

  it('formats a same-day range in the resource timezone', () => {
    const range = formatRange(
      'Asia/Kolkata',
      '2026-11-02T03:30:00.000Z',
      '2026-11-02T04:00:00.000Z',
    );

    expect(range).toContain('Mon, 02 Nov 2026');
    expect(range).toContain('09:00-09:30');
  });

  it('shows different offsets on either side of a DST fall-back', () => {
    const before = formatRange(
      'America/New_York',
      '2026-11-01T05:00:00.000Z',
      '2026-11-01T05:30:00.000Z',
    );
    const after = formatRange(
      'America/New_York',
      '2026-11-01T06:30:00.000Z',
      '2026-11-01T07:00:00.000Z',
    );

    expect(before).toContain('01:00-01:30');
    expect(after).toContain('01:30-02:00');
  });

  it('formats a range that crosses local midnight', () => {
    const range = formatRange(
      'UTC',
      '2026-11-02T23:30:00.000Z',
      '2026-11-03T00:30:00.000Z',
    );

    expect(range).toContain('Mon, 02 Nov 2026 23:30');
    expect(range).toContain('Tue, 03 Nov 2026 00:30');
  });

  it('throws a poison error for invalid timestamps', () => {
    expect(() => formatRange('UTC', 'not-a-date', '2026-11-02T00:00:00.000Z')).toThrow(
      PoisonMessageError,
    );
  });

  it('escapes HTML metacharacters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });

  it('rejects unsupported event types', () => {
    const event: EventEnvelope<BookingCreatedV1> = {
      id: 'e1',
      type: 'some.unknown.event',
      version: 1,
      occurredAt: '2026-11-02T00:00:00.000Z',
      correlationId: 'c1',
      data: {} as BookingCreatedV1,
    };

    expect(() => renderer.render(event)).toThrow(PoisonMessageError);
  });

  it('renders all supported event types with non-empty content', () => {
    const base = {
      bookingId: 'b1',
      userId: 'u1',
      userEmail: 'user@example.com',
      resourceId: 'r1',
      resourceName: 'Dr. Meera Nair',
      timezone: 'Asia/Kolkata',
      startAt: '2026-11-02T03:30:00.000Z',
      endAt: '2026-11-02T04:00:00.000Z',
    };

    const created = renderer.render({
      id: 'e1',
      type: EVENT_TYPES.BOOKING_CREATED,
      version: 1,
      occurredAt: '2026-11-02T00:00:00.000Z',
      correlationId: 'c1',
      data: base,
    });
    const cancelled = renderer.render({
      id: 'e2',
      type: EVENT_TYPES.BOOKING_CANCELLED,
      version: 1,
      occurredAt: '2026-11-02T00:00:00.000Z',
      correlationId: 'c1',
      data: { ...base, reason: null, cancelledAt: '2026-11-01T00:00:00.000Z' },
    });
    const rescheduled = renderer.render({
      id: 'e3',
      type: EVENT_TYPES.BOOKING_RESCHEDULED,
      version: 1,
      occurredAt: '2026-11-02T00:00:00.000Z',
      correlationId: 'c1',
      data: {
        ...base,
        previousStartAt: base.startAt,
        previousEndAt: base.endAt,
        startAt: '2026-11-02T04:30:00.000Z',
        endAt: '2026-11-02T05:00:00.000Z',
      },
    });

    for (const email of [created, cancelled, rescheduled]) {
      expect(email.subject.length).toBeGreaterThan(0);
      expect(email.text.length).toBeGreaterThan(0);
      expect(email.html.length).toBeGreaterThan(0);
    }
  });
});
