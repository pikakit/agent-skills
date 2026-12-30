import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { auditKnowledge } from '../skills/knowledge-linter/scripts/audit_knowledge.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SCRIPT = join(ROOT, '.agent', 'skills', 'knowledge-linter', 'scripts', 'audit_knowledge.ts');
const tsxImport = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
const evidenceRef = '.agent/tests/knowledge.test.ts';

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function signal(overrides = '', verifiedDate = todayIso()): string {
  return `---
id: SIG-001
schema_version: 1.0.0
kind: signal
title: Reproduced fixture signal
status: reproduced
scope:
  workspace: agent-skill-kit
claim: The isolated fixture produces a repeatable signal for contract validation.
evidence:
  - type: regression_test
    ref: ${evidenceRef}
    result: supports
    verified_at: ${verifiedDate}T00:00:00Z
provenance:
  type: repository_verification
  refs: [${evidenceRef}]
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: agent-skill-kit
last_verified: ${verifiedDate}
review_interval_days: 90
supersedes: []
${overrides}---

# Reproduced fixture signal

The fixture captures a scoped, reproducible observation.
`;
}

function decision(overrides = '', verifiedDate = todayIso()): string {
  return `---
id: ADR-001
schema_version: 1.0.0
kind: decision
title: Accept the fixture behavior
status: accepted
implementation_status: implemented
scope:
  workspace: agent-skill-kit
claim: The fixture uses schema-v1 artifacts and deterministic index and graph manifests.
evidence:
  - type: regression_test
    ref: ${evidenceRef}
    result: supports
    verified_at: ${verifiedDate}T00:00:00Z
provenance:
  type: accepted_decision
  refs: [${evidenceRef}]
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: agent-skill-kit
last_verified: ${verifiedDate}
review_interval_days: 90
supersedes: []
${overrides}---

# Accept the fixture behavior

The decision is backed by a regression test in the repository.
`;
}

function index(decisions = 1, signals = 1, extra = ''): string {
  return `# Knowledge Index

- [Decision](decisions/ADR-001.md)
- [Signal](signals/SIG-001.md)
${extra}
| Kind | Count |
|---|---:|
| Decisions | ${decisions} |
| Concepts | 0 |
| Gotchas | 0 |
| Signals | ${signals} |
| Playbooks | 0 |
| Invariants | 0 |
`;
}

async function validFixture(verifiedDate = todayIso()): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'pikakit-knowledge-'));
  await mkdir(join(root, 'signals'), { recursive: true });
  await mkdir(join(root, 'decisions'), { recursive: true });
  await writeFile(join(root, 'signals', 'SIG-001.md'), signal('', verifiedDate), 'utf8');
  await writeFile(join(root, 'decisions', 'ADR-001.md'), decision('', verifiedDate), 'utf8');
  await writeFile(join(root, '_index.md'), index(), 'utf8');
  await writeFile(join(root, '_graph.md'), '# Knowledge Graph\n\n[Decision](decisions/ADR-001.md) derives from [Signal](signals/SIG-001.md).\n', 'utf8');
  return root;
}

test('knowledge audit accepts schema-v1 artifacts with index and graph backlinks', async () => {
  const root = await validFixture();
  const report = await auditKnowledge(root);
  assert.equal(report.status, 'passed', JSON.stringify(report.issues, null, 2));
  assert.equal(report.active_files, 2);
  assert.equal(report.raw_signals, 1);
  assert.equal(report.adrs, 1);
});

test('knowledge audit rejects missing required schema metadata', async () => {
  const root = await validFixture();
  await writeFile(join(root, 'signals', 'SIG-001.md'), signal().replace('claim: The isolated fixture produces a repeatable signal for contract validation.\n', ''), 'utf8');
  const report = await auditKnowledge(root);
  assert.ok(report.issues.some(issue => issue.code === 'KNOWLEDGE_SCHEMA_INVALID'));
});

test('knowledge audit reports broken Markdown links, WikiLinks, and orphaned index entries', async () => {
  const root = await validFixture();
  await writeFile(join(root, 'signals', 'SIG-001.md'), `${signal()}\n[Missing](missing.md)\n[[CON-999]]\n`, 'utf8');
  await writeFile(join(root, '_index.md'), index(1, 1, '\n`orphan.md`\n'), 'utf8');
  const codes = new Set((await auditKnowledge(root)).issues.map(issue => issue.code));
  for (const expected of ['REFERENCE_MISSING', 'WIKILINK_MISSING', 'INDEX_ENTRY_ORPHANED']) assert.ok(codes.has(expected), expected);
});

test('knowledge audit rejects traversal and directory references', async () => {
  const root = await validFixture();
  await writeFile(join(dirname(root), 'outside.md'), '# Outside\n', 'utf8');
  await writeFile(join(root, 'decisions', 'ADR-001.md'), `${decision()}\n[Outside](../../outside.md)\n[Directory](../signals/)\n`, 'utf8');
  const codes = new Set((await auditKnowledge(root)).issues.map(issue => issue.code));
  assert.ok(codes.has('REFERENCE_OUTSIDE_ROOT'));
  assert.ok(codes.has('REFERENCE_NOT_FILE'));
});

test('knowledge audit enforces stale and future verification dates', async () => {
  const root = await validFixture();
  await writeFile(join(root, 'signals', 'SIG-001.md'), signal('', '2020-01-01'), 'utf8');
  assert.ok((await auditKnowledge(root)).issues.some(issue => issue.code === 'REVIEW_STALE'));

  await writeFile(join(root, 'signals', 'SIG-001.md'), signal('', '2099-01-01'), 'utf8');
  assert.ok((await auditKnowledge(root)).issues.some(issue => issue.code === 'REVIEW_FUTURE'));

  const pinned = await validFixture('2026-09-29');
  assert.equal((await auditKnowledge(pinned, new Date('2026-09-29T12:00:00Z'))).status, 'passed');
  assert.ok((await auditKnowledge(pinned, new Date('2026-12-30T12:00:00Z'))).issues.some(issue => issue.code === 'REVIEW_STALE'));
});

test('knowledge audit rejects open contradictions and missing relation targets', async () => {
  const root = await validFixture();
  const relation = `contradictions:\n  - with: CON-999\n    status: open\n`;
  await writeFile(join(root, 'decisions', 'ADR-001.md'), decision(relation), 'utf8');
  const report = await auditKnowledge(root);
  const codes = new Set(report.issues.map(issue => issue.code));
  assert.equal(report.contradictions, 1);
  assert.ok(codes.has('CONTRADICTION_OPEN'));
  assert.ok(codes.has('KNOWLEDGE_RELATION_MISSING'));
});

test('knowledge audit rejects indexed active artifacts without traceability', async () => {
  const root = await validFixture();
  await mkdir(join(root, 'concepts'));
  await writeFile(join(root, 'concepts', 'fixture.md'), `---\nid: CON-001\ntitle: Fixture concept\n---\n# Fixture\n`, 'utf8');
  await writeFile(join(root, '_index.md'), index(1, 1, '\n- [Concept](concepts/fixture.md)\n').replace('| Concepts | 0 |', '| Concepts | 1 |'), 'utf8');
  await writeFile(join(root, '_graph.md'), '# Graph\n\n[Decision](decisions/ADR-001.md), [Signal](signals/SIG-001.md), [Concept](concepts/fixture.md).\n', 'utf8');
  const codes = new Set((await auditKnowledge(root)).issues.map(issue => issue.code));
  assert.ok(codes.has('KNOWLEDGE_SCHEMA_INVALID'));
  assert.ok(codes.has('CONCEPT_TRACEABILITY_MISSING'));
});

test('knowledge audit treats empty and missing roots as operational errors', async () => {
  const empty = await mkdtemp(join(tmpdir(), 'pikakit-knowledge-empty-'));
  const emptyReport = await auditKnowledge(empty);
  assert.equal(emptyReport.status, 'error');
  assert.match(emptyReport.message ?? '', /contains no Markdown documents/);

  const missingReport = await auditKnowledge(join(empty, 'missing'));
  assert.equal(missingReport.status, 'error');
  assert.equal(missingReport.files, 0);
});

test('knowledge audit CLI emits clean JSON and distinguishes defects from operational errors', async () => {
  const valid = await validFixture();
  const clean = spawnSync(process.execPath, ['--import', tsxImport, SCRIPT, valid, '--format', 'json'], { encoding: 'utf8', shell: false, windowsHide: true });
  assert.equal(clean.status, 0, clean.stderr);
  assert.equal(JSON.parse(clean.stdout).status, 'passed');
  assert.equal(clean.stderr, '');

  await writeFile(join(valid, '_index.md'), '# Index\n\n[Missing](missing.md)\n', 'utf8');
  const invalid = spawnSync(process.execPath, ['--import', tsxImport, SCRIPT, valid, '--format=json'], { encoding: 'utf8', shell: false, windowsHide: true });
  assert.equal(invalid.status, 1, invalid.stderr);
  assert.equal(JSON.parse(invalid.stdout).status, 'failed');
  assert.equal(invalid.stderr, '');

  const empty = await mkdtemp(join(tmpdir(), 'pikakit-knowledge-cli-empty-'));
  const operational = spawnSync(process.execPath, ['--import', tsxImport, SCRIPT, empty, '--format=json'], { encoding: 'utf8', shell: false, windowsHide: true });
  assert.equal(operational.status, 2, operational.stderr);
  assert.equal(JSON.parse(operational.stdout).status, 'error');
  assert.equal(operational.stderr, '');

  const usage = spawnSync(process.execPath, ['--import', tsxImport, SCRIPT, '--format', 'json', '--unknown'], { encoding: 'utf8', shell: false, windowsHide: true });
  assert.equal(usage.status, 2, usage.stderr);
  assert.equal(JSON.parse(usage.stdout).status, 'error');
  assert.equal(usage.stderr, '');
});

test('repository knowledge remains auditable with nine active artifacts', async () => {
  const report = await auditKnowledge(join(ROOT, '.agent', 'knowledge'));
  assert.equal(report.status, 'passed', JSON.stringify(report.issues, null, 2));
  assert.equal(report.active_files, 9);
});
