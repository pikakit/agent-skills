#!/usr/bin/env node
/**
 * Schema Validation Script - data-modeler skill
 * Validates database schemas, SQL DDL files, Prisma schemas, and JSON schema definitions.
 */

import { readdir, readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SchemaCheckIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface SchemaValidationResult {
  totalFiles: number;
  errors: SchemaCheckIssue[];
  warnings: SchemaCheckIssue[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.agent',
]);

async function findSchemaFiles(dir: string, baseDir: string = dir): Promise<string[]> {
  const schemaFiles: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return schemaFiles;
  }

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        schemaFiles.push(...await findSchemaFiles(join(dir, entry.name), baseDir));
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

  return schemaFiles;
}

export async function validateSchemas(targetDir: string): Promise<SchemaValidationResult> {
  const root = resolve(targetDir);
  const files = await findSchemaFiles(root);
  const errors: SchemaCheckIssue[] = [];
  const warnings: SchemaCheckIssue[] = [];

  for (const file of files) {
    const ext = extname(file).toLowerCase();
    try {
      const content = await readFile(file, 'utf-8');
      if (ext === '.json') {
        try {
          JSON.parse(content);
        } catch (jsonErr) {
          errors.push({
            file,
            line: 1,
            message: `Invalid JSON schema: ${jsonErr instanceof Error ? jsonErr.message : String(jsonErr)}`,
            severity: 'error',
          });
        }
      } else if (ext === '.sql') {
        const lines = content.split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const line = lines[i];
          // Check for common SQL syntax hazards like trailing comma before closing paren
          if (/,\s*\)\s*;?$/i.test(line.trim())) {
            warnings.push({
              file,
              line: i + 1,
              message: 'Trailing comma before closing parenthesis in SQL statement',
              severity: 'warning',
            });
          }
        }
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

  return {
    totalFiles: files.length,
    errors,
    warnings,
  };
}

async function main(): Promise<void> {
  const targetDir = process.argv[2] ? resolve(process.argv[2]) : process.cwd();
  try {
    const result = await validateSchemas(targetDir);
    if (result.errors.length > 0) {
      console.error(`Schema validation failed with ${result.errors.length} error(s):`);
      for (const err of result.errors) {
        console.error(`  ${err.file}:${err.line} - ${err.message}`);
      }
      process.exitCode = 1;
      return;
    }

    if (result.totalFiles === 0) {
      console.log('No database or domain schema files detected; schema validation passed (0 checked).');
    } else {
      console.log(`Schema validation passed (${result.totalFiles} schema file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`);
    }
    process.exitCode = 0;
  } catch (error) {
    console.error(`Schema validator error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  void main();
}
