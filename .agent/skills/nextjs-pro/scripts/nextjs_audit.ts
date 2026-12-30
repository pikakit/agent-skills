#!/usr/bin/env node
/**
 * Next.js App Router & RSC Hygiene Audit Script - nextjs-pro skill
 * Zero-dependency, offline-safe verifier for root layout boundaries, Server Action auth guards,
 * Next.js 15+ async request APIs, heavy barrel imports, image optimization, and legacy caching.
 */

import { existsSync, realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface NextjsIssue {
  file: string;
  line: number;
  rule: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface NextjsAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  message?: string;
  nextMajor?: number | null;
  totalFiles: number;
  errors: NextjsIssue[];
  warnings: NextjsIssue[];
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
]);

const NEXT_CONFIG_FILES = [
  'next.config.ts',
  'next.config.mjs',
  'next.config.js',
  'next.config.cjs',
];

const SCAN_ROOTS = ['app', 'src/app', 'pages', 'src/pages', 'src', 'components'];
const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx']);
const JSX_EXTENSIONS = new Set(['.tsx', '.jsx']);
const TEST_FILE_RE = /\.(?:test|spec|stories|d)\.[^.]+$/i;
const MAX_TEXT_WARNINGS = 25;

const ROOT_LAYOUT_RE = /^(?:src\/)?app\/layout\.(?:tsx|jsx|ts|js)$/;
const APP_ROUTER_FILE_RE = /^(?:src\/)?app\/(?:.*\/)?(?:page|layout|route)\.(?:tsx|jsx|ts|js)$/;
const APP_DIR_RE = /^(?:src\/)?app\//;
const OG_IMAGE_FILE_RE = /(?:^|\/)(?:opengraph-image|twitter-image)\.[^/]+$/i;
const URL_SEARCH_PARAMS_MEMBERS = new Set([
  'append', 'delete', 'entries', 'forEach', 'get', 'getAll', 'has', 'keys', 'set', 'size', 'sort', 'toString', 'values',
]);

const AUTH_GUARD_RE =
  /\b(?:auth|getSession|getServerSession|currentUser|requireAuth|requireUser|verifySession|verifyAuth|assertAuth|checkAuth|cookies|getAuth)\b/;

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

function stripJsComments(content: string): string {
  let out = '';
  let i = 0;
  const len = content.length;

  while (i < len) {
    const ch = content[i];
    const next = content[i + 1];

    if (ch === '/' && next === '/') {
      const start = i;
      i += 2;
      while (i < len && content[i] !== '\n') i++;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < len && !(content[i] === '*' && content[i + 1] === '/')) i++;
      if (i < len) i += 2;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    if (ch === '"' || ch === "'" || ch === '`') {
      const quote = ch;
      const start = i;
      i++;
      while (i < len) {
        if (content[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (content[i] === quote) {
          i++;
          break;
        }
        i++;
      }
      out += content.slice(start, i);
      continue;
    }

    out += ch;
    i++;
  }

  return out;
}

function parseNextMajor(versionRange: string): number | null {
  const match = versionRange.match(/(\d+)\./);
  if (match) return Number.parseInt(match[1], 10);
  const solo = versionRange.match(/^[^\d]*(\d+)$/);
  return solo ? Number.parseInt(solo[1], 10) : null;
}

async function detectNextProject(root: string): Promise<{ isNext: boolean; nextMajor: number | null }> {
  let nextMajor: number | null = null;
  let hasNextDep = false;

  const pkgPath = join(root, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(await readFile(pkgPath, 'utf8')) as Record<string, unknown>;
      for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
        const deps = pkg[field];
        if (deps && typeof deps === 'object' && !Array.isArray(deps)) {
          const nextVer = (deps as Record<string, unknown>).next;
          if (typeof nextVer === 'string') {
            hasNextDep = true;
            nextMajor = parseNextMajor(nextVer);
            break;
          }
        }
      }
    } catch {
      // Ignore malformed package.json here; fallback to next.config detection
    }
  }

  const hasNextConfig = NEXT_CONFIG_FILES.some(name => existsSync(join(root, name)));
  return { isNext: hasNextDep || hasNextConfig, nextMajor };
}

async function collectSourceFiles(dir: string, seen: Set<string>): Promise<void> {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        await collectSourceFiles(full, seen);
      }
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (SOURCE_EXTENSIONS.has(ext) && !TEST_FILE_RE.test(entry.name)) {
        seen.add(full);
      }
    }
  }
}

function getLeadingDirective(noComments: string): { directive: 'use client' | 'use server'; offset: number } | null {
  const match = noComments.match(/^\s*(['"])(use client|use server)\1\s*;?/);
  if (!match) return null;
  const offset = noComments.indexOf(match[1]);
  return { directive: match[2] as 'use client' | 'use server', offset };
}

function findTagClose(content: string, afterNameIdx: number): number {
  let i = afterNameIdx;
  let braceDepth = 0;
  let quote: '"' | "'" | '`' | null = null;

  while (i < content.length) {
    const ch = content[i];
    if (quote) {
      if (ch === '\\' && i + 1 < content.length) {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || (braceDepth > 0 && ch === '`')) {
      quote = ch;
      i++;
      continue;
    }
    if (ch === '{') braceDepth++;
    else if (ch === '}' && braceDepth > 0) braceDepth--;
    else if (braceDepth === 0 && ch === '>') return i;
    i++;
  }
  return -1;
}

function stripImportStatements(noComments: string): string {
  return noComments.replace(/^[ \t]*import\b[\s\S]*?(?:from\s+['"][^'"]+['"]|['"][^'"]+['"])\s*;?/gm, maskPreservingNewlines);
}

function auditNextFile(
  rel: string,
  content: string,
  ext: string,
  nextMajor: number | null,
  errors: NextjsIssue[],
  warnings: NextjsIssue[],
): void {
  const noComments = stripJsComments(content);
  const leading = getLeadingDirective(noComments);

  // 1. Error: Root app/layout.* or src/app/layout.* starts with 'use client'
  if (ROOT_LAYOUT_RE.test(rel) && leading?.directive === 'use client') {
    errors.push({
      file: rel,
      line: lineNumberAt(content, leading.offset),
      rule: 'nextjs-root-layout-use-client',
      message: "Root layout starts with 'use client'; keep root layout as a Server Component and move client providers to a child island",
      severity: 'error',
    });
  }

  // 2. Warning: 'use server' file exports async function without visible auth/session guard
  if (leading?.directive === 'use server') {
    const bodyWithoutImports = stripImportStatements(noComments);
    const hasFileAuthGuard = AUTH_GUARD_RE.test(bodyWithoutImports);

    if (!hasFileAuthGuard) {
      for (const match of noComments.matchAll(/\bexport\s+(?:default\s+)?async\s+function\s+([A-Za-z0-9_$]*)/g)) {
        const fnName = match[1] || 'default';
        warnings.push({
          file: rel,
          line: lineNumberAt(content, match.index ?? 0),
          rule: 'nextjs-server-action-auth',
          message: `Server Action "${fnName}" in 'use server' module has no visible auth/session guard (e.g. auth, getSession, currentUser, requireAuth, verifySession, cookies)`,
          severity: 'warning',
        });
      }
      for (const match of noComments.matchAll(/\bexport\s+const\s+([A-Za-z0-9_$]+)\s*=\s*async\s*(?:\(|[A-Za-z0-9_$]+\s*=>)/g)) {
        warnings.push({
          file: rel,
          line: lineNumberAt(content, match.index ?? 0),
          rule: 'nextjs-server-action-auth',
          message: `Server Action "${match[1]}" in 'use server' module has no visible auth/session guard`,
          severity: 'warning',
        });
      }
    }
  } else if (/['"]use server['"]/.test(noComments)) {
    // Inline 'use server' inside an exported async function
    const bodyWithoutImports = stripImportStatements(noComments);
    if (!AUTH_GUARD_RE.test(bodyWithoutImports)) {
      for (const match of noComments.matchAll(/\bexport\s+(?:default\s+)?async\s+function\s+([A-Za-z0-9_$]*)/g)) {
        const start = match.index ?? 0;
        const snippet = noComments.slice(start, Math.min(noComments.length, start + 600));
        if (/['"]use server['"]/.test(snippet) && !AUTH_GUARD_RE.test(snippet)) {
          warnings.push({
            file: rel,
            line: lineNumberAt(content, start),
            rule: 'nextjs-server-action-auth',
            message: `Inline Server Action "${match[1] || 'default'}" has no visible auth/session guard`,
            severity: 'warning',
          });
        }
      }
    }
  }

  // 3. Warning: Next 15+ synchronous cookies()/headers() and un-awaited params/searchParams
  if (nextMajor !== null && nextMajor >= 15) {
    for (const match of noComments.matchAll(/\b(cookies|headers)\(\)\s*\.\s*(?:get|getAll|has|set|delete|entries|keys|values|forEach)\b/g)) {
      const idx = match.index ?? 0;
      const before = noComments.slice(Math.max(0, idx - 24), idx);
      if (/\bawait\s+\(?\s*$/.test(before)) continue;
      warnings.push({
        file: rel,
        line: lineNumberAt(content, idx),
        rule: 'nextjs-async-request-apis',
        message: `Synchronous ${match[1]}() access is invalid in Next.js ${nextMajor}; await ${match[1]}() before reading values`,
        severity: 'warning',
      });
    }

    if (APP_ROUTER_FILE_RE.test(rel) && leading?.directive !== 'use client') {
      const hasAwaitedParams =
        /\bawait\s+(?:props\.)?params\b/.test(noComments)
        || /\buse\s*\(\s*(?:props\.)?params\s*\)/.test(noComments);

      if (!hasAwaitedParams) {
        const declaresUrlSearchParams = /\b(?:const|let|var)\s+params\s*(?::[^=;\n]+)?=\s*new\s+URLSearchParams\b/.test(noComments);
        const hasRouteParamsDestructuring = /\{\s*(?:[^}]*,\s*)?params(?:\s*[,}=])/.test(noComments);
        const hasParamsArg = /\bparams\b/.test(noComments.slice(0, Math.min(noComments.length, 1200)));
        if (hasParamsArg && (!declaresUrlSearchParams || hasRouteParamsDestructuring)) {
          for (const match of noComments.matchAll(/(?<![.\w$])params\.([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
            const prop = match[1];
            if (prop === 'then' || prop === 'catch' || prop === 'finally') continue;
            if (declaresUrlSearchParams && URL_SEARCH_PARAMS_MEMBERS.has(prop)) continue;
            warnings.push({
              file: rel,
              line: lineNumberAt(content, match.index ?? 0),
              rule: 'nextjs-async-params',
              message: `Direct synchronous access to "params.${prop}" in Next.js ${nextMajor} App Router; await params first`,
              severity: 'warning',
            });
            break;
          }
        }
      }

      const hasAwaitedSearchParams =
        /\bawait\s+(?:props\.)?searchParams\b/.test(noComments)
        || /\buse\s*\(\s*(?:props\.)?searchParams\s*\)/.test(noComments);

      if (!hasAwaitedSearchParams) {
        const declaresUrlSearchParamsVar = /\b(?:const|let|var)\s+searchParams\s*(?::[^=;\n]+)?=\s*new\s+URLSearchParams\b/.test(noComments);
        const hasSearchParamsDestructuring = /\{\s*(?:[^}]*,\s*)?searchParams(?:\s*[,}=])/.test(noComments);
        if (!declaresUrlSearchParamsVar || hasSearchParamsDestructuring) {
          for (const match of noComments.matchAll(/(?<![.\w$])searchParams\.([A-Za-z_$][A-Za-z0-9_$]*)/g)) {
            const prop = match[1];
            if (prop === 'then' || prop === 'catch' || prop === 'finally') continue;
            if (declaresUrlSearchParamsVar && URL_SEARCH_PARAMS_MEMBERS.has(prop)) continue;
            warnings.push({
              file: rel,
              line: lineNumberAt(content, match.index ?? 0),
              rule: 'nextjs-async-search-params',
              message: `Direct synchronous access to "searchParams.${prop}" in Next.js ${nextMajor} App Router; await searchParams first`,
              severity: 'warning',
            });
            break;
          }
        }
      }
    }
  }

  // 4. Warning: Heavy barrel imports ('lodash' or '@mui/icons-material')
  for (const match of noComments.matchAll(/\bimport\s*\{[^}]+\}\s*from\s*['"](lodash|@mui\/icons-material)['"]/g)) {
    warnings.push({
      file: rel,
      line: lineNumberAt(content, match.index ?? 0),
      rule: 'nextjs-heavy-barrel-import',
      message: `Heavy barrel import from "${match[1]}"; import specific subpaths directly or configure optimizePackageImports`,
      severity: 'warning',
    });
  }

  // 5. Warning: Legacy unstable_cache usage
  for (const match of noComments.matchAll(/\bunstable_cache\b/g)) {
    const idx = match.index ?? 0;
    warnings.push({
      file: rel,
      line: lineNumberAt(content, idx),
      rule: 'nextjs-legacy-unstable-cache',
      message: "Legacy unstable_cache detected; prefer 'use cache' with cacheLife()/cacheTag() on modern Next.js",
      severity: 'warning',
    });
    break;
  }

  // 6. Warning: Raw <img> in App Router TSX/JSX and <Image fill> without sizes
  if (JSX_EXTENSIONS.has(ext)) {
    // Strip JSX block comments {/* ... */} before tag scan
    const jsxCleaned = noComments.replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, maskPreservingNewlines);

    if (APP_DIR_RE.test(rel) && !OG_IMAGE_FILE_RE.test(rel)) {
      for (const match of jsxCleaned.matchAll(/<img(?=[\s/>])/g)) {
        const idx = match.index ?? 0;
        if (idx > 0 && /[A-Za-z0-9_$]/.test(jsxCleaned[idx - 1])) continue;
        warnings.push({
          file: rel,
          line: lineNumberAt(content, idx),
          rule: 'nextjs-raw-img',
          message: 'Raw <img> element in App Router; prefer next/image (<Image>) for optimization and CLS prevention',
          severity: 'warning',
        });
      }
    }

    for (const match of jsxCleaned.matchAll(/<Image(?=[\s/>])/g)) {
      const idx = match.index ?? 0;
      const closeIdx = findTagClose(jsxCleaned, idx + '<Image'.length);
      if (closeIdx === -1) continue;
      const tagBody = jsxCleaned.slice(idx + '<Image'.length, closeIdx);
      const hasFill = /(?:^|[\s])fill(?:\s*=\s*\{\s*true\s*\}|(?=[\s/>]))/.test(tagBody);
      const hasSizes = /\bsizes\s*=/.test(tagBody);
      const hasSpread = /\{\s*\.\.\./.test(tagBody);
      if (hasFill && !hasSizes && !hasSpread) {
        warnings.push({
          file: rel,
          line: lineNumberAt(content, idx),
          rule: 'nextjs-image-fill-missing-sizes',
          message: '<Image fill> is missing a "sizes" prop, causing browsers to download oversized images',
          severity: 'warning',
        });
      }
    }
  }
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

export async function auditNextjs(targetDir: string): Promise<NextjsAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const { isNext, nextMajor } = await detectNextProject(root);

  if (!isNext) {
    return {
      status: 'skipped',
      reason: 'not_configured',
      message: 'Not a Next.js project.',
      nextMajor: null,
      totalFiles: 0,
      errors: [],
      warnings: [],
    };
  }

  const seenFiles = new Set<string>();
  for (const dirRel of SCAN_ROOTS) {
    const absDir = join(root, dirRel);
    if (existsSync(absDir)) {
      await collectSourceFiles(absDir, seenFiles);
    }
  }

  const files = [...seenFiles].sort();
  if (files.length === 0) {
    return {
      status: 'skipped',
      reason: 'not_configured',
      message: 'No Next.js application source files detected.',
      nextMajor,
      totalFiles: 0,
      errors: [],
      warnings: [],
    };
  }

  const errors: NextjsIssue[] = [];
  const warnings: NextjsIssue[] = [];

  for (const file of files) {
    const rel = toRelPath(root, file);
    let content: string;
    try {
      content = await readFile(file, 'utf8');
    } catch (readErr) {
      errors.push({
        file: rel,
        line: 1,
        rule: 'nextjs-read-error',
        message: `Failed to read file: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
      continue;
    }

    auditNextFile(rel, content, extname(file).toLowerCase(), nextMajor, errors, warnings);
  }

  return {
    status: errors.length > 0 ? 'failed' : 'passed',
    nextMajor,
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

function printWarningsText(warnings: NextjsIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [nextjs] ${warn.file}:${warn.line} ${warn.message}`);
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
      console.error(`Next.js audit error: ${message}`);
    }
    return 2;
  }

  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await auditNextjs(targetDir);

    if (result.status === 'skipped') {
      const message = result.message ?? 'Not a Next.js project.';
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
          `Next.js audit failed with ${result.errors.length} error(s) (${result.warnings.length} warning(s)):`
        );
        for (const err of result.errors) {
          console.error(`ERROR [nextjs] ${err.file}:${err.line} ${err.message}`);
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
        `Next.js audit passed (${result.totalFiles} file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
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
      console.error(`Next.js audit error: ${message}`);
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
    console.error(`Next.js audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
