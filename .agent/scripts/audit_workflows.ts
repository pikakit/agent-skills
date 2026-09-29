#!/usr/bin/env node

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORKFLOW_IDS } from './workflow-catalog.ts';
import {
  createWorkflowValidator,
  loadSkillRegistry,
  parseWorkflowDocument,
  schemaErrors,
  validateSkillRoute,
  type WorkflowMetadata,
} from './utils/workflow-contract.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WORKFLOW_LIMIT = 8 * 1024;
const FORBIDDEN: Array<[RegExp, string]> = [
  [/@\[[^\]]+\]/i, 'unregistered IDE pseudo-token'],
  [/\bnotify_user\b/i, 'unregistered notify_user pseudo-interface'],
  [/\bnpx\b/i, 'npx is not offline-safe; use a local npm script'],
  [/git\s+reset\s+--hard/i, 'destructive repository reset'],
  [/git\s+clean\s+-[^\s]*f/i, 'destructive repository clean'],
  [/git\s+restore\s+\.(?:\s|$)/i, 'repository-wide restore'],
  [/\b(?:taskkill|killall|pkill)\b|Stop-Process/i, 'broad process termination'],
  [/u\{[0-9a-f]+\}/i, 'escaped Unicode text corruption'],
  [/\.agent\/skills\/knowledge-compiler\/patterns\//i, 'obsolete knowledge pattern path'],
];

export interface WorkflowAuditResult {
  file: string;
  issues: string[];
}

export interface WorkflowAuditReport {
  schema_version: '2.0.0';
  status: 'passed' | 'failed' | 'error';
  workflows: number;
  issues: Array<{ file: string; message: string }>;
}

function phasesIn(body: string): Set<string> {
  return new Set([...body.matchAll(/^\d+\. \*\*([a-z0-9-]+)\*\*:/gim)].map(match => match[1]));
}

function auditMetadata(
  file: string,
  metadata: WorkflowMetadata,
  body: string,
  projectRoot: string,
): string[] {
  const issues: string[] = [];
  const expectedId = file.replace(/\.md$/i, '');
  if (metadata.id !== expectedId) issues.push(`id must match filename: ${expectedId}`);
  const registry = loadSkillRegistry(projectRoot);
  const phases = phasesIn(body);
  const routes = [...metadata.skills.required, ...metadata.skills.conditional];
  const routeIds = new Set<string>();
  for (const route of routes) {
    if (routeIds.has(route.id)) issues.push(`duplicate skill route: ${route.id}`);
    routeIds.add(route.id);
    issues.push(...validateSkillRoute(route, registry.get(route.id), projectRoot));
    for (const phase of route.phases) {
      if (!phases.has(phase)) issues.push(`${route.id} references missing phase: ${phase}`);
    }
    if (!body.includes(`\`${route.id}\``)) issues.push(`${route.id} is declared but not used in the workflow body`);
    if (route.entrypoint) {
      const entrypoint = registry.get(route.id)?.entrypoints.get(route.entrypoint);
      if (entrypoint?.network && metadata.network_policy === 'deny_by_default') {
        issues.push(`${route.id}.${route.entrypoint} requires network but workflow denies network`);
      }
    }
  }
  if (metadata.side_effects.includes('network') && metadata.network_policy !== 'allow_declared') {
    issues.push('network side effect requires allow_declared policy');
  }
  if (metadata.side_effects.includes('deploy') && metadata.risk_tier !== 'critical') {
    issues.push('deploy side effect requires critical risk tier');
  }
  return issues;
}

export function auditWorkflowContent(
  file: string,
  content: string,
  projectRoot = ROOT,
): WorkflowAuditResult {
  const issues: string[] = [];
  if (Buffer.byteLength(content, 'utf8') > WORKFLOW_LIMIT) issues.push(`workflow exceeds ${WORKFLOW_LIMIT} bytes`);
  let parsed;
  try {
    parsed = parseWorkflowDocument(content, file);
  } catch (error: unknown) {
    return { file, issues: [error instanceof Error ? error.message : String(error)] };
  }
  const schemaPath = join(projectRoot, '.agent', 'standards', 'workflow.schema.json');
  const validate = createWorkflowValidator(schemaPath);
  if (!validate(parsed.frontmatter)) {
    issues.push(`workflow schema: ${schemaErrors(validate.errors)}`);
    return { file, issues };
  }
  if (parsed.body.trim() === '') issues.push('workflow body is empty');
  issues.push(...auditMetadata(file, parsed.frontmatter, parsed.body, projectRoot));
  for (const [pattern, message] of FORBIDDEN) {
    if (pattern.test(content)) issues.push(message);
  }
  if (!parsed.body.includes('(references/execution-protocol.md)')) {
    issues.push('missing shared execution protocol link');
  }
  return { file, issues };
}

export function auditWorkflows(projectPath: string): WorkflowAuditResult[] {
  const projectRoot = resolve(projectPath);
  const directory = join(projectRoot, '.agent', 'workflows');
  const files = readdirSync(directory)
    .filter(file => file.endsWith('.md'))
    .sort();
  if (files.length === 0) return [{ file: '<none>', issues: ['No workflow files found'] }];
  const results = files.map(file => auditWorkflowContent(
    file,
    readFileSync(join(directory, file), 'utf8'),
    projectRoot,
  ));
  const actual = new Set(files.map(file => file.replace(/\.md$/i, '')));
  for (const id of WORKFLOW_IDS) {
    if (!actual.has(id)) results.push({ file: `${id}.md`, issues: ['Missing canonical workflow'] });
  }
  for (const id of actual) {
    if (!WORKFLOW_IDS.includes(id)) {
      const result = results.find(item => item.file === `${id}.md`);
      result?.issues.push('Workflow is missing from the typed catalog');
    }
  }
  if (!existsSync(join(directory, 'references', 'execution-protocol.md'))) {
    results.push({ file: 'references/execution-protocol.md', issues: ['Missing shared execution protocol'] });
  }
  const migrationPath = join(projectRoot, '.agent', 'standards', 'workflow-migration-map.json');
  try {
    const migration = JSON.parse(readFileSync(migrationPath, 'utf8')) as {
      workflows?: unknown;
      section_mappings?: unknown;
    };
    const mapped = Array.isArray(migration.workflows)
      ? migration.workflows.filter((value): value is string => typeof value === 'string')
      : [];
    const missing = WORKFLOW_IDS.filter(id => !mapped.includes(id));
    const unknown = mapped.filter(id => !WORKFLOW_IDS.includes(id));
    const migrationIssues: string[] = [];
    if (missing.length > 0) migrationIssues.push(`missing workflow mappings: ${missing.join(', ')}`);
    if (unknown.length > 0) migrationIssues.push(`unknown workflow mappings: ${unknown.join(', ')}`);
    if (!Array.isArray(migration.section_mappings) || migration.section_mappings.length === 0) {
      migrationIssues.push('section_mappings must be a non-empty array');
    }
    if (migrationIssues.length > 0) results.push({ file: 'workflow-migration-map.json', issues: migrationIssues });
  } catch (error: unknown) {
    results.push({
      file: 'workflow-migration-map.json',
      issues: [error instanceof Error ? error.message : String(error)],
    });
  }
  return results.sort((left, right) => left.file.localeCompare(right.file));
}

function reportFor(results: WorkflowAuditResult[]): WorkflowAuditReport {
  const issues = results.flatMap(result => result.issues.map(message => ({ file: result.file, message })));
  return {
    schema_version: '2.0.0',
    status: issues.length === 0 ? 'passed' : 'failed',
    workflows: results.filter(result => result.file.endsWith('.md') && !result.file.includes('/')).length,
    issues,
  };
}

interface Options { project: string; format: 'text' | 'json' }

function parseArgs(args: string[]): Options {
  let project = '.';
  let projectSet = false;
  let format: 'text' | 'json' = 'text';
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--format') {
      const candidate = args[++index];
      if (candidate !== 'text' && candidate !== 'json') throw new Error('--format must be text or json');
      format = candidate;
    } else if (argument === '--format=json') format = 'json';
    else if (argument === '--format=text') format = 'text';
    else if (argument.startsWith('-')) throw new Error(`Unknown option: ${argument}`);
    else if (projectSet) throw new Error('Only one project path is supported');
    else {
      project = argument;
      projectSet = true;
    }
  }
  return { project, format };
}

function requestedJson(args: string[]): boolean {
  return args.includes('--format=json')
    || args.some((argument, index) => argument === '--format' && args[index + 1] === 'json');
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  let options: Options;
  try {
    options = parseArgs(args);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (requestedJson(args)) {
      console.log(JSON.stringify({ schema_version: '2.0.0', status: 'error', workflows: 0, issues: [], message }));
    } else console.error(message);
    return 2;
  }
  try {
    const results = auditWorkflows(options.project);
    const report = reportFor(results);
    if (options.format === 'json') console.log(JSON.stringify(report, null, 2));
    else {
      for (const issue of report.issues) console.error(`${issue.file}: ${issue.message}`);
      console.log(`Workflow audit ${report.status}: ${report.workflows} workflows, ${report.issues.length} issues.`);
    }
    return report.status === 'passed' ? 0 : 1;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (options.format === 'json') {
      console.log(JSON.stringify({ schema_version: '2.0.0', status: 'error', workflows: 0, issues: [], message }));
    } else console.error(`Workflow audit error: ${message}`);
    return 2;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = main();
