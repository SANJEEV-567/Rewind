import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const MIGRATIONS_DIR = path.join(ROOT, 'supabase', 'migrations');

function getMigrationTablesAndRls() {
  const defined = new Set();
  const rlsEnabled = new Set();
  for (const file of fs.readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8');
    let m;
    const createRe = /create\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z0-9_]+)/gi;
    while ((m = createRe.exec(sql)) !== null) {
      defined.add(m[1].toLowerCase());
    }
    const rlsRe = /alter\s+table\s+(?:if\s+exists\s+)?public\.([a-z0-9_]+)\s+enable\s+row\s+level\s+security/gi;
    while ((m = rlsRe.exec(sql)) !== null) {
      rlsEnabled.add(m[1].toLowerCase());
    }
  }
  return { defined, rlsEnabled };
}

function getQueriedTables() {
  const queried = new Set();
  const walk = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.test.ts')) {
        const src = fs.readFileSync(full, 'utf8');
        const re = /\.from\(\s*['"]([a-z0-9_]+)['"]\s*\)/g;
        let m;
        while ((m = re.exec(src)) !== null) {
          queried.add(m[1].toLowerCase());
        }
      }
    }
  };
  walk(path.join(ROOT, 'server'));
  walk(path.join(ROOT, 'src'));
  return queried;
}

const { defined, rlsEnabled } = getMigrationTablesAndRls();
const queried = getQueriedTables();
const errors = [];

for (const tbl of queried) {
  if (!defined.has(tbl)) {
    errors.push(`Table "${tbl}" is queried in code via .from('${tbl}') but has no migration in supabase/migrations/.`);
  }
  if (!rlsEnabled.has(tbl)) {
    errors.push(`SECURITY ERROR: Table "${tbl}" is queried in code but missing ENABLE ROW LEVEL SECURITY in migrations.`);
  }
}

for (const tbl of defined) {
  if (!rlsEnabled.has(tbl)) {
    errors.push(`SECURITY ERROR: Defined table "${tbl}" does not enable Row Level Security in migrations.`);
  }
}

if (errors.length > 0) {
  console.error('\nSCHEMA SYNC CHECK FAILED:\n' + errors.map((e) => `  - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`Schema sync check passed (${queried.size} queried tables verified against ${defined.size} RLS-protected migration tables).`);
