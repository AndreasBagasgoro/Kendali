import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getConfig } from '../config';

const pool = new Pool({ connectionString: getConfig().databaseUrl });

export const db = drizzle({ client: pool });

/** Koneksi biasa atau transaksi yang sedang berjalan. */
export type DbExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

export function closeDb(): Promise<void> {
  return pool.end();
}
