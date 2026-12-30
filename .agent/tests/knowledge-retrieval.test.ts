import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildContextPack,
  buildKnowledgeIndexFromRoot,
  generatedKnowledgeArtifacts,
  isPathWithin,
  parseIdeContextJson,
  queryKnowledge,
  validateIdeContext,
} from '../skills/knowledge-compiler/scripts/retrieval/index.ts';
import { KnowledgeRetrievalError } from '../skills/knowledge-compiler/scripts/retrieval/types.ts';

interface ArtifactOptions {
  id: string;
  kind?: 'decision' | 'concept' | 'gotcha' | 'invariant';
  status?: 'accepted' | 'verified' | 'reproduced' | 'proposed' | 'superseded';
  implementationStatus?: 'not_applicable' | 'planned' | 'partial' | 'implemented' | 'rejected';
  title: string;
  claim: string;
  workspace?: string;
  platform?: string;
  lastVerified?: string;
  reviewIntervalDays?: number;
  action?: string;
}

function artifact(options: ArtifactOptions): string {
  const kind = options.kind ?? 'gotcha';
  const status = options.status ?? 'verified';
  return `---
id: ${options.id}
schema_version: 1.0.0
kind: ${kind}
title: ${options.title}
status: ${status}
${kind === 'decision' ? `implementation_status: ${options.implementationStatus ?? 'implemented'}\n` : ''}scope:
  workspace: ${options.workspace ?? 'fixture'}
  components: [cdp]
claim: ${JSON.stringify(options.claim)}
evidence:
  - type: regression_test
    ref: .agent/tests/fixture.test.ts
    result: supports
provenance:
  type: repository_verification
  refs: [.agent/tests/fixture.test.ts]
confidence: high
valid_when:
  - field: platform
    operator: equals
    value: ${options.platform ?? 'windows'}
last_verified: ${options.lastVerified ?? '2026-09-01'}
review_interval_days: ${options.reviewIntervalDays ?? 365}
supersedes: []
${status === 'superseded' ? 'superseded_by: GOTCHA-999\n' : ''}---
# ${options.title}

## Summary

${options.claim}

## Solution

${options.action ?? 'Apply the verified behavior and run the regression test.'}
`;
}

function context(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    schema_version: '1.0.0',
    workspace: 'fixture',
    task: 'Fix the permission modal submit selector',
    active_file: 'src/cdp/modal.ts',
    language: 'typescript',
    diagnostics: [],
    workflow: 'fix',
    platform: 'windows',
    ide: 'antigravity',
    budget_bytes: 4096,
    ...overrides,
  };
}

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'knowledge-retrieval-'));
  await mkdir(join(root, 'gotchas'), { recursive: true });
  await mkdir(join(root, 'decisions'), { recursive: true });
  await writeFile(join(root, 'gotchas', 'modal.md'), artifact({
    id: 'GOTCHA-001',
    status: 'reproduced',
    title: 'Permission modal selector priority',
    claim: 'Antigravity permission modal submit controls must be selected before transcript history rows.',
  }));
  await writeFile(join(root, 'gotchas', 'linux.md'), artifact({
    id: 'GOTCHA-002',
    title: 'Linux terminal rendering',
    claim: 'Linux terminal rendering uses a platform-specific compatibility path.',
    platform: 'linux',
  }));
  await writeFile(join(root, 'decisions', 'proposed.md'), artifact({
    id: 'ADR-001',
    kind: 'decision',
    status: 'proposed',
    title: 'Proposed vector retrieval',
    claim: 'A proposed vector retrieval layer may be considered after lexical benchmarks fail.',
  }));
  await writeFile(join(root, 'gotchas', 'old.md'), artifact({
    id: 'GOTCHA-003',
    status: 'superseded',
    title: 'Old permission selection rule',
    claim: 'The old permission selection rule is retained only for historical review.',
  }));
  await writeFile(join(root, 'gotchas', 'stale.md'), artifact({
    id: 'GOTCHA-004',
    title: 'Stale permission behavior',
    claim: 'This permission behavior is too old for default retrieval.',
    lastVerified: '2020-01-01',
  }));
  return root;
}

test('retrieval ranks exact contextual knowledge and explains exclusions', async () => {
  const index = await buildKnowledgeIndexFromRoot(await fixture());
  const result = queryKnowledge(index, {
    query: 'permission modal submit selector transcript',
    context: validateIdeContext(context()),
    now: new Date('2026-09-29T00:00:00Z'),
  });
  assert.equal(result.selected[0]?.id, 'GOTCHA-001');
  assert.ok(result.selected[0]?.reasons.includes('lexical_match'));
  assert.ok(result.skipped.some(item => item.id === 'GOTCHA-002' && item.reason === 'valid_when_mismatch'));
  assert.ok(result.skipped.some(item => item.id === 'ADR-001' && item.reason === 'status_filtered'));
  assert.ok(result.skipped.some(item => item.id === 'GOTCHA-003' && item.reason === 'superseded'));
  assert.ok(result.skipped.some(item => item.id === 'GOTCHA-004' && item.reason === 'stale'));
});

test('proposed and superseded knowledge require explicit status filters', async () => {
  const index = await buildKnowledgeIndexFromRoot(await fixture());
  const result = queryKnowledge(index, {
    query: 'proposed vector retrieval',
    context: validateIdeContext(context()),
    statuses: ['proposed', 'superseded'],
    includeStale: true,
  });
  assert.equal(result.selected[0]?.id, 'ADR-001');
  assert.ok(result.selected.some(item => item.id === 'GOTCHA-003') === false, 'nonmatching historical knowledge stays excluded');
});

test('generated catalog, graph, and lexical index are deterministic', async () => {
  const root = await fixture();
  const first = generatedKnowledgeArtifacts(await buildKnowledgeIndexFromRoot(root));
  const second = generatedKnowledgeArtifacts(await buildKnowledgeIndexFromRoot(root));
  assert.deepEqual(second, first);
  assert.deepEqual(first.catalog.documents.map(item => item.relativePath), [...first.catalog.documents.map(item => item.relativePath)].sort());
  assert.equal(first.lexicalIndex.documentCount, 5);
  assert.match(first.catalog.sourceDigest, /^[a-f0-9]{64}$/);
});

test('context pack respects its UTF-8 byte budget and reports omitted matches', async () => {
  const root = await fixture();
  await writeFile(join(root, 'gotchas', 'modal-secondary.md'), artifact({
    id: 'GOTCHA-005',
    title: 'Permission modal fallback selector',
    claim: `Permission modal fallback behavior remains evidence-backed. ${'Detailed retrieval guidance. '.repeat(35)}`,
  }));
  const index = await buildKnowledgeIndexFromRoot(root);
  const pack = buildContextPack(index, {
    query: 'permission modal selector',
    context: validateIdeContext(context()),
    now: new Date('2026-09-29T00:00:00Z'),
    byteBudget: 1024,
  });
  assert.ok(pack.byteLength <= 1024);
  assert.equal(Buffer.byteLength(pack.text, 'utf8'), pack.byteLength);
  assert.ok(pack.selected.length >= 1);
  assert.ok(pack.skipped.some(item => item.reason === 'budget_exceeded'));
  assert.match(pack.text, /Source: gotchas\/modal\.md/);
});

test('IDE context validation follows the versioned schema and rejects escaping paths', () => {
  assert.equal(parseIdeContextJson(JSON.stringify(context())).ide, 'antigravity');
  assert.throws(
    () => validateIdeContext(context({ unexpected: true })),
    (error: unknown) => error instanceof KnowledgeRetrievalError && error.code === 'ERR_INVALID_CONTEXT',
  );
  assert.throws(
    () => validateIdeContext(context({ active_file: '../outside.ts' })),
    (error: unknown) => error instanceof KnowledgeRetrievalError && error.code === 'ERR_PATH_OUTSIDE_ROOT',
  );
  assert.throws(
    () => parseIdeContextJson('{not json'),
    (error: unknown) => error instanceof KnowledgeRetrievalError && error.code === 'ERR_INVALID_CONTEXT',
  );
  const root = join(tmpdir(), 'workspace', 'knowledge');
  assert.equal(isPathWithin(root, join(root, 'gotchas', 'one.md')), true);
  assert.equal(isPathWithin(root, join(tmpdir(), 'workspace', 'outside.md')), false);
});

test('smart freshness retains stale accepted implemented decisions and invariants while still skipping stale gotchas and future dates', async () => {
  const root = await mkdtemp(join(tmpdir(), 'knowledge-freshness-'));
  await mkdir(join(root, 'gotchas'), { recursive: true });
  await mkdir(join(root, 'decisions'), { recursive: true });
  await mkdir(join(root, 'invariants'), { recursive: true });

  await writeFile(join(root, 'gotchas', 'stale-gotcha.md'), artifact({
    id: 'GOTCHA-010',
    kind: 'gotcha',
    status: 'verified',
    title: 'Evidence gated promotion guard',
    claim: 'Evidence gated promotion guard applies to volatile gotchas.',
    lastVerified: '2026-01-01',
    reviewIntervalDays: 90,
  }));
  await writeFile(join(root, 'decisions', 'stale-implemented.md'), artifact({
    id: 'ADR-010',
    kind: 'decision',
    status: 'accepted',
    implementationStatus: 'implemented',
    title: 'Evidence gated promotion guard',
    claim: 'Evidence gated promotion guard requires scoped verification before durable promotion.',
    lastVerified: '2026-01-01',
    reviewIntervalDays: 90,
  }));
  await writeFile(join(root, 'decisions', 'fresh-implemented.md'), artifact({
    id: 'ADR-011',
    kind: 'decision',
    status: 'accepted',
    implementationStatus: 'implemented',
    title: 'Evidence gated promotion guard',
    claim: 'Evidence gated promotion guard requires scoped verification before durable promotion.',
    lastVerified: '2026-12-20',
    reviewIntervalDays: 90,
  }));
  await writeFile(join(root, 'decisions', 'stale-planned.md'), artifact({
    id: 'ADR-012',
    kind: 'decision',
    status: 'accepted',
    implementationStatus: 'planned',
    title: 'Evidence gated promotion guard',
    claim: 'Evidence gated promotion guard planned follow-up work.',
    lastVerified: '2026-01-01',
    reviewIntervalDays: 90,
  }));
  await writeFile(join(root, 'decisions', 'future-implemented.md'), artifact({
    id: 'ADR-013',
    kind: 'decision',
    status: 'accepted',
    implementationStatus: 'implemented',
    title: 'Evidence gated promotion guard',
    claim: 'Evidence gated promotion guard with an invalid future review date.',
    lastVerified: '2099-01-01',
    reviewIntervalDays: 90,
  }));
  await writeFile(join(root, 'invariants', 'stale-invariant.md'), artifact({
    id: 'INV-001',
    kind: 'invariant',
    status: 'verified',
    title: 'Evidence gated promotion guard invariant',
    claim: 'Evidence gated promotion guard invariant never bypasses explicit authorization.',
    lastVerified: '2026-01-01',
    reviewIntervalDays: 90,
  }));

  const index = await buildKnowledgeIndexFromRoot(root);
  const result = queryKnowledge(index, {
    query: 'evidence gated promotion guard',
    context: validateIdeContext(context()),
    now: new Date('2026-12-30T00:00:00Z'),
  });

  const freshAdr = result.selected.find(item => item.id === 'ADR-011');
  const staleAdr = result.selected.find(item => item.id === 'ADR-010');
  const staleInv = result.selected.find(item => item.id === 'INV-001');

  assert.ok(freshAdr, 'fresh accepted implemented decision is selected');
  assert.equal(freshAdr.stale, undefined);
  assert.ok(!freshAdr.reasons.includes('stale_durable_retained'));

  assert.ok(staleAdr, 'stale accepted implemented decision is retained by default');
  assert.equal(staleAdr.stale, true);
  assert.ok(staleAdr.reasons.includes('stale_durable_retained'));
  assert.ok(freshAdr.score > staleAdr.score, 'fresh equivalent decision ranks above stale retained decision');

  assert.ok(staleInv, 'stale durable invariant is retained by default');
  assert.equal(staleInv.stale, true);
  assert.ok(staleInv.reasons.includes('stale_durable_retained'));

  assert.ok(result.skipped.some(item => item.id === 'GOTCHA-010' && item.reason === 'stale'));
  assert.ok(result.skipped.some(item => item.id === 'ADR-012' && item.reason === 'stale'));
  assert.ok(result.skipped.some(item => item.id === 'ADR-013' && item.reason === 'future_review_date'));

  const withIncludeStale = queryKnowledge(index, {
    query: 'evidence gated promotion guard',
    context: validateIdeContext(context()),
    includeStale: true,
    now: new Date('2026-12-30T00:00:00Z'),
  });
  assert.ok(withIncludeStale.skipped.some(item => item.id === 'ADR-013' && item.reason === 'future_review_date'));
});
