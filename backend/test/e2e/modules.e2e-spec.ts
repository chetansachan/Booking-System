import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import {
  JWT_AUDIENCE,
  JWT_ISSUER,
} from '@app/contracts';
import { EVENT_CLIENT } from '@app/common';
import { AuthModule } from '../../apps/auth/src/auth.module';
import { AuthService } from '../../apps/auth/src/auth.service';
import { BookingModule } from '../../apps/booking/src/booking.module';
import { BookingService } from '../../apps/booking/src/bookings/booking.service';
import { ResourceService } from '../../apps/booking/src/resources/resource.service';
import { NotificationModule } from '../../apps/notification/src/notification.module';
import { NotificationHandler } from '../../apps/notification/src/notifications/notification.handler';
import { FakeClientProxy } from '../support/fake-client-proxy';
import { TEST_PRIVATE_KEY, TEST_PUBLIC_KEY } from '../support/keys';

describe('Application module wiring', () => {
  const fakeClient = new FakeClientProxy();
  const originalPrivateKey = process.env.JWT_PRIVATE_KEY;
  const originalPoll = process.env.OUTBOX_POLL_MS;

  beforeAll(() => {
    process.env.JWT_PRIVATE_KEY = TEST_PRIVATE_KEY;
    process.env.OUTBOX_POLL_MS = '0';
  });

  afterAll(() => {
    if (originalPrivateKey === undefined) delete process.env.JWT_PRIVATE_KEY;
    else process.env.JWT_PRIVATE_KEY = originalPrivateKey;
    if (originalPoll === undefined) delete process.env.OUTBOX_POLL_MS;
    else process.env.OUTBOX_POLL_MS = originalPoll;
  });

  it('boots the auth module and issues a verifiable token', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AuthModule] })
      .overrideProvider(EVENT_CLIENT)
      .useValue(fakeClient.asClientProxy())
      .compile();
    await moduleRef.init();

    const auth = moduleRef.get(AuthService);
    const result = await auth.register({
      email: 'wiring@example.com',
      password: 'long-enough-password',
      displayName: 'Wiring',
    });

    const payload = await new JwtService().verifyAsync<Record<string, unknown>>(
      result.tokens.accessToken,
      {
        publicKey: TEST_PUBLIC_KEY,
        algorithms: ['RS256'],
        issuer: JWT_ISSUER,
        audience: JWT_AUDIENCE,
      },
    );
    expect(payload.sub).toBe(result.user.id);
    expect(payload.role).toBe('USER');

    const admin = await auth.login({
      email: 'admin@example.com',
      password: 'admin1234',
    });
    expect(admin.user.role).toBe('ADMIN');

    await moduleRef.close();
  });

  it('boots the booking module with its in-memory adapters', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [BookingModule] })
      .overrideProvider(EVENT_CLIENT)
      .useValue(fakeClient.asClientProxy())
      .compile();
    await moduleRef.init();

    const resources = await moduleRef.get(ResourceService).list();
    expect(resources.length).toBeGreaterThan(0);
    expect(moduleRef.get(BookingService)).toBeDefined();

    await moduleRef.close();
  });

  it('boots the notification module with its consumer', async () => {
    const moduleRef = await Test.createTestingModule({ imports: [NotificationModule] }).compile();
    await moduleRef.init();

    expect(moduleRef.get(NotificationHandler)).toBeInstanceOf(NotificationHandler);

    await moduleRef.close();
  });
});
