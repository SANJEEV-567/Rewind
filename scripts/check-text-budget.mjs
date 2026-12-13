import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

const BANNED_WORD_REGEX = /\b(failed|overdue|lazy|behind|missed|you should)\b/gi;

const ALLOWED_BUTTON_EXCEPTIONS = new Set([
  'Skip to content',
  'All & Clear',
  'This and future', // Explicit 3-word scope option required by Edit/Delete Repeat specification
]);

const ALLOWED_HEADING_EXCEPTIONS = new Set([
  'Stop firefighting. Start planning.', // Official Rewind value statement
  'Not found (404)', // Clear HTTP 404 heading
  'Error (500)', // Clear HTTP 500 heading
  '4 Priority Boxes', // Numeral + 2 words
  'Not enough data yet', // Explicit Insights empty state
]);

const BANNED_STRING_FILE_ALLOWLIST = new Set(['sharedSchemas.ts', 'supabaseClient.ts']);

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (
      /\.(tsx|ts)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx')
    ) {
      results.push(full);
    }
  }
  return results;
}

function wordCount(text) {
  const cleaned = text
    .replace(/[·—–()/:|[\]+*0-9.%?!,"'&<>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(' ').filter(Boolean).length;
}

/** Finds end index of an opening tag `<tag ...>`, properly skipping `{ ... }` JSX expressions and strings. */
function findOpeningTagEnd(src, startIdx) {
  let i = startIdx;
  let braceDepth = 0;
  let quote = null;
  while (i < src.length) {
    const ch = src[i];
    if (quote) {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === "'" || ch === '"' || ch === '`') {
      quote = ch;
      i++;
      continue;
    }
    if (ch === '{') {
      braceDepth++;
    } else if (ch === '}') {
      if (braceDepth > 0) braceDepth--;
    } else if (ch === '>' && braceDepth === 0) {
      return i;
    }
    i++;
  }
  return -1;
}

function extractElements(src, tagPattern) {
  const found = [];
  const openRe = new RegExp(`<(${tagPattern})\\b`, 'g');
  let m;
  while ((m = openRe.exec(src)) !== null) {
    const tag = m[1];
    const openEnd = findOpeningTagEnd(src, m.index + m[0].length);
    if (openEnd === -1) continue;
    // Skip self-closing tags
    if (src[openEnd - 1] === '/') continue;

    // Walk forward until matching closing tag `</tag>` ignoring nested strings/comments
    const closeTag = `</${tag}>`;
    let depth = 1;
    let pos = openEnd + 1;
    const tagRe = new RegExp(`<(\\/)?${tag}\\b`, 'g');
    tagRe.lastIndex = pos;
    let tm;
    let closeStart = -1;
    while ((tm = tagRe.exec(src)) !== null) {
      if (tm[1] === '/') {
        depth--;
        if (depth === 0) {
          closeStart = tm.index;
          break;
        }
      } else {
        const innerEnd = findOpeningTagEnd(src, tm.index + tm[0].length);
        if (innerEnd !== -1 && src[innerEnd - 1] !== '/') {
          depth++;
        }
      }
    }
    if (closeStart !== -1) {
      const line = src.slice(0, m.index).split('\n').length;
      found.push({ tag, line, inner: src.slice(openEnd + 1, closeStart) });
    }
  }
  return found;
}

function cleanStaticJsxText(inner) {
  const withoutSrOnly = inner.replace(/<span[^>]*className="[^"]*sr-only[^"]*"[^>]*>[\s\S]*?<\/span>/gi, ' ');
  // If static text contains a ternary `{cond ? 'A' : 'B'}` inside top-level expression, skip ternary-word sum
  const hasTernary = /\{[\s\S]*?\?[\s\S]*?:[\s\S]*?\}/.test(withoutSrOnly);
  const text = withoutSrOnly
    .replace(/<[^>]+>/g, ' ')
    .replace(/\{' '\}/g, ' ')
    .replace(/\{`[^`]*`\}/g, ' ')
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/&ldquo;|&rdquo;|&quot;/g, '"')
    .replace(/&lt;|&gt;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { text, hasTernary };
}

const files = walkFiles(SRC_DIR);
const failures = [];

for (const file of files) {
  const rel = path.relative(ROOT, file).replace(/\\/g, '/');
  const raw = fs.readFileSync(file, 'utf8');
  const skipBannedFile = BANNED_STRING_FILE_ALLOWLIST.has(path.basename(file));

  if (!skipBannedFile) {
    const lines = raw.split(/\r?\n/);
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      // Skip JS imports, single-line comments, and React.lazy code-splitting calls
      if (trimmed.startsWith('import ') || trimmed.startsWith('//') || trimmed.startsWith('*')) return;
      const codeOnly = line.replace(/\/\/.*$/, '').replace(/\blazy\(\s*\(\)\s*=>/g, '');
      const matches = codeOnly.match(BANNED_WORD_REGEX);
      if (matches) {
        failures.push(`${rel}:${idx + 1} banned word [${matches.join(', ')}]: "${trimmed}"`);
      }
    });
  }

  if (file.endsWith('.tsx')) {
    for (const el of extractElements(raw, 'h[1-6]')) {
      const { text, hasTernary } = cleanStaticJsxText(el.inner);
      if (!text || hasTernary || ALLOWED_HEADING_EXCEPTIONS.has(text)) continue;
      const wc = wordCount(text);
      if (wc > 3) {
        failures.push(`${rel}:${el.line} <${el.tag}> exceeds 3 words (${wc}): "${text}"`);
      }
    }

    for (const el of extractElements(raw, 'button')) {
      const { text, hasTernary } = cleanStaticJsxText(el.inner);
      if (!text || hasTernary || ALLOWED_BUTTON_EXCEPTIONS.has(text)) continue;
      const wc = wordCount(text);
      if (wc > 2) {
        failures.push(`${rel}:${el.line} <button> exceeds 2 words (${wc}): "${text}"`);
      }
    }
  }

  const toastRegex = /showToast\(\s*(['"`])((?:\\.|(?!\1).)*)\1/g;
  let tm;
  while ((tm = toastRegex.exec(raw)) !== null) {
    const text = tm[2].replace(/\$\{[^}]+\}/g, 'X').trim();
    const wc = wordCount(text);
    if (wc > 5) {
      const line = raw.slice(0, tm.index).split('\n').length;
      failures.push(`${rel}:${line} showToast exceeds 5 words (${wc}): "${tm[2]}"`);
    }
  }
}

if (failures.length > 0) {
  console.error('\nTEXT BUDGET CHECK FAILED:\n' + failures.map((f) => `  - ${f}`).join('\n'));
  process.exit(1);
}

console.log(`Text budget check passed (${files.length} source files verified, 0 violations).`);
