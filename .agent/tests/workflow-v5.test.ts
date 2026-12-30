import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  detectProjectContext,
  matchesCondition,
} from '../scripts/utils/workflow-contract.ts';
import { resolveWorkflow } from '../scripts/workflow-resolver.ts';
import { auditWorkflowContent } from '../scripts/audit_workflows.ts';
import { main as verifyMain } from '../scripts/verify_all.ts';

async function captureStdout<T>(action: () => Promise<T>): Promise<{ value: T; stdout: string; stderr: string }> {
  const logs: string[] = [];
  const errors: string[] = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(' '));
  console.error = (...args: unknown[]) => errors.push(args.map(String).join(' '));
  try {
    return { value: await action(), stdout: logs.join('\n'), stderr: errors.join('\n') };
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
}

test('matchesCondition supports multi-valued sets, AND/OR/NOT, and fail-closed inequality', () => {
  assert.equal(matchesCondition('test=e2e', { test: ['e2e', 'security'] }), true);
  assert.equal(matchesCondition('test=security', { test: ['e2e', 'security'] }), true);
  assert.equal(matchesCondition('test=visual', { test: ['e2e', 'security'] }), false);
  assert.equal(matchesCondition('has_ui=true && framework=react', { has_ui: true, framework: ['react', 'nextjs'] }), true);
  assert.equal(matchesCondition('has_ui=true && framework=vue', { has_ui: true, framework: ['react', 'nextjs'] }), false);
  assert.equal(matchesCondition({ all: ['has_ui=true', { not: 'framework=vue' }] }, { has_ui: true, framework: 'react' }), true);
  // Fail-closed: missing key MUST NOT satisfy !=
  assert.equal(matchesCondition('env!=local', {}), false);
  assert.equal(matchesCondition('env!=local', { env: 'production' }), true);
  assert.equal(matchesCondition('env!=local', { env: ['staging', 'local'] }), false);
  assert.equal(matchesCondition('flag', { flag: 'false' }), false);
});

test('workflow-resolver supports multi-valued context, multi-entrypoints, warnings, and full contract envelope', () => {
  const validateResult = resolveWorkflow({
    workflow: 'validate',
    context: {
      test: ['e2e', 'security'],
      language: 'typescript',
      has_ui: true,
      has_database: true,
      has_seo: true,
      has_mobile: true,
      bogus_typo_key: true,
    },
    format: 'json',
  });
  const selectedIds = new Set(validateResult.selected.map(item => item.id));
  assert.ok(selectedIds.has('e2e-automation'));
  assert.ok(selectedIds.has('security-scanner'));
  assert.ok(selectedIds.has('knowledge-compiler'));
  assert.ok(selectedIds.has('data-modeler'));
  assert.ok(selectedIds.has('design-system'));
  assert.ok(selectedIds.has('seo-optimizer'));
  assert.ok(selectedIds.has('mobile-design'));
  assert.equal(validateResult.contract.tier, 'core');
  assert.equal(validateResult.contract.risk_tier, 'high');
  assert.equal(validateResult.contract.review_interval_days, 180);
  assert.ok(validateResult.warnings.some(msg => msg.includes('bogus_typo_key')));

  const knowledgeResult = resolveWorkflow({
    workflow: 'knowledge',
    context: {},
    format: 'json',
  });
  const kc = knowledgeResult.selected.find(item => item.id === 'knowledge-compiler');
  assert.ok(kc);
  assert.deepEqual(kc.entrypoints.map(ep => ep.name), ['knowledge', 'secret-scan']);
  assert.equal(knowledgeResult.contract.kind, 'modes');
  assert.ok(knowledgeResult.contract.approval_gates.length >= 2);
});

test('detectProjectContext and --auto-context resolve an external consumer repo cleanly', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-consumer-ctx-'));
  await writeFile(join(repo, 'package.json'), JSON.stringify({
    name: 'sample-consumer',
    dependencies: { react: '^18.3.0', next: '^15.0.0' },
    devDependencies: { typescript: '^5.7.0', tailwindcss: '^3.4.0', '@playwright/test': '^1.50.0' },
  }), 'utf8');
  await writeFile(join(repo, 'tsconfig.json'), '{}', 'utf8');
  await writeFile(join(repo, 'wrangler.toml'), 'name = "api"\n', 'utf8');
  await mkdir(join(repo, 'worker'), { recursive: true });
  await mkdir(join(repo, 'prisma'), { recursive: true });
  await writeFile(join(repo, 'prisma', 'schema.prisma'), 'datasource db { provider = "sqlite" url = "file:./dev.db" }\n', 'utf8');
  await mkdir(join(repo, 'public'), { recursive: true });
  await writeFile(join(repo, 'public', 'manifest.json'), '{"name":"App","icons":[{"src":"a.png"}],"display":"standalone"}', 'utf8');

  const detected = detectProjectContext(repo);
  assert.deepEqual(detected.language, ['typescript']);
  assert.deepEqual(detected.framework, ['react', 'nextjs']);
  assert.deepEqual(detected.styling, ['tailwind']);
  assert.equal(detected.has_ui, true);
  assert.equal(detected.has_api, true);
  assert.equal(detected.has_database, true);
  assert.equal(detected.has_pwa, true);
  assert.equal(detected.has_mobile, undefined);
  assert.deepEqual(detected.provider, ['cloudflare']);

  const resolved = resolveWorkflow({
    workflow: 'build',
    project: repo,
    autoContext: true,
    context: {},
    format: 'json',
  });
  assert.equal(resolved.resolver_mode, 'external_kit_fallback');
  const ids = new Set(resolved.selected.map(item => item.id));
  assert.ok(ids.has('react-pro'));
  assert.ok(ids.has('nextjs-pro'));
  assert.ok(ids.has('tailwind-kit'));
  assert.ok(ids.has('data-modeler'));
  assert.ok(ids.has('design-system'));
  assert.ok(!ids.has('mobile-design'));
  assert.ok(!ids.has('typescript-expert'), 'default standard effort skips deep-only typescript-expert');
  assert.ok(ids.has('problem-checker'));

  const resolvedDeep = resolveWorkflow({
    workflow: 'build',
    project: repo,
    autoContext: true,
    effort: 'deep',
    context: {},
    format: 'json',
  });
  assert.ok(resolvedDeep.selected.some(item => item.id === 'typescript-expert'));

  const validated = resolveWorkflow({
    workflow: 'validate',
    project: repo,
    autoContext: true,
    context: {},
    format: 'json',
  });
  const validateIds = new Set(validated.selected.map(item => item.id));
  assert.ok(validateIds.has('mobile-design'));
  assert.ok(validateIds.has('knowledge-compiler'));
  assert.ok(validateIds.has('security-scanner'));
});

test('auditWorkflowContent enforces review_interval_days staleness, approval_gates, and modes', () => {
  const validModes = `---
id: sample-modes
schema_version: 2.0.0
version: 5.0.0
description: Sample mode-dispatched workflow for auditing v5 approval gates and freshness contracts.
tier: meta
kind: modes
execution_mode: mutation
risk_tier: critical
triggers: [run mode one, run mode two, run mode three]
negative_triggers: [do something else, skip checks]
platforms: [windows, linux, macos]
network_policy: deny_by_default
timeout_minutes: 30
side_effects: [read, write, process]
skills:
  required:
    - id: knowledge-compiler
      phases: [ingest]
      capabilities: [evidence capture]
      entrypoints: [knowledge, secret-scan]
  conditional: []
gates: [scope, verification, completion]
approval_gates:
  - before_phase: ingest
    requires: Explicit confirmation before persisting artifacts.
last_reviewed: 2026-12-30
review_interval_days: 90
---

# Sample Modes

Follow [execution protocol](references/execution-protocol.md).

- \`knowledge-compiler\`

## Modes

- **ingest**: Capture verified data.

## Approval Gates (Hard Stop)

- Before **ingest**: Explicit confirmation before persisting artifacts.
`;
  const fresh = auditWorkflowContent('sample-modes.md', validModes, process.cwd(), new Date('2026-12-30T12:00:00Z'));
  assert.deepEqual(fresh.issues, []);

  const stale = auditWorkflowContent('sample-modes.md', validModes, process.cwd(), new Date('2027-05-01T12:00:00Z'));
  assert.ok(stale.issues.some(issue => issue.includes('review is stale')));

  const missingGateSection = auditWorkflowContent(
    'sample-modes.md',
    validModes.replace('## Approval Gates (Hard Stop)', '## Notes'),
    process.cwd(),
    new Date('2026-12-30T12:00:00Z'),
  );
  assert.ok(missingGateSection.issues.some(issue => issue.includes('missing "## Approval Gates"')));
});

test('verify_all.ts supports consumer mode on an external project without maintainer Exit 2 errors', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-verify-consumer-'));
  await writeFile(join(repo, 'package.json'), JSON.stringify({ name: 'consumer-app' }), 'utf8');
  await writeFile(
    join(repo, 'index.html'),
    '<!doctype html><html><head><title>App</title><meta name="description" content="desc"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><h1>Hello</h1></body></html>',
    'utf8',
  );
  const result = await captureStdout(() => verifyMain([
    repo, '--mode', 'consumer', '--url', 'http://127.0.0.1:1', '--no-e2e', '--format', 'json',
  ]));
  assert.equal(result.value, 0, result.stdout + result.stderr);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout) as {
    summary: { errors: number; failed: number; exit_code: number };
    results: Array<{ name: string; status: string; reason: string }>;
  };
  assert.equal(report.summary.errors, 0);
  assert.equal(report.summary.failed, 0);
  assert.ok(report.results.some(item => item.name === 'Security Scan' && item.status === 'passed'));
  assert.ok(report.results.some(item => item.name === 'Schema Validation' && item.status === 'skipped' && item.reason === 'not_configured'));
});
