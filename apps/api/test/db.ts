import { sql } from 'drizzle-orm';
import { db } from '../src/core/database/client';
import { assertTestDatabase } from './env';

/** Mengosongkan semua tabel. Hanya boleh dijalankan pada database berakhiran _test. */
export async function resetDb(url = process.env.DATABASE_URL ?? ''): Promise<void> {
  assertTestDatabase(url);
  await db.execute(sql`
    DO $$
    DECLARE names text;
    BEGIN
      SELECT string_agg(format('%I.%I', schemaname, tablename), ', ') INTO names
      FROM pg_tables WHERE schemaname = 'public';
      IF names IS NOT NULL THEN
        EXECUTE 'TRUNCATE ' || names || ' CASCADE';
      END IF;
    END $$;
  `);
}
