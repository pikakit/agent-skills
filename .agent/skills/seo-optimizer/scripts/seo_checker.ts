#!/usr/bin/env node
/**
 * SEO Checker Script - seo-optimizer skill
 * Audits HTML pages and Next.js App Router SEO entrypoints for essential SEO elements and structured meta.
 */

import { realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SeoIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface SeoAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  totalFiles: number;
  errors: SeoIssue[];
  warnings: SeoIssue[];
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

function extractHtmlTags(content: string, tagName: string): HtmlTagMatch[] {
  const results: HtmlTagMatch[] = [];
  const regex = new RegExp(`<${tagName}\\b`, 'gi');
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

function auditHtmlFile(
  file: string,
  content: string,
  errors: SeoIssue[],
  warnings: SeoIssue[]
): void {
  const cleaned = stripHtmlNonMarkup(content);
  const headMatch = cleaned.match(/<head\b[^>]*>/i);
  const headLine = headMatch?.index !== undefined ? lineNumberAt(content, headMatch.index) : 1;

  // 1. Multi-line <title> check (strip inline <svg>...</svg> so SVG <title> does not spoof page <title>)
  const cleanedWithoutSvg = cleaned.replace(/<svg\b[^>]*>[\s\S]*?<\/svg\s*>/gi, maskPreservingNewlines);
  const titleMatch = cleanedWithoutSvg.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!titleMatch) {
    errors.push({
      file,
      line: headLine,
      message: 'Document is missing a <title> tag',
      severity: 'error',
    });
  } else if (titleMatch[1].trim().length === 0) {
    errors.push({
      file,
      line: lineNumberAt(content, titleMatch.index ?? 0),
      message: 'Document has an empty <title> tag',
      severity: 'error',
    });
  }

  // 2. Multi-line <meta> tags (any attribute order)
  const metaTags = extractHtmlTags(cleaned, 'meta');
  const descriptionTag = metaTags.find(tag => tag.attrs.get('name')?.trim().toLowerCase() === 'description');
  if (!descriptionTag) {
    warnings.push({
      file,
      line: headLine,
      message: 'Document is missing a meta description tag',
      severity: 'warning',
    });
  } else if ((descriptionTag.attrs.get('content') ?? '').trim().length === 0) {
    warnings.push({
      file,
      line: descriptionTag.line,
      message: 'Meta description tag has empty content',
      severity: 'warning',
    });
  }

  const viewportTag = metaTags.find(tag => tag.attrs.get('name')?.trim().toLowerCase() === 'viewport');
  if (!viewportTag) {
    warnings.push({
      file,
      line: headLine,
      message: 'Document is missing a viewport meta tag for mobile search ranking',
      severity: 'warning',
    });
  }

  const ogTitleTag = metaTags.find(tag => {
    const prop = tag.attrs.get('property')?.trim().toLowerCase();
    const name = tag.attrs.get('name')?.trim().toLowerCase();
    return prop === 'og:title' || name === 'og:title';
  });
  if (!ogTitleTag || (ogTitleTag.attrs.get('content') ?? '').trim().length === 0) {
    warnings.push({
      file,
      line: ogTitleTag ? ogTitleTag.line : headLine,
      message: 'Document is missing an OpenGraph og:title meta tag',
      severity: 'warning',
    });
  }

  // 3. Multi-line <link rel="canonical"> check
  const linkTags = extractHtmlTags(cleaned, 'link');
  const canonicalTag = linkTags.find(tag => {
    const rel = tag.attrs.get('rel') ?? '';
    return rel.toLowerCase().split(/\s+/).includes('canonical');
  });
  if (!canonicalTag || (canonicalTag.attrs.get('href') ?? '').trim().length === 0) {
    warnings.push({
      file,
      line: canonicalTag ? canonicalTag.line : headLine,
      message: 'Document is missing a <link rel="canonical"> tag',
      severity: 'warning',
    });
  }

  // 4. Multiple <h1> check with exact line numbers
  const h1Tags = extractHtmlTags(cleaned, 'h1');
  if (h1Tags.length > 1) {
    const lines = h1Tags.map(tag => tag.line);
    warnings.push({
      file,
      line: h1Tags[1].line,
      message: `Document has ${h1Tags.length} <h1> tags (lines ${lines.join(', ')}; recommended: at most 1 per page)`,
      severity: 'warning',
    });
  }
}

function stripJsComments(content: string): string {
  let out = '';
  let i = 0;
  let quote: '"' | "'" | '`' | null = null;
  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];
    if (quote) {
      out += ch;
      if (ch === '\\' && i + 1 < content.length) {
        out += content[i + 1];
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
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
  return out;
}

function extractBalancedObjectBody(content: string, openBraceIdx: number): string | null {
  if (content[openBraceIdx] !== '{') return null;
  let depth = 0;
  let quote: '"' | "'" | '`' | null = null;
  for (let i = openBraceIdx; i < content.length; i++) {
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
    if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return content.slice(openBraceIdx + 1, i);
      }
    }
  }
  return null;
}

function auditNextAppEntry(
  file: string,
  relPosixPath: string,
  content: string,
  warnings: SeoIssue[]
): void {
  const cleaned = stripJsComments(content);

  // Client components cannot export Next.js metadata / generateMetadata
  if (/^\s*['"]use client['"]\s*;?/.test(cleaned)) {
    return;
  }

  const isRootLayout = /^(?:src\/)?app\/layout\.(?:tsx|ts|jsx|js)$/i.test(relPosixPath);
  const metadataObjMatch = cleaned.match(/\bexport\s+(?:const|let|var)\s+metadata(?:\s*:\s*[^=]+)?\s*=\s*\{/);
  const hasMetadataExport = Boolean(metadataObjMatch)
    || /\bexport\s*\{[^}]*\bmetadata\b[^}]*\}/.test(cleaned);
  const hasGenerateMetadata = /\bexport\s+(?:async\s+)?function\s+generateMetadata\b/.test(cleaned)
    || /\bexport\s+(?:const|let|var)\s+generateMetadata\b/.test(cleaned)
    || /\bexport\s*\{[^}]*\bgenerateMetadata\b[^}]*\}/.test(cleaned);

  if (isRootLayout && !hasMetadataExport && !hasGenerateMetadata) {
    warnings.push({
      file,
      line: 1,
      message: 'Next.js root layout does not export metadata or generateMetadata',
      severity: 'warning',
    });
    return;
  }

  if (metadataObjMatch && metadataObjMatch.index !== undefined) {
    const declLine = lineNumberAt(content, metadataObjMatch.index);
    const openBraceIdx = metadataObjMatch.index + metadataObjMatch[0].length - 1;
    const body = extractBalancedObjectBody(cleaned, openBraceIdx);
    if (body !== null) {
      if (isRootLayout && !/(?:^|[,{\s])title\s*:/.test(body)) {
        warnings.push({
          file,
          line: declLine,
          message: 'Next.js metadata export is missing a title property',
          severity: 'warning',
        });
      }
      if (!/(?:^|[,{\s])description\s*:/.test(body)) {
        warnings.push({
          file,
          line: declLine,
          message: 'Next.js metadata export is missing a description property',
          severity: 'warning',
        });
      }
    }
  }
}

interface SeoTargetFiles {
  htmlFiles: string[];
  nextAppFiles: Array<{ file: string; relPosixPath: string }>;
}

const NEXT_APP_ENTRY_RE = /^(?:src\/)?app\/(?:.+\/)?(?:layout|page)\.(?:tsx|ts|jsx|js)$/i;

async function findSeoFiles(dir: string, root: string): Promise<SeoTargetFiles> {
  const htmlFiles: string[] = [];
  const nextAppFiles: Array<{ file: string; relPosixPath: string }> = [];

  const walk = async (currentDir: string): Promise<void> => {
    let entries;
    try {
      entries = await readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = join(currentDir, entry.name);
      if (entry.isDirectory()) {
        if (!IGNORED_DIRS.has(entry.name)) {
          await walk(fullPath);
        }
      } else if (entry.isFile()) {
        const ext = extname(entry.name).toLowerCase();
        if (ext === '.html' || ext === '.htm') {
          htmlFiles.push(fullPath);
        } else {
          const relPosixPath = relative(root, fullPath).replace(/\\/g, '/');
          if (NEXT_APP_ENTRY_RE.test(relPosixPath)) {
            nextAppFiles.push({ file: fullPath, relPosixPath });
          }
        }
      }
    }
  };

  await walk(dir);
  htmlFiles.sort();
  nextAppFiles.sort((a, b) => a.file.localeCompare(b.file));
  return { htmlFiles, nextAppFiles };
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

export async function checkSeo(targetDir: string): Promise<SeoAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const { htmlFiles, nextAppFiles } = await findSeoFiles(root, root);
  const totalFiles = htmlFiles.length + nextAppFiles.length;
  const errors: SeoIssue[] = [];
  const warnings: SeoIssue[] = [];

  for (const file of htmlFiles) {
    try {
      const content = await readFile(file, 'utf-8');
      auditHtmlFile(file, content, errors, warnings);
    } catch (readErr) {
      errors.push({
        file,
        line: 1,
        message: `Failed to read file: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
    }
  }

  for (const { file, relPosixPath } of nextAppFiles) {
    try {
      const content = await readFile(file, 'utf-8');
      auditNextAppEntry(file, relPosixPath, content, warnings);
    } catch (readErr) {
      errors.push({
        file,
        line: 1,
        message: `Failed to read file: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
    }
  }

  if (totalFiles === 0) {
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
    totalFiles,
    errors,
    warnings,
  };
}

const MAX_TEXT_WARNINGS = 25;

function printWarningsText(warnings: SeoIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [seo] ${warn.file}:${warn.line} ${warn.message}`);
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
      console.error(`SEO checker error: ${message}`);
    }
    return 2;
  }

  const format = parsed.format;
  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await checkSeo(targetDir);

    if (result.status === 'skipped') {
      const message = 'No HTML or Next.js App Router SEO entry files detected.';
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
        console.error(`SEO check failed with ${result.errors.length} error(s):`);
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
        `SEO check passed (${result.totalFiles} SEO target file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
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
      console.error(`SEO checker error: ${message}`);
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
    console.error(`SEO checker error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
