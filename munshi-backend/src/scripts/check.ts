// Is the shop's arithmetic still right? Run after a restore, or when a number looks odd. Reads only.
import 'dotenv/config';
import pg from 'pg';
import { CHECKS } from '../common/checks.js';

const db = new pg.Client({ connectionString: process.env.DATABASE_URL });
await db.connect();
let bad = 0;
try {
  for (const [name, query] of CHECKS) {
    const { rows } = await db.query(query);
    console.log(`${rows.length ? 'GALAT' : 'theek'}  ${name}${rows.length ? `: ${rows.length}, jaise ${rows.slice(0, 5).map(r => r.name).join(', ')}` : ''}`);
    bad += rows.length;
  }
} finally { await db.end(); }
process.exitCode = bad ? 1 : 0;
