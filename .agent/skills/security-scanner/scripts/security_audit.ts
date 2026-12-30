#!/usr/bin/env node
/**
 * Static Security Audit Script - security-scanner skill
 * Zero-dependency, offline-safe SAST verifier for high-signal security anti-patterns:
 * eval/Function injection, shell command interpolation, unsanitized dangerouslySetInnerHTML,
 * CORS wildcard + credentials, deprecated X-XSS-Protection, client-exposed secrets,
 * raw SQL interpolation, jwt.verify missing algorithms, insecure auth cookies,
 * Redis KEYS blocking calls, and suspicious package.json lifecycle scripts.
 */

import { realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SecurityIssue {
  file: string;
  line: number;
  rule: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface SecurityAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  totalFiles: number;
  errors: SecurityIssue[];
  warnings: SecurityIssue[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.cache',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  '.turbo',
  '.vercel',
  '.wrangler',
  '.svelte-kit',
  '.astro',
  '.agent',
  '.agents',
  '.claude',
  '.cursor',
  '.gemini',
  '.codex',
  '.pikakit-cache',
  'playwright-report',
  'test-results',
  '__tests__',
  '__mocks__',
  '__fixtures__',
  'fixtures',
  'vendor',
  'third_party',
  'docs',
  'e2e',
  'cypress',
  '.venv',
  'venv',
]);

const CODE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py']);
const JS_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const TEST_FILE_RE = /(?:\.(?:test|spec|stories|d)\.[^.]+$|^test_.*\.py$|_test\.py$)/i;
const MAX_TEXT_WARNINGS = 25;

const SANITIZER_RE = /\b(?:DOMPurify\.sanitize|sanitizeHtml|sanitize|purify|xss|cleanHtml|escapeHtml|he\.encode)\s*\(/i;
const CLIENT_SECRET_ENV_RE =
  /\b(?:NEXT_PUBLIC|VITE|EXPO_PUBLIC)_[A-Z0-9_]*(?:SECRET|PRIVATE_KEY|PASSWORD|SERVICE_ROLE|DATABASE_URL)[A-Z0-9_]*/g;
const AUTH_COOKIE_NAME_RE = /(?:session|token|auth|jwt|sid|refresh|access[_-]?token|csrf)/i;
const SUSPICIOUS_SCRIPT_RE =
  /\b(?:curl|wget|powershell|pwsh|Invoke-WebRequest|iwr|bash\s+-c|sh\s+-c)\b|\bnode\s+(?:-[a-zA-Z]*e|--eval)\b/i;

function toRelPath(root: string, absPath: string): string {
  const rel = relative(root, absPath).replace(/\\/g, '/');
  return rel || basename(absPath);
}

function lineNumberAt(content: string, offset: number): number {
  let line = 1;
  const limit = Math.min(offset, content.length);
  for (let i = 0; i < limit; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

function maskPreservingNewlines(text: string): string {
  return text.replace(/[^\n]/g, ' ');
}

interface JsMasked {
  noComments: string;
  noCommentsOrStrings: string;
}

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return', 'case', 'throw', 'in', 'of', 'typeof', 'void', 'delete', 'new', 'yield', 'await', 'else', 'do',
]);

function canPrecedeRegexLiteral(source: string): boolean {
  let j = source.length - 1;
  while (j >= 0 && /\s/.test(source[j])) j--;
  if (j < 0) return true;
  const prev = source[j];
  if ('([,{;=!:?&|^~+-*%'.includes(prev)) return true;
  if (/[A-Za-z0-9_$]/.test(prev)) {
    let start = j;
    while (start > 0 && /[A-Za-z0-9_$]/.test(source[start - 1])) start--;
    const word = source.slice(start, j + 1);
    return REGEX_PRECEDING_KEYWORDS.has(word);
  }
  return false;
}

function maskJsSource(content: string): JsMasked {
  let noComments = '';
  let noCommentsOrStrings = '';
  let i = 0;
  const len = content.length;

  while (i < len) {
    const ch = content[i];
    const next = content[i + 1];

    // Line comment
    if (ch === '/' && next === '/') {
      const start = i;
      i += 2;
      while (i < len && content[i] !== '\n') i++;
      const masked = maskPreservingNewlines(content.slice(start, i));
      noComments += masked;
      noCommentsOrStrings += masked;
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < len && !(content[i] === '*' && content[i + 1] === '/')) i++;
      if (i < len) i += 2;
      const masked = maskPreservingNewlines(content.slice(start, i));
      noComments += masked;
      noCommentsOrStrings += masked;
      continue;
    }

    // Basic regex literal so patterns like /\/\*/ do not open a fake block comment
    if (ch === '/' && next !== '/' && next !== '*' && next !== '>' && canPrecedeRegexLiteral(noComments)) {
      let k = i + 1;
      let inCharClass = false;
      let closedAt = -1;
      while (k < len && content[k] !== '\n' && content[k] !== '\r') {
        const rc = content[k];
        if (rc === '\\' && k + 1 < len && content[k + 1] !== '\n' && content[k + 1] !== '\r') {
          k += 2;
          continue;
        }
        if (rc === '[') {
          inCharClass = true;
          k++;
          continue;
        }
        if (rc === ']') {
          inCharClass = false;
          k++;
          continue;
        }
        if (!inCharClass && rc === '/') {
          closedAt = k;
          break;
        }
        k++;
      }
      if (closedAt !== -1) {
        let end = closedAt + 1;
        while (end < len && /[a-z]/i.test(content[end])) end++;
        const raw = content.slice(i, end);
        const flags = content.slice(closedAt + 1, end);
        noComments += raw;
        noCommentsOrStrings += `/${' '.repeat(Math.max(0, closedAt - i - 1))}/${flags}`;
        i = end;
        continue;
      }
    }

    // Single or double quoted string
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const start = i;
      i++;
      while (i < len) {
        if (content[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (content[i] === quote || content[i] === '\n') {
          if (content[i] === quote) i++;
          break;
        }
        i++;
      }
      const raw = content.slice(start, i);
      noComments += raw;
      noCommentsOrStrings += quote + maskPreservingNewlines(raw.slice(1, raw.endsWith(quote) ? -1 : undefined)) + (raw.endsWith(quote) ? quote : '');
      continue;
    }

    // Template literal (preserve ${...} expressions in noCommentsOrStrings!)
    if (ch === '`') {
      noComments += '`';
      noCommentsOrStrings += '`';
      i++;
      while (i < len) {
        if (content[i] === '\\' && i + 1 < len) {
          noComments += content[i] + content[i + 1];
          noCommentsOrStrings += content[i + 1] === '\n' ? ' \n' : '  ';
          i += 2;
          continue;
        }
        if (content[i] === '`') {
          noComments += '`';
          noCommentsOrStrings += '`';
          i++;
          break;
        }
        if (content[i] === '$' && content[i + 1] === '{') {
          noComments += '${';
          noCommentsOrStrings += '${';
          i += 2;
          let depth = 1;
          while (i < len && depth > 0) {
            const c = content[i];
            if (c === '{') depth++;
            else if (c === '}') {
              depth--;
              if (depth === 0) {
                noComments += '}';
                noCommentsOrStrings += '}';
                i++;
                break;
              }
            }
            noComments += c;
            noCommentsOrStrings += c;
            i++;
          }
          continue;
        }
        noComments += content[i];
        noCommentsOrStrings += content[i] === '\n' ? '\n' : ' ';
        i++;
      }
      continue;
    }

    noComments += ch;
    noCommentsOrStrings += ch;
    i++;
  }

  return { noComments, noCommentsOrStrings };
}

interface PyMasked {
  noComments: string;
  noCommentsOrStrings: string;
}

function maskPySource(content: string): PyMasked {
  let noComments = '';
  let noCommentsOrStrings = '';
  let i = 0;
  const len = content.length;

  while (i < len) {
    const ch = content[i];
    if (ch === '"' || ch === "'") {
      const triple = content.slice(i, i + 3) === ch.repeat(3);
      const delim = triple ? ch.repeat(3) : ch;
      const start = i;
      i += delim.length;
      const innerStart = i;
      let closed = false;
      while (i < len) {
        if (content[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (content.slice(i, i + delim.length) === delim) {
          closed = true;
          i += delim.length;
          break;
        }
        if (!triple && content[i] === '\n') {
          break;
        }
        i++;
      }
      const raw = content.slice(start, i);
      const innerEnd = closed ? i - delim.length : i;
      noComments += raw;
      noCommentsOrStrings += delim + maskPreservingNewlines(content.slice(innerStart, innerEnd)) + (closed ? delim : '');
      continue;
    }

    if (ch === '#') {
      const start = i;
      while (i < len && content[i] !== '\n') i++;
      const masked = maskPreservingNewlines(content.slice(start, i));
      noComments += masked;
      noCommentsOrStrings += masked;
      continue;
    }

    noComments += ch;
    noCommentsOrStrings += ch;
    i++;
  }

  return { noComments, noCommentsOrStrings };
}

function extractBalancedSlice(content: string, openIdx: number, openChar: string, closeChar: string): {
  inner: string;
  endIdx: number;
} | null {
  if (content[openIdx] !== openChar) return null;
  let depth = 0;
  let quote: '"' | "'" | '`' | null = null;

  for (let i = openIdx; i < content.length; i++) {
    const ch = content[i];
    if (quote) {
      if (ch === '\\' && i + 1 < content.length) {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      continue;
    }
    if (ch === openChar) depth++;
    else if (ch === closeChar) {
      depth--;
      if (depth === 0) {
        return { inner: content.slice(openIdx + 1, i), endIdx: i };
      }
    }
  }
  return null;
}

function isSimpleStaticLiteral(expr: string): boolean {
  const t = expr.trim();
  if (!t) return true;
  if (/^(?:true|false|null|undefined|-?\d+(?:\.\d+)?)$/.test(t)) return true;
  return false;
}

function auditJsFile(
  file: string,
  content: string,
  errors: SecurityIssue[],
  warnings: SecurityIssue[],
): void {
  const { noComments, noCommentsOrStrings } = maskJsSource(content);

  // 1. eval(...) and new Function(...)
  for (const match of noCommentsOrStrings.matchAll(/\beval\s*\(/g)) {
    const idx = match.index ?? 0;
    const prev = noCommentsOrStrings.slice(Math.max(0, idx - 20), idx);
    if (/\.\s*$/.test(prev) || /\bfunction\s+$/.test(prev)) continue;
    const openParen = idx + match[0].length - 1;
    const call = extractBalancedSlice(noComments, openParen, '(', ')');
    if (call && !isSimpleStaticLiteral(call.inner)) {
      errors.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'no-eval',
        message: 'Dynamic eval() execution enables arbitrary code injection',
        severity: 'error',
      });
    }
  }

  for (const match of noCommentsOrStrings.matchAll(/\bnew\s+Function\s*\(/g)) {
    const idx = match.index ?? 0;
    const openParen = idx + match[0].length - 1;
    const call = extractBalancedSlice(noComments, openParen, '(', ')');
    if (call && !isSimpleStaticLiteral(call.inner)) {
      errors.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'no-new-function',
        message: 'Dynamic new Function() constructor executes runtime strings as code',
        severity: 'error',
      });
    }
  }

  // 2. child_process exec/execSync with interpolation or shell: true with dynamic input
  const usesChildProcess =
    /(?:node:)?child_process/.test(noComments)
    || /\bchild_process\s*\./.test(noCommentsOrStrings);

  if (usesChildProcess) {
    for (const match of noCommentsOrStrings.matchAll(/\b(?:exec|execSync)\s*\(/g)) {
      const idx = match.index ?? 0;
      const prev = noCommentsOrStrings.slice(Math.max(0, idx - 16), idx);
      // Skip regex.exec(...) or stmt.exec(...) unless receiver is child_process
      if (/\.\s*$/.test(prev) && !/\bchild_process\s*\.\s*$/.test(prev)) continue;
      const openParen = idx + match[0].length - 1;
      const call = extractBalancedSlice(noComments, openParen, '(', ')');
      if (!call) continue;
      const firstArg = call.inner.split(',')[0]?.trim() ?? '';
      if (/`[^`]*\$\{[^}]+\}[^`]*`/.test(firstArg) || (/\+/.test(firstArg) && /[A-Za-z_$]/.test(firstArg))) {
        errors.push({
          file,
          line: lineNumberAt(content, idx),
          rule: 'child-process-injection',
          message: 'child_process exec/execSync called with interpolated/concatenated command; use execFile/spawn with argv array',
          severity: 'error',
        });
      }
    }

    for (const match of noCommentsOrStrings.matchAll(/\b(?:spawn|spawnSync|execFile|execFileSync|exec|execSync)\s*\(/g)) {
      const idx = match.index ?? 0;
      const prev = noCommentsOrStrings.slice(Math.max(0, idx - 16), idx);
      if (/\.\s*$/.test(prev) && !/\bchild_process\s*\.\s*$/.test(prev)) continue;
      const openParen = idx + match[0].length - 1;
      const call = extractBalancedSlice(noComments, openParen, '(', ')');
      if (!call) continue;
      if (/\bshell\s*:\s*true\b/.test(call.inner)) {
        // Check if command or args appear dynamic (template interpolation or identifier outside options object)
        const withoutOptions = call.inner.replace(/,?\s*\{[\s\S]*\}$/, '').trim();
        const isPureStaticStrings = /^(?:['"][^'"]+['"]|\[\s*(?:['"][^'"]*['"]\s*,?\s*)*\])(?:\s*,\s*(?:['"][^'"]+['"]|\[\s*(?:['"][^'"]*['"]\s*,?\s*)*\]))*$/.test(withoutOptions);
        if (!isPureStaticStrings) {
          errors.push({
            file,
            line: lineNumberAt(content, idx),
            rule: 'child-process-shell-true',
            message: 'child_process invoked with shell: true and dynamic input; pass shell: false with argument array',
            severity: 'error',
          });
        }
      }
    }
  }

  // 3. dangerouslySetInnerHTML without sanitizer call (exempt standard JSON-LD JSON.stringify)
  for (const match of noCommentsOrStrings.matchAll(/\bdangerouslySetInnerHTML\s*=\s*\{/g)) {
    const idx = match.index ?? 0;
    const outerBrace = idx + match[0].length - 1;
    const outer = extractBalancedSlice(noComments, outerBrace, '{', '}');
    if (!outer) continue;
    const expr = outer.inner;
    if (!SANITIZER_RE.test(expr) && !/\bJSON\.stringify\s*\(/.test(expr)) {
      errors.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'unsanitized-dangerously-set-inner-html',
        message: 'dangerouslySetInnerHTML used without a sanitizer call (e.g. DOMPurify.sanitize) on the expression',
        severity: 'error',
      });
    }
  }

  // 4. CORS wildcard origin: '*' combined with credentials: true
  for (const match of noComments.matchAll(/\borigin\s*:\s*['"]\*['"]/g)) {
    const idx = match.index ?? 0;
    const windowStart = Math.max(0, idx - 300);
    const windowEnd = Math.min(noComments.length, idx + 300);
    const slice = noComments.slice(windowStart, windowEnd);
    if (/\bcredentials\s*:\s*true\b/.test(slice)) {
      errors.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'cors-wildcard-credentials',
        message: 'CORS wildcard origin "*" combined with credentials: true violates credentialed CORS isolation',
        severity: 'error',
      });
    }
  }

  for (const match of noComments.matchAll(/['"]Access-Control-Allow-Origin['"]\s*[,:]\s*['"]\*['"]/gi)) {
    const idx = match.index ?? 0;
    const windowStart = Math.max(0, idx - 300);
    const windowEnd = Math.min(noComments.length, idx + 300);
    const slice = noComments.slice(windowStart, windowEnd);
    if (/['"]Access-Control-Allow-Credentials['"]\s*[,:]\s*['"]true['"]/i.test(slice)) {
      errors.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'cors-wildcard-credentials',
        message: 'Access-Control-Allow-Origin: "*" combined with Access-Control-Allow-Credentials: "true"',
        severity: 'error',
      });
    }
  }

  // 5. Deprecated X-XSS-Protection: 1; mode=block
  for (const match of noComments.matchAll(/['"`]X-XSS-Protection['"`]\s*[,:=]\s*['"`]\s*1(?:\s*;\s*mode\s*=\s*block)?\s*['"`]/gi)) {
    errors.push({
      file,
      line: lineNumberAt(content, match.index ?? 0),
      rule: 'deprecated-xss-protection',
      message: 'X-XSS-Protection set to "1; mode=block" introduces XSS-auditor side channels; use "0" with strict CSP',
      severity: 'error',
    });
  }

  // 6. Client-exposed secret env vars
  const reportedEnvKeys = new Set<string>();
  for (const match of noComments.matchAll(CLIENT_SECRET_ENV_RE)) {
    const envName = match[0];
    const line = lineNumberAt(content, match.index ?? 0);
    const dedupeKey = `${line}:${envName}`;
    if (reportedEnvKeys.has(dedupeKey)) continue;
    reportedEnvKeys.add(dedupeKey);
    errors.push({
      file,
      line,
      rule: 'client-exposed-secret-env',
      message: `Client-bundled env var "${envName}" exposes a sensitive credential name to browser/mobile bundles`,
      severity: 'error',
    });
  }

  // 7. Warning: Raw SQL template literal interpolation outside safe tagged templates
  const templateRe = /`([^`\\]*(?:\\.[^`\\]*)*)`/g;
  for (const match of noComments.matchAll(templateRe)) {
    const body = match[1];
    if (!body.includes('${')) continue;
    if (!/\b(?:SELECT\b[\s\S]*?\bFROM\b|INSERT\s+INTO\b|UPDATE\s+[A-Za-z0-9_"`.\[\]]+\s+SET\b|DELETE\s+FROM\b)/i.test(body)) {
      continue;
    }
    const idx = match.index ?? 0;
    const before = noComments.slice(Math.max(0, idx - 32), idx);
    // Allow parameterized tagged SQL templates (sql`...`, SQL`...`, Prisma.sql`...`, $queryRaw`...`, $executeRaw`...`),
    // but NOT sql.raw`...` or $queryRawUnsafe`...`
    const isSafeTag =
      /(?:^|[^\w$.])(?:Prisma\.sql|sql|SQL|\$queryRaw|\$executeRaw)\s*$/.test(before)
      && !/\bsql\.raw\s*$/i.test(before)
      && !/Unsafe\s*$/i.test(before);
    if (isSafeTag) continue;

    warnings.push({
      file,
      line: lineNumberAt(content, idx),
      rule: 'raw-sql-interpolation',
      message: 'Raw SQL template literal uses ${...} interpolation; use parameterized placeholders or safe tagged SQL templates',
      severity: 'warning',
    });
  }

  // 8. Warning: jwt.verify(...) without algorithms option
  for (const match of noCommentsOrStrings.matchAll(/\bjwt\.verify\s*\(/g)) {
    const idx = match.index ?? 0;
    const openParen = idx + match[0].length - 1;
    const call = extractBalancedSlice(noComments, openParen, '(', ')');
    if (call && !/\balgorithms\s*:/.test(call.inner)) {
      warnings.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'jwt-verify-missing-algorithms',
        message: 'jwt.verify() called without an explicit "algorithms" allowlist option',
        severity: 'warning',
      });
    }
  }

  // 9. Warning: httpOnly: false or missing httpOnly/sameSite on auth cookie configs
  for (const match of noCommentsOrStrings.matchAll(/\bhttpOnly\s*:\s*false\b/gi)) {
    warnings.push({
      file,
      line: lineNumberAt(content, match.index ?? 0),
      rule: 'cookie-httponly-false',
      message: 'Cookie configured with httpOnly: false exposes session/auth cookies to JavaScript/XSS',
      severity: 'warning',
    });
  }

  for (const match of noCommentsOrStrings.matchAll(/\b(?:res\.cookie|cookies(?:\(\))?\.set|setCookie|cookie\.serialize)\s*\(/g)) {
    const idx = match.index ?? 0;
    const openParen = idx + match[0].length - 1;
    const call = extractBalancedSlice(noComments, openParen, '(', ')');
    if (!call) continue;
    const firstArg = call.inner.split(',')[0] ?? '';
    if (!AUTH_COOKIE_NAME_RE.test(firstArg)) continue;
    const hasHttpOnly = /\bhttpOnly\s*:/i.test(call.inner);
    const hasSameSite = /\bsameSite\s*:/i.test(call.inner);
    if (!hasHttpOnly || !hasSameSite) {
      const missing: string[] = [];
      if (!hasHttpOnly) missing.push('httpOnly');
      if (!hasSameSite) missing.push('sameSite');
      warnings.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'auth-cookie-missing-flags',
        message: `Auth cookie setup is missing explicit ${missing.join(' and ')} option(s)`,
        severity: 'warning',
      });
    }
  }

  // 10. Warning: redis.keys(...) blocking O(N) command
  for (const match of noCommentsOrStrings.matchAll(/(?:^|[^\w$])([A-Za-z0-9_$]*redis[A-Za-z0-9_$]*)\.keys\s*\(/gi)) {
    const idx = (match.index ?? 0) + (match[0].length - match[1].length - '.keys('.length);
    warnings.push({
      file,
      line: lineNumberAt(content, Math.max(0, idx)),
      rule: 'redis-blocking-keys',
      message: 'Redis .keys() blocks the single-threaded Redis server (O(N)); use SCAN iterator instead',
      severity: 'warning',
    });
  }
}

function auditPythonFile(
  file: string,
  content: string,
  errors: SecurityIssue[],
  warnings: SecurityIssue[],
): void {
  const { noComments, noCommentsOrStrings } = maskPySource(content);

  for (const match of noCommentsOrStrings.matchAll(/(?:^|[^\w.])eval\s*\(/gm)) {
    const idx = (match.index ?? 0) + match[0].indexOf('eval');
    const prev = noCommentsOrStrings.slice(Math.max(0, idx - 16), idx);
    if (/\bdef\s+$/.test(prev)) continue;
    const openParen = (match.index ?? 0) + match[0].length - 1;
    const call = extractBalancedSlice(noComments, openParen, '(', ')');
    if (call && !isSimpleStaticLiteral(call.inner)) {
      errors.push({
        file,
        line: lineNumberAt(content, idx),
        rule: 'no-eval',
        message: 'Dynamic Python eval() enables arbitrary code execution',
        severity: 'error',
      });
    }
  }

  for (const match of noCommentsOrStrings.matchAll(/\bsubprocess\.(?:run|Popen|call|check_call|check_output)\s*\(/g)) {
    const idx = match.index ?? 0;
    const openParen = idx + match[0].length - 1;
    const call = extractBalancedSlice(noComments, openParen, '(', ')');
    if (call && /\bshell\s*=\s*True\b/.test(call.inner)) {
      const firstArg = call.inner.split(',')[0]?.trim() ?? '';
      const isStaticString = /^['"][^'"]+['"]$/.test(firstArg);
      if (!isStaticString) {
        errors.push({
          file,
          line: lineNumberAt(content, idx),
          rule: 'subprocess-shell-true',
          message: 'subprocess invoked with shell=True and dynamic input; pass shell=False with argv list',
          severity: 'error',
        });
      }
    }
  }

  for (const match of noCommentsOrStrings.matchAll(/\bhttponly\s*=\s*False\b/gi)) {
    warnings.push({
      file,
      line: lineNumberAt(content, match.index ?? 0),
      rule: 'cookie-httponly-false',
      message: 'Cookie configured with httponly=False exposes cookie to XSS',
      severity: 'warning',
    });
  }

  for (const match of noCommentsOrStrings.matchAll(/(?:^|[^\w])([A-Za-z0-9_]*redis[A-Za-z0-9_]*)\.keys\s*\(/gi)) {
    warnings.push({
      file,
      line: lineNumberAt(content, match.index ?? 0),
      rule: 'redis-blocking-keys',
      message: 'Redis .keys() blocks the server (O(N)); use scan_iter() instead',
      severity: 'warning',
    });
  }
}

function auditPackageJson(
  file: string,
  content: string,
  warnings: SecurityIssue[],
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch {
    return;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  const scripts = (parsed as Record<string, unknown>).scripts;
  if (!scripts || typeof scripts !== 'object' || Array.isArray(scripts)) return;

  for (const hook of ['preinstall', 'install', 'postinstall']) {
    const cmd = (scripts as Record<string, unknown>)[hook];
    if (typeof cmd === 'string' && SUSPICIOUS_SCRIPT_RE.test(cmd)) {
      const keyIdx = content.indexOf(`"${hook}"`);
      warnings.push({
        file,
        line: keyIdx >= 0 ? lineNumberAt(content, keyIdx) : 1,
        rule: 'suspicious-install-script',
        message: `Suspicious package.json "${hook}" script invokes network download or inline shell/eval execution`,
        severity: 'warning',
      });
    }
  }
}

async function discoverSecurityFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        files.push(...await discoverSecurityFiles(full));
      }
    } else if (entry.isFile()) {
      if (entry.name === 'package.json') {
        files.push(full);
        continue;
      }
      const ext = extname(entry.name).toLowerCase();
      if (CODE_EXTENSIONS.has(ext) && !TEST_FILE_RE.test(entry.name)) {
        files.push(full);
      }
    }
  }

  return files.sort();
}

async function assertTargetDirectory(root: string): Promise<void> {
  let info;
  try {
    info = await stat(root);
  } catch {
    throw new Error(`Target directory does not exist: ${root}`);
  }
  if (!info.isDirectory()) {
    throw new Error(`Target path is not a directory: ${root}`);
  }
}

export async function auditSecurity(targetDir: string): Promise<SecurityAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const files = await discoverSecurityFiles(root);

  if (files.length === 0) {
    return {
      status: 'skipped',
      reason: 'not_configured',
      totalFiles: 0,
      errors: [],
      warnings: [],
    };
  }

  const errors: SecurityIssue[] = [];
  const warnings: SecurityIssue[] = [];

  for (const file of files) {
    const rel = toRelPath(root, file);
    let content: string;
    try {
      content = await readFile(file, 'utf8');
    } catch (readErr) {
      errors.push({
        file: rel,
        line: 1,
        rule: 'security-read-error',
        message: `Failed to read file: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
      continue;
    }

    if (basename(file) === 'package.json') {
      auditPackageJson(rel, content, warnings);
      continue;
    }

    const ext = extname(file).toLowerCase();
    if (JS_EXTENSIONS.has(ext)) {
      auditJsFile(rel, content, errors, warnings);
    } else if (ext === '.py') {
      auditPythonFile(rel, content, errors, warnings);
    }
  }

  return {
    status: errors.length > 0 ? 'failed' : 'passed',
    totalFiles: files.length,
    errors,
    warnings,
  };
}

interface CliArgs {
  format: 'text' | 'json';
  root?: string;
}

function wantsJsonOutput(args: string[]): boolean {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--json' || args[i] === '--format=json') return true;
    if (args[i] === '--format' && args[i + 1] === 'json') return true;
  }
  return false;
}

function parseCliArgs(args: string[]): CliArgs {
  let format: 'text' | 'json' | undefined;
  let root: string | undefined;
  const positionals: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json') {
      if (format === 'text') throw new Error('Conflicting flags: --format text and --json');
      format = 'json';
    } else if (arg === '--format') {
      const value = args[++i];
      if (value !== 'text' && value !== 'json') {
        throw new Error(`Invalid --format value "${value ?? ''}"; expected text or json`);
      }
      if (format && format !== value) throw new Error('Conflicting format options');
      format = value;
    } else if (arg.startsWith('--format=')) {
      const value = arg.slice('--format='.length);
      if (value !== 'text' && value !== 'json') {
        throw new Error(`Invalid --format value "${value}"; expected text or json`);
      }
      if (format && format !== value) throw new Error('Conflicting format options');
      format = value;
    } else if (arg === '--root') {
      const value = args[++i];
      if (!value || value.startsWith('-')) throw new Error('--root requires a directory path');
      if (root !== undefined) throw new Error('--root specified multiple times');
      root = value;
    } else if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length);
      if (!value) throw new Error('--root requires a directory path');
      if (root !== undefined) throw new Error('--root specified multiple times');
      root = value;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positionals.push(arg);
    }
  }

  if (positionals.length > 1 || (root !== undefined && positionals.length > 0)) {
    throw new Error('Specify at most one target directory via positional argument or --root');
  }

  return {
    format: format ?? 'text',
    root: root ?? positionals[0],
  };
}

function printWarningsText(warnings: SecurityIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [security] ${warn.file}:${warn.line} ${warn.message}`);
  }
  if (warnings.length > MAX_TEXT_WARNINGS) {
    log(`... and ${warnings.length - MAX_TEXT_WARNINGS} more warning(s); run with --format json for full report`);
  }
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
  const jsonRequested = wantsJsonOutput(args);
  let parsed: CliArgs;
  try {
    parsed = parseCliArgs(args);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (jsonRequested) {
      console.log(JSON.stringify({ status: 'error', reason: 'invalid_arguments', message }, null, 2));
    } else {
      console.error(`Security audit error: ${message}`);
    }
    return 2;
  }

  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await auditSecurity(targetDir);

    if (result.status === 'skipped') {
      const message = 'No applicable source files detected.';
      if (parsed.format === 'json') {
        console.log(JSON.stringify({ ...result, message }, null, 2));
      } else {
        console.log(`SKIPPED (not_configured): ${message}`);
      }
      return 0;
    }

    if (result.status === 'failed') {
      if (parsed.format === 'json') {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.error(
          `Security audit failed with ${result.errors.length} error(s) (${result.warnings.length} warning(s)):`
        );
        for (const err of result.errors) {
          console.error(`ERROR [security] ${err.file}:${err.line} ${err.message}`);
        }
        if (result.warnings.length > 0) {
          printWarningsText(result.warnings, line => console.error(line));
        }
      }
      return 1;
    }

    if (parsed.format === 'json') {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(
        `Security audit passed (${result.totalFiles} file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
      );
      if (result.warnings.length > 0) {
        printWarningsText(result.warnings, line => console.log(line));
      }
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (parsed.format === 'json') {
      console.log(JSON.stringify({ status: 'error', reason: 'runtime_error', message }, null, 2));
    } else {
      console.error(`Security audit error: ${message}`);
    }
    return 2;
  }
}

function normalizeEntrypointPath(targetPath: string): string {
  let canonical: string;
  try {
    canonical = realpathSync(targetPath);
  } catch {
    canonical = resolve(targetPath);
  }
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

const isMain = Boolean(process.argv[1])
  && normalizeEntrypointPath(process.argv[1]!) === normalizeEntrypointPath(fileURLToPath(import.meta.url));
if (isMain) {
  main().then(code => {
    process.exitCode = code;
  }).catch(error => {
    console.error(`Security audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
