import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import { parse } from 'yaml';
import { discoverSkillDocuments, parseMarkdown, type ParsedMarkdown } from './skill-docs.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');

export const GLOBAL_RULE_FILES = [
  'GEMINI.md',
  'auto-knowledge-ingest.md',
  'autopilot.md',
  'code-rules.md',
  'dynamic-skill-detection.md',
] as const;

export const REVIEW_INTERVALS: Readonly<Record<GlobalRuleRisk, number>> = {
  critical: 90,
  high: 180,
  standard: 365,
};

export type GlobalRuleRisk = 'critical' | 'high' | 'standard';
export type GlobalRuleTrigger = 'always_on' | 'model_decision' | 'manual';

export interface GlobalRuleCoordinates {
  skills: string[];
  workflows: string[];
  knowledge: string[];
}

export interface GlobalRuleSource {
  url?: string;
  internal_ref?: string;
}

export interface GlobalRuleMetadata extends Record<string, unknown> {
  id: string;
  schema_version: '2.0.0';
  version: string;
  type: 'governance';
  risk_tier: GlobalRuleRisk;
  activation: 'always_on' | 'conditional';
  trigger: GlobalRuleTrigger;
  canonical_topics: string[];
  applies_to: string[];
  coordinates_with: GlobalRuleCoordinates;
  last_reviewed: string;
  review_interval_days: 90 | 180 | 365;
  sources: GlobalRuleSource[];
}

export interface SourcePolicy {
  allowedHosts: Set<string>;
  blockedUrls: Set<string>;
  internalRoots: string[];
}

export interface RuleRegistry {
  skills: Set<string>;
  workflows: Set<string>;
  packageScripts: Set<string>;
}

export interface RuleContractIssue {
  file: string;
  message: string;
}

interface MigrationHeading {
  from: string;
  target: string;
  disposition: string;
}

interface MigrationFile {
  file: string;
  legacy_headings: string[];
  mappings: MigrationHeading[];
}

interface MigrationMap {
  schema_version: string;
  policy: string;
  files: MigrationFile[];
}

export type GlobalRuleDocument = ParsedMarkdown<GlobalRuleMetadata>;

export function createGlobalRuleValidator(schemaPath: string): ValidateFunction<GlobalRuleMetadata> {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as object;
  return ajv.compile<GlobalRuleMetadata>(schema);
}

export function schemaErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? [])
    .map(error => `${error.instancePath || '/'} ${error.message ?? 'is invalid'}`)
    .join('; ');
}

export function parseGlobalRuleDocument(content: string, label: string): GlobalRuleDocument {
  return parseMarkdown<GlobalRuleMetadata>(content, label);
}

export function expectedGlobalRuleId(file: string): string {
  return basename(file, '.md').toLowerCase();
}

export function isReviewFresh(
  dateValue: unknown,
  interval: unknown,
  now = new Date(),
): boolean {
  if (typeof dateValue !== 'string' || typeof interval !== 'number') return false;
  const reviewed = new Date(`${dateValue}T00:00:00`);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const reviewedAt = reviewed.getTime();
  const nowAt = today.getTime();
  return Number.isFinite(reviewedAt)
    && reviewedAt <= nowAt
    && reviewedAt + interval * 86_400_000 >= nowAt;
}

export function resolveRuleReference(projectRoot: string, rulePath: string, reference: string): string {
  const normalized = reference.replace(/\\/g, '/');
  return normalized.startsWith('.agent/')
    ? resolve(projectRoot, normalized)
    : resolve(dirname(rulePath), reference);
}

export function loadSourcePolicy(standardsDirectory: string): SourcePolicy {
  const raw = parse(readFileSync(join(standardsDirectory, 'source-policy.yml'), 'utf8')) as {
    allowed_hosts?: unknown;
    blocked_urls?: unknown;
    internal_roots?: unknown;
  };
  if (!Array.isArray(raw.allowed_hosts) || !Array.isArray(raw.internal_roots)) {
    throw new Error('source-policy.yml must define allowed_hosts and internal_roots arrays');
  }
  const strings = (values: unknown[]): string[] => values.filter((value): value is string => typeof value === 'string');
  return {
    allowedHosts: new Set(strings(raw.allowed_hosts).map(host => host.toLowerCase())),
    blockedUrls: new Set(Array.isArray(raw.blocked_urls)
      ? strings(raw.blocked_urls).map(url => url.replace(/\/$/, ''))
      : []),
    internalRoots: strings(raw.internal_roots).map(root => root.replace(/\\/g, '/').replace(/\/$/, '')),
  };
}

export function loadRuleRegistry(projectRoot: string): RuleRegistry {
  const skillsRoot = join(projectRoot, '.agent', 'skills');
  const workflowsRoot = join(projectRoot, '.agent', 'workflows');
  const packagePath = join(projectRoot, 'package.json');
  const skills = new Set<string>();
  if (existsSync(skillsRoot)) {
    for (const document of discoverSkillDocuments(skillsRoot)) {
      if (document.parseError) continue;
      const metadata = document.parsed.frontmatter.metadata;
      const record = typeof metadata === 'object' && metadata !== null && !Array.isArray(metadata)
        ? metadata as Record<string, unknown>
        : {};
      skills.add(typeof record.id === 'string' ? record.id : document.id);
    }
  }
  const workflows = new Set<string>();
  if (existsSync(workflowsRoot)) {
    for (const entry of readdirSync(workflowsRoot, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) workflows.add(entry.name.slice(0, -3));
    }
  }
  const packageScripts = new Set<string>();
  if (existsSync(packagePath)) {
    const packageJson = JSON.parse(readFileSync(packagePath, 'utf8')) as { scripts?: unknown };
    if (typeof packageJson.scripts === 'object' && packageJson.scripts !== null && !Array.isArray(packageJson.scripts)) {
      for (const name of Object.keys(packageJson.scripts)) packageScripts.add(name);
    }
  }
  return { skills, workflows, packageScripts };
}

function anchorForHeading(value: string): string {
  return value
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-');
}

function anchorsIn(markdown: string): Set<string> {
  return new Set([...markdown.matchAll(/^#{1,6}\s+(.+?)\s*$/gm)].map(match => anchorForHeading(match[1])));
}

export function auditRuleMigrationMap(projectRoot: string): RuleContractIssue[] {
  const mapPath = join(projectRoot, '.agent', 'standards', 'rule-migration-map.json');
  const display = '.agent/standards/rule-migration-map.json';
  if (!existsSync(mapPath)) return [{ file: display, message: 'missing rule migration map' }];
  let migration: MigrationMap;
  try {
    migration = JSON.parse(readFileSync(mapPath, 'utf8')) as MigrationMap;
  } catch (error: unknown) {
    return [{ file: display, message: `invalid JSON: ${error instanceof Error ? error.message : String(error)}` }];
  }
  const issues: RuleContractIssue[] = [];
  if (migration.schema_version !== '1.0.0') issues.push({ file: display, message: 'schema_version must be 1.0.0' });
  if (typeof migration.policy !== 'string' || migration.policy.trim() === '') issues.push({ file: display, message: 'policy must be non-empty' });
  if (!Array.isArray(migration.files)) return [...issues, { file: display, message: 'files must be an array' }];
  const expectedFiles = new Set<string>(GLOBAL_RULE_FILES);
  const mappedFiles = new Set<string>();
  for (const entry of migration.files) {
    if (!entry || typeof entry !== 'object' || typeof entry.file !== 'string') {
      issues.push({ file: display, message: 'each migration file entry must have a file' });
      continue;
    }
    if (mappedFiles.has(entry.file)) issues.push({ file: display, message: `duplicate migration file: ${entry.file}` });
    mappedFiles.add(entry.file);
    if (!expectedFiles.has(entry.file)) issues.push({ file: display, message: `unknown migration file: ${entry.file}` });
    if (!Array.isArray(entry.legacy_headings) || !Array.isArray(entry.mappings)) {
      issues.push({ file: display, message: `${entry.file} must define legacy_headings and mappings arrays` });
      continue;
    }
    const legacy = new Set(entry.legacy_headings);
    const mapped = new Set<string>();
    for (const mapping of entry.mappings) {
      if (!mapping || typeof mapping.from !== 'string' || typeof mapping.target !== 'string'
        || typeof mapping.disposition !== 'string' || mapping.disposition.trim() === '') {
        issues.push({ file: display, message: `${entry.file} contains an invalid heading mapping` });
        continue;
      }
      if (mapped.has(mapping.from)) issues.push({ file: display, message: `${entry.file} duplicate heading mapping: ${mapping.from}` });
      mapped.add(mapping.from);
      const [targetPath, fragment] = mapping.target.split('#', 2);
      const resolvedTarget = resolve(projectRoot, targetPath);
      if (!existsSync(resolvedTarget)) {
        issues.push({ file: display, message: `${entry.file} mapping target is missing: ${mapping.target}` });
      } else if (fragment && !anchorsIn(readFileSync(resolvedTarget, 'utf8')).has(fragment)) {
        issues.push({ file: display, message: `${entry.file} mapping anchor is missing: ${mapping.target}` });
      }
    }
    for (const heading of legacy) {
      if (!mapped.has(heading)) issues.push({ file: display, message: `${entry.file} unmapped legacy heading: ${heading}` });
    }
    for (const heading of mapped) {
      if (!legacy.has(heading)) issues.push({ file: display, message: `${entry.file} mapping is not in legacy inventory: ${heading}` });
    }
  }
  for (const file of expectedFiles) {
    if (!mappedFiles.has(file)) issues.push({ file: display, message: `missing migration coverage for: ${file}` });
  }
  return issues;
}
