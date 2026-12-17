import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { createMockDrizzleDb } from './mockDb.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

const hasSqlConfig = Boolean(process.env['SQL_HOST']?.trim());

export const createPool = () => {
  if (!hasSqlConfig) {
    return null;
  }
  if (!global._postgresPool) {
    global._postgresPool = new Pool({
      host: process.env['SQL_HOST'],
      user: process.env['SQL_USER'],
      password: process.env['SQL_PASSWORD'],
      database: process.env['SQL_DB_NAME'],
      max: 10,
      connectionTimeoutMillis: 15000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

let dbInstance: ReturnType<typeof drizzle<typeof schema>>;
const pool = createPool();
if (pool) {
  try {
    dbInstance = drizzle(pool, { schema });
  } catch {
    console.warn('[AI Studio] Database not connected — using in-memory mock');
    dbInstance = createMockDrizzleDb() as unknown as ReturnType<typeof drizzle<typeof schema>>;
  }
} else {
  console.warn('[AI Studio] SQL_HOST not configured — using in-memory database mock');
  dbInstance = createMockDrizzleDb() as unknown as ReturnType<typeof drizzle<typeof schema>>;
}

export const db = dbInstance;

