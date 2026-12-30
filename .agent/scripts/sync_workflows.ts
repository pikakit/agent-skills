#!/usr/bin/env node

import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Document, isMap, isSeq } from 'yaml';
import { protocolTierForWorkflow, WORKFLOW_CATALOG } from './workflow-catalog.ts';
import {
  routeEntrypoints,
  type ExecutionMode,
  type SkillRoute,
  type WorkflowMetadata,
  type WorkflowSpec,
} from './utils/workflow-contract.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const WORKFLOWS = join(ROOT, '.agent', 'workflows');

const FLOW_TOP_LEVEL_KEYS = new Set(['effort_profiles', 'platforms', 'side_effects', 'gates']);
const FLOW_ROUTE_KEYS = new Set(['phases', 'capabilities', 'entrypoints', 'when']);

function formatMetadataYaml(metadata: WorkflowMetadata): string {
  const doc = new Document(metadata);
  if (isMap(doc.contents)) {
    for (const pair of doc.contents.items) {
      const key = String(pair.key);
      if (FLOW_TOP_LEVEL_KEYS.has(key) && isSeq(pair.value)) {
        pair.value.flow = true;
      }
      if (key === 'skills' && isMap(pair.value)) {
        for (const group of pair.value.items) {
          if (!isSeq(group.value)) continue;
          for (const routeNode of group.value.items) {
            if (!isMap(routeNode)) continue;
            for (const field of routeNode.items) {
              const fieldKey = String(field.key);
              if (FLOW_ROUTE_KEYS.has(fieldKey) && isSeq(field.value)) {
                field.value.flow = true;
              }
            }
          }
        }
      }
    }
  }
  return doc.toString({ lineWidth: 0 }).trimEnd();
}

function compactRouteToken(route: SkillRoute): string {
  const eps = routeEntrypoints(route);
  const metaParts = eps.map(name => `\`${name}\``);
  if (route.load_mode === 'on_failure') metaParts.push('lazy');
  const epPart = metaParts.length > 0 ? ` [${metaParts.join(', ')}]` : '';
  return `\`${route.id}\`${epPart}`;
}

function executionSection(workflowId: string, mode: ExecutionMode, rollbackNote?: string): string[] {
  const protocolTier = protocolTierForWorkflow(workflowId);
  const protocolLine = protocolTier === 'orchestration'
    ? 'Follow [execution-core.md](references/execution-core.md) + [execution-orchestration.md](references/execution-orchestration.md) (index: [execution-protocol.md](references/execution-protocol.md)).'
    : 'Follow [execution-core.md](references/execution-core.md) (fast-path bypass, JIT/lazy audits, bounded retries; index: [execution-protocol.md](references/execution-protocol.md)).';
  const lines = [
    '## Execution & Rollback',
    '',
    protocolLine,
  ];
  if (mode === 'advisory') {
    lines.push('- Advisory/read-only contract: verify every claim against inspected repository files; do not mutate product source or fabricate command passes.');
  } else if (mode === 'verification') {
    lines.push('- Verification contract: Execute configured local tests and static auditors read-only with bounded timeouts; fail closed on errors or zero-test passes without downloading packages or mutating source.');
  } else if (mode === 'service') {
    lines.push('- Service lifecycle contract: persist PID, port, cwd, command, and process identity; bind loopback by default and stop only the verified owned process tree.');
  } else if (mode === 'deployment') {
    lines.push('- Deployment contract: Never run repository-wide reset, clean, or restore; require immutable artifact identity, pre-verified rollback deployment ID, and declared health probes.');
  } else {
    lines.push('- Mutation contract: Never run repository-wide reset, clean, or restore; use inner-loop targeted checks during iteration and outer-loop gates before completion, preserving unrelated edits.');
  }
  if (rollbackNote) lines.push(`- ${rollbackNote}`);
  return lines;
}

export function renderWorkflow(spec: WorkflowSpec): string {
  const metadata = formatMetadataYaml(spec.metadata);
  const requiredSummary = spec.metadata.skills.required.map(compactRouteToken).join(', ');
  const conditionalSummary = spec.metadata.skills.conditional.map(compactRouteToken).join(', ');
  const isModes = spec.metadata.kind === 'modes';
  const phaseHeading = isModes ? '## Modes' : '## Phases';
  const phases = spec.phases.map((phase, index) => {
    const prefix = isModes ? '-' : `${index + 1}.`;
    const skillText = phase.skills.length > 0
      ? ` *(JIT load: ${phase.skills.map(skill => `\`${skill}\``).join(', ')})*`
      : '';
    return `${prefix} **${phase.name}**: ${phase.objective}${skillText}`;
  });
  const approvalGates = spec.metadata.approval_gates ?? [];
  const approvalSection = approvalGates.length > 0
    ? [
      '',
      '## Approval Gates (Hard Stop)',
      '',
      ...approvalGates.map(gate => `- Before **${gate.before_phase}**: ${gate.requires}`),
    ]
    : [];
  const completion = spec.completion.map(item => `- ${item}`);
  const mode: ExecutionMode = spec.metadata.execution_mode ?? 'mutation';
  const lines = [
    '---',
    metadata,
    '---',
    '',
    `# ${spec.title}`,
    '',
    spec.purpose,
    '',
    '## Skill Routing (JIT)',
    '',
    `Resolve via \`npm run workflow:resolve -- ${spec.metadata.id} --auto-context\` (or declarative YAML fallback in consumer repos). Read each selected skill's \`SKILL.md\` before its first active phase; skip unmatched conditional routes (see YAML \`when:\` predicates above).`,
    '',
    `- **Required:** ${requiredSummary}`,
    ...(conditionalSummary ? [`- **Conditional:** ${conditionalSummary}`] : []),
    '',
    phaseHeading,
    '',
    ...phases,
    ...approvalSection,
    '',
    ...executionSection(spec.metadata.id, mode, spec.rollbackNote),
    '',
    '## Completion Gate',
    '',
    ...completion,
    '',
    'Emit the [Evidence-Bound Execution Receipt](references/execution-core.md#evidence-bound-execution-receipt) (see [§8](references/execution-protocol.md#8-evidence-bound-execution-receipt-human--audit-ux): skills, checks, Candidate Lessons, residual risk).',
    '',
  ];
  return lines.join('\n');
}

export function syncWorkflows(checkOnly = false, workflowsDirectory = WORKFLOWS): 0 | 1 {
  const stale: string[] = [];
  for (const spec of WORKFLOW_CATALOG) {
    const target = join(workflowsDirectory, `${spec.metadata.id}.md`);
    const expected = renderWorkflow(spec);
    let current = '';
    try {
      current = readFileSync(target, 'utf8').replace(/\r\n?/g, '\n');
    } catch {
      // Missing generated files are stale and are created outside check mode.
    }
    if (current === expected) continue;
    stale.push(spec.metadata.id);
    if (!checkOnly) writeFileSync(target, expected, 'utf8');
  }
  if (stale.length === 0) {
    console.log(`Workflow artifacts are current (${WORKFLOW_CATALOG.length}).`);
    return 0;
  }
  if (checkOnly) {
    console.error(`Stale workflow artifacts: ${stale.join(', ')}`);
    return 1;
  }
  console.log(`Updated ${stale.length} workflow artifact(s): ${stale.join(', ')}`);
  return 0;
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  if (args.length > 1 || (args.length === 1 && args[0] !== '--check')) {
    console.error('Usage: npm run sync:workflows -- [--check]');
    return 2;
  }
  try {
    return syncWorkflows(args[0] === '--check');
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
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

const isMain = Boolean(
  process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) process.exitCode = main();
