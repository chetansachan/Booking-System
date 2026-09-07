import { readFile } from 'node:fs/promises';
import { Client, Pool } from 'pg';

/**
 * Creates the test database if needed, then rebuilds the booking schema.
 * The database name comes from TEST_DATABASE_URL and is validated before it is
 * interpolated into CREATE DATABASE (identifiers cannot be parameterized).
 */
export async function prepareTestDatabase(
  connectionString: string,
  schemaPath: string,
): Promise<Pool> {
  const url = new URL(connectionString);
  const database = decodeURIComponent(url.pathname.replace(/^\//, ''));
  if (!/^[A-Za-z0-9_]+$/.test(database)) {
    throw new Error(`Unsafe test database name: "${database}"`);
  }

  const adminUrl = new URL(connectionString);
  adminUrl.pathname = '/postgres';
  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  try {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [database]);
    if ((exists.rowCount ?? 0) === 0) {
      await admin.query(`CREATE DATABASE "${database}"`);
    }
  } finally {
    await admin.end();
  }

  const pool = new Pool({ connectionString, max: 12 });
  const schema = await readFile(schemaPath, 'utf8');
  await pool.query(schema);
  return pool;
}
