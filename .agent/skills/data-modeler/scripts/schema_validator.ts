#!/usr/bin/env node
/**
 * Schema Validation Script - data-modeler skill
 * Validates database schemas, SQL DDL files, Prisma schemas, and JSON schema definitions.
 */

import { realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SchemaCheckIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface SchemaValidationResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  totalFiles: number;
  errors: SchemaCheckIssue[];
  warnings: SchemaCheckIssue[];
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

const JSON_SCHEMA_DEFINITION_KEYS = [
  'type',
  'properties',
  '$defs',
  'definitions',
  'oneOf',
  'anyOf',
  'allOf',
] as const;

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

function stripPrismaCommentsAndStrings(content: string): string {
  let out = '';
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];

    // Single-line comment (// or ///)
    if (ch === '/' && next === '/') {
      const start = i;
      i += 2;
      while (i < content.length && content[i] !== '\n') i++;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    // Block comment (/* ... */)
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < content.length && !(content[i] === '*' && content[i + 1] === '/')) i++;
      if (i < content.length) i += 2;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    // Double-quoted string literal
    if (ch === '"') {
      out += '"';
      i++;
      const innerStart = i;
      while (i < content.length) {
        if (content[i] === '\\' && i + 1 < content.length) {
          i += 2;
          continue;
        }
        if (content[i] === '"') break;
        i++;
      }
      out += maskPreservingNewlines(content.slice(innerStart, i));
      if (i < content.length && content[i] === '"') {
        out += '"';
        i++;
      }
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

function stripSqlCommentsAndStrings(content: string): string {
  let out = '';
  let i = 0;
  while (i < content.length) {
    const ch = content[i];
    const next = content[i + 1];

    // Single-line comment (-- ...)
    if (ch === '-' && next === '-') {
      const start = i;
      i += 2;
      while (i < content.length && content[i] !== '\n') i++;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    // Block comment (/* ... */)
    if (ch === '/' && next === '*') {
      const start = i;
      i += 2;
      while (i < content.length && !(content[i] === '*' && content[i + 1] === '/')) i++;
      if (i < content.length) i += 2;
      out += maskPreservingNewlines(content.slice(start, i));
      continue;
    }

    // PostgreSQL dollar-quoted string literal ($$...$$ or $tag$...$tag$)
    if (ch === '$') {
      const tagMatch = content.slice(i).match(/^\$(?:[A-Za-z_][A-Za-z0-9_]*)?\$/);
      if (tagMatch) {
        const tag = tagMatch[0];
        out += tag;
        i += tag.length;
        const innerStart = i;
        const closeIdx = content.indexOf(tag, i);
        if (closeIdx === -1) {
          out += maskPreservingNewlines(content.slice(innerStart));
          i = content.length;
        } else {
          out += maskPreservingNewlines(content.slice(innerStart, closeIdx));
          out += tag;
          i = closeIdx + tag.length;
        }
        continue;
      }
    }

    // Single-quoted SQL string literal (handles '' escape)
    if (ch === "'") {
      out += "'";
      i++;
      const innerStart = i;
      while (i < content.length) {
        if (content[i] === "'" && content[i + 1] === "'") {
          i += 2;
          continue;
        }
        if (content[i] === "'") break;
        i++;
      }
      out += maskPreservingNewlines(content.slice(innerStart, i));
      if (i < content.length && content[i] === "'") {
        out += "'";
        i++;
      }
      continue;
    }

    // Double-quoted SQL identifier (handles "" escape)
    if (ch === '"') {
      out += '"';
      i++;
      const innerStart = i;
      while (i < content.length) {
        if (content[i] === '"' && content[i + 1] === '"') {
          i += 2;
          continue;
        }
        if (content[i] === '"') break;
        i++;
      }
      out += maskPreservingNewlines(content.slice(innerStart, i));
      if (i < content.length && content[i] === '"') {
        out += '"';
        i++;
      }
      continue;
    }

    out += ch;
    i++;
  }
  return out;
}

function validateJsonSchemaFile(
  file: string,
  content: string,
  errors: SchemaCheckIssue[],
  warnings: SchemaCheckIssue[]
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (jsonErr) {
    errors.push({
      file,
      line: 1,
      message: `Invalid JSON schema: ${jsonErr instanceof Error ? jsonErr.message : String(jsonErr)}`,
      severity: 'error',
    });
    return;
  }

  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    errors.push({
      file,
      line: 1,
      message: 'JSON schema root must be a JSON object',
      severity: 'error',
    });
    return;
  }

  const record = parsed as Record<string, unknown>;
  if (typeof record.$schema !== 'string' || record.$schema.trim().length === 0) {
    warnings.push({
      file,
      line: 1,
      message: 'JSON schema is missing a "$schema" declaration',
      severity: 'warning',
    });
  }

  const hasDefinitionKeyword = JSON_SCHEMA_DEFINITION_KEYS.some(key => key in record);
  if (!hasDefinitionKeyword) {
    warnings.push({
      file,
      line: 1,
      message: 'JSON schema is missing definition keywords (type, properties, $defs, definitions, oneOf, anyOf, or allOf)',
      severity: 'warning',
    });
  }
}

interface TopLevelPrismaBlock {
  kind: string;
  name: string;
  line: number;
  body: string;
}

function validatePrismaFile(
  file: string,
  content: string,
  errors: SchemaCheckIssue[],
  warnings: SchemaCheckIssue[]
): void {
  const cleaned = stripPrismaCommentsAndStrings(content);
  const braceStack: number[] = [];
  const topLevelBlocks: TopLevelPrismaBlock[] = [];

  let activeBlock: { kind: string; name: string; line: number; bodyStart: number } | null = null;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '{') {
      if (braceStack.length === 0) {
        const prefix = cleaned.slice(0, i);
        const headerMatch = prefix.match(/(?:^|\n)[ \t]*(datasource|generator|model|enum|view|type)[ \t]+([A-Za-z_][A-Za-z0-9_]*)[ \t]*$/);
        if (headerMatch) {
          const headerOffset = prefix.length - headerMatch[0].length + (headerMatch[0].startsWith('\n') ? 1 : 0);
          activeBlock = {
            kind: headerMatch[1],
            name: headerMatch[2],
            line: lineNumberAt(content, headerOffset),
            bodyStart: i + 1,
          };
        }
      }
      braceStack.push(i);
    } else if (ch === '}') {
      if (braceStack.length === 0) {
        errors.push({
          file,
          line: lineNumberAt(content, i),
          message: 'Unexpected closing brace "}" in Prisma schema',
          severity: 'error',
        });
      } else {
        braceStack.pop();
        if (braceStack.length === 0 && activeBlock) {
          topLevelBlocks.push({
            kind: activeBlock.kind,
            name: activeBlock.name,
            line: activeBlock.line,
            body: cleaned.slice(activeBlock.bodyStart, i),
          });
          activeBlock = null;
        }
      }
    }
  }

  for (const openOffset of braceStack) {
    errors.push({
      file,
      line: lineNumberAt(content, openOffset),
      message: 'Unclosed opening brace "{" in Prisma schema',
      severity: 'error',
    });
  }

  const declaredTypes = new Map<string, { kind: string; line: number }>();
  let hasDatasource = false;

  for (const block of topLevelBlocks) {
    if (block.kind === 'datasource') {
      hasDatasource = true;
      continue;
    }

    if (block.kind === 'model' || block.kind === 'enum') {
      const existing = declaredTypes.get(block.name);
      if (existing) {
        errors.push({
          file,
          line: block.line,
          message: `Duplicate ${block.kind} declaration "${block.name}" (first declared as ${existing.kind} on line ${existing.line})`,
          severity: 'error',
        });
      } else {
        declaredTypes.set(block.name, { kind: block.kind, line: block.line });
      }
    }

    if (block.kind === 'model' && !/@{1,2}id\b/.test(block.body)) {
      warnings.push({
        file,
        line: block.line,
        message: `Prisma model "${block.name}" is missing an @id or @@id primary key directive`,
        severity: 'warning',
      });
    }
  }

  if (basename(file).toLowerCase() === 'schema.prisma' && !hasDatasource) {
    errors.push({
      file,
      line: 1,
      message: 'Prisma schema.prisma is missing a datasource block',
      severity: 'error',
    });
  }
}

function validateSqlFile(
  file: string,
  content: string,
  errors: SchemaCheckIssue[],
  warnings: SchemaCheckIssue[]
): void {
  const cleaned = stripSqlCommentsAndStrings(content);

  // 1. Check unbalanced parentheses
  const parenStack: number[] = [];
  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (ch === '(') {
      parenStack.push(i);
    } else if (ch === ')') {
      if (parenStack.length === 0) {
        errors.push({
          file,
          line: lineNumberAt(content, i),
          message: 'Unbalanced closing parenthesis ")" in SQL statement',
          severity: 'error',
        });
      } else {
        parenStack.pop();
      }
    }
  }
  for (const openOffset of parenStack) {
    errors.push({
      file,
      line: lineNumberAt(content, openOffset),
      message: 'Unclosed opening parenthesis "(" in SQL statement',
      severity: 'error',
    });
  }

  // 2. Check trailing comma before closing parenthesis (single-line and multi-line)
  for (const match of cleaned.matchAll(/,\s*\)/g)) {
    const offset = match.index ?? 0;
    errors.push({
      file,
      line: lineNumberAt(content, offset),
      message: 'Trailing comma before closing parenthesis in SQL statement',
      severity: 'error',
    });
  }

  // 3. Statement-level destructive DDL/DML safety checks
  let stmtStart = 0;
  while (stmtStart < cleaned.length) {
    const semiIdx = cleaned.indexOf(';', stmtStart);
    const stmtEnd = semiIdx === -1 ? cleaned.length : semiIdx;
    const stmt = cleaned.slice(stmtStart, stmtEnd);

    if (stmt.trim().length > 0) {
      for (const dropMatch of stmt.matchAll(/\bDROP\s+(?:TEMPORARY\s+)?TABLE\b(?!\s+IF\s+EXISTS\b)/gi)) {
        const offset = stmtStart + (dropMatch.index ?? 0);
        warnings.push({
          file,
          line: lineNumberAt(content, offset),
          message: 'DROP TABLE statement without IF EXISTS guard',
          severity: 'warning',
        });
      }

      const deleteMatch = stmt.match(/\bDELETE\s+FROM\b/i);
      if (deleteMatch && deleteMatch.index !== undefined) {
        const remainder = stmt.slice(deleteMatch.index + deleteMatch[0].length);
        if (!/\bWHERE\b/i.test(remainder)) {
          warnings.push({
            file,
            line: lineNumberAt(content, stmtStart + deleteMatch.index),
            message: 'DELETE FROM statement without WHERE clause',
            severity: 'warning',
          });
        }
      }

      for (const updateMatch of stmt.matchAll(/\bUPDATE\s+(?:OR\s+\w+\s+)?(?:ONLY\s+)?[\w"`.\[\]]+(?:\s+(?:AS\s+)?[\w"`.\[\]]+)?\s+SET\b/gi)) {
        const idx = updateMatch.index ?? 0;
        const preceding = stmt.slice(0, idx);
        if (/\b(?:ON|DO|FOR|BEFORE|AFTER|OF)\s*$/i.test(preceding)) continue;
        const remainder = stmt.slice(idx + updateMatch[0].length);
        if (!/\bWHERE\b/i.test(remainder)) {
          warnings.push({
            file,
            line: lineNumberAt(content, stmtStart + idx),
            message: 'UPDATE statement without WHERE clause',
            severity: 'warning',
          });
        }
      }
    }

    if (semiIdx === -1) break;
    stmtStart = semiIdx + 1;
  }
}

async function findSchemaFiles(dir: string): Promise<string[]> {
  const schemaFiles: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return schemaFiles;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        schemaFiles.push(...await findSchemaFiles(join(dir, entry.name)));
      }
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      const isSql = ext === '.sql';
      const isPrisma = entry.name === 'schema.prisma' || ext === '.prisma';
      const isJsonSchema = entry.name.endsWith('.schema.json') || entry.name === 'schema.json';

      if (isSql || isPrisma || isJsonSchema) {
        schemaFiles.push(join(dir, entry.name));
      }
    }
  }

  return schemaFiles.sort();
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

export async function validateSchemas(targetDir: string): Promise<SchemaValidationResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const files = await findSchemaFiles(root);
  const errors: SchemaCheckIssue[] = [];
  const warnings: SchemaCheckIssue[] = [];

  for (const file of files) {
    const ext = extname(file).toLowerCase();
    try {
      const content = await readFile(file, 'utf-8');
      if (ext === '.json') {
        validateJsonSchemaFile(file, content, errors, warnings);
      } else if (ext === '.prisma') {
        validatePrismaFile(file, content, errors, warnings);
      } else if (ext === '.sql') {
        validateSqlFile(file, content, errors, warnings);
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

function printWarningsText(warnings: SchemaCheckIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [schema] ${warn.file}:${warn.line} ${warn.message}`);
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
      console.error(`Schema validator error: ${message}`);
    }
    return 2;
  }

  const format = parsed.format;
  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await validateSchemas(targetDir);

    if (result.status === 'skipped') {
      const message = 'No database or domain schema files detected.';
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
        console.error(`Schema validation failed with ${result.errors.length} error(s):`);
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
        `Schema validation passed (${result.totalFiles} schema file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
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
      console.error(`Schema validator error: ${message}`);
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
    console.error(`Schema validator error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
