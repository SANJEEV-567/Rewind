import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS_DIR = path.resolve(process.cwd(), 'supabase', 'migrations');

if (!fs.existsSync(MIGRATIONS_DIR)) {
  console.error('MIGRATION CHECK FAILED: supabase/migrations directory missing.');
  process.exit(1);
}

const files = fs
  .readdirSync(MIGRATIONS_DIR)
  .filter((f) => f.endsWith('.sql'))
  .sort();

if (files.length === 0) {
  console.error('MIGRATION CHECK FAILED: no SQL migrations found.');
  process.exit(1);
}

const seenNumbers = new Set();
const errors = [];

for (let i = 0; i < files.length; i++) {
  const file = files[i];
  const match = /^(\d{4})_[a-z0-9_]+\.sql$/.exec(file);
  if (!match) {
    errors.push(`Invalid migration filename format: "${file}" (expected NNNN_snake_case.sql)`);
    continue;
  }
  const num = Number(match[1]);
  if (seenNumbers.has(num)) {
    errors.push(`Duplicate migration sequence number: ${match[1]}`);
  }
  seenNumbers.add(num);
  if (num !== i + 1) {
    errors.push(`Expected migration sequence ${String(i + 1).padStart(4, '0')}, found "${file}"`);
  }

  const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8').trim();
  if (!sql) {
    errors.push(`Migration file is empty: "${file}"`);
  }
}

if (errors.length > 0) {
  console.error('\nMIGRATION GUARD FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Migration guard passed (${files.length} sequential SQL migrations 0001..${String(files.length).padStart(4, '0')}).`);
