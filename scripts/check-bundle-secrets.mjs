import fs from 'fs';
import path from 'path';

const distAssetsDir = path.resolve(process.cwd(), 'dist', 'assets');
const FORBIDDEN_SECRET_PATTERNS = [
  'SUPABASE_SERVICE_ROLE_KEY',
  'ANTHROPIC_API_KEY',
  'GEMINI_API_KEY',
  'VAPID_PRIVATE_KEY',
  'RESEND_API_KEY',
  'CRON_SECRET',
  'sk-ant-',
];

if (!fs.existsSync(distAssetsDir)) {
  console.error('Bundle check failed: dist/assets does not exist.');
  process.exit(1);
}

const files = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js') || f.endsWith('.mjs'));
let foundLeak = false;

for (const file of files) {
  const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
  for (const pattern of FORBIDDEN_SECRET_PATTERNS) {
    if (content.includes(pattern)) {
      console.error(`SECURITY ERROR: Forbidden server secret reference "${pattern}" found in client bundle ${file}`);
      foundLeak = true;
    }
  }
}

if (foundLeak) {
  process.exit(1);
}

console.log(`Bundle security check passed across ${files.length} client JS chunks.`);
