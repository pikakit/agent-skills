#!/usr/bin/env node
/**
 * UX & Accessibility Audit Script - design-system skill
 * Inspects CSS, HTML, and component templates for fundamental UX and accessibility issues.
 */

import { realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface UxIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface UxAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  totalFiles: number;
  errors: UxIssue[];
  warnings: UxIssue[];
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

const UI_EXTENSIONS = new Set(['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.css']);
const JSX_EXTENSIONS = new Set(['.jsx', '.tsx']);
const EXPR_EXTENSIONS = new Set(['.jsx', '.tsx', '.svelte']);

interface ParsedAttribute {
  name: string;
  value: string | null;
  isExpression: boolean;
}

interface ParsedOpeningTag {
  tagName: string;
  start: number;
  end: number;
  line: number;
  selfClosing: boolean;
  hasSpread: boolean;
  attributes: Map<string, ParsedAttribute>;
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

function stripMarkupComments(content: string, ext: string): string {
  let masked = content.replace(/<!--[\s\S]*?-->/g, maskPreservingNewlines);

  if (ext === '.html' || ext === '.htm') {
    masked = masked.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, maskPreservingNewlines);
    masked = masked.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, maskPreservingNewlines);
  }

  if (JSX_EXTENSIONS.has(ext)) {
    masked = masked.replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, maskPreservingNewlines);
    masked = masked.replace(/^[ \t]*\/\/[^\n]*/gm, maskPreservingNewlines);
    masked = masked.replace(/(^|[\s;({])(\/\*[\s\S]*?\*\/)/g, (_m, lead: string, comment: string) => (
      lead + maskPreservingNewlines(comment)
    ));
  }

  return masked;
}

function parseTagAttributes(rawAttrs: string, supportsExpressions: boolean): {
  hasSpread: boolean;
  attributes: Map<string, ParsedAttribute>;
} {
  const attributes = new Map<string, ParsedAttribute>();
  let hasSpread = false;
  let i = 0;
  const len = rawAttrs.length;

  const skipWs = (): void => {
    while (i < len && /\s/.test(rawAttrs[i])) i++;
  };

  while (i < len) {
    skipWs();
    if (i >= len) break;

    // JSX / Svelte spread: {...props}
    if (supportsExpressions && rawAttrs[i] === '{') {
      const start = i;
      let depth = 0;
      let quote: '"' | "'" | '`' | null = null;
      while (i < len) {
        const ch = rawAttrs[i];
        if (quote) {
          if (ch === '\\' && i + 1 < len) {
            i += 2;
            continue;
          }
          if (ch === quote) quote = null;
        } else if (ch === '"' || ch === "'" || ch === '`') {
          quote = ch;
        } else if (ch === '{') {
          depth++;
        } else if (ch === '}') {
          depth--;
          if (depth === 0) {
            i++;
            break;
          }
        }
        i++;
      }
      const expr = rawAttrs.slice(start + 1, i - 1).trim();
      if (expr.startsWith('...')) {
        hasSpread = true;
      } else if (/^[A-Za-z_][A-Za-z0-9_-]*$/.test(expr)) {
        // Svelte shorthand attribute: {alt}
        attributes.set(expr.toLowerCase(), { name: expr.toLowerCase(), value: expr, isExpression: true });
      }
      continue;
    }

    // Parse attribute name (supports HTML, Vue :attr / v-bind:attr, aria-*, data-*)
    const nameStart = i;
    while (i < len && !/[\s=/>{]/.test(rawAttrs[i])) i++;
    const rawName = rawAttrs.slice(nameStart, i);
    if (!rawName) {
      i++;
      continue;
    }

    if (rawName === 'v-bind') {
      hasSpread = true;
    }

    const normalizedName = rawName
      .replace(/^v-bind:/i, '')
      .replace(/^:/, '')
      .toLowerCase();

    skipWs();
    let value: string | null = null;
    let isExpression = false;

    if (i < len && rawAttrs[i] === '=') {
      i++;
      skipWs();
      if (i < len && (rawAttrs[i] === '"' || rawAttrs[i] === "'")) {
        const quote = rawAttrs[i];
        i++;
        const valStart = i;
        while (i < len && rawAttrs[i] !== quote) i++;
        value = rawAttrs.slice(valStart, i);
        if (i < len) i++;
      } else if (supportsExpressions && i < len && rawAttrs[i] === '{') {
        const exprStart = i + 1;
        let depth = 0;
        let quote: '"' | "'" | '`' | null = null;
        while (i < len) {
          const ch = rawAttrs[i];
          if (quote) {
            if (ch === '\\' && i + 1 < len) {
              i += 2;
              continue;
            }
            if (ch === quote) quote = null;
          } else if (ch === '"' || ch === "'" || ch === '`') {
            quote = ch;
          } else if (ch === '{') {
            depth++;
          } else if (ch === '}') {
            depth--;
            if (depth === 0) {
              i++;
              break;
            }
          }
          i++;
        }
        value = rawAttrs.slice(exprStart, Math.max(exprStart, i - 1)).trim();
        isExpression = true;
      } else {
        const valStart = i;
        while (i < len && !/[\s/>]/.test(rawAttrs[i])) i++;
        value = rawAttrs.slice(valStart, i);
      }
    }

    if (rawName === 'v-bind' && value !== null) {
      hasSpread = true;
    }

    attributes.set(normalizedName, { name: normalizedName, value, isExpression });
  }

  return { hasSpread, attributes };
}

function findTagClose(content: string, afterNameIdx: number, supportsExpressions: boolean): number {
  let i = afterNameIdx;
  let braceDepth = 0;
  let quote: '"' | "'" | '`' | null = null;

  while (i < content.length) {
    const ch = content[i];
    if (quote) {
      if ((braceDepth > 0 || quote === '`') && ch === '\\' && i + 1 < content.length) {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i++;
      continue;
    }

    if (ch === '"' || ch === "'" || (supportsExpressions && braceDepth > 0 && ch === '`')) {
      quote = ch;
      i++;
      continue;
    }

    if (supportsExpressions && ch === '{') {
      braceDepth++;
      i++;
      continue;
    }

    if (supportsExpressions && ch === '}' && braceDepth > 0) {
      braceDepth--;
      i++;
      continue;
    }

    if (braceDepth === 0 && ch === '>') {
      return i;
    }

    i++;
  }

  return -1;
}

function extractOpeningTags(
  content: string,
  targetNames: Set<string>,
  ext: string
): ParsedOpeningTag[] {
  const isJsx = JSX_EXTENSIONS.has(ext);
  const supportsExpressions = EXPR_EXTENSIONS.has(ext);
  const tags: ParsedOpeningTag[] = [];
  const regex = isJsx ? /<([a-z][a-z0-9]*)(?=[\s/>])/g : /<([a-z][a-z0-9]*)(?=[\s/>])/gi;

  let match: RegExpExecArray | null;
  while ((match = regex.exec(content)) !== null) {
    const tagStart = match.index;
    const rawName = match[1];
    const tagName = rawName.toLowerCase();
    if (!targetNames.has(tagName)) continue;

    // Avoid matching TypeScript generics like Foo<input>
    if (isJsx && tagStart > 0 && /[A-Za-z0-9_$]/.test(content[tagStart - 1])) continue;

    const afterName = tagStart + 1 + rawName.length;
    const tagEnd = findTagClose(content, afterName, supportsExpressions);
    if (tagEnd === -1) continue;

    const rawInside = content.slice(afterName, tagEnd);
    const trimmedInside = rawInside.trimEnd();
    const selfClosing = trimmedInside.endsWith('/');
    const attrSlice = selfClosing ? trimmedInside.slice(0, -1) : rawInside;
    const { hasSpread, attributes } = parseTagAttributes(attrSlice, supportsExpressions);

    tags.push({
      tagName,
      start: tagStart,
      end: tagEnd,
      line: lineNumberAt(content, tagStart),
      selfClosing,
      hasSpread,
      attributes,
    });
  }

  return tags;
}

function hasNonEmptyLabelAttr(tag: ParsedOpeningTag): boolean {
  if (tag.hasSpread) return true;
  for (const attrName of ['aria-label', 'aria-labelledby', 'title', 'dangerouslysetinnerhtml', 'v-text', 'v-html']) {
    const attr = tag.attributes.get(attrName);
    if (!attr) continue;
    if (attr.isExpression) {
      if (attr.value !== null && attr.value !== '""' && attr.value !== "''" && attr.value !== '``') {
        return true;
      }
      continue;
    }
    if (attr.value !== null && attr.value.trim().length > 0) {
      return true;
    }
  }
  return false;
}

function findLabelRanges(content: string, ext: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const labelTags = extractOpeningTags(content, new Set(['label']), ext);
  const closeRegex = /<\/label\s*>/gi;

  for (const open of labelTags) {
    if (open.selfClosing) continue;
    closeRegex.lastIndex = open.end + 1;
    const closeMatch = closeRegex.exec(content);
    if (closeMatch) {
      ranges.push([open.end + 1, closeMatch.index]);
    }
  }

  return ranges;
}

function stripButtonInnerForAccessibleText(inner: string, ext: string): string {
  const isJsx = JSX_EXTENSIONS.has(ext);
  const supportsExpressions = EXPR_EXTENSIONS.has(ext);
  const withoutSvg = inner
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg\s*>/gi, ' ')
    .replace(/<svg\b[^>]*\/\s*>/gi, ' ');

  const imgTags = extractOpeningTags(withoutSvg, new Set(['img']), ext);
  for (const img of imgTags) {
    const alt = img.attributes.get('alt');
    if (
      img.hasSpread
      || (alt && alt.value !== null && alt.value.trim().length > 0 && alt.value !== '""' && alt.value !== "''" && alt.value !== '``')
    ) {
      return 'img-alt';
    }
  }

  if (isJsx && /<[A-Z][A-Za-z0-9_.]*(?=[\s/>])/.test(withoutSvg)) {
    return 'jsx-component';
  }

  let out = '';
  let i = 0;
  while (i < withoutSvg.length) {
    if (withoutSvg[i] === '<') {
      const tagMatch = withoutSvg.slice(i).match(/^<\/?[a-z][a-z0-9-]*(?=[\s/>])/i);
      if (tagMatch) {
        const closeIdx = findTagClose(withoutSvg, i + tagMatch[0].length, supportsExpressions);
        if (closeIdx !== -1) {
          i = closeIdx + 1;
          continue;
        }
      }
    }
    out += withoutSvg[i];
    i++;
  }
  return out.trim();
}

function auditMarkupFile(
  file: string,
  content: string,
  ext: string,
  errors: UxIssue[],
  warnings: UxIssue[]
): void {
  const cleaned = stripMarkupComments(content, ext);
  const tags = extractOpeningTags(cleaned, new Set(['img', 'button', 'input']), ext);
  const labelRanges = findLabelRanges(cleaned, ext);
  const closeButtonRegex = /<\/button\s*>/gi;

  for (const tag of tags) {
    if (tag.tagName === 'img') {
      if (!tag.hasSpread && !tag.attributes.has('alt')) {
        warnings.push({
          file,
          line: tag.line,
          message: 'Image element is missing an alt attribute',
          severity: 'warning',
        });
      }
      continue;
    }

    if (tag.tagName === 'button') {
      const hasAccessibleName = hasNonEmptyLabelAttr(tag);
      if (tag.selfClosing) {
        if (!hasAccessibleName) {
          errors.push({
            file,
            line: tag.line,
            message: 'Button element is empty and missing an aria-label',
            severity: 'error',
          });
        }
        continue;
      }

      closeButtonRegex.lastIndex = tag.end + 1;
      const closeMatch = closeButtonRegex.exec(cleaned);
      if (!closeMatch) continue;

      const inner = cleaned.slice(tag.end + 1, closeMatch.index);
      if (inner.trim().length === 0 && !hasAccessibleName) {
        errors.push({
          file,
          line: tag.line,
          message: 'Button element is empty and missing an aria-label',
          severity: 'error',
        });
      } else if (!hasAccessibleName && stripButtonInnerForAccessibleText(inner, ext).length === 0) {
        errors.push({
          file,
          line: tag.line,
          message: 'Icon-only button element has no visible text and is missing an aria-label, aria-labelledby, or title',
          severity: 'error',
        });
      }
      continue;
    }

    if (tag.tagName === 'input') {
      if (tag.hasSpread) continue;
      const typeAttr = tag.attributes.get('type');
      const inputType = typeAttr && !typeAttr.isExpression && typeAttr.value
        ? typeAttr.value.trim().toLowerCase()
        : '';

      if (inputType === 'hidden' || inputType === 'submit' || inputType === 'button' || inputType === 'reset') {
        continue;
      }

      if (inputType === 'image') {
        if (!tag.attributes.has('alt') && !hasNonEmptyLabelAttr(tag)) {
          warnings.push({
            file,
            line: tag.line,
            message: 'Image input element is missing an alt attribute',
            severity: 'warning',
          });
        }
        continue;
      }

      const insideLabel = labelRanges.some(([start, end]) => tag.start >= start && tag.end <= end);
      const hasId = tag.attributes.has('id');
      if (!insideLabel && !hasId && !hasNonEmptyLabelAttr(tag)) {
        warnings.push({
          file,
          line: tag.line,
          message: 'Input element is missing an accessible label (id, aria-label, aria-labelledby, title, or enclosing <label>)',
          severity: 'warning',
        });
      }
    }
  }
}

function stripCssComments(content: string): string {
  let out = '';
  let i = 0;
  let quote: '"' | "'" | null = null;
  while (i < content.length) {
    const ch = content[i];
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
    if (ch === '"' || ch === "'") {
      quote = ch;
      out += ch;
      i++;
      continue;
    }
    if (ch === '/' && content[i + 1] === '*') {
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

interface CssDeclaration {
  prop: string;
  value: string;
  line: number;
}

interface CssBlock {
  selector: string;
  declarations: CssDeclaration[];
}

function isZeroOrNone(value: string): boolean {
  return /^(?:none|0(?:px|em|rem|%)?)(?:\s*!important)?$/i.test(value.trim());
}

function recordCssDeclaration(block: CssBlock, rawDecl: string, startOffset: number, content: string): void {
  const trimmed = rawDecl.trim();
  if (!trimmed) return;
  const leadingSpaces = rawDecl.length - rawDecl.trimStart().length;
  const line = lineNumberAt(content, startOffset + leadingSpaces);

  if (trimmed.startsWith('@apply')) {
    block.declarations.push({
      prop: '@apply',
      value: trimmed.slice('@apply'.length).trim(),
      line,
    });
    return;
  }

  const colonIdx = trimmed.indexOf(':');
  if (colonIdx === -1) return;
  const prop = trimmed.slice(0, colonIdx).trim().toLowerCase();
  const value = trimmed.slice(colonIdx + 1).trim();
  if (prop) {
    block.declarations.push({ prop, value, line });
  }
}

function isFocusNotFocusVisibleSelector(selector: string): boolean {
  const parts = selector
    .split(',')
    .map(part => part.trim())
    .filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every(part => /:focus\s*:not\(\s*:focus-visible\s*\)/i.test(part));
}

function auditCssFile(file: string, content: string, warnings: UxIssue[]): void {
  const cleaned = stripCssComments(content);
  const stack: CssBlock[] = [];
  let tokenStart = 0;
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (quote) {
      if (ch === '\\' && i + 1 < cleaned.length) {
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

    if (ch === '{') {
      const selector = cleaned.slice(tokenStart, i).trim();
      stack.push({ selector, declarations: [] });
      tokenStart = i + 1;
    } else if (ch === ';') {
      if (stack.length > 0) {
        recordCssDeclaration(stack[stack.length - 1], cleaned.slice(tokenStart, i), tokenStart, content);
      }
      tokenStart = i + 1;
    } else if (ch === '}') {
      if (stack.length > 0) {
        const current = stack[stack.length - 1];
        recordCssDeclaration(current, cleaned.slice(tokenStart, i), tokenStart, content);
        const fullSelector = stack.map(b => b.selector).filter(Boolean).join(' ');
        stack.pop();

        const outlineRemovals = current.declarations.filter(decl =>
          (decl.prop === 'outline' && isZeroOrNone(decl.value))
          || (decl.prop === 'outline-style' && /^none(?:\s*!important)?$/i.test(decl.value))
          || (decl.prop === 'outline-width' && isZeroOrNone(decl.value))
        );

        if (outlineRemovals.length > 0) {
          const isExemptFocusNotFocusVisible = isFocusNotFocusVisibleSelector(fullSelector);
          const hasReplacement = current.declarations.some(decl => {
            if (decl.prop === 'outline') return !isZeroOrNone(decl.value);
            if (decl.prop === 'box-shadow') return !isZeroOrNone(decl.value);
            if (
              decl.prop === 'border'
              || decl.prop === 'border-color'
              || decl.prop === 'border-width'
              || decl.prop === 'border-top'
              || decl.prop === 'border-right'
              || decl.prop === 'border-bottom'
              || decl.prop === 'border-left'
            ) {
              return !isZeroOrNone(decl.value);
            }
            if (decl.prop === '@apply') {
              return /\b(?:ring|outline-(?!none)|border|shadow)/i.test(decl.value);
            }
            return false;
          });

          if (!isExemptFocusNotFocusVisible && !hasReplacement) {
            for (const removal of outlineRemovals) {
              warnings.push({
                file,
                line: removal.line,
                message: 'Removing focus outline without visible replacement affects keyboard accessibility',
                severity: 'warning',
              });
            }
          }
        }
      }
      tokenStart = i + 1;
    }
  }
}

async function findUiFiles(dir: string): Promise<string[]> {
  const uiFiles: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return uiFiles;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        uiFiles.push(...await findUiFiles(join(dir, entry.name)));
      }
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (UI_EXTENSIONS.has(ext)) {
        uiFiles.push(join(dir, entry.name));
      }
    }
  }

  return uiFiles.sort();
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

export async function runUxAudit(targetDir: string): Promise<UxAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const files = await findUiFiles(root);
  const errors: UxIssue[] = [];
  const warnings: UxIssue[] = [];

  for (const file of files) {
    const ext = extname(file).toLowerCase();
    try {
      const content = await readFile(file, 'utf-8');
      if (ext === '.css') {
        auditCssFile(file, content, warnings);
      } else {
        auditMarkupFile(file, content, ext, errors, warnings);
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

function printWarningsText(warnings: UxIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [ux] ${warn.file}:${warn.line} ${warn.message}`);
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
      console.error(`UX audit error: ${message}`);
    }
    return 2;
  }

  const format = parsed.format;
  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await runUxAudit(targetDir);

    if (result.status === 'skipped') {
      const message = 'No UI component or stylesheet files detected.';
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
        console.error(`UX audit failed with ${result.errors.length} error(s):`);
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
        `UX audit passed (${result.totalFiles} file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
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
      console.error(`UX audit error: ${message}`);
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
    console.error(`UX audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
