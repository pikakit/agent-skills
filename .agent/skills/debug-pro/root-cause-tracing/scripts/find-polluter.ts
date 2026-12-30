#!/usr/bin/env node
/**
 * Cross-platform bisection tool to locate which test file creates an unwanted
 * filesystem artifact (file or directory) during a test run.
 *
 * Usage:
 *   node --import tsx .agent/skills/debug-pro/root-cause-tracing/scripts/find-polluter.ts <artifact-path> <test-glob-or-file...>
 */

import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, realpathSync, statSync, type Stats } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const IGNORE_DIRS = new Set(['.git', 'node_modules', 'dist', 'build', 'coverage']);

export interface CliOptions {
  help: boolean;
  cwd: string;
  verbose: boolean;
  format: 'text' | 'json';
  artifactPath: string;
  patterns: string[];
}

export function globToRegExp(pattern: string): RegExp {
  const normalized = pattern.replace(/\\/g, '/').replace(/^\.\//, '');
  let regex = '^';
  for (let i = 0; i < normalized.length; i += 1) {
    const ch = normalized[i];
    if (ch === '*') {
      if (normalized[i + 1] === '*') {
        if (normalized[i + 2] === '/') {
          regex += '(?:.*/)?';
          i += 2;
        } else {
          regex += '.*';
          i += 1;
        }
      } else {
        regex += '[^/]*';
      }
    } else if (ch === '?') {
      regex += '[^/]';
    } else if ('\\^$.|+()[]{}'.includes(ch)) {
      regex += `\\${ch}`;
    } else {
      regex += ch;
    }
  }
  regex += '$';
  return new RegExp(regex);
}

function walkFiles(directory: string, root: string, out: string[]): void {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory() && IGNORE_DIRS.has(entry.name)) continue;
    const fullPath = join(directory, entry.name);
    if (entry.isDirectory()) {
      walkFiles(fullPath, root, out);
    } else if (entry.isFile()) {
      out.push(relative(root, fullPath).replace(/\\/g, '/'));
    }
  }
}

export function resolveTestFiles(cwd: string, patterns: string[]): string[] {
  const matched = new Set<string>();
  const globPatterns: RegExp[] = [];

  for (const raw of patterns) {
    const normalized = raw.replace(/\\/g, '/');
    if (/[*?]/.test(normalized)) {
      globPatterns.push(globToRegExp(normalized));
    } else {
      const candidate = resolve(cwd, normalized);
      if (existsSync(candidate) && lstatSync(candidate).isFile()) {
        matched.add(relative(cwd, candidate).replace(/\\/g, '/'));
      }
    }
  }

  if (globPatterns.length > 0) {
    const allFiles: string[] = [];
    walkFiles(cwd, cwd, allFiles);
    for (const file of allFiles) {
      if (globPatterns.some(re => re.test(file))) {
        matched.add(file);
      }
    }
  }

  return [...matched].sort();
}

export function resolveNpmCommand(): { command: string; prefixArgs: string[] } {
  if (process.platform === 'win32') {
    const configured = process.env.npm_execpath;
    const bundled = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
    const npmCli = configured && configured.endsWith('.js') && existsSync(configured)
      ? configured
      : bundled;
    if (existsSync(npmCli)) {
      return { command: process.execPath, prefixArgs: [npmCli] };
    }
  }
  return { command: 'npm', prefixArgs: [] };
}

function wantsJsonOutput(args: string[]): boolean {
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--json' || args[i] === '--format=json') return true;
    if (args[i] === '--format' && args[i + 1] === 'json') return true;
  }
  return false;
}

export function parseArgs(args: string[]): CliOptions {
  let help = false;
  let cwd: string | undefined;
  let verbose = false;
  let format: 'text' | 'json' | undefined;
  const positional: string[] = [];

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--verbose' || arg === '-v') {
      verbose = true;
    } else if (arg === '--json') {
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
    } else if (arg === '--cwd' || arg === '--root') {
      const next = args[++i];
      if (!next || next.startsWith('-')) throw new Error(`${arg} requires a directory argument`);
      if (cwd !== undefined) throw new Error('--cwd/--root specified multiple times');
      cwd = resolve(next);
    } else if (arg.startsWith('--cwd=') || arg.startsWith('--root=')) {
      const flag = arg.startsWith('--cwd=') ? '--cwd' : '--root';
      const value = arg.slice(`${flag}=`.length);
      if (!value) throw new Error(`${flag} requires a directory argument`);
      if (cwd !== undefined) throw new Error('--cwd/--root specified multiple times');
      cwd = resolve(value);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positional.push(arg);
    }
  }

  const resolvedCwd = cwd ?? process.cwd();
  const resolvedFormat = format ?? 'text';

  if (help) {
    return { help: true, cwd: resolvedCwd, verbose, format: resolvedFormat, artifactPath: '', patterns: [] };
  }

  if (positional.length < 2) {
    throw new Error('Expected <artifact-path> and at least one <test-glob-or-file>.');
  }

  return {
    help: false,
    cwd: resolvedCwd,
    verbose,
    format: resolvedFormat,
    artifactPath: positional[0],
    patterns: positional.slice(1),
  };
}

function getArtifactStats(targetPath: string): Stats | null {
  try {
    return lstatSync(targetPath);
  } catch {
    return null;
  }
}

function printHelp(): void {
  console.log([
    'Usage: node --import tsx .agent/skills/debug-pro/root-cause-tracing/scripts/find-polluter.ts [options] <artifact-path> <test-glob-or-file...>',
    '',
    'Runs matched test files sequentially via `npm test -- <file>` and stops at the first',
    'file that causes <artifact-path> to appear on disk.',
    '',
    'Options:',
    '  --cwd <dir>, --root <dir>  Working directory to scan and run tests in (default: process.cwd())',
    '  --format text|json         Output format (default: text)',
    '  --json                     Alias for --format json',
    '  -v, --verbose              Show child test runner stdout/stderr',
    '  -h, --help                 Show this help message',
    '',
    'Examples:',
    '  node --import tsx .agent/skills/debug-pro/root-cause-tracing/scripts/find-polluter.ts .git "src/**/*.test.ts"',
    '  node --import tsx .agent/skills/debug-pro/root-cause-tracing/scripts/find-polluter.ts tmp/leak.log tests/a.test.ts tests/b.test.ts',
    '',
    'Exit codes: 0 = clean (or --help), 1 = polluter found, 2 = usage/setup error',
  ].join('\n'));
}

function emitError(format: 'text' | 'json', reason: string, message: string, showHelp = false): 2 {
  if (format === 'json') {
    console.log(JSON.stringify({ status: 'error', reason, message }, null, 2));
  } else {
    console.error(message);
    if (showHelp) printHelp();
  }
  return 2;
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  const jsonRequested = wantsJsonOutput(args);
  let options: CliOptions;
  try {
    options = parseArgs(args);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    return emitError(jsonRequested ? 'json' : 'text', 'invalid_arguments', message, true);
  }

  if (options.help) {
    printHelp();
    return 0;
  }

  let cwdStats: Stats;
  try {
    cwdStats = statSync(options.cwd);
  } catch {
    return emitError(options.format, 'invalid_root', `Target directory does not exist: ${options.cwd}`);
  }
  if (!cwdStats.isDirectory()) {
    return emitError(options.format, 'invalid_root', `Target path is not a directory: ${options.cwd}`);
  }

  const targetArtifact = resolve(options.cwd, options.artifactPath);
  if (getArtifactStats(targetArtifact) !== null) {
    return emitError(
      options.format,
      'artifact_already_exists',
      `Pollution target already exists before testing: ${targetArtifact}. Remove or relocate the existing artifact before running bisection.`,
    );
  }

  const testFiles = resolveTestFiles(options.cwd, options.patterns);
  if (testFiles.length === 0) {
    return emitError(options.format, 'no_tests_matched', `No test files matched: ${options.patterns.join(', ')}`);
  }

  const { command, prefixArgs } = resolveNpmCommand();
  if (options.format === 'text') {
    console.log(`Searching for test that creates: ${options.artifactPath}`);
    console.log(`Matched ${testFiles.length} test file(s)\n`);
  }

  for (let index = 0; index < testFiles.length; index += 1) {
    const testFile = testFiles[index];
    if (options.format === 'text') {
      console.log(`[${index + 1}/${testFiles.length}] Testing: ${testFile}`);
    }

    const result = spawnSync(command, [...prefixArgs, 'test', '--', testFile], {
      cwd: options.cwd,
      stdio: options.verbose && options.format === 'text' ? 'inherit' : 'ignore',
      windowsHide: true,
    });

    if (result.error) {
      return emitError(
        options.format,
        'runner_error',
        `Failed to invoke test runner for ${testFile}: ${result.error.message}`,
      );
    }

    const stats = getArtifactStats(targetArtifact);
    if (stats !== null) {
      const kind = stats.isSymbolicLink() ? 'symlink' : stats.isDirectory() ? 'directory' : 'file';
      if (options.format === 'json') {
        console.log(JSON.stringify({
          status: 'failed',
          polluter: testFile,
          artifact: targetArtifact,
          kind,
          size: stats.size,
          modified: stats.mtime.toISOString(),
          tested: index + 1,
          totalTests: testFiles.length,
        }, null, 2));
      } else {
        console.log('');
        console.log('FOUND POLLUTER!');
        console.log(`  Test:     ${testFile}`);
        console.log(`  Created:  ${targetArtifact} (${kind}, ${stats.size} bytes)`);
        console.log(`  Modified: ${stats.mtime.toISOString()}`);
        console.log('');
        console.log('Next steps:');
        console.log(`  npm test -- ${testFile}`);
      }
      return 1;
    }
  }

  if (options.format === 'json') {
    console.log(JSON.stringify({
      status: 'passed',
      polluter: null,
      artifact: targetArtifact,
      tested: testFiles.length,
      totalTests: testFiles.length,
    }, null, 2));
  } else {
    console.log('\nNo polluter found — all matched tests finished cleanly.');
  }
  return 0;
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
if (isMain) process.exitCode = main();
