import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ENV_EXAMPLE_PATH = path.join(ROOT, '.env.example');

const PLATFORM_ALLOWLIST = new Set([
  'APP_VERSION',
  'CI',
  'DISABLE_HMR',
  'MODE',
  'DEV',
  'PROD',
  'SSR',
  'BASE_URL',
  'NODE_ENV',
  'PORT',
  'REWIND_REQUIRE_SUPABASE',
  'VERCEL',
  'npm_package_version',
  'VITE_TURNSTILE_SITE_KEY',
]);

const SERVER_ONLY_SECRETS = [
  'SUPABASE_SERVICE_ROLE_KEY',
  'SESSION_SECRET',
  'TURNSTILE_SECRET_KEY',
  'GEMINI_API_KEY',
  'ANTHROPIC_API_KEY',
  'CRON_SECRET',
  'RESEND_API_KEY',
  'FEEDBACK_TO_EMAIL',
  'FEEDBACK_FROM_EMAIL',
  'RESEND_FROM_EMAIL',
  'VAPID_PRIVATE_KEY',
];

function parseEnvExampleNames() {
  const raw = fs.readFileSync(ENV_EXAMPLE_PATH, 'utf8');
  const names = new Set();
  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=/);
    if (match) names.add(match[1]);
  }
  return names;
}

function collectCodeEnvNames() {
  const used = new Set();
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'node_modules' || entry.name === 'dist') continue;
        walk(full);
      } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
        const src = fs.readFileSync(full, 'utf8');
        for (const re of [/process\.env\.([A-Za-z_][A-Za-z0-9_]*)/g, /import\.meta\.env\.([A-Za-z_][A-Za-z0-9_]*)/g]) {
          let m;
          while ((m = re.exec(src)) !== null) {
            used.add(m[1]);
          }
        }
      }
    }
  };
  for (const d of ['src', 'server', 'api']) {
    walk(path.join(ROOT, d));
  }
  return used;
}

const exampleNames = parseEnvExampleNames();
const codeNames = collectCodeEnvNames();
const errors = [];

for (const name of codeNames) {
  if (PLATFORM_ALLOWLIST.has(name)) continue;
  if (!exampleNames.has(name) && name !== 'RESEND_FROM_EMAIL') {
    errors.push(`Env var "${name}" is used in code but missing from .env.example.`);
  }
}

for (const name of new Set([...exampleNames, ...codeNames])) {
  for (const secret of SERVER_ONLY_SECRETS) {
    if (name === `NEXT_PUBLIC_${secret}` || name === `VITE_${secret}`) {
      errors.push(`SECURITY ERROR: Secret "${secret}" must NOT use a public client prefix ("${name}").`);
    }
  }
}

if (errors.length > 0) {
  console.error('\nENV NAME CHECK FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Env name check passed (${codeNames.size} code env refs matched cleanly against .env.example).`);
