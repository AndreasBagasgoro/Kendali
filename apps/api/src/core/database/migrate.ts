import * as dotenv from 'dotenv';
dotenv.config();

import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import path from 'path';

const DATABASE_URL = process.env.DATABASE_URL;

if (!DATABASE_URL) {
  throw new Error('DATABASE_URL environment variable is not set');
}

async function runMigrations() {
  console.log('🚀 Starting database migration...');

  const db = drizzle(DATABASE_URL!);

  try {
    await migrate(db, {
      migrationsFolder: path.resolve(__dirname, '../../../drizzle'),
    });
    console.log('✅ Migration completed successfully!');
  } catch (error) {
    console.error('❌ Migration failed:', error);
    process.exit(1);
  }
}

runMigrations();
