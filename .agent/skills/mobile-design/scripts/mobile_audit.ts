#!/usr/bin/env node
/**
 * Mobile Audit Script - mobile-design skill
 * Verifies mobile responsiveness, viewport settings, and mobile web app manifests.
 */

import { realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface MobileIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface MobileAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  totalFiles: number;
  errors: MobileIssue[];
  warnings: MobileIssue[];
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
  'fixtures',
  '__fixtures__',
  '__tests__',
  'vendor',
]);

const VALID_PWA_DISPLAY_MODES = new Set(['fullscreen', 'standalone', 'minimal-ui', 'browser']);

interface HtmlTagMatch {
  line: number;
  attrs: Map<string, string>;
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

function stripHtmlNonMarkup(content: string): string {
  return content
    .replace(/<!--[\s\S]*?-->/g, maskPreservingNewlines)
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, maskPreservingNewlines)
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, maskPreservingNewlines);
}

function parseHtmlAttributes(rawAttrs: string): Map<string, string> {
  const attrs = new Map<string, string>();
  let i = 0;
  const len = rawAttrs.length;

  while (i < len) {
    while (i < len && /\s/.test(rawAttrs[i])) i++;
    if (i >= len || rawAttrs[i] === '/') break;

    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(rawAttrs[i])) i++;
    const name = rawAttrs.slice(nameStart, i).toLowerCase();
    if (!name) {
      i++;
      continue;
    }

    while (i < len && /\s/.test(rawAttrs[i])) i++;
    let value = '';
    if (i < len && rawAttrs[i] === '=') {
      i++;
      while (i < len && /\s/.test(rawAttrs[i])) i++;
      if (i < len && (rawAttrs[i] === '"' || rawAttrs[i] === "'")) {
        const quote = rawAttrs[i++];
        const valStart = i;
        while (i < len && rawAttrs[i] !== quote) i++;
        value = rawAttrs.slice(valStart, i);
        if (i < len) i++;
      } else {
        const valStart = i;
        while (i < len && !/[\s/>]/.test(rawAttrs[i])) i++;
        value = rawAttrs.slice(valStart, i);
      }
    }

    attrs.set(name, value);
  }

  return attrs;
}

function extractMetaTags(content: string): HtmlTagMatch[] {
  const results: HtmlTagMatch[] = [];
  const regex = /<meta\b/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(content)) !== null) {
    const start = match.index;
    let i = start + match[0].length;
    let quote: '"' | "'" | null = null;
    while (i < content.length) {
      const ch = content[i];
      if (quote) {
        if (ch === quote) quote = null;
      } else if (ch === '"' || ch === "'") {
        quote = ch;
      } else if (ch === '>') {
        break;
      }
      i++;
    }
    if (i >= content.length) break;

    const rawAttrs = content.slice(start + match[0].length, i);
    results.push({
      line: lineNumberAt(content, start),
      attrs: parseHtmlAttributes(rawAttrs),
    });
    regex.lastIndex = i + 1;
  }

  return results;
}

function parseViewportDirectives(contentValue: string): Map<string, string> {
  const directives = new Map<string, string>();
  for (const part of contentValue.split(/[,;]/)) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) {
      directives.set(trimmed.toLowerCase(), '');
    } else {
      const key = trimmed.slice(0, eqIdx).trim().toLowerCase();
      const val = trimmed.slice(eqIdx + 1).trim().toLowerCase();
      if (key) directives.set(key, val);
    }
  }
  return directives;
}

function auditHtmlViewport(
  file: string,
  content: string,
  warnings: MobileIssue[]
): void {
  const cleaned = stripHtmlNonMarkup(content);
  const metaTags = extractMetaTags(cleaned);
  const viewportTag = metaTags.find(tag => tag.attrs.get('name')?.trim().toLowerCase() === 'viewport');

  if (!viewportTag) {
    const headMatch = cleaned.match(/<head\b[^>]*>/i);
    const headLine = headMatch?.index !== undefined ? lineNumberAt(content, headMatch.index) : 1;
    warnings.push({
      file,
      line: headLine,
      message: 'HTML document is missing a viewport meta tag',
      severity: 'warning',
    });
    return;
  }

  const contentVal = viewportTag.attrs.get('content') ?? '';
  const directives = parseViewportDirectives(contentVal);

  if (directives.get('width') !== 'device-width') {
    warnings.push({
      file,
      line: viewportTag.line,
      message: 'Viewport meta tag is missing width=device-width',
      severity: 'warning',
    });
  }

  const userScalable = directives.get('user-scalable');
  if (userScalable === 'no' || userScalable === '0') {
    warnings.push({
      file,
      line: viewportTag.line,
      message: 'Disabling user pinch-to-zoom (user-scalable=no) creates mobile accessibility barriers',
      severity: 'warning',
    });
  }

  const maxScaleRaw = directives.get('maximum-scale');
  if (maxScaleRaw !== undefined && maxScaleRaw !== '') {
    const maxScale = Number(maxScaleRaw);
    if (!Number.isNaN(maxScale) && maxScale <= 1) {
      warnings.push({
        file,
        line: viewportTag.line,
        message: `Restricting maximum-scale=${maxScaleRaw} disables user pinch-to-zoom and creates mobile accessibility barriers`,
        severity: 'warning',
      });
    }
  }
}

function auditMobileConfig(
  file: string,
  content: string,
  errors: MobileIssue[],
  warnings: MobileIssue[]
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (jsonErr) {
    errors.push({
      file,
      line: 1,
      message: `Invalid JSON in mobile config: ${jsonErr instanceof Error ? jsonErr.message : String(jsonErr)}`,
      severity: 'error',
    });
    return;
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    errors.push({
      file,
      line: 1,
      message: 'Mobile config root must be a JSON object',
      severity: 'error',
    });
    return;
  }

  const base = basename(file).toLowerCase();
  const ext = extname(file).toLowerCase();
  const isWebManifest = base === 'manifest.json' || ext === '.webmanifest';
  const record = parsed as Record<string, unknown>;

  // Skip PWA field checks for browser extension manifests (which declare manifest_version)
  if (!isWebManifest || 'manifest_version' in record) {
    return;
  }

  const hasName = typeof record.name === 'string' && record.name.trim().length > 0;
  const hasShortName = typeof record.short_name === 'string' && record.short_name.trim().length > 0;
  if (!hasName && !hasShortName) {
    warnings.push({
      file,
      line: 1,
      message: 'Web app manifest is missing required "name" or "short_name" field',
      severity: 'warning',
    });
  }

  if (!Array.isArray(record.icons) || record.icons.length === 0) {
    warnings.push({
      file,
      line: 1,
      message: 'Web app manifest is missing required non-empty "icons" array',
      severity: 'warning',
    });
  }

  if (typeof record.display !== 'string' || record.display.trim().length === 0) {
    warnings.push({
      file,
      line: 1,
      message: 'Web app manifest is missing required "display" field',
      severity: 'warning',
    });
  } else if (!VALID_PWA_DISPLAY_MODES.has(record.display.trim().toLowerCase())) {
    warnings.push({
      file,
      line: 1,
      message: `Web app manifest has unrecognized "display" value "${record.display}"`,
      severity: 'warning',
    });
  }
}

async function findMobileTargetFiles(dir: string): Promise<string[]> {
  const targetFiles: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return targetFiles;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        targetFiles.push(...await findMobileTargetFiles(join(dir, entry.name)));
      }
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      const lowerName = entry.name.toLowerCase();
      const isHtml = ext === '.html' || ext === '.htm';
      const isMobileConfig = lowerName === 'manifest.json'
        || ext === '.webmanifest'
        || lowerName === 'app.json'
        || lowerName === 'capacitor.config.json';
      if (isHtml || isMobileConfig) {
        targetFiles.push(join(dir, entry.name));
      }
    }
  }

  return targetFiles.sort();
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

export async function runMobileAudit(targetDir: string): Promise<MobileAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const files = await findMobileTargetFiles(root);
  const errors: MobileIssue[] = [];
  const warnings: MobileIssue[] = [];

  for (const file of files) {
    const ext = extname(file).toLowerCase();
    try {
      const content = await readFile(file, 'utf-8');
      if (ext === '.html' || ext === '.htm') {
        auditHtmlViewport(file, content, warnings);
      } else if (ext === '.json' || ext === '.webmanifest') {
        auditMobileConfig(file, content, errors, warnings);
      }
    } catch (readErr) {
      errors.push({
        file,
        line: 1,
        message: `Failed to read file: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
    }
  }

  if (files.length === 0) {
    return {
      status: 'skipped',
      reason: 'not_configured',
      totalFiles: 0,
      errors,
      warnings,
    };
  }

  return {
    status: errors.length > 0 ? 'failed' : 'passed',
    totalFiles: files.length,
    errors,
    warnings,
  };
}

const MAX_TEXT_WARNINGS = 25;

function printWarningsText(warnings: MobileIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [mobile] ${warn.file}:${warn.line} ${warn.message}`);
  }
  if (warnings.length > MAX_TEXT_WARNINGS) {
    log(`... and ${warnings.length - MAX_TEXT_WARNINGS} more warning(s); run with --format json for full report`);
  }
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
      console.error(`Mobile audit error: ${message}`);
    }
    return 2;
  }

  const format = parsed.format;
  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await runMobileAudit(targetDir);

    if (result.status === 'skipped') {
      const message = 'No mobile configuration or HTML templates detected.';
      if (format === 'json') {
        console.log(JSON.stringify({ ...result, message }, null, 2));
      } else {
        console.log(`SKIPPED (not_configured): ${message}`);
      }
      return 0;
    }

    if (result.status === 'failed') {
      if (format === 'json') {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.error(`Mobile audit failed with ${result.errors.length} error(s):`);
        for (const err of result.errors) {
          console.error(`  ${err.file}:${err.line} - ${err.message}`);
        }
        if (result.warnings.length > 0) {
          printWarningsText(result.warnings, line => console.error(line));
        }
      }
      return 1;
    }

    if (format === 'json') {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(
        `Mobile audit passed (${result.totalFiles} target file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
      );
      if (result.warnings.length > 0) {
        printWarningsText(result.warnings, line => console.log(line));
      }
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (format === 'json') {
      console.log(JSON.stringify({ status: 'error', reason: 'runtime_error', message }, null, 2));
    } else {
      console.error(`Mobile audit error: ${message}`);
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
    console.error(`Mobile audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
