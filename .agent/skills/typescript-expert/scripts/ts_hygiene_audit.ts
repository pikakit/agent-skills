#!/usr/bin/env node
/**
 * TypeScript Hygiene Audit Script - typescript-expert skill
 * Zero-dependency, offline-safe verifier for tsconfig*.json strictness / TS 6.0 readiness
 * and TypeScript source escape hatches (@ts-nocheck, @ts-ignore, unexplained @ts-expect-error,
 * as any, as unknown as).
 */

import { existsSync, realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface TsHygieneIssue {
  file: string;
  line: number;
  rule: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface TsHygieneAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  totalFiles: number;
  tsconfigFiles: number;
  sourceFiles: number;
  errors: TsHygieneIssue[];
  warnings: TsHygieneIssue[];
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
  'e2e',
  'cypress',
]);

const TSCONFIG_RE = /^tsconfig(?:\.[^.]+)?\.json$/i;
const TS_SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts']);
const TEST_OR_DECL_RE = /(?:\.d\.[cm]?ts$|\.(?:test|spec|stories)\.(?:[cm]?ts|tsx)$)/i;
const MAX_TEXT_WARNINGS = 25;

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

function findJsonKeyLine(content: string, key: string): number {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`"${escaped}"\\s*:`).exec(content);
  return match ? lineNumberAt(content, match.index) : 1;
}

interface ParsedTsConfig {
  raw: Record<string, unknown>;
  compilerOptions: Record<string, unknown>;
}

async function readParsedTsConfig(filePath: string): Promise<ParsedTsConfig | null> {
  try {
    const rawText = await readFile(filePath, 'utf8');
    const parsed = JSON.parse(stripJsoncCommentsAndTrailingCommas(rawText)) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const raw = parsed as Record<string, unknown>;
    const compilerOptions =
      raw.compilerOptions && typeof raw.compilerOptions === 'object' && !Array.isArray(raw.compilerOptions)
        ? (raw.compilerOptions as Record<string, unknown>)
        : {};
    return { raw, compilerOptions };
  } catch {
    return null;
  }
}

interface ResolvedCompilerOptions {
  options: Record<string, unknown>;
  hasExternalExtends: boolean;
}

async function resolveEffectiveCompilerOptions(
  filePath: string,
  parsed: ParsedTsConfig,
  visited = new Set<string>(),
): Promise<ResolvedCompilerOptions> {
  const abs = resolve(filePath);
  if (visited.has(abs)) return { options: { ...parsed.compilerOptions }, hasExternalExtends: false };
  visited.add(abs);

  const extVal = parsed.raw.extends;
  const extendsList = typeof extVal === 'string'
    ? [extVal]
    : Array.isArray(extVal)
      ? extVal.filter((item): item is string => typeof item === 'string')
      : [];

  let merged: Record<string, unknown> = {};
  let hasExternalExtends = false;
  for (const relExt of extendsList) {
    if (!relExt.startsWith('.')) {
      hasExternalExtends = true;
      continue;
    }
    const baseDir = dirname(abs);
    const candidates = [
      resolve(baseDir, relExt),
      resolve(baseDir, `${relExt}.json`),
    ];
    const target = candidates.find(candidate => existsSync(candidate));
    if (!target) continue;
    const parentParsed = await readParsedTsConfig(target);
    if (!parentParsed) continue;
    const parentResolved = await resolveEffectiveCompilerOptions(target, parentParsed, visited);
    merged = { ...merged, ...parentResolved.options };
    if (parentResolved.hasExternalExtends) hasExternalExtends = true;
  }

  return {
    options: { ...merged, ...parsed.compilerOptions },
    hasExternalExtends,
  };
}

async function auditTsConfigFile(
  root: string,
  filePath: string,
  errors: TsHygieneIssue[],
  warnings: TsHygieneIssue[],
): Promise<void> {
  const rel = toRelPath(root, filePath);
  let content: string;
  try {
    content = await readFile(filePath, 'utf8');
  } catch (readErr) {
    errors.push({
      file: rel,
      line: 1,
      rule: 'tsconfig-read-error',
      message: `Failed to read tsconfig: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
      severity: 'error',
    });
    return;
  }

  let parsedRaw: unknown;
  try {
    parsedRaw = JSON.parse(stripJsoncCommentsAndTrailingCommas(content));
  } catch (parseErr) {
    errors.push({
      file: rel,
      line: 1,
      rule: 'tsconfig-parse-error',
      message: `Invalid JSON/JSONC in tsconfig: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
      severity: 'error',
    });
    return;
  }

  if (!parsedRaw || typeof parsedRaw !== 'object' || Array.isArray(parsedRaw)) {
    errors.push({
      file: rel,
      line: 1,
      rule: 'tsconfig-parse-error',
      message: 'tsconfig root must be a JSON object',
      severity: 'error',
    });
    return;
  }

  const raw = parsedRaw as Record<string, unknown>;
  const localOptions =
    raw.compilerOptions && typeof raw.compilerOptions === 'object' && !Array.isArray(raw.compilerOptions)
      ? (raw.compilerOptions as Record<string, unknown>)
      : {};

  // 1. Deprecated "baseUrl" option (TS 6.0 TS5107)
  if (typeof localOptions.baseUrl === 'string' && localOptions.baseUrl.length > 0) {
    warnings.push({
      file: rel,
      line: findJsonKeyLine(content, 'baseUrl'),
      rule: 'tsconfig-deprecated-base-url',
      message: 'Deprecated "baseUrl" option in tsconfig (TypeScript 6.0 TS5107); prefer explicit relative paths or subpath imports',
      severity: 'warning',
    });
  }

  // 2. Conflicting noEmit + emitDeclarationOnly / composite
  const { options: effectiveOptions, hasExternalExtends } = await resolveEffectiveCompilerOptions(filePath, {
    raw,
    compilerOptions: localOptions,
  });

  if (
    effectiveOptions.noEmit === true
    && (effectiveOptions.emitDeclarationOnly === true || effectiveOptions.composite === true)
  ) {
    const conflictingFlag = effectiveOptions.emitDeclarationOnly === true ? 'emitDeclarationOnly' : 'composite';
    warnings.push({
      file: rel,
      line: findJsonKeyLine(content, localOptions.noEmit === true ? 'noEmit' : conflictingFlag),
      rule: 'tsconfig-noemit-declaration-conflict',
      message: `"noEmit": true combined with "${conflictingFlag}": true conflicts under TypeScript`,
      severity: 'warning',
    });
  }

  // 3. Non-solution tsconfig strictness & modern safety flags
  const isSolutionConfig = Array.isArray(raw.files) && raw.files.length === 0;
  if (!isSolutionConfig) {
    const missingStrict = effectiveOptions.strict === false
      || (effectiveOptions.strict !== true && !hasExternalExtends);
    if (missingStrict) {
      warnings.push({
        file: rel,
        line: localOptions.strict === false ? findJsonKeyLine(content, 'strict') : findJsonKeyLine(content, 'compilerOptions'),
        rule: 'tsconfig-missing-strict',
        message: 'Non-solution tsconfig is missing "strict": true',
        severity: 'warning',
      });
    }

    const missingModernFlags: string[] = [];
    if (effectiveOptions.noUncheckedIndexedAccess !== true) {
      missingModernFlags.push('noUncheckedIndexedAccess');
    }
    if (effectiveOptions.verbatimModuleSyntax !== true) {
      missingModernFlags.push('verbatimModuleSyntax');
    }
    if (missingModernFlags.length > 0) {
      warnings.push({
        file: rel,
        line: findJsonKeyLine(content, 'compilerOptions'),
        rule: 'tsconfig-modern-strict-flags',
        message: `Consider enabling modern TypeScript safety option(s): ${missingModernFlags.join(', ')}`,
        severity: 'warning',
      });
    }
  }
}

interface ScannedComment {
  text: string;
  startOffset: number;
}

function scanTsCommentsAndCode(content: string): {
  comments: ScannedComment[];
  codeOnly: string;
} {
  const comments: ScannedComment[] = [];
  let codeOnly = '';
  let i = 0;
  const len = content.length;

  while (i < len) {
    const ch = content[i];
    const next = content[i + 1];

    // Single-line comment
    if (ch === '/' && next === '/') {
      const start = i;
      i += 2;
      while (i < len && content[i] !== '\n') i++;
      const text = content.slice(start, i);
      comments.push({ text, startOffset: start });
      codeOnly += maskPreservingNewlines(text);
      continue;
    }

    // Block comment
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < len && !(content[i] === '*' && content[i + 1] === '/')) i++;
      if (i < len) i += 2;
      const text = content.slice(start, i);
      comments.push({ text, startOffset: start });
      codeOnly += maskPreservingNewlines(text);
      continue;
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
      codeOnly += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    // Template literal: mask static text, keep ${...} expressions as code
    if (ch === '`') {
      codeOnly += ' ';
      i++;
      while (i < len) {
        if (content[i] === '\\' && i + 1 < len) {
          codeOnly += content[i + 1] === '\n' ? ' \n' : '  ';
          i += 2;
          continue;
        }
        if (content[i] === '`') {
          codeOnly += ' ';
          i++;
          break;
        }
        if (content[i] === '$' && content[i + 1] === '{') {
          codeOnly += '  ';
          i += 2;
          let depth = 1;
          let innerQuote: '"' | "'" | null = null;
          while (i < len && depth > 0) {
            const c = content[i];
            if (innerQuote) {
              if (c === '\\' && i + 1 < len) {
                codeOnly += content[i + 1] === '\n' ? ' \n' : '  ';
                i += 2;
                continue;
              }
              if (c === innerQuote) innerQuote = null;
              codeOnly += c === '\n' ? '\n' : ' ';
              i++;
              continue;
            }
            if (c === '"' || c === "'") {
              innerQuote = c;
              codeOnly += ' ';
              i++;
              continue;
            }
            if (c === '{') depth++;
            else if (c === '}') {
              depth--;
              if (depth === 0) {
                codeOnly += ' ';
                i++;
                break;
              }
            }
            codeOnly += c;
            i++;
          }
          continue;
        }
        codeOnly += content[i] === '\n' ? '\n' : ' ';
        i++;
      }
      continue;
    }

    codeOnly += ch;
    i++;
  }

  return { comments, codeOnly };
}

function auditTsSourceFile(
  rel: string,
  content: string,
  errors: TsHygieneIssue[],
  warnings: TsHygieneIssue[],
): void {
  const { comments, codeOnly } = scanTsCommentsAndCode(content);

  // 1. Directive checks inside comments only
  for (const comment of comments) {
    const lines = comment.text.split('\n');
    let lineOffset = comment.startOffset;

    for (const rawLine of lines) {
      const stripped = rawLine
        .replace(/^\s*(?:\/\*+|\/\/+|\*+)\s*/, '')
        .replace(/\*\/\s*$/, '')
        .trim();

      if (/^@ts-nocheck\b/.test(stripped)) {
        errors.push({
          file: rel,
          line: lineNumberAt(content, lineOffset),
          rule: 'ts-no-nocheck',
          message: 'Forbidden @ts-nocheck directive disables TypeScript checking for the entire file',
          severity: 'error',
        });
      } else if (/^@ts-ignore\b/.test(stripped)) {
        errors.push({
          file: rel,
          line: lineNumberAt(content, lineOffset),
          rule: 'ts-no-ignore',
          message: 'Forbidden @ts-ignore directive; fix the type or use @ts-expect-error with an explanation',
          severity: 'error',
        });
      } else if (/^@ts-expect-error\b/.test(stripped)) {
        const rest = stripped
          .replace(/^@ts-expect-error\b/, '')
          .replace(/^[\s:–—-]+/, '')
          .trim();
        const wordChars = rest.replace(/[^A-Za-z0-9]/g, '');
        if (wordChars.length < 3) {
          warnings.push({
            file: rel,
            line: lineNumberAt(content, lineOffset),
            rule: 'ts-expect-error-description',
            message: '@ts-expect-error is missing a clear explanatory description on the same line',
            severity: 'warning',
          });
        }
      }

      lineOffset += rawLine.length + 1;
    }
  }

  // 2. Escape hatches in code only (outside strings and comments)
  for (const match of codeOnly.matchAll(/\bas\s+any\b/g)) {
    warnings.push({
      file: rel,
      line: lineNumberAt(content, match.index ?? 0),
      rule: 'ts-no-as-any',
      message: 'Unsafe "as any" type assertion bypasses TypeScript safety',
      severity: 'warning',
    });
  }

  for (const match of codeOnly.matchAll(/\bas\s+unknown\s+as\b/g)) {
    warnings.push({
      file: rel,
      line: lineNumberAt(content, match.index ?? 0),
      rule: 'ts-no-double-cast',
      message: 'Double cast "as unknown as" bypasses structural type checking; narrow with a type guard or schema',
      severity: 'warning',
    });
  }
}

async function discoverTsFiles(dir: string): Promise<{ tsconfigs: string[]; sources: string[] }> {
  const tsconfigs: string[] = [];
  const sources: string[] = [];

  async function walk(current: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(current, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = join(current, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          await walk(full);
        }
      } else if (entry.isFile()) {
        if (TSCONFIG_RE.test(entry.name)) {
          tsconfigs.push(full);
          continue;
        }
        const ext = extname(entry.name).toLowerCase();
        if (TS_SOURCE_EXTENSIONS.has(ext) && !TEST_OR_DECL_RE.test(entry.name)) {
          sources.push(full);
        }
      }
    }
  }

  await walk(dir);
  return { tsconfigs: tsconfigs.sort(), sources: sources.sort() };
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

export async function auditTsHygiene(targetDir: string): Promise<TsHygieneAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const { tsconfigs, sources } = await discoverTsFiles(root);

  if (tsconfigs.length === 0) {
    return {
      status: 'skipped',
      reason: 'not_configured',
      totalFiles: 0,
      tsconfigFiles: 0,
      sourceFiles: 0,
      errors: [],
      warnings: [],
    };
  }

  const errors: TsHygieneIssue[] = [];
  const warnings: TsHygieneIssue[] = [];

  for (const cfg of tsconfigs) {
    await auditTsConfigFile(root, cfg, errors, warnings);
  }

  for (const src of sources) {
    const rel = toRelPath(root, src);
    try {
      const content = await readFile(src, 'utf8');
      auditTsSourceFile(rel, content, errors, warnings);
    } catch (readErr) {
      errors.push({
        file: rel,
        line: 1,
        rule: 'ts-read-error',
        message: `Failed to read file: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
    }
  }

  return {
    status: errors.length > 0 ? 'failed' : 'passed',
    totalFiles: tsconfigs.length + sources.length,
    tsconfigFiles: tsconfigs.length,
    sourceFiles: sources.length,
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

function printWarningsText(warnings: TsHygieneIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [ts-hygiene] ${warn.file}:${warn.line} ${warn.message}`);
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
      console.error(`TypeScript hygiene audit error: ${message}`);
    }
    return 2;
  }

  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await auditTsHygiene(targetDir);

    if (result.status === 'skipped') {
      const message = 'No tsconfig*.json files detected.';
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
          `TypeScript hygiene audit failed with ${result.errors.length} error(s) (${result.warnings.length} warning(s)):`
        );
        for (const err of result.errors) {
          console.error(`ERROR [ts-hygiene] ${err.file}:${err.line} ${err.message}`);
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
        `TypeScript hygiene audit passed (${result.totalFiles} file(s) checked: ${result.tsconfigFiles} tsconfig, ${result.sourceFiles} source, 0 errors, ${result.warnings.length} warning(s)).`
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
      console.error(`TypeScript hygiene audit error: ${message}`);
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
    console.error(`TypeScript hygiene audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
