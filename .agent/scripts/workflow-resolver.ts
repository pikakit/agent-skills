#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import {
  createWorkflowValidator,
  declaredContextKeys,
  detectProjectContext,
  loadSkillRegistry,
  matchesCondition,
  parseWorkflowDocument,
  resolveRoutes,
  routeEntrypoints,
  schemaErrors,
  validateSkillRoute,
  type ApprovalGate,
  type EffortProfile,
  type RouteLoadMode,
  type SkillContract,
  type SkillRoute,
  type SkipReason,
  type WorkflowMetadata,
} from './utils/workflow-contract.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const EFFORT_PROFILES = new Set<EffortProfile>(['quick', 'standard', 'deep']);
const EFFORT_ORDER: EffortProfile[] = ['quick', 'standard', 'deep'];
const CICD_SUPPORTED_PAAS_PROVIDERS = new Set(['fly', 'railway', 'netlify', 'sst']);
const WORKFLOW_ID_RE = /^[a-z][a-z0-9-]*$/;
const READ_ONLY_ENTRYPOINTS = new Set([
  'check',
  'security-audit',
  'ts-hygiene',
  'wrangler-audit',
  'nextjs-audit',
  'api-audit',
  'schema-validate',
  'seo-check',
  'ux-audit',
  'mobile-audit',
  'secret-scan',
  'lint',
  'search',
  'validate-data',
]);

const KNOWLEDGE_CONTENT_DIRS = [
  'decisions',
  'concepts',
  'gotchas',
  'playbooks',
  'invariants',
  'signals',
  'adr',
  'raw-signals',
];
const AUTO_KNOWLEDGE_BUDGET_BYTES = 2048;

export type HandoffKind = 'checkpoint' | 'lesson' | 'verdict';

export interface KnowledgeContextSummary {
  bytes: number;
  selected_ids: string[];
  markdown: string;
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

function sameDirectory(left: string, right: string): boolean {
  return normalizeModulePath(left) === normalizeModulePath(right);
}

function isContainedPath(root: string, candidate: string): boolean {
  const rel = relative(resolve(root), resolve(candidate));
  if (isAbsolute(rel)) return false;
  const posixRel = rel.replace(/\\/g, '/');
  return posixRel !== '..' && !posixRel.startsWith('../');
}

export interface RecommendedCommand {
  skill: string;
  entrypoint: string;
  script: string;
  argv: string[];
  runtime_argv?: string[];
  cwd: string;
  network: boolean;
  read_only: boolean;
  load_mode: RouteLoadMode;
}

export interface ExecutionPlanPhase {
  phase: string;
  approval_gate: ApprovalGate | null;
  jit_skills: Array<{
    id: string;
    descriptor: string | null;
    source: 'project' | 'kit' | null;
    load_mode: RouteLoadMode;
    note?: string;
  }>;
  commands: RecommendedCommand[];
}

export interface Options {
  workflow: string;
  context: Record<string, unknown>;
  format: 'text' | 'json';
  project?: string;
  kitRoot?: string;
  autoContext?: boolean;
  effort?: EffortProfile;
  scope?: string[];
  changedFrom?: string;
  maxFullSkills?: number;
  withKnowledge?: boolean;
  task?: string;
}

interface CliOptions {
  mode: 'single' | 'list' | 'all' | 'schema' | 'validate_handoff';
  workflow?: string;
  context: Record<string, unknown>;
  format: 'text' | 'json';
  project?: string;
  kitRoot?: string;
  autoContext?: boolean;
  effort?: EffortProfile;
  scope: string[];
  changedFrom?: string;
  maxFullSkills?: number;
  withKnowledge?: boolean;
  task?: string;
  handoffKind?: HandoffKind;
  inputPath?: string;
}

function valueOf(raw: string): unknown {
  if (raw === 'true') return true;
  if (raw === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(raw)) return Number(raw);
  return raw;
}

function appendContextValue(context: Record<string, unknown>, key: string, value: unknown): void {
  if (!(key in context)) {
    context[key] = value;
    return;
  }
  const existing = context[key];
  if (Array.isArray(existing)) {
    if (!existing.includes(value)) existing.push(value);
  } else if (existing !== value) {
    context[key] = [existing, value];
  }
}

function mergeContexts(
  base: Record<string, unknown> | undefined,
  overrides: Record<string, unknown>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {};
  if (base) {
    for (const [key, value] of Object.entries(base)) {
      merged[key] = Array.isArray(value) ? [...value] : value;
    }
  }
  for (const [key, value] of Object.entries(overrides)) {
    const existing = merged[key];
    if (Array.isArray(existing) || Array.isArray(value)) {
      const incoming = Array.isArray(value) ? value : [value];
      for (const item of incoming) appendContextValue(merged, key, item);
    } else {
      merged[key] = value;
    }
  }
  return merged;
}

function parseEffort(candidate: string | undefined): EffortProfile {
  if (candidate && EFFORT_PROFILES.has(candidate as EffortProfile)) {
    return candidate as EffortProfile;
  }
  throw new Error('--effort must be quick, standard, or deep');
}

function parseHandoffKind(candidate: string | undefined): HandoffKind {
  if (candidate === 'checkpoint' || candidate === 'lesson' || candidate === 'verdict') return candidate;
  throw new Error('--validate-handoff must be checkpoint, lesson, or verdict');
}

function parseMaxFullSkills(candidate: string | undefined): number {
  if (!candidate || !/^[1-9]\d*$/.test(candidate.trim())) {
    throw new Error('--max-full-skills must be a positive integer');
  }
  return Number.parseInt(candidate.trim(), 10);
}

function parseArgs(args: string[]): CliOptions {
  let workflow: string | undefined;
  let list = false;
  let all = false;
  let schema = false;
  let handoffKind: HandoffKind | undefined;
  let inputPath: string | undefined;
  const context: Record<string, unknown> = {};
  let format: 'text' | 'json' = 'text';
  let project: string | undefined;
  let kitRoot: string | undefined;
  let autoContext = false;
  let effort: EffortProfile | undefined;
  const scope: string[] = [];
  let changedFrom: string | undefined;
  let maxFullSkills: number | undefined;
  let withKnowledge = false;
  let task: string | undefined;

  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === '--list') {
      list = true;
    } else if (argument === '--all') {
      all = true;
    } else if (argument === '--schema') {
      schema = true;
    } else if (argument === '--validate-handoff') {
      handoffKind = parseHandoffKind(args[++index]);
    } else if (argument.startsWith('--validate-handoff=')) {
      handoffKind = parseHandoffKind(argument.slice('--validate-handoff='.length));
    } else if (argument === '--input') {
      const candidate = args[++index];
      if (!candidate || (candidate.startsWith('--') && candidate !== '-')) {
        throw new Error('--input requires a file path or -');
      }
      inputPath = candidate;
    } else if (argument.startsWith('--input=')) {
      inputPath = argument.slice('--input='.length);
      if (!inputPath) throw new Error('--input requires a file path or -');
    } else if (argument === '--effort') {
      effort = parseEffort(args[++index]);
    } else if (argument.startsWith('--effort=')) {
      effort = parseEffort(argument.slice('--effort='.length));
    } else if (argument === '--scope') {
      const candidate = args[++index];
      if (!candidate || candidate.startsWith('--')) throw new Error('--scope requires a relative path');
      scope.push(candidate);
    } else if (argument.startsWith('--scope=')) {
      const candidate = argument.slice('--scope='.length);
      if (!candidate) throw new Error('--scope requires a relative path');
      scope.push(candidate);
    } else if (argument === '--changed-from') {
      const candidate = args[++index];
      if (!candidate || candidate.startsWith('-')) throw new Error('--changed-from requires a valid git ref');
      changedFrom = candidate;
    } else if (argument.startsWith('--changed-from=')) {
      const candidate = argument.slice('--changed-from='.length);
      if (!candidate || candidate.startsWith('-')) throw new Error('--changed-from requires a valid git ref');
      changedFrom = candidate;
    } else if (argument === '--format') {
      const candidate = args[++index];
      if (candidate !== 'text' && candidate !== 'json') throw new Error('--format must be text or json');
      format = candidate;
    } else if (argument.startsWith('--format=')) {
      const candidate = argument.slice('--format='.length);
      if (candidate !== 'text' && candidate !== 'json') throw new Error('--format must be text or json');
      format = candidate;
    } else if (argument === '--project') {
      const candidate = args[++index];
      if (!candidate || candidate.startsWith('--')) throw new Error('--project requires a directory path');
      project = candidate;
    } else if (argument.startsWith('--project=')) {
      project = argument.slice('--project='.length);
      if (!project) throw new Error('--project requires a directory path');
    } else if (argument === '--kit-root') {
      const candidate = args[++index];
      if (!candidate || candidate.startsWith('--')) throw new Error('--kit-root requires a directory path');
      kitRoot = candidate;
    } else if (argument.startsWith('--kit-root=')) {
      kitRoot = argument.slice('--kit-root='.length);
      if (!kitRoot) throw new Error('--kit-root requires a directory path');
    } else if (argument === '--auto-context') {
      autoContext = true;
    } else if (argument === '--max-full-skills') {
      maxFullSkills = parseMaxFullSkills(args[++index]);
    } else if (argument.startsWith('--max-full-skills=')) {
      maxFullSkills = parseMaxFullSkills(argument.slice('--max-full-skills='.length));
    } else if (argument === '--with-knowledge') {
      withKnowledge = true;
    } else if (argument === '--task') {
      const candidate = args[++index];
      if (!candidate || candidate.startsWith('--')) throw new Error('--task requires a non-empty task description');
      task = candidate;
    } else if (argument.startsWith('--task=')) {
      const candidate = argument.slice('--task='.length);
      if (!candidate.trim()) throw new Error('--task requires a non-empty task description');
      task = candidate;
    } else if (argument === '--context') {
      const candidate = args[++index];
      const separator = candidate?.indexOf('=') ?? -1;
      if (!candidate || separator < 1) throw new Error('--context requires key=value');
      appendContextValue(context, candidate.slice(0, separator), valueOf(candidate.slice(separator + 1)));
    } else if (argument.startsWith('--context=')) {
      const candidate = argument.slice('--context='.length);
      const separator = candidate.indexOf('=');
      if (separator < 1) throw new Error('--context requires key=value');
      appendContextValue(context, candidate.slice(0, separator), valueOf(candidate.slice(separator + 1)));
    } else if (argument === '--context-file') {
      const candidate = args[++index];
      if (!candidate) throw new Error('--context-file requires a JSON path');
      loadContextFile(candidate, context);
    } else if (argument.startsWith('--context-file=')) {
      const candidate = argument.slice('--context-file='.length);
      if (!candidate) throw new Error('--context-file requires a JSON path');
      loadContextFile(candidate, context);
    } else if (argument.startsWith('-')) {
      throw new Error(`Unknown option: ${argument}`);
    } else if (workflow) {
      throw new Error(`Unexpected extra positional argument: ${argument}`);
    } else {
      workflow = argument;
    }
  }

  const specialModes = [list, all, schema, Boolean(handoffKind)].filter(Boolean).length;
  if (specialModes > 1) {
    throw new Error('--list, --all, --schema, and --validate-handoff are mutually exclusive');
  }
  if (specialModes === 1 && workflow) {
    throw new Error('Cannot combine a workflow id with --list, --all, --schema, or --validate-handoff');
  }
  if (handoffKind && !inputPath) {
    throw new Error('--validate-handoff requires --input <file.json|->');
  }
  if (inputPath && !handoffKind) {
    throw new Error('--input is only valid with --validate-handoff');
  }
  if (specialModes === 0 && !workflow) {
    throw new Error('A workflow id is required');
  }

  const mode: CliOptions['mode'] = schema
    ? 'schema'
    : handoffKind
      ? 'validate_handoff'
      : list
        ? 'list'
        : all
          ? 'all'
          : 'single';
  return {
    mode,
    workflow,
    context,
    format,
    project,
    kitRoot,
    autoContext,
    effort,
    scope,
    changedFrom,
    maxFullSkills,
    withKnowledge,
    task,
    handoffKind,
    inputPath,
  };
}

function loadContextFile(filePath: string, context: Record<string, unknown>): void {
  const parsed: unknown = JSON.parse(readFileSync(resolve(filePath), 'utf8'));
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    throw new Error('--context-file must contain a JSON object');
  }
  for (const [key, value] of Object.entries(parsed)) {
    if (Array.isArray(value)) {
      for (const item of value) appendContextValue(context, key, item);
    } else {
      appendContextValue(context, key, value);
    }
  }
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

function displayPath(path: string, projectRoot: string, kitRoot: string): string {
  if (isContainedPath(projectRoot, path)) {
    return relative(projectRoot, path).replace(/\\/g, '/');
  }
  if (isContainedPath(kitRoot, path)) {
    return relative(kitRoot, path).replace(/\\/g, '/');
  }
  return path.replace(/\\/g, '/');
}

function resolveScriptAbsolutePath(scriptRel: string, projectRoot: string, kitRoot: string): string {
  const inProject = resolve(projectRoot, scriptRel);
  if (isContainedPath(projectRoot, inProject) && existsSync(inProject)) {
    return inProject;
  }
  const inKit = resolve(kitRoot, scriptRel);
  if (!isContainedPath(kitRoot, inKit)) {
    throw new Error(`Entrypoint script escapes root: ${scriptRel}`);
  }
  return inKit;
}

function defaultArgsForEntrypoint(entrypointName: string, projectRoot: string): string[] {
  if (entrypointName === 'knowledge') return ['status', '--root', projectRoot, '--format', 'json'];
  if (entrypointName === 'auto-preview' || entrypointName === 'preview') {
    return ['status', '--root', projectRoot, '--format', 'json'];
  }
  if (entrypointName === 'search') return ['<query>', '--root', projectRoot, '--format', 'json'];
  return ['--root', projectRoot, '--format', 'json'];
}

function normalizeRelPath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.\//, '');
}

function extractBundleRelPath(entry: unknown): string | null {
  if (typeof entry === 'string' && entry.trim()) return entry.trim();
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    const rec = entry as Record<string, unknown>;
    for (const key of ['output', 'bundle', 'file', 'path', 'runtime']) {
      const val = rec[key];
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
  }
  return null;
}

function readRuntimeManifestFromRoot(baseRoot: string, out: Map<string, string>): void {
  const manifestPath = join(baseRoot, '.agent', 'runtime', 'manifest.json');
  if (!existsSync(manifestPath)) return;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
  const record = parsed as Record<string, unknown>;

  const register = (sourceKey: string, rawBundlePath: string | null): void => {
    if (!sourceKey || !rawBundlePath) return;
    const normalizedSource = normalizeRelPath(sourceKey);
    if (out.has(normalizedSource)) return;
    const cleanBundle = normalizeRelPath(rawBundlePath);
    const candidates = [
      resolve(baseRoot, cleanBundle),
      resolve(baseRoot, '.agent', 'runtime', cleanBundle),
    ];
    for (const absPath of candidates) {
      if (isContainedPath(baseRoot, absPath) && absPath.endsWith('.mjs') && existsSync(absPath)) {
        out.set(normalizedSource, absPath);
        return;
      }
    }
  };

  const processCollection = (collection: unknown): void => {
    if (Array.isArray(collection)) {
      for (const item of collection) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const rec = item as Record<string, unknown>;
        const source = typeof rec.source === 'string'
          ? rec.source
          : typeof rec.entry === 'string'
            ? rec.entry
            : typeof rec.script === 'string'
              ? rec.script
              : '';
        register(source, extractBundleRelPath(rec));
      }
      return;
    }
    if (collection && typeof collection === 'object') {
      for (const [key, val] of Object.entries(collection as Record<string, unknown>)) {
        const rec = val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : null;
        const source = typeof rec?.source === 'string'
          ? rec.source
          : typeof rec?.entry === 'string'
            ? rec.entry
            : typeof rec?.script === 'string'
              ? rec.script
              : key;
        register(source, extractBundleRelPath(val));
      }
    }
  };

  for (const containerKey of ['bundles', 'entries', 'scripts']) {
    if (containerKey in record) processCollection(record[containerKey]);
  }
  for (const [key, val] of Object.entries(record)) {
    if (key.endsWith('.ts') && typeof val === 'string' && val.endsWith('.mjs')) {
      register(key, val);
    }
  }
}

function loadRuntimeManifest(projectRoot: string, kitRoot: string): Map<string, string> {
  const map = new Map<string, string>();
  readRuntimeManifestFromRoot(projectRoot, map);
  if (!sameDirectory(projectRoot, kitRoot)) {
    readRuntimeManifestFromRoot(kitRoot, map);
  }
  return map;
}

function resolveEntrypointArgs(
  entrypointName: string,
  argsTemplate: string[] | undefined,
  projectRoot: string,
  kitRoot: string,
): string[] {
  return argsTemplate
    ? argsTemplate.map(token => token
      .replace(/\{project\}/g, projectRoot)
      .replace(/\{root\}/g, projectRoot)
      .replace(/\{kit\}/g, kitRoot)
      .replace(/\{format\}/g, 'json'))
    : defaultArgsForEntrypoint(entrypointName, projectRoot);
}

function isEntrypointReadOnly(
  entrypointName: string,
  ep: { read_only?: boolean; args_template?: string[] },
  projectRoot: string,
  kitRoot: string,
): boolean {
  const args = resolveEntrypointArgs(entrypointName, ep.args_template, projectRoot, kitRoot);
  const isReadOnlyKnowledgeCmd = entrypointName === 'knowledge'
    && ['status', 'query', 'context'].includes(args[0] ?? '');
  return isReadOnlyKnowledgeCmd
    ? true
    : (ep.read_only ?? READ_ONLY_ENTRYPOINTS.has(entrypointName));
}

function isRouteSafelyDemotable(
  route: SkillRoute,
  skill: SkillContract | undefined,
  projectRoot: string,
  kitRoot: string,
): boolean {
  if (!skill) return false;
  const eps = routeEntrypoints(route);
  if (eps.length === 0) return false;
  return eps.every(epName => {
    const ep = skill.entrypoints.get(epName);
    return ep ? isEntrypointReadOnly(epName, ep, projectRoot, kitRoot) : false;
  });
}

function applyFullSkillBudgetCap(
  fm: WorkflowMetadata,
  selected: SkillRoute[],
  registry: Map<string, SkillContract>,
  projectRoot: string,
  kitRoot: string,
  cap: number,
): { routes: SkillRoute[]; demotedNotes: Map<string, string> } {
  const demotedNotes = new Map<string, string>();
  const fullCount = selected.filter(route => (route.load_mode ?? 'full') === 'full').length;
  if (fullCount <= cap) {
    return { routes: selected, demotedNotes };
  }
  const requiredIds = new Set(fm.skills.required.map(route => route.id));
  const routes = selected.map(route => ({ ...route }));
  let overflow = fullCount - cap;

  for (let i = routes.length - 1; i >= 0 && overflow > 0; i -= 1) {
    const route = routes[i]!;
    if (requiredIds.has(route.id)) continue;
    if ((route.load_mode ?? 'full') !== 'full') continue;
    if (!isRouteSafelyDemotable(route, registry.get(route.id), projectRoot, kitRoot)) continue;
    routes[i] = { ...route, load_mode: 'on_failure' };
    demotedNotes.set(route.id, 'budget_demoted_to_on_failure');
    overflow -= 1;
  }

  return { routes, demotedNotes };
}

function buildCommandForEntrypoint(
  route: SkillRoute,
  entrypointName: string,
  skill: SkillContract | undefined,
  projectRoot: string,
  kitRoot: string,
  runtimeManifest: Map<string, string>,
): RecommendedCommand | null {
  const ep = skill?.entrypoints.get(entrypointName);
  if (!ep) return null;
  const scriptPath = resolveScriptAbsolutePath(ep.script, projectRoot, kitRoot);
  const args = resolveEntrypointArgs(entrypointName, ep.args_template, projectRoot, kitRoot);
  const argv = scriptPath.endsWith('.ts')
    ? ['node', '--import', 'tsx', scriptPath, ...args]
    : ['node', scriptPath, ...args];
  const bundlePath = runtimeManifest.get(normalizeRelPath(ep.script));
  const runtime_argv = bundlePath ? ['node', bundlePath, ...args] : undefined;
  const readOnly = isEntrypointReadOnly(entrypointName, ep, projectRoot, kitRoot);
  return {
    skill: route.id,
    entrypoint: entrypointName,
    script: ep.script,
    argv,
    ...(runtime_argv ? { runtime_argv } : {}),
    cwd: projectRoot,
    network: ep.network,
    read_only: readOnly,
    load_mode: route.load_mode ?? 'full',
  };
}

function extractOrderedPhases(body: string, selected: SkillRoute[]): string[] {
  const phases: string[] = [];
  for (const match of body.matchAll(/^(?:\d+\.|-)\s+\*\*([a-z0-9-]+)\*\*:/gim)) {
    const phase = match[1]!;
    if (!phases.includes(phase)) phases.push(phase);
  }
  if (phases.length > 0) return phases;
  for (const route of selected) {
    for (const phase of route.phases) {
      if (!phases.includes(phase)) phases.push(phase);
    }
  }
  return phases;
}

function buildExecutionPlan(
  fm: WorkflowMetadata,
  body: string,
  selected: SkillRoute[],
  projectRoot: string,
  kitRoot: string,
  registry: Map<string, SkillContract>,
  runtimeManifest: Map<string, string>,
  demotedNotes: Map<string, string>,
): { execution_plan: ExecutionPlanPhase[]; recommended_commands: RecommendedCommand[] } {
  const orderedPhases = extractOrderedPhases(body, selected);
  const approvalByPhase = new Map<string, ApprovalGate>(
    (fm.approval_gates ?? []).map(gate => [gate.before_phase, gate]),
  );
  const seenCommands = new Set<string>();
  const recommended_commands: RecommendedCommand[] = [];

  const execution_plan: ExecutionPlanPhase[] = orderedPhases.map(phase => {
    const phaseRoutes = selected.filter(route => route.phases.includes(phase));
    const jit_skills = phaseRoutes.map(route => {
      const skill = registry.get(route.id);
      const note = demotedNotes.get(route.id);
      return {
        id: route.id,
        descriptor: skill ? displayPath(skill.descriptorPath, projectRoot, kitRoot) : null,
        source: skill?.source ?? null,
        load_mode: route.load_mode ?? 'full',
        ...(note ? { note } : {}),
      };
    });
    const commands: RecommendedCommand[] = [];
    for (const route of phaseRoutes) {
      const skill = registry.get(route.id);
      for (const epName of routeEntrypoints(route)) {
        const cmd = buildCommandForEntrypoint(route, epName, skill, projectRoot, kitRoot, runtimeManifest);
        if (!cmd) continue;
        commands.push(cmd);
        const dedupeKey = `${cmd.skill}:${cmd.entrypoint}`;
        if (!seenCommands.has(dedupeKey)) {
          seenCommands.add(dedupeKey);
          recommended_commands.push(cmd);
        }
      }
    }
    return {
      phase,
      approval_gate: approvalByPhase.get(phase) ?? null,
      jit_skills,
      commands,
    };
  });

  // Catch any selected route entrypoint whose phase wasn't parsed from markdown headings
  for (const route of selected) {
    const skill = registry.get(route.id);
    for (const epName of routeEntrypoints(route)) {
      const dedupeKey = `${route.id}:${epName}`;
      if (seenCommands.has(dedupeKey)) continue;
      const cmd = buildCommandForEntrypoint(route, epName, skill, projectRoot, kitRoot, runtimeManifest);
      if (cmd) {
        seenCommands.add(dedupeKey);
        recommended_commands.push(cmd);
      }
    }
  }

  return { execution_plan, recommended_commands };
}

function routeOutput(
  route: SkillRoute,
  projectRoot: string,
  kitRoot: string,
  registry: Map<string, SkillContract>,
  note?: string,
) {
  const skill = registry.get(route.id);
  const resolvedEntrypoints = routeEntrypoints(route)
    .map(name => {
      const entry = skill?.entrypoints.get(name);
      return entry ? { name, ...entry } : null;
    })
    .filter((item): item is { name: string; script: string; network: boolean; read_only?: boolean; args_template?: string[] } => item !== null);
  return {
    id: route.id,
    phases: route.phases,
    capabilities: route.capabilities,
    descriptor: skill ? displayPath(skill.descriptorPath, projectRoot, kitRoot) : null,
    source: skill?.source ?? null,
    load_mode: route.load_mode ?? 'full',
    min_effort: route.min_effort ?? null,
    ...(note ? { note } : {}),
    entrypoint: resolvedEntrypoints[0] ?? null,
    entrypoints: resolvedEntrypoints,
    conditions: route.when ?? [],
  };
}

function loadWorkflowMetadata(
  workflowId: string,
  projectRoot: string,
  kitRoot: string,
  validate: ReturnType<typeof createWorkflowValidator>,
): {
  fm: WorkflowMetadata;
  body: string;
  resolverMode: 'local_kit' | 'external_kit_project_descriptor' | 'external_kit_fallback';
  warnings: string[];
} {
  if (!WORKFLOW_ID_RE.test(workflowId)) {
    throw new Error(`Invalid workflow id: "${workflowId}" (must match /^[a-z][a-z0-9-]*$/)`);
  }
  const projectWorkflowPath = join(projectRoot, '.agent', 'workflows', `${workflowId}.md`);
  const kitWorkflowPath = join(kitRoot, '.agent', 'workflows', `${workflowId}.md`);
  const isLocalKit = sameDirectory(projectRoot, kitRoot);

  const warnings: string[] = [];
  let workflowPath = kitWorkflowPath;
  let resolverMode: 'local_kit' | 'external_kit_project_descriptor' | 'external_kit_fallback' = isLocalKit
    ? 'local_kit'
    : 'external_kit_fallback';

  if (!isLocalKit && existsSync(projectWorkflowPath)) {
    try {
      const candidate = parseWorkflowDocument(readFileSync(projectWorkflowPath, 'utf8'), projectWorkflowPath);
      if (candidate.frontmatter.schema_version === '2.0.0' && validate(candidate.frontmatter)) {
        workflowPath = projectWorkflowPath;
        resolverMode = 'external_kit_project_descriptor';
      } else {
        warnings.push(`project workflow ".agent/workflows/${workflowId}.md" is not schema v2.0.0; resolved using kit descriptor`);
      }
    } catch {
      warnings.push(`project workflow ".agent/workflows/${workflowId}.md" could not be parsed as schema v2.0.0; resolved using kit descriptor`);
    }
  }

  const parsed = parseWorkflowDocument(readFileSync(workflowPath, 'utf8'), workflowPath);
  if (!validate(parsed.frontmatter)) throw new Error(`Workflow schema: ${schemaErrors(validate.errors)}`);
  if (parsed.frontmatter.id !== workflowId) throw new Error(`Workflow id mismatch: ${parsed.frontmatter.id}`);
  return { fm: parsed.frontmatter, body: parsed.body, resolverMode, warnings };
}

function discoverWorkflowIds(projectRoot: string, kitRoot: string, validate: ReturnType<typeof createWorkflowValidator>): string[] {
  const ids = new Set<string>();
  const kitDir = join(kitRoot, '.agent', 'workflows');
  if (existsSync(kitDir)) {
    for (const entry of readdirSync(kitDir, { withFileTypes: true })) {
      if (entry.isFile() && entry.name.endsWith('.md')) ids.add(entry.name.slice(0, -3));
    }
  }
  if (!sameDirectory(projectRoot, kitRoot)) {
    const projectDir = join(projectRoot, '.agent', 'workflows');
    if (existsSync(projectDir)) {
      for (const entry of readdirSync(projectDir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
        const id = entry.name.slice(0, -3);
        if (ids.has(id)) continue;
        try {
          const parsed = parseWorkflowDocument(readFileSync(join(projectDir, entry.name), 'utf8'), join(projectDir, entry.name));
          if (parsed.frontmatter.schema_version === '2.0.0' && validate(parsed.frontmatter) && parsed.frontmatter.id === id) {
            ids.add(id);
          }
        } catch {
          // Ignore legacy/invalid project-only workflows during discovery.
        }
      }
    }
  }
  return [...ids].sort((left, right) => left.localeCompare(right));
}

function resolveChangedPaths(projectRoot: string, gitRef: string): string[] {
  if (!gitRef || gitRef.startsWith('-')) {
    throw new Error(`Invalid --changed-from git ref: "${gitRef}"`);
  }
  try {
    const output = execFileSync('git', ['diff', '--name-only', gitRef], {
      cwd: projectRoot,
      encoding: 'utf8',
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return output
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(Boolean);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to resolve --changed-from "${gitRef}": ${message}`);
  }
}

function computeScopePaths(projectRoot: string, options: { scope?: string[]; changedFrom?: string }): string[] {
  const paths: string[] = [...(options.scope ?? [])];
  if (options.changedFrom) {
    paths.push(...resolveChangedPaths(projectRoot, options.changedFrom));
  }
  return [...new Set(paths.map(item => item.trim()).filter(Boolean))];
}

function resolveEffectiveEffort(
  fm: WorkflowMetadata,
  requestedEffort: EffortProfile | undefined,
  clampIfUnsupported: boolean,
  warnings: string[],
): EffortProfile {
  const supported = fm.effort_profiles ?? [];
  if (requestedEffort) {
    if (supported.length > 0 && !supported.includes(requestedEffort)) {
      if (!clampIfUnsupported) {
        throw new Error(
          `Effort "${requestedEffort}" is not supported by workflow "${fm.id}" (supported: ${supported.join(', ')})`,
        );
      }
      const fallback = EFFORT_ORDER.find(level => supported.includes(level)) ?? supported[0]!;
      warnings.push(`Effort "${requestedEffort}" is not supported by workflow "${fm.id}"; clamped to "${fallback}" in --all mode.`);
      return fallback;
    }
    return requestedEffort;
  }
  if (supported.includes('standard')) return 'standard';
  return supported[0] ?? 'standard';
}

function directoryHasActiveMarkdown(dir: string): boolean {
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) return true;
      if (entry.isDirectory() && directoryHasActiveMarkdown(join(dir, entry.name))) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function hasActiveKnowledgeMarkdown(projectRoot: string): boolean {
  const knowledgeRoot = join(projectRoot, '.agent', 'knowledge');
  if (!existsSync(knowledgeRoot)) return false;
  return KNOWLEDGE_CONTENT_DIRS.some(dirName => {
    const candidate = join(knowledgeRoot, dirName);
    return existsSync(candidate) && directoryHasActiveMarkdown(candidate);
  });
}

function deriveWorkspaceName(projectRoot: string): string {
  const pkgPath = join(projectRoot, 'package.json');
  if (existsSync(pkgPath)) {
    try {
      const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: unknown };
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        return parsed.name.trim();
      }
    } catch {
      // Fallback to directory basename.
    }
  }
  return basename(projectRoot) || 'workspace';
}

function firstStringValue(value: unknown): string | undefined {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    const hit = value.find((item): item is string => typeof item === 'string' && item.trim().length > 0);
    return hit?.trim();
  }
  return undefined;
}

function stringListValue(value: unknown): string[] | undefined {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (Array.isArray(value)) {
    const list = value
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map(item => item.trim());
    return list.length > 0 ? list : undefined;
  }
  return undefined;
}

async function buildAutoKnowledgeContext(
  projectRoot: string,
  workflowId: string,
  taskQuery: string,
  detectedContext?: Record<string, unknown>,
  budgetBytes = AUTO_KNOWLEDGE_BUDGET_BYTES,
): Promise<KnowledgeContextSummary | null> {
  if (!hasActiveKnowledgeMarkdown(projectRoot)) return null;
  const query = taskQuery.trim();
  if (!query) return null;
  try {
    const [{ loadKnowledgeIndex }, { buildContextPack }] = await Promise.all([
      import('../skills/knowledge-compiler/scripts/retrieval/loader.ts'),
      import('../skills/knowledge-compiler/scripts/retrieval/context-pack.ts'),
    ]);
    const knowledgeRoot = join(projectRoot, '.agent', 'knowledge');
    const index = await loadKnowledgeIndex(knowledgeRoot);
    const platform = process.platform === 'win32'
      ? 'windows'
      : process.platform === 'darwin'
        ? 'macos'
        : 'linux';
    const language = firstStringValue(detectedContext?.language);
    const runtime = firstStringValue(detectedContext?.runtime);
    const frameworks = stringListValue(detectedContext?.framework);
    const pack = buildContextPack(index, {
      query,
      byteBudget: budgetBytes,
      context: {
        schema_version: '1.0.0',
        workspace: deriveWorkspaceName(projectRoot),
        task: query,
        workflow: workflowId,
        platform,
        ...(language ? { language } : {}),
        ...(runtime ? { runtime } : {}),
        ...(frameworks ? { frameworks } : {}),
        budget_bytes: budgetBytes,
      },
    });
    return {
      bytes: pack.byteLength,
      selected_ids: pack.selected.map(item => item.id),
      markdown: pack.text,
    };
  } catch {
    return null;
  }
}

function resolveWorkflowWithSharedResources(
  options: Options,
  projectRoot: string,
  kitRoot: string,
  validate: ReturnType<typeof createWorkflowValidator>,
  registry: Map<string, SkillContract>,
  runtimeManifest: Map<string, string>,
  precomputedProjectContext?: Record<string, unknown>,
  clampEffort = false,
) {
  if (options.maxFullSkills !== undefined && (!Number.isInteger(options.maxFullSkills) || options.maxFullSkills < 1)) {
    throw new Error('--max-full-skills must be a positive integer');
  }
  const { fm, body, resolverMode, warnings } = loadWorkflowMetadata(options.workflow, projectRoot, kitRoot, validate);
  const resolvedEffort = resolveEffectiveEffort(fm, options.effort, clampEffort, warnings);

  const scopePaths = precomputedProjectContext
    ? []
    : computeScopePaths(projectRoot, { scope: options.scope, changedFrom: options.changedFrom });
  const shouldDetect = Boolean(options.autoContext || scopePaths.length > 0 || precomputedProjectContext);

  const detectedContext: Record<string, unknown> | undefined = shouldDetect
    ? {
      ...(precomputedProjectContext ?? detectProjectContext(projectRoot, scopePaths.length > 0 ? { scopePaths } : undefined)),
      risk: fm.risk_tier,
      timeout_long: fm.timeout_minutes >= 60,
    }
    : undefined;
  const effectiveContext = mergeContexts(detectedContext, options.context);

  const knownKeys = declaredContextKeys(fm);
  for (const key of Object.keys(options.context)) {
    if (!knownKeys.has(key)) {
      warnings.push(`unknown context key "${key}" for workflow "${options.workflow}" (declared keys: ${[...knownKeys].sort().join(', ') || 'none'})`);
    }
  }

  const { selected: rawSelected, skipped, skippedReasons } = resolveRoutes(fm, effectiveContext, { effort: resolvedEffort });
  const issues = rawSelected.flatMap(route => validateSkillRoute(route, registry.get(route.id), projectRoot, kitRoot));
  if (issues.length > 0) throw new Error(issues.join('; '));

  const effectiveFullSkillCap = options.maxFullSkills ?? (resolvedEffort === 'quick' ? 3 : undefined);
  const { routes: selected, demotedNotes } = effectiveFullSkillCap !== undefined
    ? applyFullSkillBudgetCap(fm, rawSelected, registry, projectRoot, kitRoot, effectiveFullSkillCap)
    : { routes: rawSelected, demotedNotes: new Map<string, string>() };

  if (fm.execution_mode === 'deployment' && effectiveContext.provider !== undefined && effectiveContext.provider !== null) {
    const rawProviders = effectiveContext.provider;
    const providerValues = (Array.isArray(rawProviders) ? rawProviders : [rawProviders])
      .map(value => String(value).trim())
      .filter(Boolean);
    const selectedIds = new Set(selected.map(route => route.id));
    const selectedConditionals = fm.skills.conditional.filter(route => selectedIds.has(route.id));
    const contextWithoutProvider = { ...effectiveContext, provider: undefined };
    for (const providerVal of providerValues) {
      const contextWithProvider = { ...effectiveContext, provider: providerVal };
      const matchedByRoute = selectedConditionals.some(route =>
        (route.when ?? []).some(condition =>
          matchesCondition(condition, contextWithProvider) && !matchesCondition(condition, contextWithoutProvider)));
      const coveredByCicdPaas = CICD_SUPPORTED_PAAS_PROVIDERS.has(providerVal) && selectedIds.has('cicd-pipeline');
      if (!matchedByRoute && !coveredByCicdPaas) {
        warnings.push(`Provider "${providerVal}" has no dedicated deploy skill route in workflow "${fm.id}"; generic cicd-pipeline fallback will be used.`);
      }
    }
  }

  const { execution_plan, recommended_commands } = buildExecutionPlan(
    fm,
    body,
    selected,
    projectRoot,
    kitRoot,
    registry,
    runtimeManifest,
    demotedNotes,
  );

  return {
    schema_version: '1.0.0',
    status: 'passed',
    resolver_mode: resolverMode,
    workflow: options.workflow,
    effort: resolvedEffort,
    contract: {
      tier: fm.tier ?? null,
      kind: fm.kind ?? 'pipeline',
      execution_mode: fm.execution_mode ?? null,
      effort_profiles: fm.effort_profiles ?? [],
      risk_tier: fm.risk_tier,
      network_policy: fm.network_policy,
      timeout_minutes: fm.timeout_minutes,
      side_effects: fm.side_effects,
      gates: fm.gates,
      approval_gates: fm.approval_gates ?? [],
      platforms: fm.platforms,
      last_reviewed: fm.last_reviewed,
      review_interval_days: fm.review_interval_days ?? null,
    },
    ...(detectedContext ? { detected_context: detectedContext } : {}),
    warnings,
    selected: selected.map(route => routeOutput(route, projectRoot, kitRoot, registry, demotedNotes.get(route.id))),
    skipped: skipped.map(route => ({
      ...routeOutput(route, projectRoot, kitRoot, registry),
      reason: (skippedReasons.get(route.id) ?? 'condition_not_met') as SkipReason,
    })),
    execution_plan,
    recommended_commands,
  };
}

function loadValidator(kitRoot: string) {
  // Always validate workflows using the kit's v2.0.0 schema so an external consumer repo with an
  // older workflow.schema.json never crashes fallback resolution.
  const schemaPath = join(kitRoot, '.agent', 'standards', 'workflow.schema.json');
  return createWorkflowValidator(schemaPath);
}

const handoffValidatorCache = new Map<string, ValidateFunction>();

const HANDOFF_SCHEMA_FILES: Record<HandoffKind, string> = {
  checkpoint: 'checkpoint-ledger.schema.json',
  lesson: 'candidate-lesson.schema.json',
  verdict: 'verifier-verdict.schema.json',
};

function loadHandoffValidator(kind: HandoffKind, kitRoot: string): ValidateFunction {
  const filename = HANDOFF_SCHEMA_FILES[kind];
  const schemaPath = join(kitRoot, '.agent', 'standards', filename);
  const cached = handoffValidatorCache.get(schemaPath);
  if (cached) return cached;
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as object;
  const validator = ajv.compile(schema);
  handoffValidatorCache.set(schemaPath, validator);
  return validator;
}

export function validateHandoffPayload(
  kind: HandoffKind,
  payload: unknown,
  kitRoot = KIT_ROOT,
): {
  schema_version: '1.0.0';
  status: 'passed' | 'failed';
  mode: 'validate_handoff';
  kind: HandoffKind;
  errors: string[];
} {
  const validate = loadHandoffValidator(kind, resolve(kitRoot));
  const valid = validate(payload);
  const errors = valid
    ? []
    : (validate.errors ?? []).map(error => `${error.instancePath || '/'} ${error.message ?? 'is invalid'}`);
  return {
    schema_version: '1.0.0',
    status: valid ? 'passed' : 'failed',
    mode: 'validate_handoff',
    kind,
    errors,
  };
}

export function buildResolverSchema(): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://pikakit.com/schemas/workflow-resolver-tool-v1.json',
    title: 'PikaKit Workflow Resolver Tool Contract',
    tool_name: 'workflow_resolve',
    description: 'Deterministically resolve PikaKit workflows, effort-gated JIT skill routes, and phase-ordered executable commands.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        mode: { enum: ['single', 'list', 'all', 'schema', 'validate_handoff'], default: 'single' },
        workflow: { type: 'string', pattern: '^[a-z][a-z0-9-]*$' },
        effort: { enum: ['quick', 'standard', 'deep'] },
        auto_context: { type: 'boolean', default: true },
        context: { type: 'object', additionalProperties: true },
        scope: { type: 'array', items: { type: 'string', minLength: 1 } },
        changed_from: { type: 'string', minLength: 1 },
        project: { type: 'string', minLength: 1 },
        kit_root: { type: 'string', minLength: 1 },
        max_full_skills: { type: 'integer', minimum: 1 },
        with_knowledge: { type: 'boolean', default: false },
        task: { type: 'string', minLength: 1 },
        handoff_kind: { enum: ['checkpoint', 'lesson', 'verdict'] },
        input: { type: 'string', minLength: 1 },
        format: { enum: ['json', 'text'], default: 'json' },
      },
    },
    outputSchema: {
      type: 'object',
      required: ['schema_version', 'status'],
      properties: {
        schema_version: { const: '1.0.0' },
        status: { enum: ['passed', 'failed', 'error'] },
        mode: { enum: ['single', 'list', 'all', 'schema', 'validate_handoff'] },
        count: { type: 'integer', minimum: 0 },
        kind: { enum: ['checkpoint', 'lesson', 'verdict'] },
        errors: { type: 'array', items: { type: 'string' } },
        workflows: { type: 'array' },
        results: { type: 'array' },
        message: { type: 'string' },
        resolver_mode: { enum: ['local_kit', 'external_kit_project_descriptor', 'external_kit_fallback'] },
        workflow: { type: 'string' },
        effort: { enum: ['quick', 'standard', 'deep'] },
        contract: { type: 'object' },
        detected_context: { type: 'object' },
        knowledge_context: {
          type: ['object', 'null'],
          properties: {
            bytes: { type: 'integer', minimum: 0 },
            selected_ids: { type: 'array', items: { type: 'string' } },
            markdown: { type: 'string' },
          },
        },
        warnings: { type: 'array', items: { type: 'string' } },
        selected: {
          type: 'array',
          items: {
            type: 'object',
            required: ['id', 'phases', 'capabilities', 'load_mode'],
            properties: {
              id: { type: 'string' },
              phases: { type: 'array', items: { type: 'string' } },
              capabilities: { type: 'array', items: { type: 'string' } },
              descriptor: { type: ['string', 'null'] },
              source: { enum: ['project', 'kit', null] },
              load_mode: { enum: ['full', 'on_failure'] },
              min_effort: { enum: ['quick', 'standard', 'deep', null] },
              note: { type: 'string' },
              entrypoints: { type: 'array' },
            },
          },
        },
        skipped: {
          type: 'array',
          items: {
            type: 'object',
            required: ['id', 'reason'],
            properties: {
              id: { type: 'string' },
              reason: { enum: ['condition_not_met', 'effort_below_minimum'] },
            },
          },
        },
        execution_plan: {
          type: 'array',
          items: {
            type: 'object',
            required: ['phase', 'approval_gate', 'jit_skills', 'commands'],
            properties: {
              phase: { type: 'string' },
              approval_gate: { type: ['object', 'null'] },
              jit_skills: { type: 'array' },
              commands: { type: 'array' },
            },
          },
        },
        recommended_commands: {
          type: 'array',
          items: {
            type: 'object',
            required: ['skill', 'entrypoint', 'script', 'argv', 'cwd', 'network', 'read_only', 'load_mode'],
            properties: {
              skill: { type: 'string' },
              entrypoint: { type: 'string' },
              script: { type: 'string' },
              argv: { type: 'array', items: { type: 'string' } },
              runtime_argv: { type: 'array', items: { type: 'string' } },
              cwd: { type: 'string' },
              network: { type: 'boolean' },
              read_only: { type: 'boolean' },
              load_mode: { enum: ['full', 'on_failure'] },
            },
          },
        },
      },
    },
  };
}

export function resolveWorkflow(options: Options, defaultProjectRoot = KIT_ROOT) {
  const kitRoot = resolve(options.kitRoot ?? KIT_ROOT);
  const projectRoot = resolve(options.project ?? defaultProjectRoot);
  const validate = loadValidator(kitRoot);
  const registry = loadSkillRegistry(projectRoot, kitRoot);
  const runtimeManifest = loadRuntimeManifest(projectRoot, kitRoot);
  return resolveWorkflowWithSharedResources(options, projectRoot, kitRoot, validate, registry, runtimeManifest);
}

export async function resolveWorkflowAsync(options: Options, defaultProjectRoot = KIT_ROOT) {
  const kitRoot = resolve(options.kitRoot ?? KIT_ROOT);
  const projectRoot = resolve(options.project ?? defaultProjectRoot);
  const validate = loadValidator(kitRoot);
  const registry = loadSkillRegistry(projectRoot, kitRoot);
  const runtimeManifest = loadRuntimeManifest(projectRoot, kitRoot);
  const result = resolveWorkflowWithSharedResources(options, projectRoot, kitRoot, validate, registry, runtimeManifest);
  if (!options.withKnowledge) return result;
  const { fm } = loadWorkflowMetadata(options.workflow, projectRoot, kitRoot, validate);
  const knowledge_context = await buildAutoKnowledgeContext(
    projectRoot,
    options.workflow,
    options.task?.trim() || fm.description,
    result.detected_context,
    AUTO_KNOWLEDGE_BUDGET_BYTES,
  );
  return {
    ...result,
    knowledge_context,
  };
}

export function listWorkflows(
  options: { project?: string; kitRoot?: string } = {},
  defaultProjectRoot = KIT_ROOT,
) {
  const kitRoot = resolve(options.kitRoot ?? KIT_ROOT);
  const projectRoot = resolve(options.project ?? defaultProjectRoot);
  const validate = loadValidator(kitRoot);
  const ids = discoverWorkflowIds(projectRoot, kitRoot, validate);
  const workflows = ids.map(id => {
    const { fm } = loadWorkflowMetadata(id, projectRoot, kitRoot, validate);
    return {
      id: fm.id,
      tier: fm.tier ?? null,
      kind: fm.kind ?? 'pipeline',
      execution_mode: fm.execution_mode ?? null,
      effort_profiles: fm.effort_profiles ?? [],
      risk_tier: fm.risk_tier,
      declared_context_keys: [...declaredContextKeys(fm)].sort((a, b) => a.localeCompare(b)),
      description: fm.description,
      required_skills: fm.skills.required.map(route => route.id),
      conditional_skills: fm.skills.conditional.map(route => route.id),
    };
  });
  return {
    schema_version: '1.0.0' as const,
    status: 'passed' as const,
    mode: 'list' as const,
    count: workflows.length,
    workflows,
  };
}

export function resolveAllWorkflows(
  options: Omit<Options, 'workflow'>,
  defaultProjectRoot = KIT_ROOT,
) {
  const kitRoot = resolve(options.kitRoot ?? KIT_ROOT);
  const projectRoot = resolve(options.project ?? defaultProjectRoot);
  const validate = loadValidator(kitRoot);
  const registry = loadSkillRegistry(projectRoot, kitRoot);
  const runtimeManifest = loadRuntimeManifest(projectRoot, kitRoot);
  const ids = discoverWorkflowIds(projectRoot, kitRoot, validate);
  const scopePaths = computeScopePaths(projectRoot, { scope: options.scope, changedFrom: options.changedFrom });
  const shouldDetect = Boolean(options.autoContext || scopePaths.length > 0);
  const projectContext = shouldDetect
    ? detectProjectContext(projectRoot, scopePaths.length > 0 ? { scopePaths } : undefined)
    : undefined;

  const workflows = ids.map(id => resolveWorkflowWithSharedResources(
    { ...options, workflow: id },
    projectRoot,
    kitRoot,
    validate,
    registry,
    runtimeManifest,
    projectContext,
    true,
  ));

  return {
    schema_version: '1.0.0' as const,
    status: 'passed' as const,
    mode: 'all' as const,
    count: workflows.length,
    ...(projectContext ? { detected_context: projectContext } : {}),
    workflows,
  };
}

export async function resolveAllWorkflowsAsync(
  options: Omit<Options, 'workflow'>,
  defaultProjectRoot = KIT_ROOT,
) {
  const combined = resolveAllWorkflows(options, defaultProjectRoot);
  if (!options.withKnowledge) return combined;
  const projectRoot = resolve(options.project ?? defaultProjectRoot);
  const knowledge_context = await buildAutoKnowledgeContext(
    projectRoot,
    'all',
    options.task?.trim() || 'project architecture conventions and verified lessons',
    combined.detected_context,
    AUTO_KNOWLEDGE_BUDGET_BYTES,
  );
  return {
    ...combined,
    knowledge_context,
  };
}

function readHandoffInput(inputPath: string): unknown {
  const raw = (inputPath === '-'
    ? readFileSync(0, 'utf8')
    : readFileSync(resolve(inputPath), 'utf8')).replace(/^\uFEFF/, '');
  if (raw.trim() === '') throw new Error('Handoff input is empty');
  return JSON.parse(raw) as unknown;
}

function printSingleResultText(
  result: ReturnType<typeof resolveWorkflow> & { knowledge_context?: KnowledgeContextSummary | null },
): void {
  console.log(`Workflow ${result.workflow} (${result.resolver_mode}, effort=${result.effort}, risk=${result.contract.risk_tier}): ${result.selected.length} selected, ${result.skipped.length} skipped.`);
  for (const warning of result.warnings) console.error(`WARN: ${warning}`);
  for (const route of result.selected) {
    const epText = route.entrypoints.length > 0
      ? ` [${route.entrypoints.map(item => `${item.name}: ${item.script}`).join(', ')}]`
      : '';
    const modeText = route.load_mode === 'on_failure'
      ? ` (on_failure${route.note ? `, ${route.note}` : ''})`
      : '';
    console.log(`SELECTED ${route.id}${modeText}${epText} -> ${route.phases.join(', ')}`);
  }
  for (const route of result.skipped) console.log(`SKIPPED ${route.id} -> ${route.reason}`);
  if (result.knowledge_context) {
    console.log(`KNOWLEDGE_CONTEXT ${result.knowledge_context.bytes}B [${result.knowledge_context.selected_ids.join(', ') || 'none'}]`);
  }
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 | Promise<0 | 1 | 2> {
  let options: CliOptions;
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
    if (options.mode === 'schema') {
      console.log(JSON.stringify(buildResolverSchema(), null, 2));
      return 0;
    }

    if (options.mode === 'validate_handoff') {
      const payload = readHandoffInput(options.inputPath!);
      const report = validateHandoffPayload(options.handoffKind!, payload, options.kitRoot ?? KIT_ROOT);
      if (options.format === 'json') {
        console.log(JSON.stringify(report, null, 2));
      } else if (report.status === 'passed') {
        console.log(`Handoff (${report.kind}) passed schema validation.`);
      } else {
        for (const err of report.errors) console.error(`ERROR: ${err}`);
        console.error(`Handoff (${report.kind}) failed with ${report.errors.length} schema issue(s).`);
      }
      return report.status === 'passed' ? 0 : 1;
    }

    if (options.mode === 'list') {
      const listing = listWorkflows({ project: options.project, kitRoot: options.kitRoot });
      if (options.format === 'json') console.log(JSON.stringify(listing, null, 2));
      else {
        console.log(`Workflows (${listing.count}):`);
        for (const item of listing.workflows) {
          const keys = item.declared_context_keys.length > 0 ? item.declared_context_keys.join(', ') : 'none';
          console.log(`- ${item.id} (tier=${item.tier ?? 'none'}, mode=${item.execution_mode ?? 'none'}, risk=${item.risk_tier}) keys=[${keys}]`);
        }
      }
      return 0;
    }

    if (options.mode === 'all') {
      const allOptions: Omit<Options, 'workflow'> = {
        context: options.context,
        format: options.format,
        project: options.project,
        kitRoot: options.kitRoot,
        autoContext: options.autoContext,
        effort: options.effort,
        scope: options.scope,
        changedFrom: options.changedFrom,
        maxFullSkills: options.maxFullSkills,
        withKnowledge: options.withKnowledge,
        task: options.task,
      };
      if (options.withKnowledge) {
        return resolveAllWorkflowsAsync(allOptions).then(combined => {
          if (options.format === 'json') console.log(JSON.stringify(combined, null, 2));
          else {
            console.log(`Resolved ${combined.count} workflows:`);
            for (const item of combined.workflows) {
              const selectedIds = item.selected.map(route => route.id).join(', ');
              console.log(`- ${item.workflow} (effort=${item.effort}, tier=${item.contract.tier ?? 'none'}, mode=${item.contract.execution_mode ?? 'none'}, risk=${item.contract.risk_tier}): ${item.selected.length} selected, ${item.skipped.length} skipped [${selectedIds}]`);
              for (const warning of item.warnings) console.error(`WARN [${item.workflow}]: ${warning}`);
            }
          }
          return 0 as const;
        }).catch((error: unknown) => {
          const message = error instanceof Error ? error.message : String(error);
          if (options.format === 'json') {
            console.log(JSON.stringify({ schema_version: '1.0.0', status: 'error', workflow: null, message }));
          } else console.error(message);
          return 2 as const;
        });
      }
      const combined = resolveAllWorkflows(allOptions);
      if (options.format === 'json') console.log(JSON.stringify(combined, null, 2));
      else {
        console.log(`Resolved ${combined.count} workflows:`);
        for (const item of combined.workflows) {
          const selectedIds = item.selected.map(route => route.id).join(', ');
          console.log(`- ${item.workflow} (effort=${item.effort}, tier=${item.contract.tier ?? 'none'}, mode=${item.contract.execution_mode ?? 'none'}, risk=${item.contract.risk_tier}): ${item.selected.length} selected, ${item.skipped.length} skipped [${selectedIds}]`);
          for (const warning of item.warnings) console.error(`WARN [${item.workflow}]: ${warning}`);
        }
      }
      return 0;
    }

    const singleOptions: Options = {
      workflow: options.workflow!,
      context: options.context,
      format: options.format,
      project: options.project,
      kitRoot: options.kitRoot,
      autoContext: options.autoContext,
      effort: options.effort,
      scope: options.scope,
      changedFrom: options.changedFrom,
      maxFullSkills: options.maxFullSkills,
      withKnowledge: options.withKnowledge,
      task: options.task,
    };

    if (options.withKnowledge) {
      return resolveWorkflowAsync(singleOptions).then(result => {
        if (options.format === 'json') console.log(JSON.stringify(result, null, 2));
        else printSingleResultText(result);
        return 0 as const;
      }).catch((error: unknown) => {
        const message = error instanceof Error ? error.message : String(error);
        if (options.format === 'json') {
          console.log(JSON.stringify({ schema_version: '1.0.0', status: 'error', workflow: options.workflow ?? null, message }));
        } else console.error(message);
        return 2 as const;
      });
    }

    const result = resolveWorkflow(singleOptions);
    if (options.format === 'json') console.log(JSON.stringify(result, null, 2));
    else printSingleResultText(result);
    return 0;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (options.format === 'json') {
      console.log(JSON.stringify({ schema_version: '1.0.0', status: 'error', workflow: options.workflow ?? null, message }));
    } else console.error(message);
    return 2;
  }
}

const isMain = Boolean(
  process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) {
  Promise.resolve(main()).then(code => {
    process.exitCode = code;
  }).catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  });
}
