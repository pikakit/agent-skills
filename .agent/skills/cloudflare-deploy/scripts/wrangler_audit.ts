#!/usr/bin/env node
/**
 * Wrangler & Cloudflare Configuration Audit Script - cloudflare-deploy / cloudflare-workers skills
 * Static, offline-safe verifier for wrangler.toml / wrangler.jsonc, .dev.vars hygiene,
 * environment binding parity, compatibility_date freshness, and D1 SQL migrations.
 */

import { existsSync, realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface WranglerIssue {
  file: string;
  line: number;
  rule: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface WranglerAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  totalFiles: number;
  errors: WranglerIssue[];
  warnings: WranglerIssue[];
}

type BindingCategory =
  | 'd1_databases'
  | 'r2_buckets'
  | 'kv_namespaces'
  | 'queues'
  | 'durable_objects'
  | 'vars';

const BINDING_CATEGORIES: ReadonlyArray<BindingCategory> = [
  'd1_databases',
  'r2_buckets',
  'kv_namespaces',
  'queues',
  'durable_objects',
  'vars',
];

const WRANGLER_FILENAMES = new Set(['wrangler.toml', 'wrangler.jsonc', 'wrangler.json']);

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
  'vendor',
  '__fixtures__',
  'fixtures',
]);

const MIN_COMPATIBILITY_DATE = '2024-06-01';
const MAX_TEXT_WARNINGS = 25;

const SECRET_KEY_RE =
  /(?:^|_)(?:SECRET|TOKEN|API_KEY|APIKEY|PASSWORD|PASSWD|PRIVATE_KEY|WEBHOOK_SECRET|ACCESS_KEY|CLIENT_SECRET|AUTH_KEY|SIGNING_KEY|ENCRYPTION_KEY|SERVICE_ROLE)(?:$|_)/i;

const NON_SECRET_KEY_SUFFIX_RE =
  /_(?:TTL|EXPIRY|EXPIRES|EXPIRATION|TIMEOUT|ENABLED|DISABLED|LENGTH|MIN_LENGTH|MAX_LENGTH|HEADER|NAME|PREFIX|DAYS|SECONDS|MINUTES|HOURS|MS|URL|URI|HOST|DOMAIN|ISSUER|AUDIENCE|ALG|ALGORITHM|MODE|ENV|VERSION|FORMAT|COOKIE|PATH)$/i;

const PLACEHOLDER_VALUE_RE =
  /^(?:changeme|change[_-]?me|replace[_-]?me|placeholder|example|dummy|test|fake|mock|todo|tbd|xxx+|your[_-].*|my[_-].*|<[^>]+>|\$\{[^}]+\}|\{\{[^}]+\}\}|\*+|redacted|dev[-_]?only|local[-_]?dev|development|none|null|true|false|\d+)$/i;

interface ParsedVarEntry {
  key: string;
  value: string;
  line: number;
  env?: string;
}

interface ParsedWranglerConfig {
  compatibilityDate?: { value: string; line: number };
  topLevelBindings: Map<BindingCategory, number>;
  envNames: Map<string, number>;
  envBindings: Map<string, Set<BindingCategory>>;
  vars: ParsedVarEntry[];
  migrationsDirs: string[];
  parseError?: { line: number; message: string };
}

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

function stripJsoncCommentsAndTrailingCommas(content: string): string {
  let out = '';
  let i = 0;
  let inString = false;

  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];

    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < content.length) {
        out += content[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inString = false;
      i++;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      i++;
      continue;
    }

    if (ch === '/' && next === '/') {
      const start = i;
      i += 2;
      while (i < content.length && content[i] !== '\n') i++;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < content.length && !(content[i] === '*' && content[i + 1] === '/')) i++;
      if (i < content.length) i += 2;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    out += ch;
    i++;
  }

  // Strip trailing commas before ] or } outside strings
  let result = '';
  inString = false;
  for (let j = 0; j < out.length; j++) {
    const ch = out[j];
    if (inString) {
      result += ch;
      if (ch === '\\' && j + 1 < out.length) {
        result += out[j + 1];
        j++;
        continue;
      }
      if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      result += ch;
      continue;
    }
    if (ch === ',') {
      let k = j + 1;
      while (k < out.length && /\s/.test(out[k])) k++;
      if (k < out.length && (out[k] === '}' || out[k] === ']')) {
        continue;
      }
    }
    result += ch;
  }

  return result;
}

function findJsonKeyLine(content: string, key: string, afterOffset = 0): number {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`"${escaped}"\\s*:`, 'g');
  re.lastIndex = afterOffset;
  const match = re.exec(content);
  return match ? lineNumberAt(content, match.index) : 1;
}

function isNonEmptyBindingValue(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (value && typeof value === 'object') return Object.keys(value as Record<string, unknown>).length > 0;
  return false;
}

function parseJsoncWrangler(content: string): ParsedWranglerConfig {
  const result: ParsedWranglerConfig = {
    topLevelBindings: new Map(),
    envNames: new Map(),
    envBindings: new Map(),
    vars: [],
    migrationsDirs: [],
  };

  let parsed: unknown;
  try {
    const cleaned = stripJsoncCommentsAndTrailingCommas(content);
    parsed = JSON.parse(cleaned);
  } catch (err) {
    result.parseError = {
      line: 1,
      message: `Invalid JSON/JSONC in Wrangler config: ${err instanceof Error ? err.message : String(err)}`,
    };
    return result;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    result.parseError = { line: 1, message: 'Wrangler JSON config root must be an object' };
    return result;
  }

  const record = parsed as Record<string, unknown>;

  if (typeof record.compatibility_date === 'string') {
    result.compatibilityDate = {
      value: record.compatibility_date,
      line: findJsonKeyLine(content, 'compatibility_date'),
    };
  }

  for (const category of BINDING_CATEGORIES) {
    if (isNonEmptyBindingValue(record[category])) {
      result.topLevelBindings.set(category, findJsonKeyLine(content, category));
    }
  }

  const collectMigrations = (dbs: unknown): void => {
    if (!Array.isArray(dbs)) return;
    for (const db of dbs) {
      if (db && typeof db === 'object' && !Array.isArray(db)) {
        const dir = (db as Record<string, unknown>).migrations_dir;
        if (typeof dir === 'string' && dir.trim()) {
          result.migrationsDirs.push(dir.trim());
        }
      }
    }
  };
  collectMigrations(record.d1_databases);

  const collectVars = (varsObj: unknown, envName?: string, searchAfter = 0): void => {
    if (!varsObj || typeof varsObj !== 'object' || Array.isArray(varsObj)) return;
    for (const [k, v] of Object.entries(varsObj as Record<string, unknown>)) {
      if (typeof v === 'string') {
        result.vars.push({
          key: k,
          value: v,
          line: findJsonKeyLine(content, k, searchAfter),
          env: envName,
        });
      }
    }
  };
  collectVars(record.vars);

  if (record.env && typeof record.env === 'object' && !Array.isArray(record.env)) {
    const envBlockIdx = Math.max(0, content.indexOf('"env"'));
    for (const [envName, envVal] of Object.entries(record.env as Record<string, unknown>)) {
      const envLine = findJsonKeyLine(content, envName, envBlockIdx);
      result.envNames.set(envName, envLine);
      const declared = new Set<BindingCategory>();
      if (envVal && typeof envVal === 'object' && !Array.isArray(envVal)) {
        const envObj = envVal as Record<string, unknown>;
        for (const category of BINDING_CATEGORIES) {
          if (isNonEmptyBindingValue(envObj[category])) {
            declared.add(category);
          }
        }
        collectMigrations(envObj.d1_databases);
        const envOffset = Math.max(envBlockIdx, content.indexOf(`"${envName}"`, envBlockIdx));
        collectVars(envObj.vars, envName, envOffset);
      }
      result.envBindings.set(envName, declared);
    }
  }

  return result;
}

function stripTomlInlineComment(line: string): string {
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (quote === '"' && ch === '\\' && i + 1 < line.length) {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#') {
      return line.slice(0, i);
    }
  }
  return line;
}

function parseTomlPath(rawPath: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < rawPath.length; i++) {
    const ch = rawPath[i];
    if (quote) {
      if (quote === '"' && ch === '\\' && i + 1 < rawPath.length) {
        current += rawPath[i + 1];
        i++;
        continue;
      }
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '.') {
      if (current.trim()) parts.push(current.trim());
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function unquoteTomlString(raw: string): string | null {
  const trimmed = raw.trim();
  if (trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"')) {
    return trimmed.slice(1, -1).replace(/\\(["\\])/g, '$1');
  }
  if (trimmed.length >= 2 && trimmed.startsWith("'") && trimmed.endsWith("'")) {
    return trimmed.slice(1, -1);
  }
  return null;
}

function parseTomlInlineTableStrings(raw: string): Array<{ key: string; value: string }> {
  const entries: Array<{ key: string; value: string }> = [];
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return entries;
  const inner = trimmed.slice(1, -1);
  // Split top-level comma-separated pairs outside quotes
  const pairs: string[] = [];
  let cur = '';
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < inner.length; i++) {
    const ch = inner[i];
    if (quote) {
      cur += ch;
      if (quote === '"' && ch === '\\' && i + 1 < inner.length) {
        cur += inner[i + 1];
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
      continue;
    }
    if (ch === ',') {
      if (cur.trim()) pairs.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  if (cur.trim()) pairs.push(cur.trim());

  for (const pair of pairs) {
    const eqIdx = pair.indexOf('=');
    if (eqIdx === -1) continue;
    const rawKey = pair.slice(0, eqIdx).trim();
    const key = unquoteTomlString(rawKey) ?? rawKey;
    const val = unquoteTomlString(pair.slice(eqIdx + 1));
    if (key && val !== null) {
      entries.push({ key, value: val });
    }
  }
  return entries;
}

function toBindingCategory(segment: string): BindingCategory | null {
  return (BINDING_CATEGORIES as readonly string[]).includes(segment)
    ? (segment as BindingCategory)
    : null;
}

function countTomlBracketDelta(text: string): number {
  let delta = 0;
  let quote: '"' | "'" | null = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (quote === '"' && ch === '\\' && i + 1 < text.length) {
        i++;
        continue;
      }
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (ch === '#') break;
    if (ch === '[') delta++;
    else if (ch === ']') delta--;
  }
  return delta;
}

function scanMultilineQuoteState(
  rawLine: string,
  activeQuote: '"""' | "'''" | null,
): '"""' | "'''" | null {
  let state = activeQuote;
  let i = 0;
  while (i < rawLine.length) {
    if (state) {
      if (state === '"""' && rawLine[i] === '\\' && i + 1 < rawLine.length) {
        i += 2;
        continue;
      }
      if (rawLine.startsWith(state, i)) {
        state = null;
        i += 3;
        continue;
      }
      i++;
      continue;
    }
    const ch = rawLine[i];
    if (ch === '#') break;
    if (rawLine.startsWith('"""', i)) {
      state = '"""';
      i += 3;
      continue;
    }
    if (rawLine.startsWith("'''", i)) {
      state = "'''";
      i += 3;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      while (i < rawLine.length) {
        if (q === '"' && rawLine[i] === '\\' && i + 1 < rawLine.length) {
          i += 2;
          continue;
        }
        if (rawLine[i] === q) {
          i++;
          break;
        }
        i++;
      }
      continue;
    }
    i++;
  }
  return state;
}

function parseTomlWrangler(content: string): ParsedWranglerConfig {
  const result: ParsedWranglerConfig = {
    topLevelBindings: new Map(),
    envNames: new Map(),
    envBindings: new Map(),
    vars: [],
    migrationsDirs: [],
  };

  const lines = content.split(/\r?\n/);
  let currentPath: string[] = [];
  let arrayDepth = 0;
  let multilineQuote: '"""' | "'''" | null = null;

  const ensureEnv = (envName: string, lineNum: number): Set<BindingCategory> => {
    if (!result.envNames.has(envName)) {
      result.envNames.set(envName, lineNum);
    }
    let set = result.envBindings.get(envName);
    if (!set) {
      set = new Set<BindingCategory>();
      result.envBindings.set(envName, set);
    }
    return set;
  };

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i];

    if (multilineQuote !== null) {
      multilineQuote = scanMultilineQuoteState(rawLine, multilineQuote);
      continue;
    }

    const cleaned = stripTomlInlineComment(rawLine).trim();
    if (!cleaned) continue;

    if (arrayDepth > 0) {
      multilineQuote = scanMultilineQuoteState(rawLine, null);
      if (multilineQuote === null) {
        arrayDepth = Math.max(0, arrayDepth + countTomlBracketDelta(cleaned));
      }
      continue;
    }

    // Section header: [[...]] or [...]
    if (cleaned.startsWith('[')) {
      const isArrayTable = cleaned.startsWith('[[') && cleaned.endsWith(']]');
      const isTable = !isArrayTable && cleaned.endsWith(']');
      if (!isArrayTable && !isTable) {
        result.parseError = { line: lineNum, message: `Malformed TOML section header: ${cleaned}` };
        return result;
      }
      const headerBody = isArrayTable ? cleaned.slice(2, -2).trim() : cleaned.slice(1, -1).trim();
      currentPath = parseTomlPath(headerBody);

      if (currentPath[0] === 'env' && currentPath.length >= 2) {
        const envName = currentPath[1];
        const envSet = ensureEnv(envName, lineNum);
        const cat = currentPath.length >= 3 ? toBindingCategory(currentPath[2]) : null;
        if (cat) envSet.add(cat);
      } else if (currentPath.length >= 1) {
        const cat = toBindingCategory(currentPath[0]);
        if (cat && !result.topLevelBindings.has(cat)) {
          result.topLevelBindings.set(cat, lineNum);
        }
      }
      continue;
    }

    const eqIdx = cleaned.indexOf('=');
    if (eqIdx === -1) continue;

    const rawKey = cleaned.slice(0, eqIdx).trim();
    const keyParts = parseTomlPath(rawKey);
    const key = keyParts[keyParts.length - 1] ?? rawKey;
    const rawVal = cleaned.slice(eqIdx + 1).trim();
    const fullPath = [...currentPath, ...keyParts];

    const nextMultiline = scanMultilineQuoteState(rawLine.slice(rawLine.indexOf('=') + 1), null);
    if (nextMultiline !== null) {
      multilineQuote = nextMultiline;
    } else {
      const bracketDelta = countTomlBracketDelta(rawVal);
      if (bracketDelta > 0) {
        arrayDepth += bracketDelta;
      }
    }

    // Top-level compatibility_date
    if (fullPath.length === 1 && fullPath[0] === 'compatibility_date') {
      const str = unquoteTomlString(rawVal);
      if (str !== null) {
        result.compatibilityDate = { value: str, line: lineNum };
      }
      continue;
    }

    // Environment-scoped keys: [env.<name>], [env.<name>.vars], [[env.<name>.d1_databases]],
    // or dotted env.<name>.vars.<KEY> = "..."
    if (fullPath[0] === 'env' && fullPath.length >= 2) {
      const envName = fullPath[1];
      const envSet = ensureEnv(envName, lineNum);
      const cat = fullPath.length >= 3 ? toBindingCategory(fullPath[2]) : null;
      if (cat && !(fullPath.length === 3 && (rawVal === '[]' || rawVal === '{}'))) {
        envSet.add(cat);
      }
      if (cat === 'vars') {
        if (fullPath.length >= 4) {
          const varKey = fullPath.slice(3).join('.');
          const str = unquoteTomlString(rawVal);
          if (str !== null) {
            result.vars.push({ key: varKey, value: str, line: lineNum, env: envName });
          }
        } else if (rawVal.startsWith('{')) {
          for (const entry of parseTomlInlineTableStrings(rawVal)) {
            result.vars.push({ key: entry.key, value: entry.value, line: lineNum, env: envName });
          }
        }
      } else if (cat === 'd1_databases' && key === 'migrations_dir') {
        const str = unquoteTomlString(rawVal);
        if (str && str.trim()) {
          result.migrationsDirs.push(str.trim());
        }
      }
      continue;
    }

    // Top-level bindings, [vars], [[d1_databases]], or dotted vars.<KEY> = "..."
    const topCat = fullPath.length >= 1 ? toBindingCategory(fullPath[0]) : null;
    if (topCat) {
      if (!(fullPath.length === 1 && (rawVal === '[]' || rawVal === '{}'))) {
        if (!result.topLevelBindings.has(topCat)) {
          result.topLevelBindings.set(topCat, lineNum);
        }
      }
      if (topCat === 'vars') {
        if (fullPath.length >= 2) {
          const varKey = fullPath.slice(1).join('.');
          const str = unquoteTomlString(rawVal);
          if (str !== null) {
            result.vars.push({ key: varKey, value: str, line: lineNum });
          }
        } else if (rawVal.startsWith('{')) {
          for (const entry of parseTomlInlineTableStrings(rawVal)) {
            result.vars.push({ key: entry.key, value: entry.value, line: lineNum });
          }
        }
      } else if (topCat === 'd1_databases' && key === 'migrations_dir') {
        const str = unquoteTomlString(rawVal);
        if (str && str.trim()) {
          result.migrationsDirs.push(str.trim());
        }
      }
    }
  }

  return result;
}

function isPlaintextSecretVar(key: string, value: string): boolean {
  if (!SECRET_KEY_RE.test(key)) return false;
  if (NON_SECRET_KEY_SUFFIX_RE.test(key)) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (PLACEHOLDER_VALUE_RE.test(trimmed)) return false;
  return true;
}

function matchGitignorePattern(pattern: string, relPath: string): boolean {
  const normalizedRel = relPath.replace(/\\/g, '/').replace(/^\/+/, '');
  const base = basename(normalizedRel);
  const anchored = pattern.startsWith('/');
  const cleanPattern = pattern.replace(/^\/+/, '').replace(/\/+$/, '');
  if (!cleanPattern) return false;

  const globToRegex = (glob: string): RegExp => {
    const escaped = glob
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*\*/g, '__DOUBLE_STAR__')
      .replace(/\*/g, '[^/]*')
      .replace(/\?/g, '[^/]')
      .replace(/__DOUBLE_STAR__/g, '.*');
    return new RegExp(`^${escaped}$`);
  };

  if (anchored || cleanPattern.includes('/')) {
    return globToRegex(cleanPattern).test(normalizedRel);
  }
  return globToRegex(cleanPattern).test(base) || globToRegex(cleanPattern).test(normalizedRel);
}

async function isIgnoredByGitignore(root: string, targetFile: string): Promise<boolean> {
  const relFromRoot = relative(root, targetFile).replace(/\\/g, '/');
  const candidateGitignores: Array<{ file: string; baseDir: string }> = [
    { file: join(root, '.gitignore'), baseDir: root },
  ];

  const parentDir = dirname(targetFile);
  if (parentDir !== root) {
    candidateGitignores.push({ file: join(parentDir, '.gitignore'), baseDir: parentDir });
  }

  let ignored = false;
  for (const { file, baseDir } of candidateGitignores) {
    if (!existsSync(file)) continue;
    let content: string;
    try {
      content = await readFile(file, 'utf8');
    } catch {
      continue;
    }
    const relFromBase = relative(baseDir, targetFile).replace(/\\/g, '/');
    for (const rawLine of content.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const isNegation = trimmed.startsWith('!');
      const pattern = isNegation ? trimmed.slice(1).trim() : trimmed;
      if (!pattern) continue;
      if (matchGitignorePattern(pattern, relFromBase) || matchGitignorePattern(pattern, relFromRoot)) {
        ignored = !isNegation;
      }
    }
  }

  return ignored;
}

function stripSqlCommentsAndStrings(content: string): string {
  let out = '';
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];
    if (ch === '-' && next === '-') {
      const start = i;
      i += 2;
      while (i < content.length && content[i] !== '\n') i++;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < content.length && !(content[i] === '*' && content[i + 1] === '/')) i++;
      if (i < content.length) i += 2;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }
    if (ch === "'" || ch === '"') {
      const q = ch;
      out += q;
      i++;
      const start = i;
      while (i < content.length) {
        if (content[i] === q && content[i + 1] === q) {
          i += 2;
          continue;
        }
        if (content[i] === q) break;
        i++;
      }
      out += maskPreservingNewlines(content.slice(start, i));
      if (i < content.length && content[i] === q) {
        out += q;
        i++;
      }
      continue;
    }
    out += ch;
    i++;
  }
  return out;
}

async function discoverWranglerConfigs(dir: string): Promise<string[]> {
  const configs: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return configs;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        configs.push(...await discoverWranglerConfigs(full));
      }
    } else if (entry.isFile() && WRANGLER_FILENAMES.has(entry.name.toLowerCase())) {
      configs.push(full);
    }
  }

  return configs.sort();
}

async function auditMigrationsDir(
  root: string,
  migrationsDir: string,
  warnings: WranglerIssue[],
): Promise<number> {
  if (!existsSync(migrationsDir)) return 0;
  let entries;
  try {
    entries = await readdir(migrationsDir, { withFileTypes: true });
  } catch {
    return 0;
  }

  const sqlFiles = entries
    .filter(entry => entry.isFile() && !entry.isSymbolicLink() && extname(entry.name).toLowerCase() === '.sql')
    .map(entry => join(migrationsDir, entry.name))
    .sort();

  const seenPrefixes = new Map<number, string>();

  for (const file of sqlFiles) {
    const name = basename(file);
    const rel = toRelPath(root, file);
    const prefixMatch = name.match(/^(\d+)[_-]/);
    if (prefixMatch) {
      const num = Number.parseInt(prefixMatch[1], 10);
      const existing = seenPrefixes.get(num);
      if (existing) {
        warnings.push({
          file: rel,
          line: 1,
          rule: 'd1-duplicate-migration-prefix',
          message: `Duplicate D1 migration numeric prefix "${prefixMatch[1]}" (already used by ${existing})`,
          severity: 'warning',
        });
      } else {
        seenPrefixes.set(num, name);
      }
    }

    let content: string;
    try {
      content = await readFile(file, 'utf8');
    } catch {
      continue;
    }

    const cleaned = stripSqlCommentsAndStrings(content);
    for (const match of cleaned.matchAll(/\bDROP\s+(?:TEMPORARY\s+)?TABLE\b(?!\s+IF\s+EXISTS\b)/gi)) {
      warnings.push({
        file: rel,
        line: lineNumberAt(content, match.index ?? 0),
        rule: 'd1-destructive-drop-table',
        message: 'Destructive D1 migration: DROP TABLE without IF EXISTS guard',
        severity: 'warning',
      });
    }

    for (const match of cleaned.matchAll(/\bDROP\s+COLUMN\b/gi)) {
      warnings.push({
        file: rel,
        line: lineNumberAt(content, match.index ?? 0),
        rule: 'd1-destructive-drop-column',
        message: 'Destructive D1 migration: DROP COLUMN may break running Workers during rollout (use expand-contract)',
        severity: 'warning',
      });
    }
  }

  return sqlFiles.length;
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

async function discoverDevVarsFiles(dirs: Set<string>): Promise<string[]> {
  const found = new Set<string>();
  for (const dir of dirs) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink() || !entry.isFile()) continue;
      const lower = entry.name.toLowerCase();
      if (
        lower === '.dev.vars'
        || (lower.startsWith('.dev.vars.') && !/\.(?:example|sample|template)$/i.test(lower))
      ) {
        found.add(join(dir, entry.name));
      }
    }
  }
  return [...found].sort();
}

export async function auditWrangler(targetDir: string): Promise<WranglerAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const configFiles = await discoverWranglerConfigs(root);

  if (configFiles.length === 0) {
    return {
      status: 'skipped',
      reason: 'not_configured',
      totalFiles: 0,
      errors: [],
      warnings: [],
    };
  }

  const errors: WranglerIssue[] = [];
  const warnings: WranglerIssue[] = [];
  const devVarsDirs = new Set<string>([root]);
  const migrationDirCandidates = new Set<string>([
    join(root, 'migrations'),
    join(root, 'worker', 'migrations'),
  ]);

  let totalFiles = configFiles.length;

  for (const configFile of configFiles) {
    const rel = toRelPath(root, configFile);
    const configDir = dirname(configFile);
    devVarsDirs.add(configDir);
    migrationDirCandidates.add(join(configDir, 'migrations'));

    let content: string;
    try {
      content = await readFile(configFile, 'utf8');
    } catch (readErr) {
      errors.push({
        file: rel,
        line: 1,
        rule: 'wrangler-read-error',
        message: `Failed to read Wrangler config: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
      continue;
    }

    const ext = extname(configFile).toLowerCase();
    const parsed = ext === '.toml' ? parseTomlWrangler(content) : parseJsoncWrangler(content);

    if (parsed.parseError) {
      errors.push({
        file: rel,
        line: parsed.parseError.line,
        rule: 'wrangler-parse-error',
        message: parsed.parseError.message,
        severity: 'error',
      });
      continue;
    }

    for (const migDir of parsed.migrationsDirs) {
      migrationDirCandidates.add(resolve(configDir, migDir));
    }

    // 1. Plaintext secret keys in vars
    for (const v of parsed.vars) {
      if (isPlaintextSecretVar(v.key, v.value)) {
        const scope = v.env ? `env.${v.env}.vars` : 'vars';
        errors.push({
          file: rel,
          line: v.line,
          rule: 'wrangler-plaintext-secret',
          message: `Plaintext secret-looking key "${v.key}" in [${scope}]; provision via "wrangler secret put ${v.key}" instead`,
          severity: 'error',
        });
      }
    }

    // 2. Non-inherited top-level bindings across [env.<name>]
    if (parsed.envNames.size > 0 && parsed.topLevelBindings.size > 0) {
      for (const [envName, envLine] of parsed.envNames.entries()) {
        const declared = parsed.envBindings.get(envName) ?? new Set<BindingCategory>();
        for (const category of parsed.topLevelBindings.keys()) {
          if (!declared.has(category)) {
            warnings.push({
              file: rel,
              line: envLine,
              rule: 'wrangler-env-binding-parity',
              message: `Environment "${envName}" does not re-declare top-level "${category}" (Wrangler environments do not inherit top-level bindings)`,
              severity: 'warning',
            });
          }
        }
      }
    }

    // 3. compatibility_date presence and freshness
    if (!parsed.compatibilityDate) {
      warnings.push({
        file: rel,
        line: 1,
        rule: 'wrangler-missing-compatibility-date',
        message: 'Missing "compatibility_date" in Wrangler config',
        severity: 'warning',
      });
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(parsed.compatibilityDate.value)) {
      warnings.push({
        file: rel,
        line: parsed.compatibilityDate.line,
        rule: 'wrangler-invalid-compatibility-date',
        message: `Invalid compatibility_date "${parsed.compatibilityDate.value}" (expected YYYY-MM-DD)`,
        severity: 'warning',
      });
    } else if (parsed.compatibilityDate.value < MIN_COMPATIBILITY_DATE) {
      warnings.push({
        file: rel,
        line: parsed.compatibilityDate.line,
        rule: 'wrangler-stale-compatibility-date',
        message: `compatibility_date "${parsed.compatibilityDate.value}" is older than ${MIN_COMPATIBILITY_DATE}; review runtime compatibility flags`,
        severity: 'warning',
      });
    }
  }

  // 4. .dev.vars and .dev.vars.* gitignore check
  const devVarsCandidates = await discoverDevVarsFiles(devVarsDirs);
  for (const devVarsPath of devVarsCandidates) {
    totalFiles++;
    const ignored = await isIgnoredByGitignore(root, devVarsPath);
    if (!ignored) {
      const name = basename(devVarsPath);
      errors.push({
        file: toRelPath(root, devVarsPath),
        line: 1,
        rule: 'wrangler-dev-vars-unignored',
        message: `Local secrets file "${name}" exists and is not ignored by .gitignore`,
        severity: 'error',
      });
    }
  }

  // 5. D1 SQL migrations check
  for (const migrationsDir of migrationDirCandidates) {
    totalFiles += await auditMigrationsDir(root, migrationsDir, warnings);
  }

  return {
    status: errors.length > 0 ? 'failed' : 'passed',
    totalFiles,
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

function printWarningsText(warnings: WranglerIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [wrangler] ${warn.file}:${warn.line} ${warn.message}`);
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
      console.error(`Wrangler audit error: ${message}`);
    }
    return 2;
  }

  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await auditWrangler(targetDir);

    if (result.status === 'skipped') {
      const message = 'No wrangler.toml, wrangler.jsonc, or wrangler.json files detected.';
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
          `Wrangler audit failed with ${result.errors.length} error(s) (${result.warnings.length} warning(s)):`
        );
        for (const err of result.errors) {
          console.error(`ERROR [wrangler] ${err.file}:${err.line} ${err.message}`);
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
        `Wrangler audit passed (${result.totalFiles} file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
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
      console.error(`Wrangler audit error: ${message}`);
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
    console.error(`Wrangler audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
