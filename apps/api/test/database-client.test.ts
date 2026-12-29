import { sql } from 'drizzle-orm';
import { Client } from 'pg';
import { expect, it } from 'vitest';
import { db } from '../src/core/database/client';
import { TEST_DATABASE_URL } from './env';

it('tetap berjalan setelah PostgreSQL memutus koneksi yang menganggur', async () => {
  const result = await db.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`);

  const admin = new Client({ connectionString: TEST_DATABASE_URL });
  await admin.connect();
  await admin.query('select pg_terminate_backend($1)', [result.rows[0].pid]);
  await admin.end();
  await new Promise((resolve) => setTimeout(resolve, 300));

  await expect(db.execute(sql`select 1`)).resolves.toBeDefined();
});
