// Reads settings from environment variables or a local .env file (never commit .env).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const envFile = path.join(root, '.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
export const env = (k, d) => process.env[k] || d;
export const need = k => { const v = process.env[k]; if (!v) { console.error(`Missing setting ${k}. Add it to .env or the GitHub repository secrets.`); process.exit(1); } return v; };
export const readJSON = (p, d) => { const f = path.join(root, p); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : d; };
export const writeJSON = (p, v) => { const f = path.join(root, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 1)); };
export const args = process.argv.slice(2);
export const flag = n => args.includes('--' + n);
export const opt = (n, d) => { const i = args.indexOf('--' + n); return i >= 0 ? args[i + 1] : d; };
