import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import type { UserRole } from '@app/contracts';
import { CLOCK, newId, type Clock } from '@app/common';
import { PasswordHasher } from '../password/password.hasher';
import { USER_REPOSITORY, type User, type UserRepository } from './user';

const DEMO_ACCOUNTS: Array<{
  email: string;
  password: string;
  displayName: string;
  role: UserRole;
}> = [
  {
    email: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
    password: process.env.SEED_ADMIN_PASSWORD ?? 'admin1234',
    displayName: 'Platform Admin',
    role: 'ADMIN',
  },
  {
    email: process.env.SEED_USER_EMAIL ?? 'demo@example.com',
    password: process.env.SEED_USER_PASSWORD ?? 'demo1234',
    displayName: 'Demo User',
    role: 'USER',
  },
];

/**
 * Seeds the two demo accounts the frontend advertises.
 *
 * This is a development convenience; a real deployment would provision the
 * first administrator out-of-band and disable seeding.
 */
@Injectable()
export class AuthSeeder implements OnModuleInit {
  private readonly logger = new Logger(AuthSeeder.name);

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(CLOCK) private readonly clock: Clock,
    private readonly hasher: PasswordHasher,
  ) {}

  async onModuleInit(): Promise<void> {
    const enabled =
      process.env.SEED_DEMO_ACCOUNTS === 'true' ||
      (process.env.SEED_DEMO_ACCOUNTS !== 'false' && process.env.NODE_ENV !== 'production');
    if (!enabled) return;

    for (const account of DEMO_ACCOUNTS) {
      const email = account.email.trim().toLowerCase();
      if (await this.users.findByEmail(email)) continue;

      const user: User = {
        id: newId(),
        email,
        passwordHash: await this.hasher.hash(account.password),
        displayName: account.displayName,
        role: account.role,
        createdAt: this.clock.now(),
      };
      try {
        await this.users.create(user);
        this.logger.log(`Seeded ${account.role} account ${email}`);
      } catch {
        // A concurrent seed already created it; nothing to do.
      }
    }
  }
}
