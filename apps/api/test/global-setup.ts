import path from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { TEST_DATABASE_URL, assertTestDatabase } from './env';

export default async function setup() {
  assertTestDatabase(TEST_DATABASE_URL);
  const pool = new Pool({ connectionString: TEST_DATABASE_URL });
  try {
    await migrate(drizzle({ client: pool }), {
      migrationsFolder: path.resolve(__dirname, '../drizzle'),
    });
  } finally {
    await pool.end();
  }
}
