#!/usr/bin/env node
/**
 * SEO Checker Script - seo-optimizer skill
 * Audits HTML pages and public templates for essential SEO elements and structured meta.
 */

import { readdir, readFile } from 'node:fs/promises';
import { join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface SeoIssue {
  file: string;
  line: number;
  message: string;
  severity: 'error' | 'warning';
}

export interface SeoAuditResult {
  totalFiles: number;
  errors: SeoIssue[];
  warnings: SeoIssue[];
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  '.agent',
]);

async function findHtmlFiles(dir: string): Promise<string[]> {
  const htmlFiles: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return htmlFiles;
  }

  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        htmlFiles.push(...await findHtmlFiles(join(dir, entry.name)));
      }
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (ext === '.html' || ext === '.htm') {
        htmlFiles.push(join(dir, entry.name));
      }
    }
  }

  return htmlFiles;
}

export async function checkSeo(targetDir: string): Promise<SeoAuditResult> {
  const root = resolve(targetDir);
  const files = await findHtmlFiles(root);
  const errors: SeoIssue[] = [];
  const warnings: SeoIssue[] = [];

  for (const file of files) {
    try {
      const content = await readFile(file, 'utf-8');

      // Check title tag
      if (!/<title\b[^>]*>.*?<\/title>/is.test(content)) {
        errors.push({
          file,
          line: 1,
          message: 'Document is missing a <title> tag',
          severity: 'error',
        });
      }

      // Check meta description
      if (!/<meta\b[^>]*name=["']description["'][^>]*>/i.test(content)) {
        warnings.push({
          file,
          line: 1,
          message: 'Document is missing a meta description tag',
          severity: 'warning',
        });
      }

      // Check viewport
      if (!/<meta\b[^>]*name=["']viewport["'][^>]*>/i.test(content)) {
        warnings.push({
          file,
          line: 1,
          message: 'Document is missing a viewport meta tag for mobile search ranking',
          severity: 'warning',
        });
      }

      // Check multiple h1 tags
      const h1Matches = content.match(/<h1\b[^>]*>/gi);
      if (h1Matches && h1Matches.length > 1) {
        warnings.push({
          file,
          line: 1,
          message: `Document has ${h1Matches.length} <h1> tags (recommended: exactly 1 per page)`,
          severity: 'warning',
        });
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
    const result = await checkSeo(targetDir);
    if (result.errors.length > 0) {
      console.error(`SEO check failed with ${result.errors.length} error(s):`);
      for (const err of result.errors) {
        console.error(`  ${err.file}:${err.line} - ${err.message}`);
      }
      process.exitCode = 1;
      return;
    }

    if (result.totalFiles === 0) {
      console.log('No static HTML pages detected; SEO check passed (0 checked).');
    } else {
      console.log(`SEO check passed (${result.totalFiles} HTML file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`);
    }
    process.exitCode = 0;
  } catch (error) {
    console.error(`SEO checker error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  void main();
}
