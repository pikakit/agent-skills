import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { relative, resolve } from 'node:path';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import { discoverSkillDocuments, parseMarkdown, type ParsedMarkdown } from './skill-docs.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');

export type RiskTier = 'critical' | 'high' | 'standard';
export type NetworkPolicy = 'deny_by_default' | 'allow_declared';

export interface SkillRoute {
  id: string;
  phases: string[];
  capabilities: string[];
  entrypoint?: string;
  when?: string[];
}

export interface WorkflowMetadata extends Record<string, unknown> {
  id: string;
  schema_version: '2.0.0';
  version: string;
  description: string;
  chain?: string;
  risk_tier: RiskTier;
  triggers: string[];
  negative_triggers: string[];
  platforms: string[];
  network_policy: NetworkPolicy;
  timeout_minutes: number;
  side_effects: string[];
  skills: { required: SkillRoute[]; conditional: SkillRoute[] };
  gates: string[];
  last_reviewed: string;
}

export interface WorkflowPhase {
  name: string;
  objective: string;
  skills: string[];
}

export interface WorkflowSpec {
  metadata: WorkflowMetadata;
  title: string;
  purpose: string;
  phases: WorkflowPhase[];
  completion: string[];
}

export interface SkillEntrypoint {
  script: string;
  network: boolean;
}

export interface SkillContract {
  id: string;
  type: 'knowledge' | 'executable' | 'hybrid';
  capabilities: Set<string>;
  entrypoints: Map<string, SkillEntrypoint>;
  descriptorPath: string;
}

export type WorkflowDocument = ParsedMarkdown<WorkflowMetadata>;

export function createWorkflowValidator(schemaPath: string): ValidateFunction<WorkflowMetadata> {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as object;
  return ajv.compile<WorkflowMetadata>(schema);
}

export function schemaErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? [])
    .map(error => `${error.instancePath || '/'} ${error.message ?? 'is invalid'}`)
    .join('; ');
}

export function parseWorkflowDocument(content: string, label: string): WorkflowDocument {
  return parseMarkdown<WorkflowMetadata>(content, label);
}

export function loadSkillRegistry(projectRoot: string): Map<string, SkillContract> {
  const skillsRoot = resolve(projectRoot, '.agent', 'skills');
  const registry = new Map<string, SkillContract>();
  for (const document of discoverSkillDocuments(skillsRoot)) {
    if (document.parseError) continue;
    const metadata = document.parsed.frontmatter.metadata;
    if (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata)) continue;
    const record = metadata as Record<string, unknown>;
    const id = typeof record.id === 'string' ? record.id : document.id;
    const capabilities = Array.isArray(record.capabilities)
      ? record.capabilities.filter((value): value is string => typeof value === 'string')
      : [];
    const rawEntrypoints = typeof record.entrypoints === 'object'
      && record.entrypoints !== null
      && !Array.isArray(record.entrypoints)
      ? record.entrypoints as Record<string, unknown>
      : {};
    const entrypoints = new Map<string, SkillEntrypoint>();
    for (const [name, value] of Object.entries(rawEntrypoints)) {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) continue;
      const candidate = value as Record<string, unknown>;
      if (typeof candidate.script === 'string' && typeof candidate.network === 'boolean') {
        entrypoints.set(name, { script: candidate.script, network: candidate.network });
      }
    }
    registry.set(id, {
      id,
      type: record.type === 'executable' || record.type === 'hybrid' ? record.type : 'knowledge',
      capabilities: new Set(capabilities),
      entrypoints,
      descriptorPath: document.path,
    });
  }
  return registry;
}

export function validateSkillRoute(
  route: SkillRoute,
  skill: SkillContract | undefined,
  projectRoot: string,
): string[] {
  if (!skill) return [`unknown skill: ${route.id}`];
  const issues: string[] = [];
  for (const capability of route.capabilities) {
    if (!skill.capabilities.has(capability)) {
      issues.push(`${route.id} does not declare capability: ${capability}`);
    }
  }
  if (route.entrypoint) {
    const entrypoint = skill.entrypoints.get(route.entrypoint);
    if (!entrypoint) issues.push(`${route.id} does not declare entrypoint: ${route.entrypoint}`);
    else {
      const script = resolve(projectRoot, entrypoint.script);
      const outside = relative(projectRoot, script).startsWith('..');
      if (outside || !existsSync(script)) issues.push(`${route.id}.${route.entrypoint} script is missing or outside project root`);
    }
  }
  return issues;
}

function contextValue(context: Record<string, unknown>, key: string): unknown {
  return key.split('.').reduce<unknown>((value, part) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined;
    return (value as Record<string, unknown>)[part];
  }, context);
}

export function matchesCondition(condition: string, context: Record<string, unknown>): boolean {
  const notEqual = condition.indexOf('!=');
  const equal = condition.indexOf('=');
  if (notEqual > 0) {
    const key = condition.slice(0, notEqual).trim();
    const expected = condition.slice(notEqual + 2).trim();
    return String(contextValue(context, key)) !== expected;
  }
  if (equal > 0) {
    const key = condition.slice(0, equal).trim();
    const expected = condition.slice(equal + 1).trim();
    return String(contextValue(context, key)) === expected;
  }
  return Boolean(contextValue(context, condition.trim()));
}

export function resolveRoutes(
  metadata: WorkflowMetadata,
  context: Record<string, unknown>,
): { selected: SkillRoute[]; skipped: SkillRoute[] } {
  const selected = [...metadata.skills.required];
  const skipped: SkillRoute[] = [];
  for (const route of metadata.skills.conditional) {
    if ((route.when ?? []).some(condition => matchesCondition(condition, context))) selected.push(route);
    else skipped.push(route);
  }
  return { selected, skipped };
}
