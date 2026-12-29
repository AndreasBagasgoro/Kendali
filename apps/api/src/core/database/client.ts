import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getConfig } from '../config';

const pool = new Pool({ connectionString: getConfig().databaseUrl });

// Koneksi menganggur yang diputus PostgreSQL cukup dicatat; pool membuat yang baru.
// Tanpa penangan ini, Node menghentikan seluruh API.
pool.on('error', (error) => {
  console.error('Koneksi database terputus:', error.message);
});

export const db = drizzle({ client: pool });

/** Koneksi biasa atau transaksi yang sedang berjalan. */
export type DbExecutor =
  | typeof db
  | Parameters<Parameters<typeof db.transaction>[0]>[0];

export function closeDb(): Promise<void> {
  return pool.end();
}
