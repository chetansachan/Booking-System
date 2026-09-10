import { Injectable, type OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

/**
 * Owns the booking service's Postgres pool and closes it on shutdown.
 * Only registered when DATABASE_URL is set (see BookingModule).
 */
@Injectable()
export class PostgresPool implements OnModuleDestroy {
  readonly pool: Pool;

  constructor() {
    this.pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DATABASE_POOL_MAX ?? 10),
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
