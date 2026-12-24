// Builds the frontend for this server: it will call the address it was opened from. Set WEB_DIR=../munshi-frontend/dist to serve it.
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const web = path.resolve(import.meta.dirname, '../../munshi-frontend');
const r = spawnSync(process.execPath, [path.join(web, 'node_modules/vite/bin/vite.js'), 'build'], { cwd: web, stdio: 'inherit', env: { ...process.env, VITE_API_URL: '/' } });
process.exit(r.status ?? 1);
