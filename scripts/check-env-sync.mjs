import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ENV_EXAMPLE_PATH = path.join(ROOT, '.env.example');

if (!fs.existsSync(ENV_EXAMPLE_PATH)) {
  console.error('ENV CHECK FAILED: .env.example is missing.');
  process.exit(1);
}

const exampleVars = new Set(
  fs
    .readFileSync(ENV_EXAMPLE_PATH, 'utf8')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#') && line.includes('='))
    .map((line) => line.split('=')[0].trim())
);

const BUILTIN_OR_RUNTIME_VARS = new Set([
  'NODE_ENV',
  'PORT',
  'VERCEL',
  'CI',
  'DEV',
  'PROD',
  'MODE',
  'SSR',
  'BASE_URL',
  'DISABLE_HMR',
  'PLAYWRIGHT_PORT',
  'PLAYWRIGHT_BASE_URL',
]);

const SERVER_ONLY_SECRETS = new Set([
  'SUPABASE_SERVICE_ROLE_KEY',
  'SESSION_SECRET',
  'TURNSTILE_SECRET_KEY',
  'GEMINI_API_KEY',
  'CRON_SECRET',
]);

function walk(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
      results.push(full);
    }
  }
  return results;
}

const files = [
  ...walk(path.join(ROOT, 'src')),
  ...walk(path.join(ROOT, 'server')),
  ...walk(path.join(ROOT, 'api')),
  path.join(ROOT, 'server.ts'),
].filter((f) => fs.existsSync(f));

const usedEnv = new Map();
const errors = [];

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const content = fs.readFileSync(file, 'utf8');
  const re = /(?:process\.env|import\.meta\.env|raw)\.([A-Z][A-Z0-9_]*)\b/g;
  let m;
  while ((m = re.exec(content)) !== null) {
    const name = m[1];
    if (BUILTIN_OR_RUNTIME_VARS.has(name)) continue;
    if (!usedEnv.has(name)) usedEnv.set(name, new Set());
    usedEnv.get(name).add(rel);

    for (const secret of SERVER_ONLY_SECRETS) {
      if (name === `NEXT_PUBLIC_${secret}` || name === `VITE_${secret}`) {
        errors.push(`${rel}: server secret exposed via public prefix "${name}"`);
      }
    }
  }
}

for (const secret of SERVER_ONLY_SECRETS) {
  if (exampleVars.has(`NEXT_PUBLIC_${secret}`) || exampleVars.has(`VITE_${secret}`)) {
    errors.push(`.env.example: server secret must not use NEXT_PUBLIC_/VITE_ prefix (${secret})`);
  }
}

for (const [name, locations] of usedEnv.entries()) {
  if (!exampleVars.has(name)) {
    errors.push(
      `Undocumented env var "${name}" (used in ${Array.from(locations).join(', ')}) missing from .env.example`
    );
  }
}

if (errors.length > 0) {
  console.error('\nENV GUARD CHECK FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Env guard check passed (${usedEnv.size} documented env vars verified against .env.example).`);
