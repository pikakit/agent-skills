#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ValidateFunction } from 'ajv';
import {
  GLOBAL_RULE_FILES,
  REVIEW_INTERVALS,
  auditRuleMigrationMap,
  createGlobalRuleValidator,
  expectedGlobalRuleId,
  isReviewFresh,
  loadRuleRegistry,
  loadSourcePolicy,
  parseGlobalRuleDocument,
  resolveRuleReference,
  schemaErrors,
  type GlobalRuleMetadata,
  type RuleRegistry,
  type SourcePolicy,
} from './utils/rule-contract.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RULE_LIMIT = 8 * 1024;
const FRONTMATTER_LIMIT = 1024;

const FORBIDDEN: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bgit\s+stash(?:\s|$)/i, 'legacy automatic git stash recovery'],
  [/\bgit\s+checkout\s+--/i, 'destructive git checkout recovery'],
  [/\bgit\s+reset\s+--hard\b/i, 'destructive repository reset'],
  [/\bgit\s+clean\s+-[^\s]*f/i, 'destructive repository clean'],
  [/\bgit\s+commit\s+-m\b/i, 'legacy automatic commit instruction'],
  [/\bapply\s+from\s+memory\b/i, 'skill instructions may not be applied from memory'],
  [/\bno\s+match\s*=\s*proceed\s+without\s+skill\b/i, 'fail-open skill routing'],
  [/\bsocratic\s+gate\s+is\s+(?:bypassed|off)\b/i, 'approval may not bypass safety gates'],
  [/\.agent\/metrics\//i, 'unimplemented metrics storage'],
  [/\b(?:49\s+agents|51\s+skills)\b/i, 'stale hard-coded inventory'],
  [/\b(?:CODEBASE|ARCHITECTURE)\.md\b/, 'reference to a non-canonical mandatory project document'],
  [/\bread\s+(?:the\s+)?(?:appropriate\s+)?skill(?:'s)?\s+AGENTS\.md\s+before\b/i, 'AGENTS.md may not replace the canonical SKILL.md descriptor'],
];

export interface GlobalRuleAuditIssue {
  file: string;
  message: string;
}

export interface GlobalRuleAuditResult {
  file: string;
  metadata?: GlobalRuleMetadata;
  issues: string[];
}

export interface GlobalRuleAuditReport {
  schema_version: '2.0.0';
  status: 'passed' | 'failed' | 'error';
  rules: number;
  warnings: 0;
  issues: GlobalRuleAuditIssue[];
}

interface AuditContext {
  projectRoot: string;
  validator: ValidateFunction<GlobalRuleMetadata>;
  registry: RuleRegistry;
  sourcePolicy: SourcePolicy;
}

function normalizeModulePath(target: string): string {
  const resolved = resolve(target);
  let canonical: string;
  try {
    canonical = realpathSync(resolved);
  } catch {
    canonical = resolved;
  }
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

function isOutsideRoot(projectRoot: string, target: string): boolean {
  const rel = relative(projectRoot, target);
  if (isAbsolute(rel)) return true;
  const posixRel = rel.replace(/\\/g, '/');
  return posixRel === '..' || posixRel.startsWith('../');
}

function displayPath(projectRoot: string, path: string): string {
  return relative(projectRoot, path).replace(/\\/g, '/');
}

function hasBalancedFences(body: string): boolean {
  return (body.match(/^```/gm) ?? []).length % 2 === 0;
}

function normalizeUrl(value: string): string {
  return value.replace(/\/$/, '');
}

function validateSources(
  rulePath: string,
  metadata: GlobalRuleMetadata,
  context: AuditContext,
): string[] {
  const issues: string[] = [];
  for (const source of metadata.sources) {
    if (source.url) {
      try {
        const url = new URL(source.url);
        if (!context.sourcePolicy.allowedHosts.has(url.hostname.toLowerCase())) {
          issues.push(`unapproved source host: ${url.hostname.toLowerCase()}`);
        }
        if (context.sourcePolicy.blockedUrls.has(normalizeUrl(source.url))) {
          issues.push(`source URL is too generic: ${source.url}`);
        }
      } catch {
        // URI syntax is reported by AJV.
      }
    }
    if (source.internal_ref) {
      const target = resolveRuleReference(context.projectRoot, rulePath, source.internal_ref);
      const projectRelative = displayPath(context.projectRoot, target);
      if (isOutsideRoot(context.projectRoot, target)) {
        issues.push(`internal_ref outside project root: ${source.internal_ref}`);
      } else if (!existsSync(target)) {
        issues.push(`missing internal_ref: ${source.internal_ref}`);
      } else if (!context.sourcePolicy.internalRoots.some(root =>
        projectRelative === root || projectRelative.startsWith(`${root}/`))) {
        issues.push(`internal_ref outside approved roots: ${source.internal_ref}`);
      }
    }
  }
  return issues;
}

function validateCoordinates(metadata: GlobalRuleMetadata, context: AuditContext): string[] {
  const issues: string[] = [];
  for (const skill of metadata.coordinates_with.skills) {
    if (!context.registry.skills.has(skill)) issues.push(`unknown skill coordination target: ${skill}`);
  }
  for (const workflow of metadata.coordinates_with.workflows) {
    if (!context.registry.workflows.has(workflow)) issues.push(`unknown workflow coordination target: ${workflow}`);
  }
  for (const knowledge of metadata.coordinates_with.knowledge) {
    const target = resolve(context.projectRoot, knowledge);
    if (isOutsideRoot(context.projectRoot, target) || !existsSync(target)) {
      issues.push(`missing or outside-root knowledge target: ${knowledge}`);
    }
  }
  return issues;
}

function validateMarkdownLinks(rulePath: string, body: string, context: AuditContext): string[] {
  const issues: string[] = [];
  for (const match of body.matchAll(/\[[^\]]*\]\(([^)]+)\)/g)) {
    const raw = match[1].trim().replace(/^<|>$/g, '');
    const pathPart = raw.split('#', 1)[0];
    if (!pathPart || /^(?:https?:|mailto:)/i.test(pathPart)) continue;
    const target = resolveRuleReference(context.projectRoot, rulePath, decodeURIComponent(pathPart));
    if (isOutsideRoot(context.projectRoot, target) || !existsSync(target)) issues.push(`broken relative link: ${raw}`);
  }
  return issues;
}

function validateCommandsAndRoutes(body: string, context: AuditContext): string[] {
  const issues: string[] = [];
  const commands = new Set([...body.matchAll(/\bnpm\s+run\s+([a-z0-9:_-]+)/gi)].map(match => match[1]));
  for (const command of commands) {
    if (!context.registry.packageScripts.has(command)) issues.push(`unknown npm script: ${command}`);
  }
  const routes = new Set<string>();
  for (const match of body.matchAll(/`\/([a-z][a-z0-9-]*)`/gi)) routes.add(match[1]);
  for (const match of body.matchAll(/^\s*\|[^\n|]*\|\s*\/([a-z][a-z0-9-]*)\s*\|/gim)) routes.add(match[1]);
  for (const route of routes) {
    if (!context.registry.workflows.has(route)) issues.push(`unknown workflow route: /${route}`);
  }
  return issues;
}

export function auditGlobalRuleContent(
  file: string,
  content: string,
  projectRoot = ROOT,
  now = new Date(),
): GlobalRuleAuditResult {
  const resolvedRoot = resolve(projectRoot);
  const rulePath = resolve(resolvedRoot, '.agent', 'rules', file);
  const context: AuditContext = {
    projectRoot: resolvedRoot,
    validator: createGlobalRuleValidator(join(resolvedRoot, '.agent', 'standards', 'global-rule.schema.json')),
    registry: loadRuleRegistry(resolvedRoot),
    sourcePolicy: loadSourcePolicy(join(resolvedRoot, '.agent', 'standards')),
  };
  const issues: string[] = [];
  if (content.trim() === '') return { file, issues: ['rule input is empty'] };
  if (Buffer.byteLength(content, 'utf8') > RULE_LIMIT) issues.push(`rule exceeds ${RULE_LIMIT} bytes`);
  let parsed;
  try {
    parsed = parseGlobalRuleDocument(content, file);
  } catch (error: unknown) {
    return { file, issues: [error instanceof Error ? error.message : String(error)] };
  }
  if (Buffer.byteLength(parsed.frontmatterText, 'utf8') > FRONTMATTER_LIMIT) {
    issues.push(`frontmatter exceeds ${FRONTMATTER_LIMIT} bytes`);
  }
  if (!context.validator(parsed.frontmatter)) {
    issues.push(`global rule schema: ${schemaErrors(context.validator.errors)}`);
    return { file, issues };
  }
  const metadata = parsed.frontmatter;
  const expectedId = expectedGlobalRuleId(file);
  if (metadata.id !== expectedId) issues.push(`id must match filename: ${expectedId}`);
  if (metadata.activation === 'always_on' && metadata.trigger !== 'always_on') {
    issues.push('always_on activation requires trigger: always_on');
  }
  if (!isReviewFresh(metadata.last_reviewed, metadata.review_interval_days, now)) {
    issues.push(`review is stale for ${metadata.risk_tier} risk`);
  }
  if (metadata.review_interval_days !== REVIEW_INTERVALS[metadata.risk_tier]) {
    issues.push(`review_interval_days must be ${REVIEW_INTERVALS[metadata.risk_tier]} for ${metadata.risk_tier} risk`);
  }
  if (parsed.body.trim() === '') issues.push('rule body is empty');
  if (!hasBalancedFences(parsed.body)) issues.push('unbalanced fenced code block');
  issues.push(...validateSources(rulePath, metadata, context));
  issues.push(...validateCoordinates(metadata, context));
  issues.push(...validateMarkdownLinks(rulePath, parsed.body, context));
  issues.push(...validateCommandsAndRoutes(parsed.body, context));
  for (const [pattern, message] of FORBIDDEN) {
    if (pattern.test(parsed.body)) issues.push(message);
  }
  return { file, metadata, issues };
}

export function auditGlobalRules(projectPath = ROOT, now = new Date()): GlobalRuleAuditReport {
  const projectRoot = resolve(projectPath);
  const rulesDirectory = join(projectRoot, '.agent', 'rules');
  const standardsDirectory = join(projectRoot, '.agent', 'standards');
  if (!existsSync(projectRoot) || !statSync(projectRoot).isDirectory()) throw new Error(`Project not found: ${projectRoot}`);
  if (!existsSync(rulesDirectory)) throw new Error(`Rules directory not found: ${rulesDirectory}`);
  if (!existsSync(join(standardsDirectory, 'global-rule.schema.json'))) throw new Error('Global rule schema not found');
  if (!existsSync(join(standardsDirectory, 'source-policy.yml'))) throw new Error('Source policy not found');
  const actualFiles = readdirSync(rulesDirectory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name)
    .sort();
  const expected = new Set<string>(GLOBAL_RULE_FILES);
  const issues: GlobalRuleAuditIssue[] = [];
  const results: GlobalRuleAuditResult[] = [];
  for (const file of GLOBAL_RULE_FILES) {
    const path = join(rulesDirectory, file);
    if (!existsSync(path)) {
      issues.push({ file: `.agent/rules/${file}`, message: 'missing canonical global rule' });
      continue;
    }
    const result = auditGlobalRuleContent(file, readFileSync(path, 'utf8'), projectRoot, now);
    results.push(result);
    issues.push(...result.issues.map(message => ({ file: `.agent/rules/${file}`, message })));
  }
  for (const file of actualFiles) {
    if (!expected.has(file)) issues.push({ file: `.agent/rules/${file}`, message: 'unexpected global rule file' });
  }
  const owners = new Map<string, string>();
  for (const result of results) {
    for (const topic of result.metadata?.canonical_topics ?? []) {
      const owner = owners.get(topic);
      if (owner) issues.push({ file: `.agent/rules/${result.file}`, message: `canonical topic already owned by ${owner}: ${topic}` });
      else owners.set(topic, result.file);
    }
  }
  issues.push(...auditRuleMigrationMap(projectRoot));
  return {
    schema_version: '2.0.0',
    status: issues.length === 0 ? 'passed' : 'failed',
    rules: results.length,
    warnings: 0,
    issues,
  };
}

interface CliOptions {
  project: string;
  format: 'text' | 'json';
}

function requestedJson(args: string[]): boolean {
  return args.includes('--json')
    || args.includes('--format=json')
    || args.some((argument, index) => argument === '--format' && args[index + 1] === 'json');
}

function parseArgs(args: string[]): CliOptions {
  let project = '.';
  let projectSet = false;
  let format: 'text' | 'json' = 'text';
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--format') {
      const candidate = args[++index];
      if (candidate !== 'text' && candidate !== 'json') throw new Error('--format must be text or json');
      format = candidate;
    } else if (argument === '--format=json' || argument === '--json') {
      format = 'json';
    } else if (argument === '--format=text') {
      format = 'text';
    } else if (argument.startsWith('--format=')) {
      throw new Error('--format must be text or json');
    } else if (argument.startsWith('-')) throw new Error(`Unknown option: ${argument}`);
    else if (projectSet) throw new Error('Only one project path is supported');
    else {
      project = argument;
      projectSet = true;
    }
  }
  return { project, format };
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  let options: CliOptions;
  try {
    options = parseArgs(args);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (requestedJson(args)) {
      console.log(JSON.stringify({ schema_version: '2.0.0', status: 'error', rules: 0, warnings: 0, issues: [], message }));
    } else console.error(message);
    return 2;
  }
  try {
    const report = auditGlobalRules(options.project);
    if (options.format === 'json') console.log(JSON.stringify(report, null, 2));
    else {
      for (const issue of report.issues) console.error(`${issue.file}: ${issue.message}`);
      console.log(`Global rule audit ${report.status}: ${report.rules} rules, ${report.issues.length} issues.`);
    }
    return report.status === 'passed' ? 0 : 1;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (options.format === 'json') {
      console.log(JSON.stringify({ schema_version: '2.0.0', status: 'error', rules: 0, warnings: 0, issues: [], message }));
    } else console.error(`Global rule audit error: ${message}`);
    return 2;
  }
}

const isMain = Boolean(
  process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) process.exitCode = main();

