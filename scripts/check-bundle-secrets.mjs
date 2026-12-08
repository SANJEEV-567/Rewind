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

const FORBIDDEN_DEMO_MARKERS = [
  /\bAarav Mehta\b/i,
  /\brewindSeed\b/,
  /\bclearSampleFirst\b/,
  /\bclearSampleWorkspaceApi\b/,
  /\/api\/workspace\/clear-sample/,
  /\blorem ipsum\b/i,
  /\bdemo mode\b/i,
  /\bload sample\b/i,
];

if (!fs.existsSync(distAssetsDir)) {
  console.error('Bundle check failed: dist/assets does not exist.');
  process.exit(1);
}

const files = fs.readdirSync(distAssetsDir).filter((f) => f.endsWith('.js') || f.endsWith('.mjs'));
let foundIssue = false;

for (const file of files) {
  const content = fs.readFileSync(path.join(distAssetsDir, file), 'utf8');
  for (const pattern of FORBIDDEN_SECRET_PATTERNS) {
    if (content.includes(pattern)) {
      console.error(
        `SECURITY ERROR: Forbidden server secret reference "${pattern}" found in client bundle ${file}`
      );
      foundIssue = true;
    }
  }
  for (const regex of FORBIDDEN_DEMO_MARKERS) {
    if (regex.test(content)) {
      console.error(
        `DEMO LEAK ERROR: Forbidden demo/sample marker "${regex.source}" found in client bundle ${file}`
      );
      foundIssue = true;
    }
  }
}

function walkSourceFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkSourceFiles(full));
    } else if (
      /\.(ts|tsx|js|mjs)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.spec.ts')
    ) {
      out.push(full);
    }
  }
  return out;
}

for (const dirName of ['src', 'server']) {
  const dirPath = path.resolve(process.cwd(), dirName);
  if (!fs.existsSync(dirPath)) continue;
  for (const srcFile of walkSourceFiles(dirPath)) {
    const content = fs.readFileSync(srcFile, 'utf8');
    for (const regex of FORBIDDEN_DEMO_MARKERS) {
      if (regex.test(content)) {
        console.error(
          `DEMO LEAK ERROR: Forbidden demo marker "${regex.source}" found in source file ${path.relative(process.cwd(), srcFile)}`
        );
        foundIssue = true;
      }
    }
  }
}

if (foundIssue) {
  process.exit(1);
}

console.log(`Bundle & source hygiene check passed across ${files.length} client JS chunks.`);
