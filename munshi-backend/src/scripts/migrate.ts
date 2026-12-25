// Applies prisma/migrations in order. Keeps the same table as Prisma's own tool, so `prisma migrate deploy` also works.
import 'dotenv/config';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import pg from 'pg';

const dir = path.resolve(import.meta.dirname, '../../prisma/migrations');
const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
db.on('notice', n => { if (n.severity === 'WARNING') console.warn(n.message); });   // old rows that break a new rule
await db.connect();
try {
  await db.query('SELECT pg_advisory_lock(72707369)');   // two servers starting together: one migrates, the other waits
  await db.query(`CREATE TABLE IF NOT EXISTS "_prisma_migrations" (id VARCHAR(36) PRIMARY KEY, checksum VARCHAR(64) NOT NULL, finished_at TIMESTAMPTZ, migration_name VARCHAR(255) NOT NULL, logs TEXT, rolled_back_at TIMESTAMPTZ, started_at TIMESTAMPTZ NOT NULL DEFAULT now(), applied_steps_count INTEGER NOT NULL DEFAULT 0)`);
  const done = new Set((await db.query('SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL')).rows.map(r => r.migration_name));
  for (const name of readdirSync(dir).filter(d => existsSync(path.join(dir, d, 'migration.sql'))).sort()) {
    if (done.has(name)) continue;
    const sql = readFileSync(path.join(dir, name, 'migration.sql'), 'utf8');
    await db.query('BEGIN');
    try {
      await db.query(sql);
      await db.query('INSERT INTO "_prisma_migrations" (id, checksum, migration_name, finished_at, applied_steps_count) VALUES ($1, $2, $3, now(), 1)', [randomUUID(), createHash('sha256').update(sql).digest('hex'), name]);
      await db.query('COMMIT');
      console.log(`Applied ${name}`);
    } catch (e) { await db.query('ROLLBACK'); throw e; }
  }
  console.log('Database taiyaar hai');
} finally { await db.end(); }
