import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { parse } from 'dotenv';
import { loadEnv } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const env = { ...process.env };
const production = loadEnv('production', root, 'VITE_');
const localPath = resolve(root, '.env.local');
const local = existsSync(localPath) ? parse(readFileSync(localPath)) : {};
const isPlaceholder = value => typeof value === 'string' && /\[SENSITIVE\]|\[REDACTED\]/i.test(value);

// Vercel exports can contain redacted values. Never package those instead of
// the valid public configuration already available on the developer's machine.
for (const [key, value] of Object.entries(production)) {
  env[key] = isPlaceholder(value)
    ? (local[key] && !isPlaceholder(local[key]) ? local[key] : '')
    : value;
}
for (const key of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_GMAPS_KEY']) {
  if (!env[key] || isPlaceholder(env[key])) {
    throw new Error(`Falta una configuración pública válida para ${key}. Revisa .env.local.`);
  }
}
// Iconos Android igual al de iOS (pin negro sobre blanco) + PNG 512 de
// Play Store, generados desde el pin maestro: el binario no vive en el repo.
const icons = spawnSync('node', ['scripts/generar-iconos-android.mjs'], { cwd: root, env, stdio: 'inherit' });
if (icons.error) throw icons.error;
if (icons.status !== 0) process.exit(icons.status || 1);
for (const args of [['run', 'build'], ['exec', '--', 'cap', 'sync', 'android']]) {
  const result = spawnSync('npm', args, { cwd: root, env, stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}
