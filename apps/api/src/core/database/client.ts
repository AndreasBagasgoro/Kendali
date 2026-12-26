import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getConfig } from '../config';

const pool = new Pool({ connectionString: getConfig().databaseUrl });

export const db = drizzle({ client: pool });

export function closeDb(): Promise<void> {
  return pool.end();
}
