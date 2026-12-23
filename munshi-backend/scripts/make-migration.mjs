// Writes the SQL that turns the previous schema into prisma/schema.prisma.
//   node scripts/make-migration.mjs <name>
// Needs DATABASE_URL (any Postgres, it is only asked for its version); no engine download.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import 'dotenv/config';

if (!process.execArgv.includes('--experimental-wasm-modules')) {
  execFileSync(process.execPath, ['--experimental-wasm-modules', '--no-warnings', ...process.argv.slice(1)], { stdio: 'inherit' });
  process.exit(0);
}
const root = path.resolve(import.meta.dirname, '..');
const dir = path.join(root, 'prisma/migrations');
const { SchemaEngine } = await import('@prisma/schema-engine-wasm');
const { PrismaPg } = createRequire(import.meta.url)('@prisma/adapter-pg');
const { bindMigrationAwareSqlAdapterFactory } = createRequire(import.meta.url)('@prisma/driver-adapter-utils');

const schema = readFileSync(path.join(root, 'prisma/schema.prisma'), 'utf8');
const last = readdirSync(dir).filter(d => existsSync(path.join(dir, d, 'schema.prisma'))).sort().at(-1);
const target = (content) => ({ tag: 'schemaDatamodel', files: [{ path: 'schema.prisma', content }], configDir: root });
const engine = await SchemaEngine.new({ datamodels: [['schema.prisma', schema]] }, () => {}, bindMigrationAwareSqlAdapterFactory(new PrismaPg({ connectionString: process.env.DATABASE_URL })));
const { stdout } = await engine.diff({
  from: last ? target(readFileSync(path.join(dir, last, 'schema.prisma'), 'utf8')) : { tag: 'empty' },
  to: target(schema), script: true, exitCode: null,
  filters: { externalTables: [], externalEnums: [] },
});
if (!stdout || /^-- This is an empty migration/.test(stdout)) { console.log('No change in schema.prisma'); process.exit(0); }
const name = `${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}_${process.argv[2] || 'change'}`;
mkdirSync(path.join(dir, name), { recursive: true });
writeFileSync(path.join(dir, name, 'migration.sql'), stdout);
writeFileSync(path.join(dir, name, 'schema.prisma'), schema);
writeFileSync(path.join(dir, 'migration_lock.toml'), 'provider = "postgresql"\n');
console.log(`Wrote prisma/migrations/${name}/migration.sql`);
process.exit(0);
