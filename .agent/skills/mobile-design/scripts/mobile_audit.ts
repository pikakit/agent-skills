#!/usr/bin/env node
/**
 * Mobile Audit Script - mobile-design skill
 * Verifies mobile responsiveness, viewport settings, and mobile web app manifests.
 */

import { readdir, readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface MobileIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface MobileAuditResult {
  totalFiles: number;
  errors: MobileIssue[];
  warnings: MobileIssue[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.agent',
]);

async function findMobileTargetFiles(dir: string): Promise<string[]> {
  const targetFiles: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return targetFiles;
  }

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        targetFiles.push(...await findMobileTargetFiles(join(dir, entry.name)));
      }
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      const isHtml = ext === '.html' || ext === '.htm';
      const isMobileConfig = entry.name === 'manifest.json' || entry.name === 'app.json' || entry.name === 'capacitor.config.json';
      if (isHtml || isMobileConfig) {
        targetFiles.push(join(dir, entry.name));
      }
    }
  }

  return targetFiles;
}

export async function runMobileAudit(targetDir: string): Promise<MobileAuditResult> {
  const root = resolve(targetDir);
  const files = await findMobileTargetFiles(root);
  const errors: MobileIssue[] = [];
  const warnings: MobileIssue[] = [];

  for (const file of files) {
    const ext = extname(file).toLowerCase();
    try {
      const content = await readFile(file, 'utf-8');

      if (ext === '.html' || ext === '.htm') {
        // Verify viewport tag
        const viewportMatch = content.match(/<meta\b[^>]*name=["']viewport["'][^>]*content=["']([^"']+)["'][^>]*>/i);
        if (viewportMatch) {
          const contentVal = viewportMatch[1];
          if (!contentVal.includes('width=device-width')) {
            warnings.push({
              file,
              line: 1,
              message: 'Viewport meta tag is missing width=device-width',
              severity: 'warning',
            });
          }
          if (contentVal.includes('user-scalable=no') || contentVal.includes('maximum-scale=1.0')) {
            warnings.push({
              file,
              line: 1,
              message: 'Disabling user pinch-to-zoom (user-scalable=no) creates mobile accessibility barriers',
              severity: 'warning',
            });
          }
        }
      } else if (ext === '.json') {
        try {
          JSON.parse(content);
        } catch (jsonErr) {
          errors.push({
            file,
            line: 1,
            message: `Invalid JSON in mobile config: ${jsonErr instanceof Error ? jsonErr.message : String(jsonErr)}`,
            severity: 'error',
          });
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
    const result = await runMobileAudit(targetDir);
    if (result.errors.length > 0) {
      console.error(`Mobile audit failed with ${result.errors.length} error(s):`);
      for (const err of result.errors) {
        console.error(`  ${err.file}:${err.line} - ${err.message}`);
      }
      process.exitCode = 1;
      return;
    }

    if (result.totalFiles === 0) {
      console.log('No mobile configuration or HTML templates detected; mobile audit passed (0 checked).');
    } else {
      console.log(`Mobile audit passed (${result.totalFiles} target file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`);
    }
    process.exitCode = 0;
  } catch (error) {
    console.error(`Mobile audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  void main();
}
