#!/usr/bin/env node
/**
 * UX & Accessibility Audit Script - design-system skill
 * Inspects CSS, HTML, and component templates for fundamental UX and accessibility issues.
 */

import { readdir, readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface UxIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface UxAuditResult {
  totalFiles: number;
  errors: UxIssue[];
  warnings: UxIssue[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.agent',
]);

const UI_EXTENSIONS = new Set(['.html', '.jsx', '.tsx', '.vue', '.svelte', '.css']);

async function findUiFiles(dir: string): Promise<string[]> {
  const uiFiles: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return uiFiles;
  }

  for (const entry of entries) {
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

  return uiFiles;
}

export async function runUxAudit(targetDir: string): Promise<UxAuditResult> {
  const root = resolve(targetDir);
  const files = await findUiFiles(root);
  const errors: UxIssue[] = [];
  const warnings: UxIssue[] = [];

  for (const file of files) {
    const ext = extname(file).toLowerCase();
    try {
      const content = await readFile(file, 'utf-8');
      const lines = content.split(/\r?\n/);

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];

        if (ext === '.css') {
          // Check for removing outline completely without focus alternative
          if (/outline:\s*(none|0)\s*(!important)?\s*;/i.test(line) && !line.includes('focus-visible')) {
            warnings.push({
              file,
              line: i + 1,
              message: 'Removing focus outline without visible replacement affects keyboard accessibility',
              severity: 'warning',
            });
          }
        } else {
          // Check for <img> tag missing alt attribute
          if (/<img\b(?![^>]*\balt\b)[^>]*>/i.test(line)) {
            warnings.push({
              file,
              line: i + 1,
              message: 'Image element is missing an alt attribute',
              severity: 'warning',
            });
          }

          // Check for empty button
          if (/<button[^>]*>\s*<\/button>/i.test(line) && !/aria-label/i.test(line)) {
            errors.push({
              file,
              line: i + 1,
              message: 'Button element is empty and missing an aria-label',
              severity: 'error',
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
    const result = await runUxAudit(targetDir);
    if (result.errors.length > 0) {
      console.error(`UX audit failed with ${result.errors.length} error(s):`);
      for (const err of result.errors) {
        console.error(`  ${err.file}:${err.line} - ${err.message}`);
      }
      process.exitCode = 1;
      return;
    }

    if (result.totalFiles === 0) {
      console.log('No UI component or stylesheet files detected; UX audit passed (0 checked).');
    } else {
      console.log(`UX audit passed (${result.totalFiles} file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`);
    }
    process.exitCode = 0;
  } catch (error) {
    console.error(`UX audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  void main();
}
