#!/usr/bin/env node
/** Deterministically generates `.agent/catalog.json`, root `llms.txt`, and `.agent/skills/SKILL_INDEX.md`, and checks for drift. */

import { existsSync, readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverSkillDocuments, normalizeNewlines, parseMarkdown } from './utils/skill-docs.ts';
import {
  declaredContextKeys,
  parseWorkflowDocument,
  routeEntrypoints,
  type ApprovalGate,
} from './utils/workflow-contract.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const LLMS_TXT_LIMIT = 6 * 1024;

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

export interface CatalogEntrypoint {
  args_template?: string[];
  network: boolean;
  read_only?: boolean;
  script: string;
}

export interface CatalogSkill {
  capabilities: string[];
  category: string;
  description: string;
  entrypoints: Record<string, CatalogEntrypoint>;
  id: string;
  negative_triggers: string[];
  path: string;
  platforms: string[];
  risk_tier: string;
  triggers: string[];
  type: 'knowledge' | 'executable' | 'hybrid';
}

export interface CatalogWorkflow {
  approval_gates: ApprovalGate[];
  conditional_skills: string[];
  declared_context_keys: string[];
  description: string;
  effort_profiles: string[];
  entrypoints: string[];
  execution_mode: string | null;
  id: string;
  kind: string;
  lazy_skills: string[];
  negative_triggers: string[];
  path: string;
  required_skills: string[];
  risk_tier: string;
  side_effects: string[];
  tier: string | null;
  timeout_minutes: number;
  triggers: string[];
}

export interface CatalogRule {
  activation: string;
  id: string;
  path: string;
  risk_tier: string;
  summary: string;
  title: string;
}

export interface AgentCatalog {
  counts: {
    entrypoints: number;
    nested_skills: number;
    rules: number;
    skills: number;
    top_level_skills: number;
    workflows: number;
  };
  rules: CatalogRule[];
  schema_version: '1.0.0';
  skills: CatalogSkill[];
  workflows: CatalogWorkflow[];
}

function compareAscii(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function sortedStrings(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  return [...new Set(values.filter((item): item is string => typeof item === 'string'))].sort(compareAscii);
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort(compareAscii)) {
      if (record[key] !== undefined) sorted[key] = canonicalize(record[key]);
    }
    return sorted;
  }
  return value;
}

function posixRel(root: string, target: string): string {
  return relative(root, target).replace(/\\/g, '/');
}

function extractTitleAndSummary(body: string, fallbackId: string): { title: string; summary: string } {
  const lines = normalizeNewlines(body).split('\n');
  let title = fallbackId;
  const paragraphLines: string[] = [];
  let seenTitle = false;
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!seenTitle) {
      const headingMatch = /^#\s+(.+?)\s*$/.exec(trimmed);
      if (headingMatch) {
        title = headingMatch[1];
        seenTitle = true;
      }
      continue;
    }
    if (!trimmed) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    if (trimmed.startsWith('#') || trimmed.startsWith('```') || trimmed.startsWith('|')) {
      if (paragraphLines.length > 0) break;
      continue;
    }
    paragraphLines.push(trimmed.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1'));
  }
  const summary = paragraphLines.join(' ').replace(/\s+/g, ' ').trim() || title;
  return { title, summary };
}

function readSkills(root: string): CatalogSkill[] {
  const skillsDir = join(root, '.agent', 'skills');
  const docs = discoverSkillDocuments(skillsDir);
  const skills: CatalogSkill[] = [];
  for (const doc of docs) {
    if (doc.parseError) throw new Error(`Failed to parse skill ${doc.id}: ${doc.parseError}`);
    const fm = doc.parsed.frontmatter;
    const rawMeta = fm.metadata;
    if (typeof rawMeta !== 'object' || rawMeta === null || Array.isArray(rawMeta)) {
      throw new Error(`Skill ${doc.id} is missing metadata mapping`);
    }
    const meta = rawMeta as Record<string, unknown>;
    const id = typeof meta.id === 'string' ? meta.id : doc.id;
    const rawEntrypoints = typeof meta.entrypoints === 'object'
      && meta.entrypoints !== null
      && !Array.isArray(meta.entrypoints)
      ? meta.entrypoints as Record<string, unknown>
      : {};
    const entrypoints: Record<string, CatalogEntrypoint> = {};
    for (const name of Object.keys(rawEntrypoints).sort(compareAscii)) {
      const entry = rawEntrypoints[name];
      if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) continue;
      const record = entry as Record<string, unknown>;
      if (typeof record.script === 'string' && typeof record.network === 'boolean') {
        const entrypoint: CatalogEntrypoint = { network: record.network, script: record.script };
        if (typeof record.read_only === 'boolean') entrypoint.read_only = record.read_only;
        if (
          Array.isArray(record.args_template)
          && record.args_template.every((item): item is string => typeof item === 'string' && item.length > 0)
        ) {
          entrypoint.args_template = [...record.args_template];
        }
        entrypoints[name] = entrypoint;
      }
    }
    const type = meta.type === 'executable' || meta.type === 'hybrid' ? meta.type : 'knowledge';
    skills.push({
      capabilities: sortedStrings(meta.capabilities),
      category: typeof meta.category === 'string' ? meta.category : 'unknown',
      description: typeof fm.description === 'string' ? fm.description.trim() : '',
      entrypoints,
      id,
      negative_triggers: sortedStrings(meta.negative_triggers),
      path: posixRel(root, doc.path),
      platforms: sortedStrings(meta.platforms),
      risk_tier: typeof meta.risk_tier === 'string' ? meta.risk_tier : 'standard',
      triggers: sortedStrings(meta.triggers),
      type,
    });
  }
  return skills.sort((left, right) => compareAscii(left.id, right.id));
}

function readWorkflows(root: string): CatalogWorkflow[] {
  const workflowsDir = join(root, '.agent', 'workflows');
  const files = readdirSync(workflowsDir, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name)
    .sort(compareAscii);

  const workflows: CatalogWorkflow[] = [];
  for (const file of files) {
    const filePath = join(workflowsDir, file);
    const parsed = parseWorkflowDocument(readFileSync(filePath, 'utf8'), filePath);
    const fm = parsed.frontmatter;
    const requiredSkills = [...new Set(fm.skills.required.map(route => route.id))].sort(compareAscii);
    const conditionalSkills = [...new Set(fm.skills.conditional.map(route => route.id))].sort(compareAscii);
    const allRoutes = [...fm.skills.required, ...fm.skills.conditional];
    const entrypoints = [
      ...new Set(allRoutes.flatMap(route => routeEntrypoints(route).map(ep => `${route.id}:${ep}`))),
    ].sort(compareAscii);
    const lazySkills = [
      ...new Set(allRoutes.filter(route => route.load_mode === 'on_failure').map(route => route.id)),
    ].sort(compareAscii);
    workflows.push({
      approval_gates: (fm.approval_gates ?? []).map(gate => ({
        before_phase: gate.before_phase,
        requires: gate.requires,
      })),
      conditional_skills: conditionalSkills,
      declared_context_keys: [...declaredContextKeys(fm)].sort(compareAscii),
      description: fm.description.trim(),
      effort_profiles: [...(fm.effort_profiles ?? [])],
      entrypoints,
      execution_mode: fm.execution_mode ?? null,
      id: fm.id,
      kind: fm.kind ?? 'pipeline',
      lazy_skills: lazySkills,
      negative_triggers: sortedStrings(fm.negative_triggers),
      path: posixRel(root, filePath),
      required_skills: requiredSkills,
      risk_tier: fm.risk_tier,
      side_effects: sortedStrings(fm.side_effects),
      tier: fm.tier ?? null,
      timeout_minutes: fm.timeout_minutes,
      triggers: sortedStrings(fm.triggers),
    });
  }
  return workflows.sort((left, right) => compareAscii(left.id, right.id));
}

function readRules(root: string): CatalogRule[] {
  const rulesDir = join(root, '.agent', 'rules');
  const files = readdirSync(rulesDir, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.md'))
    .map(entry => entry.name)
    .sort(compareAscii);

  const rules: CatalogRule[] = [];
  for (const file of files) {
    const filePath = join(rulesDir, file);
    const parsed = parseMarkdown(readFileSync(filePath, 'utf8'), filePath);
    const fm = parsed.frontmatter;
    const id = typeof fm.id === 'string' ? fm.id : file.replace(/\.md$/i, '');
    const { title, summary } = extractTitleAndSummary(parsed.body, id);
    rules.push({
      activation: typeof fm.activation === 'string' ? fm.activation : 'always_on',
      id,
      path: posixRel(root, filePath),
      risk_tier: typeof fm.risk_tier === 'string' ? fm.risk_tier : 'standard',
      summary,
      title,
    });
  }
  return rules.sort((left, right) => compareAscii(left.id, right.id));
}

export function buildCatalog(root = ROOT): AgentCatalog {
  const resolvedRoot = resolve(root);
  const skills = readSkills(resolvedRoot);
  const workflows = readWorkflows(resolvedRoot);
  const rules = readRules(resolvedRoot);
  const nestedSkills = skills.filter(skill => skill.id.includes('/')).length;
  const entrypoints = skills.reduce((sum, skill) => sum + Object.keys(skill.entrypoints).length, 0);

  return canonicalize({
    counts: {
      entrypoints,
      nested_skills: nestedSkills,
      rules: rules.length,
      skills: skills.length,
      top_level_skills: skills.length - nestedSkills,
      workflows: workflows.length,
    },
    rules,
    schema_version: '1.0.0',
    skills,
    workflows,
  }) as AgentCatalog;
}

export function renderCatalogJson(catalog: AgentCatalog): string {
  return `${JSON.stringify(canonicalize(catalog), null, 2)}\n`;
}

function conciseSentence(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  const firstPeriod = clean.indexOf('. ');
  if (firstPeriod > 20 && firstPeriod + 1 <= maxLength) return clean.slice(0, firstPeriod + 1);
  const sliced = clean.slice(0, maxLength - 3);
  const boundary = sliced.lastIndexOf(' ');
  const trimmed = (boundary > 20 ? sliced.slice(0, boundary) : sliced).replace(/[,;:\s]+$/, '');
  return `${trimmed}...`;
}

export function renderLlmsTxt(catalog: AgentCatalog, root = ROOT): string {
  const resolvedRoot = resolve(root);
  const docCandidates: Array<{ label: string; path: string; note: string }> = [
    { label: 'Documentation Catalog', path: 'docs/README.md', note: 'CI-checked standards, schemas, and knowledge plane overview.' },
    { label: 'Skill Design Guide', path: 'docs/SKILL_DESIGN_GUIDE.md', note: 'Descriptor v2, progressive disclosure, rule contracts, and executable boundaries.' },
    { label: 'Workflow Design Guide', path: 'docs/WORKFLOW_DESIGN_GUIDE.md', note: 'Workflow v2 schema, conditional routing, approval gates, and verification.' },
    { label: 'Production Skill Rubric', path: '.agent/standards/PRODUCTION_RUBRIC.md', note: 'Quality, evidence, freshness, and release-gate requirements.' },
  ].filter(item => existsSync(join(resolvedRoot, item.path)));

  const lines: string[] = [
    '# PikaKit (agent-skill-kit)',
    '',
    `> Cross-IDE, schema-validated agent skill kit (${catalog.counts.skills} skills: ${catalog.counts.top_level_skills} top-level + ${catalog.counts.nested_skills} nested; ${catalog.counts.workflows} workflows; ${catalog.counts.entrypoints} typed entrypoints; ${catalog.counts.rules} governance rules). Offline-safe, Windows-safe, zero runtime package downloads.`,
    '',
    '## Core Entrypoints',
    '',
    '- [AGENTS.md](AGENTS.md): Universal cross-IDE entry contract (Codex, Claude Code, Cursor, Windsurf, Antigravity, Copilot).',
    '- [.agent/catalog.json](.agent/catalog.json): Single-read deterministic JSON manifest of every skill, workflow, entrypoint, and global rule.',
    '- [Workflow Execution Protocol](.agent/workflows/references/execution-protocol.md): 3-tier resolution, JIT skill loading, bounded retries, and honest rollback.',
    '',
    '## Governance Rules',
    '',
    ...catalog.rules.map(rule => `- [${rule.title}](${rule.path}): ${conciseSentence(rule.summary, 140)}`),
    '',
    '## Documentation',
    '',
    ...docCandidates.map(doc => `- [${doc.label}](${doc.path}): ${doc.note}`),
    '',
    `## Workflows (${catalog.counts.workflows})`,
    '',
    ...catalog.workflows.map(workflow => {
      const tags = [workflow.tier, workflow.execution_mode, `risk:${workflow.risk_tier}`].filter(Boolean).join(', ');
      return `- [/${workflow.id}](${workflow.path}) (${tags}): ${conciseSentence(workflow.description, 125)}`;
    }),
    '',
  ];

  const rendered = `${lines.join('\n').replace(/[ \t]+$/gm, '').trimEnd()}\n`;
  const bytes = Buffer.byteLength(rendered, 'utf8');
  if (bytes > LLMS_TXT_LIMIT) {
    throw new Error(`Generated llms.txt exceeds ${LLMS_TXT_LIMIT} bytes (${bytes} bytes)`);
  }
  return rendered;
}

function escapeTableCell(value: string): string {
  return value.replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
}

function titleCaseCategory(category: string): string {
  return category
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map(part => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function renderSkillIndexMd(catalog: AgentCatalog): string {
  const grouped = new Map<string, CatalogSkill[]>();
  for (const skill of catalog.skills) {
    const bucket = grouped.get(skill.category) ?? [];
    bucket.push(skill);
    grouped.set(skill.category, bucket);
  }

  const categories = [...grouped.keys()].sort(compareAscii);
  const lines: string[] = [
    '# PikaKit Skill Index',
    '',
    '> Auto-generated from `.agent/skills/**/SKILL.md` via `npm run catalog:generate`. Do not edit manually.',
    `> Total: ${catalog.counts.skills} skill descriptors (${catalog.counts.top_level_skills} top-level + ${catalog.counts.nested_skills} nested) across ${categories.length} categories.`,
    '',
  ];

  for (const category of categories) {
    const skills = grouped.get(category) ?? [];
    lines.push(`## ${titleCaseCategory(category)} (${skills.length})`);
    lines.push('');
    lines.push('| ID | Type | Description | Triggers |');
    lines.push('|---|---|---|---|');
    for (const skill of skills) {
      const relHref = skill.path.replace(/^\.agent\/skills\//, '');
      const desc = escapeTableCell(conciseSentence(skill.description, 160));
      const triggers = escapeTableCell(skill.triggers.join(', '));
      lines.push(`| [\`${skill.id}\`](${relHref}) | ${skill.type} | ${desc} | ${triggers} |`);
    }
    lines.push('');
  }

  return `${lines.join('\n').replace(/[ \t]+$/gm, '').trimEnd()}\n`;
}

function bytesMatch(filePath: string, expected: string): boolean {
  if (!existsSync(filePath)) return false;
  return readFileSync(filePath).equals(Buffer.from(expected, 'utf8'));
}

interface CliOptions {
  check: boolean;
  help: boolean;
}

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = { check: false, help: false };
  for (const arg of args) {
    if (arg === '--check') options.check = true;
    else if (arg === '--help' || arg === '-h') options.help = true;
    else throw new Error(`Unknown option: ${arg}`);
  }
  return options;
}

export function runCatalogGenerator(args = process.argv.slice(2), root = ROOT): 0 | 1 | 2 {
  let options: CliOptions;
  try {
    options = parseArgs(args);
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }

  if (options.help) {
    console.log('Usage: node --import tsx .agent/scripts/generate-catalog.ts [--check]');
    return 0;
  }

  try {
    const resolvedRoot = resolve(root);
    const catalog = buildCatalog(resolvedRoot);
    const catalogJson = renderCatalogJson(catalog);
    const llmsTxt = renderLlmsTxt(catalog, resolvedRoot);
    const skillIndexMd = renderSkillIndexMd(catalog);
    const catalogPath = join(resolvedRoot, '.agent', 'catalog.json');
    const llmsPath = join(resolvedRoot, 'llms.txt');
    const skillIndexPath = join(resolvedRoot, '.agent', 'skills', 'SKILL_INDEX.md');

    if (options.check) {
      const stale: string[] = [];
      if (!bytesMatch(catalogPath, catalogJson)) stale.push('.agent/catalog.json');
      if (!bytesMatch(llmsPath, llmsTxt)) stale.push('llms.txt');
      if (!bytesMatch(skillIndexPath, skillIndexMd)) stale.push('.agent/skills/SKILL_INDEX.md');
      if (stale.length > 0) {
        console.error(`Catalog drift detected in: ${stale.join(', ')}`);
        return 1;
      }
      console.log(
        `Catalog check passed: ${catalog.counts.skills} skills, ${catalog.counts.workflows} workflows, `
        + `${catalog.counts.entrypoints} entrypoints, ${catalog.counts.rules} rules.`,
      );
      return 0;
    }

    writeFileSync(catalogPath, catalogJson, 'utf8');
    writeFileSync(llmsPath, llmsTxt, 'utf8');
    writeFileSync(skillIndexPath, skillIndexMd, 'utf8');
    console.log(
      `Generated .agent/catalog.json (${Buffer.byteLength(catalogJson, 'utf8')} bytes), `
      + `llms.txt (${Buffer.byteLength(llmsTxt, 'utf8')} bytes), `
      + `and .agent/skills/SKILL_INDEX.md (${Buffer.byteLength(skillIndexMd, 'utf8')} bytes): `
      + `${catalog.counts.skills} skills, ${catalog.counts.workflows} workflows, `
      + `${catalog.counts.entrypoints} entrypoints, ${catalog.counts.rules} rules.`,
    );
    return 0;
  } catch (error: unknown) {
    console.error(`Catalog generation error: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
  }
}

const isMain = Boolean(
  process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) process.exitCode = runCatalogGenerator();
