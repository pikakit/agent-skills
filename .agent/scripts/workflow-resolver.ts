#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createWorkflowValidator,
  loadSkillRegistry,
  parseWorkflowDocument,
  resolveRoutes,
  schemaErrors,
  validateSkillRoute,
  type SkillRoute,
} from './utils/workflow-contract.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

interface Options {
  workflow: string;
  context: Record<string, unknown>;
  format: 'text' | 'json';
}

function valueOf(raw: string): unknown {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

function parseArgs(args: string[]): Options {
  const workflow = args.shift();
  if (!workflow || workflow.startsWith('-')) throw new Error('A workflow id is required');
  const context: Record<string, unknown> = {};
  let format: 'text' | 'json' = 'text';
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--format') {
      const candidate = args[++index];
      if (candidate !== 'text' && candidate !== 'json') throw new Error('--format must be text or json');
      format = candidate;
    } else if (argument.startsWith('--format=')) {
      const candidate = argument.slice('--format='.length);
      if (candidate !== 'text' && candidate !== 'json') throw new Error('--format must be text or json');
      format = candidate;
    } else if (argument === '--context') {
      const candidate = args[++index];
      const separator = candidate?.indexOf('=') ?? -1;
      if (!candidate || separator < 1) throw new Error('--context requires key=value');
      context[candidate.slice(0, separator)] = valueOf(candidate.slice(separator + 1));
    } else if (argument === '--context-file') {
      const candidate = args[++index];
      if (!candidate) throw new Error('--context-file requires a JSON path');
      const parsed: unknown = JSON.parse(readFileSync(resolve(candidate), 'utf8'));
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error('--context-file must contain a JSON object');
      }
      Object.assign(context, parsed);
    } else throw new Error(`Unknown option: ${argument}`);
  }
  return { workflow, context, format };
}

function requestsJson(args: string[]): boolean {
  return args.some((argument, index) =>
    argument === '--format=json'
    || (argument === '--format' && args[index + 1] === 'json'));
}

function requestedWorkflow(args: string[]): string | null {
  const candidate = args[0];
  return candidate && !candidate.startsWith('-') ? candidate : null;
}

function routeOutput(route: SkillRoute, projectRoot: string, registry: ReturnType<typeof loadSkillRegistry>) {
  const skill = registry.get(route.id);
  const entrypoint = route.entrypoint ? skill?.entrypoints.get(route.entrypoint) : undefined;
  return {
    id: route.id,
    phases: route.phases,
    capabilities: route.capabilities,
    descriptor: skill ? relative(projectRoot, skill.descriptorPath).replace(/\\/g, '/') : null,
    entrypoint: entrypoint ? { name: route.entrypoint, ...entrypoint } : null,
    conditions: route.when ?? [],
  };
}

export function resolveWorkflow(options: Options, projectRoot = ROOT) {
  const workflowPath = join(projectRoot, '.agent', 'workflows', `${options.workflow}.md`);
  const parsed = parseWorkflowDocument(readFileSync(workflowPath, 'utf8'), workflowPath);
  const validate = createWorkflowValidator(join(projectRoot, '.agent', 'standards', 'workflow.schema.json'));
  if (!validate(parsed.frontmatter)) throw new Error(`Workflow schema: ${schemaErrors(validate.errors)}`);
  if (parsed.frontmatter.id !== options.workflow) throw new Error(`Workflow id mismatch: ${parsed.frontmatter.id}`);
  const registry = loadSkillRegistry(projectRoot);
  const { selected, skipped } = resolveRoutes(parsed.frontmatter, options.context);
  const issues = selected.flatMap(route => validateSkillRoute(route, registry.get(route.id), projectRoot));
  if (issues.length > 0) throw new Error(issues.join('; '));
  return {
    schema_version: '1.0.0',
    status: 'passed',
    workflow: options.workflow,
    selected: selected.map(route => routeOutput(route, projectRoot, registry)),
    skipped: skipped.map(route => ({ ...routeOutput(route, projectRoot, registry), reason: 'condition_not_met' })),
  };
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  let options: Options;
  try {
    options = parseArgs([...args]);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (requestsJson(args)) {
      console.log(JSON.stringify({
        schema_version: '1.0.0',
        status: 'error',
        workflow: requestedWorkflow(args),
        message,
      }));
    } else console.error(message);
    return 2;
  }
  try {
    const result = resolveWorkflow(options);
    if (options.format === 'json') console.log(JSON.stringify(result, null, 2));
    else {
      console.log(`Workflow ${result.workflow}: ${result.selected.length} selected, ${result.skipped.length} skipped.`);
      for (const route of result.selected) console.log(`SELECTED ${route.id} -> ${route.phases.join(', ')}`);
      for (const route of result.skipped) console.log(`SKIPPED ${route.id} -> condition_not_met`);
    }
    return 0;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (options.format === 'json') {
      console.log(JSON.stringify({ schema_version: '1.0.0', status: 'error', workflow: options.workflow, message }));
    } else console.error(message);
    return 2;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) process.exitCode = main();
