'use strict';

// Creates the booking database on first boot and applies the booking schema.
// The free Render Postgres plan exposes a single database, so the platform
// shares the instance and owns its own database inside it.
const fs = require('node:fs');
const path = require('node:path');
const { Client } = require('pg');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL is required');
  }

  const parsed = new URL(url);
  const target = parsed.pathname.replace(/^\//, '');
  const admin = new URL(url);
  admin.pathname = '/postgres';

  const adminClient = new Client({ connectionString: admin.toString() });
  await adminClient.connect();
  try {
    const { rowCount } = await adminClient.query(
      'SELECT 1 FROM pg_database WHERE datname = $1',
      [target],
    );
    if (rowCount === 0) {
      await adminClient.query('CREATE DATABASE "' + target.replace(/"/g, '""') + '"');
      console.log('created database ' + target);
    } else {
      console.log('database ' + target + ' already exists');
    }
  } finally {
    await adminClient.end();
  }

  const schemaPath = path.join(__dirname, '..', 'sql', '001_booking_schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');

  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(schema);
    console.log('booking schema applied');
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error('database bootstrap failed', error);
  process.exit(1);
});
