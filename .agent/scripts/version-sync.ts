#!/usr/bin/env node
/**
 * Version Sync — PikaKit (v6.0)
 * Safe, deterministic release version & live-stats synchronizer across package manifests,
 * lockfiles, docs, skill @version tags, and optional companion CLI/extension repos.
 *
 * Defaults to DRY-RUN (never mutates disk unless `--apply` is explicit).
 *
 * Usage:
 *   node --import tsx .agent/scripts/version-sync.ts --check [--sync-cli ../add-agent-skill-kit] [--format json]
 *   node --import tsx .agent/scripts/version-sync.ts 4.0.0                     # dry-run preview
 *   node --import tsx .agent/scripts/version-sync.ts 4.0.0 --apply             # write + rebuild runtime/catalog
 *   node --import tsx .agent/scripts/version-sync.ts patch --apply --sync-cli ../add-agent-skill-kit
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { discoverSkillDocuments } from './utils/skill-docs.ts';

const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const IGNORED_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', '.turbo', 'runtime']);

export interface KitStats {
  publicSkills: number;
  totalSkills: number;
  workflows: number;
  entrypoints: number;
  rules: number;
}

export interface VersionSyncOptions {
  root?: string;
  target?: string;
  apply?: boolean;
  check?: boolean;
  syncCli?: string;
  rebuild?: boolean;
  format?: 'text' | 'json';
}

export interface VersionSyncResult {
  status: 'passed' | 'failed' | 'error';
  mode: 'check' | 'dry_run' | 'apply';
  current_version: string;
  target_version: string;
  stats: KitStats;
  changed_files: string[];
  rebuilt: string[];
  applied: boolean;
  message?: string;
}

function canonicalFsPath(targetPath: string): string {
  let canonical: string;
  try {
    canonical = realpathSync(targetPath);
  } catch {
    canonical = resolve(targetPath);
  }
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function resolveTsxImport(): string {
  try {
    return pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
  } catch {
    return 'tsx';
  }
}

function normalizePosix(value: string): string {
  return value.split(sep).join('/');
}

function stripBom(value: string): string {
  return value.startsWith('\uFEFF') ? value.slice(1) : value;
}

function scanFiles(dir: string, extensions: readonly string[]): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (IGNORED_DIRS.has(entry.name) || entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...scanFiles(full, extensions));
    } else if (entry.isFile() && extensions.some(ext => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

export function collectKitStats(root: string): KitStats {
  const agentDir = join(root, '.agent');
  const skillsDir = join(agentDir, 'skills');
  const workflowsDir = join(agentDir, 'workflows');
  const rulesDir = join(agentDir, 'rules');

  let publicSkills = 0;
  let totalSkills = 0;
  let entrypoints = 0;

  if (existsSync(skillsDir)) {
    const descriptors = discoverSkillDocuments(skillsDir);
    totalSkills = descriptors.length;
    publicSkills = descriptors.filter(doc => !doc.id.includes('/')).length;
    for (const doc of descriptors) {
      const metadata = doc.parsed.frontmatter.metadata;
      if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
        const eps = (metadata as Record<string, unknown>).entrypoints;
        if (eps && typeof eps === 'object' && !Array.isArray(eps)) {
          entrypoints += Object.keys(eps as Record<string, unknown>).length;
        }
      }
    }
  }

  const workflows = existsSync(workflowsDir)
    ? readdirSync(workflowsDir, { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith('.md')).length
    : 0;
  const rules = existsSync(rulesDir)
    ? readdirSync(rulesDir, { withFileTypes: true }).filter(e => e.isFile() && e.name.endsWith('.md')).length
    : 0;

  return { publicSkills, totalSkills, workflows, entrypoints, rules };
}

function resolveTargetVersion(currentVersion: string, target?: string): string {
  if (!target) return currentVersion;
  if (target === 'patch' || target === 'minor' || target === 'major') {
    const parts = currentVersion.split('.').map(Number);
    if (parts.length !== 3 || parts.some(n => !Number.isInteger(n))) {
      throw new Error(`Invalid current package.json version: ${currentVersion}`);
    }
    let [major, minor, patch] = parts as [number, number, number];
    if (target === 'patch') patch += 1;
    else if (target === 'minor') { minor += 1; patch = 0; }
    else { major += 1; minor = 0; patch = 0; }
    return `${major}.${minor}.${patch}`;
  }
  const cleaned = target.replace(/^[vV]/, '');
  if (!SEMVER_RE.test(cleaned)) {
    throw new Error(`Invalid target version '${target}'. Expected patch|minor|major|X.Y.Z.`);
  }
  return cleaned;
}

function updateJsonVersion(filePath: string, version: string, updateRootLockEntry = false): string | null {
  if (!existsSync(filePath)) return null;
  const raw = readFileSync(filePath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  let updated = raw;

  // Preserve exact formatting of package.json & package-lock.json by replacing only version fields
  updated = updated.replace(/^(\s*"version"\s*:\s*")\d+\.\d+\.\d+(")/m, `$1${version}$2`);
  if (updateRootLockEntry) {
    updated = updated.replace(
      /(""\s*:\s*\{[\s\S]*?"version"\s*:\s*")\d+\.\d+\.\d+(")/,
      `$1${version}$2`,
    );
  }
  if (eol === '\r\n' && !updated.includes('\r\n')) updated = updated.replace(/\n/g, '\r\n');
  return updated === raw ? null : updated;
}

function updatePackageJson(filePath: string, version: string, stats: KitStats, updateStats: boolean): string | null {
  if (!existsSync(filePath)) return null;
  const raw = readFileSync(filePath, 'utf8');
  let updated = raw.replace(/^(\s*"version"\s*:\s*")\d+\.\d+\.\d+(")/m, `$1${version}$2`);
  if (updateStats) {
    updated = updated.replace(
      /\d+\s+public\s+\(\d+\s+total\)\s+skills,\s+\d+\s+workflows,\s+\d+\s+executable\s+entrypoints/i,
      `${stats.publicSkills} public (${stats.totalSkills} total) skills, ${stats.workflows} workflows, ${stats.entrypoints} executable entrypoints`,
    );
  }
  return updated === raw ? null : updated;
}

function updateReadme(filePath: string, version: string, stats: KitStats): string | null {
  if (!existsSync(filePath)) return null;
  const raw = readFileSync(filePath, 'utf8');
  const updated = raw
    .replace(/PikaKit v\d+\.\d+\.\d+/g, `PikaKit v${version}`)
    .replace(/npm-v\d+\.\d+\.\d+/g, `npm-v${version}`)
    .replace(/(\d+)_skills/g, `${stats.publicSkills}_skills`)
    .replace(/(\d+)_workflows/g, `${stats.workflows}_workflows`)
    .replace(
      /\*\*PikaKit v\d+\.\d+\.\d+\*\*\s*·\s*\d+\s+Public\s+\(\d+\s+Total\)\s+Skills\s*·\s*\d+\s+Workflows\s*·\s*\d+\s+Entrypoints\s*·\s*\d+\s+Rules/,
      `**PikaKit v${version}** · ${stats.publicSkills} Public (${stats.totalSkills} Total) Skills · ${stats.workflows} Workflows · ${stats.entrypoints} Entrypoints · ${stats.rules} Rules`,
    );
  return updated === raw ? null : updated;
}

function updateDocMarkdown(filePath: string, version: string, stats: KitStats): string | null {
  if (!existsSync(filePath)) return null;
  const raw = readFileSync(filePath, 'utf8');
  let updated = raw
    .replace(/PikaKit v\d+\.\d+\.\d+/g, `PikaKit v${version}`)
    .replace(/npm-v\d+\.\d+\.\d+/g, `npm-v${version}`);
  if (basename(filePath) === 'README.md') {
    updated = updated.replace(
      />\s*PikaKit v\d+\.\d+\.\d+\s*\|\s*\d+\s+public\s+\(\d+\s+total\)\s+skills\s*\|\s*\d+\s+workflows\s*\|\s*\d+\s+executable\s+entrypoints\s*\|\s*\d+\s+rules/,
      `> PikaKit v${version} | ${stats.publicSkills} public (${stats.totalSkills} total) skills | ${stats.workflows} workflows | ${stats.entrypoints} executable entrypoints | ${stats.rules} rules`,
    );
  }
  return updated === raw ? null : updated;
}

function updateAgentMarkdown(filePath: string, version: string): string | null {
  const raw = readFileSync(filePath, 'utf8');
  const updated = raw
    .replace(/PikaKit v\d+\.\d+\.\d+/g, `PikaKit v${version}`)
    .replace(/npm-v\d+\.\d+\.\d+/g, `npm-v${version}`);
  return updated === raw ? null : updated;
}

function updateScriptVersionTag(filePath: string, version: string): string | null {
  const raw = readFileSync(filePath, 'utf8');
  const updated = raw.replace(/( \* @version )\d+\.\d+\.\d+/, `$1${version}`);
  return updated === raw ? null : updated;
}

export function syncVersion(options: VersionSyncOptions = {}): VersionSyncResult {
  const root = resolve(options.root ?? DEFAULT_ROOT);
  const pkgPath = join(root, 'package.json');
  if (!existsSync(pkgPath)) {
    throw new Error(`package.json not found at ${pkgPath}`);
  }
  const pkg = JSON.parse(stripBom(readFileSync(pkgPath, 'utf8'))) as { version?: string };
  if (!pkg.version || !SEMVER_RE.test(pkg.version)) {
    throw new Error(`Invalid package.json version: ${String(pkg.version)}`);
  }

  const currentVersion = pkg.version;
  const targetVersion = options.check ? currentVersion : resolveTargetVersion(currentVersion, options.target);
  const stats = collectKitStats(root);
  const mode: VersionSyncResult['mode'] = options.check ? 'check' : options.apply ? 'apply' : 'dry_run';

  const pendingWrites = new Map<string, string>();
  const stage = (filePath: string, next: string | null) => {
    if (next !== null) pendingWrites.set(resolve(filePath), next);
  };

  // 1. Root package.json + package-lock.json
  stage(pkgPath, updatePackageJson(pkgPath, targetVersion, stats, true));
  stage(join(root, 'package-lock.json'), updateJsonVersion(join(root, 'package-lock.json'), targetVersion, true));

  // 2. Root README.md + docs/*.md
  stage(join(root, 'README.md'), updateReadme(join(root, 'README.md'), targetVersion, stats));
  for (const docFile of scanFiles(join(root, 'docs'), ['.md'])) {
    stage(docFile, updateDocMarkdown(docFile, targetVersion, stats));
  }

  // 3. Non-generated .agent/**/*.md (never overwrite contract schema versions or workflows)
  const agentDir = join(root, '.agent');
  const workflowsPrefix = `${resolve(agentDir, 'workflows')}${sep}`;
  for (const mdFile of scanFiles(agentDir, ['.md'])) {
    const base = basename(mdFile);
    if (base === 'AGENTS.md' || base === 'AGENTS.full.md' || base === 'SKILL_INDEX.md') continue;
    if (resolve(mdFile).startsWith(workflowsPrefix)) continue;
    stage(mdFile, updateAgentMarkdown(mdFile, targetVersion));
  }

  // 4. @version JSDoc in .agent/skills/**/*.{ts,js}
  let skillScriptChanged = false;
  for (const scriptFile of scanFiles(join(agentDir, 'skills'), ['.ts', '.js'])) {
    const next = updateScriptVersionTag(scriptFile, targetVersion);
    if (next !== null) {
      skillScriptChanged = true;
      stage(scriptFile, next);
    }
  }

  // 5. Optional companion CLI + extension sync (--sync-cli <path>)
  if (options.syncCli) {
    const cliRoot = resolve(options.syncCli);
    if (!existsSync(join(cliRoot, 'package.json'))) {
      throw new Error(`Companion CLI package.json not found at ${cliRoot}`);
    }
    stage(join(cliRoot, 'package.json'), updateJsonVersion(join(cliRoot, 'package.json'), targetVersion, false));
    stage(join(cliRoot, 'package-lock.json'), updateJsonVersion(join(cliRoot, 'package-lock.json'), targetVersion, true));
    const extRoot = join(cliRoot, 'packages', 'pikakit-extension');
    if (existsSync(join(extRoot, 'package.json'))) {
      stage(join(extRoot, 'package.json'), updateJsonVersion(join(extRoot, 'package.json'), targetVersion, false));
      stage(join(extRoot, 'package-lock.json'), updateJsonVersion(join(extRoot, 'package-lock.json'), targetVersion, true));
    }
  }

  const changedFiles = [...pendingWrites.keys()]
    .map(filePath => {
      const rel = relative(root, filePath);
      return rel.startsWith('..') ? normalizePosix(filePath) : normalizePosix(rel);
    })
    .sort((a, b) => a.localeCompare(b));

  const rebuilt: string[] = [];

  if (mode === 'check') {
    return {
      status: changedFiles.length === 0 ? 'passed' : 'failed',
      mode,
      current_version: currentVersion,
      target_version: targetVersion,
      stats,
      changed_files: changedFiles,
      rebuilt,
      applied: false,
      ...(changedFiles.length > 0
        ? { message: `${changedFiles.length} file(s) out of sync with v${currentVersion}` }
        : {}),
    };
  }

  if (mode === 'apply' && pendingWrites.size > 0) {
    for (const [filePath, content] of pendingWrites) {
      writeFileSync(filePath, content, 'utf8');
    }

    if (options.rebuild !== false) {
      const tsxImport = resolveTsxImport();
      const buildRuntimeScript = join(root, '.agent', 'scripts', 'build-runtime.ts');
      if (skillScriptChanged && existsSync(buildRuntimeScript)) {
        const res = spawnSync(process.execPath, ['--import', tsxImport, buildRuntimeScript], {
          cwd: root,
          encoding: 'utf8',
          windowsHide: true,
          timeout: 60_000,
        });
        if (res.status !== 0) {
          throw new Error(`build-runtime.ts failed after version sync: ${(res.stderr || res.stdout).trim()}`);
        }
        rebuilt.push('build:runtime');
      }
      const catalogScript = join(root, '.agent', 'scripts', 'generate-catalog.ts');
      if (existsSync(catalogScript)) {
        const res = spawnSync(process.execPath, ['--import', tsxImport, catalogScript], {
          cwd: root,
          encoding: 'utf8',
          windowsHide: true,
          timeout: 60_000,
        });
        if (res.status !== 0) {
          throw new Error(`generate-catalog.ts failed after version sync: ${(res.stderr || res.stdout).trim()}`);
        }
        rebuilt.push('catalog:generate');
      }
    }
  }

  return {
    status: 'passed',
    mode,
    current_version: currentVersion,
    target_version: targetVersion,
    stats,
    changed_files: changedFiles,
    rebuilt,
    applied: mode === 'apply',
  };
}

function parseCliArgs(args: string[]): VersionSyncOptions {
  const options: VersionSyncOptions = { format: 'text', rebuild: true };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (arg === '--apply') options.apply = true;
    else if (arg === '--dry-run') options.apply = false;
    else if (arg === '--check') options.check = true;
    else if (arg === '--no-rebuild') options.rebuild = false;
    else if (arg === '--json' || arg === '--format=json') options.format = 'json';
    else if (arg === '--format=text') options.format = 'text';
    else if (arg === '--format') {
      const value = args[++i];
      if (value !== 'text' && value !== 'json') throw new Error('--format must be text or json');
      options.format = value;
    } else if (arg === '--root' || arg.startsWith('--root=')) {
      const value = arg === '--root' ? args[++i] : arg.slice('--root='.length);
      if (!value || value.startsWith('-')) throw new Error('--root requires a directory path');
      options.root = value;
    } else if (arg === '--sync-cli' || arg.startsWith('--sync-cli=')) {
      const value = arg === '--sync-cli' ? args[++i] : arg.slice('--sync-cli='.length);
      if (!value || value.startsWith('-')) throw new Error('--sync-cli requires a companion CLI directory path');
      options.syncCli = value;
    } else if (arg === '--help' || arg === '-h') {
      throw new Error('HELP');
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!options.target) {
      options.target = arg;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }
  if (options.check && options.apply) {
    throw new Error('--check and --apply cannot be combined');
  }
  return options;
}

function requestedJson(args: string[]): boolean {
  return args.includes('--json')
    || args.includes('--format=json')
    || args.some((a, idx) => a === '--format' && args[idx + 1] === 'json');
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  const json = requestedJson(args);
  let options: VersionSyncOptions;
  try {
    options = parseCliArgs(args);
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg === 'HELP') {
      console.log('Usage: version-sync.ts [patch|minor|major|X.Y.Z] [--apply | --dry-run | --check] [--sync-cli <dir>] [--no-rebuild] [--root <dir>] [--format json]');
      return 0;
    }
    if (json) console.log(JSON.stringify({ status: 'error', message: msg }, null, 2));
    else console.error(`Version sync error: ${msg}`);
    return 2;
  }

  try {
    const result = syncVersion(options);
    if (options.format === 'json') {
      console.log(JSON.stringify(result, null, 2));
    } else {
      const s = result.stats;
      console.log(
        `Version sync (${result.mode}): ${result.current_version} -> ${result.target_version}`
        + ` | ${s.publicSkills} public (${s.totalSkills} total) skills, ${s.workflows} workflows, ${s.entrypoints} entrypoints, ${s.rules} rules`,
      );
      if (result.changed_files.length === 0) {
        console.log('All tracked release version markers and stats are in sync.');
      } else {
        const verb = result.applied ? 'Updated' : result.mode === 'check' ? 'Out of sync' : 'Would update';
        console.log(`${verb} (${result.changed_files.length} file(s)):`);
        for (const file of result.changed_files) console.log(`  - ${file}`);
      }
      if (result.rebuilt.length > 0) {
        console.log(`Rebuilt derived artifacts: ${result.rebuilt.join(', ')}`);
      }
    }
    return result.status === 'passed' ? 0 : 1;
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : String(error);
    if (options.format === 'json') console.log(JSON.stringify({ status: 'error', message: msg }, null, 2));
    else console.error(`Version sync error: ${msg}`);
    return 2;
  }
}

const isMain = Boolean(
  process.argv[1]
  && canonicalFsPath(process.argv[1]) === canonicalFsPath(fileURLToPath(import.meta.url)),
);
if (isMain) {
  process.exitCode = main();
}
