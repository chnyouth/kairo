import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle as drizzlePg, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { drizzle as drizzlePglite } from 'drizzle-orm/pglite';
import { Pool } from 'pg';
import { BOOTSTRAP_STATEMENTS } from './bootstrap.js';
import * as schema from './schema.js';

export type AppDb = NodePgDatabase<typeof schema>;

export interface DatabaseContext {
  db: AppDb;
  driver: 'postgres' | 'pglite';
  ping: () => Promise<void>;
  close: () => Promise<void>;
}

/**
 * Initialize Drizzle database client using either PostgreSQL (`postgresql://...`)
 * or embedded PGlite (`pglite://memory` or `pglite://./data/bentodesk-pg`),
 * and ensure all tables and indexes exist.
 */
export async function createDatabase(databaseUrl: string): Promise<DatabaseContext> {
  if (databaseUrl.startsWith('pglite://')) {
    const location = databaseUrl.slice('pglite://'.length);
    let client: PGlite;
    if (location === 'memory' || location === ':memory:') {
      client = new PGlite();
    } else {
      const resolvedPath = resolve(process.cwd(), location);
      mkdirSync(dirname(resolvedPath), { recursive: true });
      client = new PGlite(resolvedPath);
    }

    await client.waitReady;
    for (const stmt of BOOTSTRAP_STATEMENTS) {
      await client.exec(stmt);
    }

    const db = drizzlePglite(client, { schema }) as unknown as AppDb;
    return {
      db,
      driver: 'pglite',
      ping: async () => {
        await client.query('SELECT 1');
      },
      close: async () => {
        await client.close();
      },
    };
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const pgClient = await pool.connect();
  try {
    for (const stmt of BOOTSTRAP_STATEMENTS) {
      await pgClient.query(stmt);
    }
  } finally {
    pgClient.release();
  }

  const db = drizzlePg(pool, { schema });
  return {
    db,
    driver: 'postgres',
    ping: async () => {
      await pool.query('SELECT 1');
    },
    close: async () => {
      await pool.end();
    },
  };
}
