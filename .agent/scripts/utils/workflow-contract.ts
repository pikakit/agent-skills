import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import { parse as parseYaml } from 'yaml';
import { discoverSkillDocuments, parseMarkdown, type ParsedMarkdown } from './skill-docs.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');

export type RiskTier = 'critical' | 'high' | 'standard';
export type NetworkPolicy = 'deny_by_default' | 'allow_declared';
export type WorkflowTier = 'core' | 'domain' | 'meta';
export type WorkflowKind = 'pipeline' | 'modes';
export type ExecutionMode = 'advisory' | 'verification' | 'mutation' | 'service' | 'deployment';
export type EffortProfile = 'quick' | 'standard' | 'deep';
export type RouteLoadMode = 'full' | 'on_failure';
export type SkipReason = 'condition_not_met' | 'effort_below_minimum';

export type ConditionExpr =
  | string
  | {
    all?: ConditionExpr[];
    any?: ConditionExpr[];
    not?: ConditionExpr;
  };

export interface ApprovalGate {
  before_phase: string;
  requires: string;
}

export interface SkillRoute {
  id: string;
  phases: string[];
  capabilities: string[];
  entrypoint?: string;
  entrypoints?: string[];
  when?: ConditionExpr[];
  min_effort?: EffortProfile;
  load_mode?: RouteLoadMode;
}

export interface WorkflowMetadata extends Record<string, unknown> {
  id: string;
  schema_version: '2.0.0';
  version: string;
  description: string;
  tier?: WorkflowTier;
  kind?: WorkflowKind;
  execution_mode?: ExecutionMode;
  effort_profiles?: EffortProfile[];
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
  approval_gates?: ApprovalGate[];
  last_reviewed: string;
  review_interval_days?: number;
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
  rollbackNote?: string;
}

export interface SkillEntrypoint {
  script: string;
  network: boolean;
  read_only?: boolean;
  args_template?: string[];
}

export interface SkillContract {
  id: string;
  type: 'knowledge' | 'executable' | 'hybrid';
  capabilities: Set<string>;
  entrypoints: Map<string, SkillEntrypoint>;
  platforms: string[];
  descriptorPath: string;
  source: 'project' | 'kit';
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

export function routeEntrypoints(route: SkillRoute): string[] {
  const names: string[] = [];
  for (const name of route.entrypoints ?? []) {
    if (!names.includes(name)) names.push(name);
  }
  if (route.entrypoint && !names.includes(route.entrypoint)) {
    names.push(route.entrypoint);
  }
  return names;
}

function canonicalFsPath(target: string): string {
  const resolved = resolve(target);
  let canonical: string;
  try {
    canonical = realpathSync(resolved);
  } catch {
    canonical = resolved;
  }
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

function isContainedPath(root: string, candidate: string, allowEqual = true): boolean {
  const rel = relative(resolve(root), resolve(candidate));
  if (isAbsolute(rel)) return false;
  const posixRel = rel.replace(/\\/g, '/');
  if (posixRel === '..' || posixRel.startsWith('../')) return false;
  if (!allowEqual && posixRel === '') return false;
  return true;
}

export function loadSkillRegistry(projectRoot: string, kitRoot?: string): Map<string, SkillContract> {
  const sameRoot = kitRoot ? canonicalFsPath(kitRoot) === canonicalFsPath(projectRoot) : true;
  const roots = kitRoot && !sameRoot
    ? [resolve(kitRoot), resolve(projectRoot)]
    : [resolve(projectRoot)];
  const registry = new Map<string, SkillContract>();
  for (const root of roots) {
    const skillsRoot = resolve(root, '.agent', 'skills');
    if (!existsSync(skillsRoot)) continue;
    for (const document of discoverSkillDocuments(skillsRoot)) {
      if (document.parseError) continue;
      const metadata = document.parsed.frontmatter.metadata;
      if (typeof metadata !== 'object' || metadata === null || Array.isArray(metadata)) continue;
      const record = metadata as Record<string, unknown>;
      // When merging a consumer project over kitRoot, skip legacy non-v2 skill descriptors so
      // they never shadow schema-v2 contracts from the kit.
      if (kitRoot && canonicalFsPath(root) !== canonicalFsPath(kitRoot) && record.schema_version !== '2.0.0') continue;
      const id = typeof record.id === 'string' ? record.id : document.id;
      const capabilities = Array.isArray(record.capabilities)
        ? record.capabilities.filter((value): value is string => typeof value === 'string')
        : [];
      const platforms = Array.isArray(record.platforms)
        ? record.platforms.filter((value): value is string => typeof value === 'string')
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
          const entry: SkillEntrypoint = { script: candidate.script, network: candidate.network };
          if (typeof candidate.read_only === 'boolean') entry.read_only = candidate.read_only;
          if (
            Array.isArray(candidate.args_template)
            && candidate.args_template.every((item): item is string => typeof item === 'string' && item.length > 0)
          ) {
            entry.args_template = candidate.args_template;
          }
          entrypoints.set(name, entry);
        }
      }
      const source: 'project' | 'kit' = canonicalFsPath(root) === canonicalFsPath(projectRoot) ? 'project' : 'kit';
      registry.set(id, {
        id,
        type: record.type === 'executable' || record.type === 'hybrid' ? record.type : 'knowledge',
        capabilities: new Set(capabilities),
        entrypoints,
        platforms,
        descriptorPath: document.path,
        source,
      });
    }
  }
  return registry;
}

export function validateSkillRoute(
  route: SkillRoute,
  skill: SkillContract | undefined,
  projectRoot: string,
  kitRoot?: string,
): string[] {
  if (!skill) return [`unknown skill: ${route.id}`];
  const issues: string[] = [];
  for (const capability of route.capabilities) {
    if (!skill.capabilities.has(capability)) {
      issues.push(`${route.id} does not declare capability: ${capability}`);
    }
  }
  const sameRoot = kitRoot ? canonicalFsPath(kitRoot) === canonicalFsPath(projectRoot) : true;
  const searchRoots = kitRoot && !sameRoot
    ? [resolve(projectRoot), resolve(kitRoot)]
    : [resolve(projectRoot)];
  for (const entrypointName of routeEntrypoints(route)) {
    const entrypoint = skill.entrypoints.get(entrypointName);
    if (!entrypoint) {
      issues.push(`${route.id} does not declare entrypoint: ${entrypointName}`);
      continue;
    }
    const found = searchRoots.some(root => {
      const script = resolve(root, entrypoint.script);
      return isContainedPath(root, script) && existsSync(script);
    });
    if (!found) {
      issues.push(`${route.id}.${entrypointName} script is missing or outside project root`);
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

function isTruthyContextValue(actual: unknown): boolean {
  if (actual === undefined || actual === null || actual === false) return false;
  if (Array.isArray(actual)) return actual.some(item => isTruthyContextValue(item));
  if (typeof actual === 'string') {
    const normalized = actual.trim().toLowerCase();
    return normalized !== '' && normalized !== 'false' && normalized !== '0';
  }
  return Boolean(actual);
}

function matchAtomicString(clause: string, context: Record<string, unknown>): boolean {
  const trimmed = clause.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('!')) {
    const innerKey = trimmed.slice(1).trim();
    const actual = contextValue(context, innerKey);
    if (actual === undefined) return false;
    return !isTruthyContextValue(actual);
  }
  const notEqual = trimmed.indexOf('!=');
  const equal = trimmed.indexOf('=');
  if (notEqual > 0 && (equal === -1 || notEqual < equal)) {
    const key = trimmed.slice(0, notEqual).trim();
    const expected = trimmed.slice(notEqual + 2).trim();
    const actual = contextValue(context, key);
    // Fail-closed: unobserved context never satisfies a negation check.
    if (actual === undefined || actual === null) return false;
    if (Array.isArray(actual)) {
      return actual.length > 0 && !actual.some(item => String(item) === expected);
    }
    return String(actual) !== expected;
  }
  if (equal > 0) {
    const key = trimmed.slice(0, equal).trim();
    const expected = trimmed.slice(equal + 1).trim();
    const actual = contextValue(context, key);
    if (actual === undefined || actual === null) return false;
    if (Array.isArray(actual)) {
      return actual.some(item => String(item) === expected);
    }
    return String(actual) === expected;
  }
  return isTruthyContextValue(contextValue(context, trimmed));
}

export function matchesCondition(condition: ConditionExpr, context: Record<string, unknown>): boolean {
  if (typeof condition === 'string') {
    if (condition.includes('||')) {
      return condition.split('||').some(branch => matchesCondition(branch.trim(), context));
    }
    if (condition.includes('&&')) {
      return condition.split('&&').every(part => matchAtomicString(part, context));
    }
    return matchAtomicString(condition, context);
  }
  if (condition.all && !condition.all.every(item => matchesCondition(item, context))) return false;
  if (condition.any && !condition.any.some(item => matchesCondition(item, context))) return false;
  if (condition.not && matchesCondition(condition.not, context)) return false;
  return Boolean(condition.all || condition.any || condition.not);
}

export function formatCondition(condition: ConditionExpr): string {
  if (typeof condition === 'string') return `\`${condition}\``;
  const parts: string[] = [];
  if (condition.all) parts.push(`(${condition.all.map(formatCondition).join(' AND ')})`);
  if (condition.any) parts.push(`(${condition.any.map(formatCondition).join(' OR ')})`);
  if (condition.not) parts.push(`NOT ${formatCondition(condition.not)}`);
  return parts.join(' AND ');
}

function collectConditionKeys(condition: ConditionExpr, keys: Set<string>): void {
  if (typeof condition === 'string') {
    for (const part of condition.split(/&&|\|\|/)) {
      const trimmed = part.trim().replace(/^!/, '');
      const notEqual = trimmed.indexOf('!=');
      const equal = trimmed.indexOf('=');
      let key = trimmed;
      if (notEqual > 0 && (equal === -1 || notEqual < equal)) key = trimmed.slice(0, notEqual).trim();
      else if (equal > 0) key = trimmed.slice(0, equal).trim();
      if (key) keys.add(key);
    }
    return;
  }
  for (const item of condition.all ?? []) collectConditionKeys(item, keys);
  for (const item of condition.any ?? []) collectConditionKeys(item, keys);
  if (condition.not) collectConditionKeys(condition.not, keys);
}

export function declaredContextKeys(metadata: WorkflowMetadata): Set<string> {
  const keys = new Set<string>();
  for (const route of metadata.skills.conditional) {
    for (const condition of route.when ?? []) collectConditionKeys(condition, keys);
  }
  return keys;
}

const EFFORT_RANK: Record<EffortProfile, number> = {
  quick: 0,
  standard: 1,
  deep: 2,
};

export function resolveRoutes(
  metadata: WorkflowMetadata,
  context: Record<string, unknown>,
  options?: { effort?: EffortProfile },
): {
  selected: SkillRoute[];
  skipped: SkillRoute[];
  skippedReasons: Map<string, SkipReason>;
} {
  const effort = options?.effort;
  const selected: SkillRoute[] = [];
  const skipped: SkillRoute[] = [];
  const skippedReasons = new Map<string, SkipReason>();

  for (const route of metadata.skills.required) {
    if (route.min_effort && effort && EFFORT_RANK[effort] < EFFORT_RANK[route.min_effort]) {
      skipped.push(route);
      skippedReasons.set(route.id, 'effort_below_minimum');
    } else {
      selected.push(route);
    }
  }

  for (const route of metadata.skills.conditional) {
    const matched = (route.when ?? []).some(condition => matchesCondition(condition, context));
    if (!matched) {
      skipped.push(route);
      skippedReasons.set(route.id, 'condition_not_met');
    } else if (route.min_effort && effort && EFFORT_RANK[effort] < EFFORT_RANK[route.min_effort]) {
      skipped.push(route);
      skippedReasons.set(route.id, 'effort_below_minimum');
    } else {
      selected.push(route);
    }
  }

  return { selected, skipped, skippedReasons };
}

function addSetValue(target: Record<string, unknown>, key: string, value: string): void {
  const existing = target[key];
  if (Array.isArray(existing)) {
    if (!existing.includes(value)) existing.push(value);
  } else if (existing === undefined) {
    target[key] = [value];
  } else if (String(existing) !== value) {
    target[key] = [existing, value];
  }
}

function hasAnyFile(root: string, candidates: string[]): boolean {
  return candidates.some(candidate => existsSync(join(root, candidate)));
}

function hasRootExtension(root: string, ext: string): boolean {
  try {
    return readdirSync(root, { withFileTypes: true }).some(entry => entry.isFile() && entry.name.endsWith(ext));
  } catch {
    return false;
  }
}

function hasExpoAppConfig(root: string): boolean {
  const appJsonPath = join(root, 'app.json');
  if (!existsSync(appJsonPath)) return false;
  try {
    const parsed = JSON.parse(readFileSync(appJsonPath, 'utf8')) as unknown;
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) && 'expo' in parsed;
  } catch {
    return false;
  }
}

const NODE_BACKEND_DEPS = [
  'express', 'fastify', 'koa', '@hono/node-server', '@nestjs/core',
  'next', 'nuxt', '@remix-run/node',
  'prisma', '@prisma/client', 'drizzle-orm', 'pg', 'mysql2', 'better-sqlite3', 'mongoose', 'ioredis',
  '@modelcontextprotocol/sdk', 'ws', 'socket.io',
];

const EDGE_COMPAT_API_DEPS = ['hono', 'elysia'];

const JS_API_DEPS = [
  'express', 'fastify', 'koa', 'hono', '@nestjs/core',
  'elysia', '@trpc/server', 'graphql', '@apollo/server', 'graphql-yoga',
];

const BROWSER_BUNDLER_DEPS = ['vite', 'parcel', 'webpack', 'react-scripts'];

const DATABASE_DEPS = [
  'prisma', '@prisma/client', 'drizzle-orm', 'pg', 'better-sqlite3', 'mongoose',
  '@supabase/supabase-js', '@neondatabase/serverless', '@libsql/client', 'convex', 'kysely',
];

const AUTH_DEPS = [
  'next-auth', '@clerk/nextjs', 'lucia', 'passport', 'jsonwebtoken', '@auth/core', 'better-auth',
];

const AI_SDK_DEPS = [
  'ai', '@ai-sdk/openai', '@ai-sdk/anthropic', '@ai-sdk/google',
  'openai', '@anthropic-ai/sdk', '@google/genai', '@google/generative-ai',
  '@openai/agents', '@mastra/core', 'langchain', '@langchain/core',
];

const PYTHON_MANIFEST_FILES = ['pyproject.toml', 'requirements.txt', 'setup.py', 'Pipfile'];
const PYTHON_AI_DEPS = [
  'openai', 'anthropic', 'google-genai', 'google-adk', 'langchain',
  'langchain-core', 'langgraph', 'pydantic-ai', 'litellm', 'llama-index',
];
const PYTHON_API_DEPS = ['fastapi', 'django', 'flask', 'starlette', 'litestar'];
const PYTHON_MCP_DEPS = ['mcp', 'fastmcp'];
const PYTHON_DB_DEPS = [
  'sqlalchemy', 'alembic', 'sqlmodel', 'psycopg', 'psycopg2', 'psycopg2-binary', 'asyncpg', 'tortoise-orm',
];
const PYTHON_TEST_DEPS = ['pytest'];

const WRANGLER_CONFIG_FILES = [
  'wrangler.toml', 'wrangler.json', 'wrangler.jsonc',
  'worker/wrangler.toml', 'worker/wrangler.json', 'worker/wrangler.jsonc',
];

const SEO_MARKER_FILES = [
  'app/layout.tsx', 'src/app/layout.tsx',
  'robots.txt', 'public/robots.txt',
  'sitemap.xml', 'public/sitemap.xml',
  'app/sitemap.ts', 'src/app/sitemap.ts',
  'app/robots.ts', 'src/app/robots.ts',
];

const DESIGN_TOKEN_FILES = [
  'tailwind.config.js', 'tailwind.config.ts', 'tailwind.config.cjs', 'tailwind.config.mjs',
  'design-system', 'src/styles/tokens.css', 'styles/tokens.css',
];
const KNOWLEDGE_CATEGORY_DIRS = [
  'decisions', 'concepts', 'gotchas', 'playbooks', 'invariants', 'signals', 'adr', 'raw-signals',
];

function directoryHasMarkdown(directory: string): boolean {
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.isSymbolicLink()) continue;
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) return true;
      if (entry.isDirectory() && directoryHasMarkdown(join(directory, entry.name))) return true;
    }
  } catch {
    return false;
  }
  return false;
}

function hasActiveKnowledgeArtifacts(root: string): boolean {
  const knowledgeRoot = join(root, '.agent', 'knowledge');
  if (!existsSync(knowledgeRoot)) return false;
  return KNOWLEDGE_CATEGORY_DIRS.some(category => {
    const dir = join(knowledgeRoot, category);
    return existsSync(dir) && directoryHasMarkdown(dir);
  });
}

const MONOREPO_MARKER_FILES = ['pnpm-workspace.yaml', 'turbo.json', 'nx.json', 'lerna.json'];
const COMMON_MONOREPO_PARENTS = ['apps', 'packages', 'services', 'workers'];
const IGNORED_WORKSPACE_DIRS = new Set([
  'node_modules', '.git', 'dist', 'build', 'coverage', '.next', '.nuxt', '.svelte-kit', '.turbo', '.cache',
]);
const CHILD_MANIFEST_MARKERS = [
  'package.json', 'wrangler.toml', 'wrangler.json', 'wrangler.jsonc',
  'worker/wrangler.toml', 'worker/wrangler.json', 'worker/wrangler.jsonc',
  'prisma/schema.prisma', 'schema.prisma',
  'drizzle.config.ts', 'drizzle.config.js', 'drizzle.config.mjs', 'drizzle.config.cjs',
  'go.mod', 'Cargo.toml', 'pyproject.toml', 'requirements.txt', 'deno.json', 'deno.jsonc', 'bunfig.toml',
  'fly.toml', 'railway.json', 'railway.toml', 'netlify.toml', 'sst.config.ts', 'vercel.json',
];
const MAX_WORKSPACE_MANIFESTS = 25;

function pythonDepRegex(deps: string[]): RegExp {
  const escaped = deps.map(dep => dep.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  return new RegExp(`(?<![a-z0-9_-])(?:${escaped})(?![a-z0-9_-])`, 'i');
}

const PYTHON_AI_RE = pythonDepRegex(PYTHON_AI_DEPS);
const PYTHON_ADK_RE = pythonDepRegex(['google-adk']);
const PYTHON_API_RE = pythonDepRegex(PYTHON_API_DEPS);
const PYTHON_MCP_RE = pythonDepRegex(PYTHON_MCP_DEPS);
const PYTHON_DB_RE = pythonDepRegex(PYTHON_DB_DEPS);
const PYTHON_TEST_RE = pythonDepRegex(PYTHON_TEST_DEPS);

interface PackageJsonShape {
  bin?: string | Record<string, string>;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  scripts?: Record<string, string>;
  workspaces?: string[] | { packages?: string[] };
}

function readPackageJson(dir: string): PackageJsonShape | null {
  const pkgPath = join(dir, 'package.json');
  if (!existsSync(pkgPath)) return null;
  try {
    const parsed = JSON.parse(readFileSync(pkgPath, 'utf8')) as unknown;
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return null;
    return parsed as PackageJsonShape;
  } catch {
    return null;
  }
}

function extractWorkspaceConfig(root: string, rootPkg: PackageJsonShape | null): {
  isMonorepo: boolean;
  patterns: string[];
} {
  let isMonorepo = hasAnyFile(root, MONOREPO_MARKER_FILES);
  const patterns: string[] = [];

  if (rootPkg?.workspaces) {
    const raw = Array.isArray(rootPkg.workspaces)
      ? rootPkg.workspaces
      : Array.isArray(rootPkg.workspaces.packages)
        ? rootPkg.workspaces.packages
        : [];
    const valid = raw.filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
    if (valid.length > 0) {
      isMonorepo = true;
      patterns.push(...valid);
    }
  }

  const pnpmWorkspacePath = join(root, 'pnpm-workspace.yaml');
  if (existsSync(pnpmWorkspacePath)) {
    isMonorepo = true;
    try {
      const parsed = parseYaml(readFileSync(pnpmWorkspacePath, 'utf8')) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const packages = (parsed as { packages?: unknown }).packages;
        if (Array.isArray(packages)) {
          for (const item of packages) {
            if (typeof item === 'string' && item.trim()) patterns.push(item.trim());
          }
        }
      }
    } catch {
      // Malformed pnpm-workspace.yaml still flags monorepo via file presence.
    }
  }

  return { isMonorepo, patterns };
}

function isInsideRoot(root: string, candidate: string): boolean {
  return isContainedPath(root, candidate, false);
}

function listImmediateSubdirs(directory: string): string[] {
  try {
    const dirs: string[] = [];
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || IGNORED_WORKSPACE_DIRS.has(entry.name)) continue;
      const fullPath = join(directory, entry.name);
      if (entry.isDirectory()) {
        dirs.push(fullPath);
      } else if (entry.isSymbolicLink()) {
        try {
          if (statSync(fullPath).isDirectory()) dirs.push(fullPath);
        } catch {
          // Ignore broken or inaccessible symlink.
        }
      }
    }
    return dirs.sort((a, b) => a.localeCompare(b));
  } catch {
    return [];
  }
}

function discoverChildWorkspaceDirs(root: string, patterns: string[]): string[] {
  const candidates = new Set<string>();
  const addIfBoundedDir = (candidate: string): void => {
    const resolved = resolve(candidate);
    if (!isInsideRoot(root, resolved)) return;
    const rel = relative(root, resolved).replace(/\\/g, '/');
    const depth = rel.split('/').filter(Boolean).length;
    if (depth < 1 || depth > 2) return;
    try {
      if (statSync(resolved).isDirectory()) candidates.add(resolved);
    } catch {
      // Ignore unreadable or missing workspace path.
    }
  };

  for (const rawPattern of patterns) {
    const normalized = rawPattern.trim().replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, '');
    if (!normalized || normalized.startsWith('!')) continue;
    if (!normalized.includes('*')) {
      addIfBoundedDir(join(root, normalized));
      continue;
    }
    const stripped = normalized.replace(/\/\*\*$/, '/*');
    if (stripped === '*') {
      for (const child of listImmediateSubdirs(root)) addIfBoundedDir(child);
      continue;
    }
    const starSlash = stripped.indexOf('/*');
    if (starSlash > 0 && stripped.slice(starSlash) === '/*') {
      const parent = join(root, stripped.slice(0, starSlash));
      if (isInsideRoot(root, parent) && existsSync(parent)) {
        for (const child of listImmediateSubdirs(parent)) addIfBoundedDir(child);
      }
    }
  }

  for (const parentName of COMMON_MONOREPO_PARENTS) {
    const parent = join(root, parentName);
    if (!existsSync(parent)) continue;
    for (const child of listImmediateSubdirs(parent)) addIfBoundedDir(child);
  }

  return [...candidates]
    .sort((a, b) => a.localeCompare(b))
    .filter(dir => hasAnyFile(dir, CHILD_MANIFEST_MARKERS))
    .slice(0, MAX_WORKSPACE_MANIFESTS);
}

function inspectPackageJson(
  dir: string,
  pkg: PackageJsonShape,
  detected: Record<string, unknown>,
  options: { isMonorepoRoot: boolean; hasAlternateJsRuntime: boolean; hasCloudflareConfig: boolean },
): void {
  const deps = new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
  ]);
  const hasNodeBackendDep = NODE_BACKEND_DEPS.some(dep => deps.has(dep));
  const hasEdgeCompatApiDep = EDGE_COMPAT_API_DEPS.some(dep => deps.has(dep));
  const hasBrowserBundler = BROWSER_BUNDLER_DEPS.some(dep => deps.has(dep));
  const hasNodeBin = Boolean(pkg.bin && (typeof pkg.bin === 'string' || Object.keys(pkg.bin).length > 0));
  const hasNodeServerDir = hasAnyFile(dir, ['server', 'api']);
  const isCloudflareOnly = !hasNodeBackendDep
    && !hasNodeBin
    && !hasNodeServerDir
    && (options.hasCloudflareConfig || deps.has('wrangler') || deps.has('@cloudflare/workers-types'));
  const isWorkspaceWrapperOnly = options.isMonorepoRoot
    && !hasNodeBackendDep
    && !hasNodeBin
    && !hasNodeServerDir
    && Object.keys(pkg.dependencies ?? {}).length === 0;

  if (
    hasNodeBackendDep
    || hasNodeBin
    || hasNodeServerDir
    || (hasEdgeCompatApiDep && !isCloudflareOnly && !options.hasAlternateJsRuntime)
    || (!hasBrowserBundler && !isCloudflareOnly && !options.hasAlternateJsRuntime && !isWorkspaceWrapperOnly)
  ) {
    addSetValue(detected, 'runtime', 'node');
  }
  if (deps.has('typescript')) addSetValue(detected, 'language', 'typescript');
  if (deps.has('react') || deps.has('react-dom')) {
    addSetValue(detected, 'framework', 'react');
    detected.has_ui = true;
  }
  if (deps.has('next')) {
    addSetValue(detected, 'framework', 'nextjs');
    detected.has_ui = true;
    detected.has_seo = true;
  }
  if (deps.has('vite')) {
    addSetValue(detected, 'framework', 'vite');
  }
  if (deps.has('astro')) {
    addSetValue(detected, 'framework', 'astro');
    detected.has_ui = true;
    detected.has_seo = true;
  }
  if (deps.has('@sveltejs/kit')) {
    addSetValue(detected, 'framework', 'sveltekit');
    detected.has_ui = true;
    detected.has_seo = true;
  }
  if (deps.has('nuxt')) {
    addSetValue(detected, 'framework', 'nuxt');
    detected.has_ui = true;
    detected.has_seo = true;
  }
  if (deps.has('@remix-run/react') || deps.has('react-router')) {
    addSetValue(detected, 'framework', 'remix');
    detected.has_ui = true;
    detected.has_seo = true;
  }
  if (deps.has('@tanstack/react-start')) {
    addSetValue(detected, 'framework', 'tanstack-start');
    detected.has_ui = true;
  }
  if (deps.has('vue') || deps.has('svelte')) {
    detected.has_ui = true;
  }
  if (deps.has('tailwindcss') || deps.has('@tailwindcss/vite') || deps.has('@tailwindcss/postcss')) {
    addSetValue(detected, 'styling', 'tailwind');
  }
  if (deps.has('react-native') || deps.has('expo') || deps.has('@capacitor/core')) {
    detected.has_mobile = true;
  }
  if (JS_API_DEPS.some(dep => deps.has(dep))) {
    detected.has_api = true;
  }
  if (DATABASE_DEPS.some(dep => deps.has(dep))) {
    detected.has_database = true;
    detected.has_schema = true;
  }
  if (AUTH_DEPS.some(dep => deps.has(dep))) {
    detected.auth = true;
  }
  if (deps.has('@playwright/test') || deps.has('playwright') || deps.has('cypress')) {
    addSetValue(detected, 'test', 'e2e');
    detected.tests = true;
  }
  if (deps.has('vitest') || deps.has('jest') || deps.has('mocha') || pkg.scripts?.test) {
    addSetValue(detected, 'test', 'unit');
    detected.tests = true;
  }
  if (deps.has('@modelcontextprotocol/sdk')) {
    detected.has_mcp = true;
  }
  if (AI_SDK_DEPS.some(dep => deps.has(dep))) {
    detected.has_ai = true;
  }
}

function inspectDirectoryMarkers(dir: string, detected: Record<string, unknown>, isRoot: boolean): {
  hasAlternateJsRuntime: boolean;
  hasCloudflareConfig: boolean;
} {
  if (hasAnyFile(dir, ['tsconfig.json', 'tsconfig.app.json', 'tsconfig.base.json'])) {
    addSetValue(detected, 'language', 'typescript');
  }

  let hasAlternateJsRuntime = false;
  if (hasAnyFile(dir, ['bun.lock', 'bun.lockb', 'bunfig.toml'])) {
    addSetValue(detected, 'runtime', 'bun');
    hasAlternateJsRuntime = true;
  }
  if (hasAnyFile(dir, ['deno.json', 'deno.jsonc'])) {
    addSetValue(detected, 'runtime', 'deno');
    hasAlternateJsRuntime = true;
  }
  if (hasAnyFile(dir, ['go.mod'])) {
    addSetValue(detected, 'language', 'go');
    addSetValue(detected, 'runtime', 'go');
  }
  if (hasAnyFile(dir, ['Cargo.toml'])) {
    addSetValue(detected, 'language', 'rust');
    addSetValue(detected, 'runtime', 'rust');
  }

  const existingPythonManifests = PYTHON_MANIFEST_FILES.filter(candidate => existsSync(join(dir, candidate)));
  if (existingPythonManifests.length > 0) {
    addSetValue(detected, 'runtime', 'python');
    addSetValue(detected, 'language', 'python');
    if (hasAnyFile(dir, ['tests'])) {
      addSetValue(detected, 'test', 'unit');
      detected.tests = true;
    }
    for (const manifest of existingPythonManifests) {
      const manifestPath = join(dir, manifest);
      try {
        const content = readFileSync(manifestPath, 'utf8');
        if (PYTHON_AI_RE.test(content)) detected.has_ai = true;
        if (PYTHON_ADK_RE.test(content)) addSetValue(detected, 'framework', 'google-adk');
        if (PYTHON_API_RE.test(content)) detected.has_api = true;
        if (PYTHON_MCP_RE.test(content)) detected.has_mcp = true;
        if (PYTHON_DB_RE.test(content)) {
          detected.has_database = true;
          detected.has_schema = true;
        }
        if (PYTHON_TEST_RE.test(content)) {
          addSetValue(detected, 'test', 'unit');
          detected.tests = true;
        }
      } catch {
        // Ignore unreadable Python manifest.
      }
    }
  }

  if (
    hasAnyFile(dir, [
      'prisma/schema.prisma', 'schema.prisma',
      'drizzle.config.ts', 'drizzle.config.js', 'drizzle.config.mjs', 'drizzle.config.cjs',
      'migrations', 'worker/migrations', 'supabase/migrations',
    ])
    || hasRootExtension(dir, '.sql')
  ) {
    detected.has_database = true;
    detected.has_schema = true;
  }

  const existingWranglers = WRANGLER_CONFIG_FILES.filter(candidate => existsSync(join(dir, candidate)));
  const hasCloudflareConfig = existingWranglers.length > 0;
  if (hasCloudflareConfig) {
    addSetValue(detected, 'provider', 'cloudflare');
    if (hasAnyFile(dir, ['worker', 'functions', 'src/index.ts', 'src/worker.ts']) || !isRoot) {
      detected.has_api = true;
    }
    for (const candidate of existingWranglers) {
      try {
        const content = readFileSync(join(dir, candidate), 'utf8');
        if (/\bd1_databases\b/.test(content)) {
          detected.has_database = true;
          detected.has_schema = true;
        }
        if (/"main"\s*:/.test(content) || /^\s*main\s*=/m.test(content)) {
          detected.has_api = true;
        }
      } catch {
        // Ignore unreadable wrangler config.
      }
    }
  }

  if (hasAnyFile(dir, ['vercel.json'])) addSetValue(detected, 'provider', 'vercel');
  if (hasAnyFile(dir, ['fly.toml'])) addSetValue(detected, 'provider', 'fly');
  if (hasAnyFile(dir, ['railway.json', 'railway.toml'])) addSetValue(detected, 'provider', 'railway');
  if (hasAnyFile(dir, ['netlify.toml'])) addSetValue(detected, 'provider', 'netlify');
  if (hasAnyFile(dir, ['sst.config.ts', 'sst.config.mts', 'sst.config.js'])) addSetValue(detected, 'provider', 'sst');
  if (hasAnyFile(dir, ['argocd', 'flux-system', 'clusters', 'kustomization.yaml', 'kustomization.yml', 'Chart.yaml'])) {
    addSetValue(detected, 'provider', 'gitops');
  }
  if (hasAnyFile(dir, ['Dockerfile', 'docker-compose.yml', 'compose.yml', 'compose.yaml'])) {
    detected.docker = true;
  }
  if (hasAnyFile(dir, ['index.html', 'public/index.html', 'app/layout.tsx', 'src/app/layout.tsx'])) {
    detected.has_ui = true;
  }
  if (hasAnyFile(dir, SEO_MARKER_FILES)) {
    detected.has_seo = true;
  }
  if (hasAnyFile(dir, ['capacitor.config.json', 'capacitor.config.ts', 'ios', 'android', 'pubspec.yaml']) || hasExpoAppConfig(dir)) {
    detected.has_mobile = true;
  }
  if (hasAnyFile(dir, ['public/manifest.json', 'public/site.webmanifest'])) {
    detected.has_pwa = true;
  }
  if (isRoot && hasActiveKnowledgeArtifacts(dir)) {
    detected.has_knowledge = true;
  }

  return { hasAlternateJsRuntime, hasCloudflareConfig };
}

export interface DetectProjectContextOptions {
  scopePaths?: string[];
}

export function detectProjectContext(
  projectRoot: string,
  options?: DetectProjectContextOptions,
): Record<string, unknown> {
  const root = resolve(projectRoot);
  const detected: Record<string, unknown> = {};
  if (!existsSync(root)) return detected;

  detected.host_platform = process.platform === 'win32'
    ? 'windows'
    : process.platform === 'darwin'
      ? 'macos'
      : 'linux';

  const rootPkg = readPackageJson(root);
  const workspaceConfig = extractWorkspaceConfig(root, rootPkg);
  if (workspaceConfig.isMonorepo) detected.is_monorepo = true;

  const rootMarkers = inspectDirectoryMarkers(root, detected, true);
  if (rootPkg) {
    inspectPackageJson(root, rootPkg, detected, {
      isMonorepoRoot: workspaceConfig.isMonorepo,
      hasAlternateJsRuntime: rootMarkers.hasAlternateJsRuntime,
      hasCloudflareConfig: rootMarkers.hasCloudflareConfig,
    });
  }

  const normalizedScopes = [...new Set(
    (options?.scopePaths ?? [])
      .map(raw => raw.trim())
      .filter(Boolean)
      .map(raw => relative(root, resolve(root, raw)).replace(/\\/g, '/')),
  )];
  if (normalizedScopes.length > 0) {
    detected.scoped_paths = normalizedScopes;
  }

  const allChildDirs = discoverChildWorkspaceDirs(root, workspaceConfig.patterns);
  let targetChildDirs = allChildDirs;
  if (normalizedScopes.length > 0 && allChildDirs.length > 0) {
    const matched = allChildDirs.filter(childDir => {
      const childRel = relative(root, childDir).replace(/\\/g, '/');
      return normalizedScopes.some(scopeRel => scopeRel === childRel || scopeRel.startsWith(`${childRel}/`));
    });
    if (matched.length > 0) {
      targetChildDirs = matched;
      detected.affected_workspaces = matched.map(childDir => relative(root, childDir).replace(/\\/g, '/'));
    }
  }

  for (const childDir of targetChildDirs) {
    const childMarkers = inspectDirectoryMarkers(childDir, detected, false);
    const childPkg = readPackageJson(childDir);
    if (childPkg) {
      inspectPackageJson(childDir, childPkg, detected, {
        isMonorepoRoot: false,
        hasAlternateJsRuntime: rootMarkers.hasAlternateJsRuntime || childMarkers.hasAlternateJsRuntime,
        hasCloudflareConfig: childMarkers.hasCloudflareConfig,
      });
    }
  }

  if (detected.has_ui === true) {
    const styling = Array.isArray(detected.styling) ? detected.styling : [];
    const inspectedDirs = [root, ...targetChildDirs];
    const hasTokens = styling.includes('tailwind')
      || inspectedDirs.some(dir => hasAnyFile(dir, DESIGN_TOKEN_FILES));
    if (!hasTokens) {
      detected.design_tokens_missing = true;
    }
  }

  return detected;
}
