import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { parse } from 'yaml';
import {
  captureKnowledge,
  promoteKnowledge,
  supersedeKnowledge,
  verifyKnowledge,
} from '../skills/knowledge-compiler/scripts/knowledge-core.ts';
import { compileKnowledgeArtifacts } from '../skills/knowledge-compiler/scripts/knowledge-index.ts';
import { KnowledgeCompilerError, type CaptureInput } from '../skills/knowledge-compiler/scripts/knowledge-types.ts';
import {
  bm25Score,
  buildContextPack,
  buildKnowledgeIndexFromRoot,
  loadKnowledgeIndex,
  queryKnowledge,
  tokenize,
  tokenizeRaw,
} from '../skills/knowledge-compiler/scripts/retrieval/index.ts';
import { scanForSecrets } from '../skills/knowledge-compiler/scripts/secret-scanner.ts';
import { auditKnowledge } from '../skills/knowledge-linter/scripts/audit_knowledge.ts';
import { detectProjectContext } from '../scripts/utils/workflow-contract.ts';
import { resolveWorkflow } from '../scripts/workflow-resolver.ts';

const REPO_ROOT = resolve(process.cwd());
const REPO_KNOWLEDGE = join(REPO_ROOT, '.agent', 'knowledge');

function todayIsoUtc(): string {
  return `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
}

function makeCapture(overrides: Partial<CaptureInput> = {}): CaptureInput {
  return {
    id: 'SIG-001',
    evidence_id: 'EVD-001',
    title: 'Modal selector priority',
    claim: 'Permission prompts must be targeted via semantic dialog containers before transcript rows.',
    observation: 'Transcript history row intercepted a loose click while an active dialog prompt was rendered.',
    status: 'reproduced',
    scope: { workspace: 'sandbox', components: ['cdp'], platforms: ['windows'], ide: ['antigravity'] },
    source: { type: 'repo_file', ref: 'src/modal.ts' },
    provenance: { type: 'repository_verification', refs: ['src/modal.ts'] },
    confidence: 'high',
    valid_when: [{ field: 'ide', operator: 'equals', value: 'antigravity' }],
    observed_at: todayIsoUtc(),
    review_interval_days: 180,
    ...overrides,
  };
}

test('retrieval hardening: Action extraction, BM25 prototype safety, path/Vietnamese tokens, scope exactness, and contradictions', async () => {
  const index = await loadKnowledgeIndex(REPO_KNOWLEDGE);
  assert.equal(index.documents.length, 9);
  for (const doc of index.documents) {
    assert.ok(doc.action && doc.action.length > 10, `Expected non-empty Action for ${doc.id}`);
  }

  // Prototype-safe BM25 scoring: constructor and __proto__ must never produce NaN
  assert.equal(bm25Score(index.lexical, 'CON-002', 'constructor'), 0);
  assert.equal(bm25Score(index.lexical, 'CON-002', '__proto__'), 0);
  const protoQuery = queryKnowledge(index, {
    query: 'permission constructor __proto__',
    context: {
      workspace: 'agent-skill-kit',
      task: 'permission constructor __proto__',
      platform: 'windows',
      ide: 'antigravity',
    },
  });
  for (const match of protoQuery.selected) {
    assert.equal(Number.isFinite(match.score), true);
  }

  // Path/camelCase/Vietnamese tokenization
  assert.ok(tokenizeRaw('.agent/knowledge/decisions/ADR-003.md').includes('knowledge'));
  assert.ok(tokenize('findActionButton').includes('action'));
  assert.ok(tokenize('Hệ thống đồng bộ').includes('he'));
  assert.ok(tokenize('Hệ thống đồng bộ').includes('dong'));
  assert.ok(bm25Score(index.lexical, 'CON-003', 'skill-audit') > 0);

  // CON-001 (scope.components: [typescript-tooling]) is retrievable without verbatim hyphenated slug
  const tsQuery = queryKnowledge(index, {
    query: 'Fix TypeScript import path resolution',
    context: {
      workspace: 'agent-skill-kit',
      task: 'Fix TypeScript import path resolution',
      language: 'typescript',
      platform: 'windows',
      ide: 'antigravity',
    },
  });
  assert.ok(tsQuery.selected.some(m => m.id === 'CON-001'), 'CON-001 must be retrievable');

  // ADR-003 & ADR-004 pass valid_when on active_file path sub-tokens and render Action in context pack
  const knowledgeReq = {
    query: 'Review evidence promotion and lexical retrieval',
    context: {
      workspace: 'agent-skill-kit',
      task: 'Review evidence promotion and lexical retrieval',
      active_file: '.agent/knowledge/decisions/ADR-003-evidence-gated-promotion.md',
      platform: 'windows',
      ide: 'antigravity',
    },
    byteBudget: 4096,
  };
  const knowledgeQuery = queryKnowledge(index, knowledgeReq);
  assert.ok(knowledgeQuery.selected.some(m => m.id === 'ADR-003'));
  const pack = buildContextPack(index, knowledgeReq);
  assert.match(pack.text, /Action:/);

  // Synthetic corpus: exact language match (java != javascript), open contradiction excluded, stale durable tagged
  const sandbox = await mkdtemp(join(tmpdir(), 'knowledge-ret-hardening-'));
  try {
    const kRoot = join(sandbox, '.agent', 'knowledge');
    await mkdir(join(kRoot, 'concepts'), { recursive: true });
    await mkdir(join(kRoot, 'decisions'), { recursive: true });
    await writeFile(join(kRoot, 'concepts', 'CON-101.md'), `---
id: CON-101
schema_version: 1.0.0
kind: concept
title: Java memory tuning rule
status: verified
scope:
  workspace: sandbox
  languages: [java]
claim: Java heap sizing should reserve off-heap headroom for native buffers.
evidence:
  - type: observation
    ref: bench:jvm
    result: supports
    note: Confirmed during JVM load benchmark.
provenance:
  type: repository_verification
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: sandbox
last_verified: 2026-12-30
review_interval_days: 180
supersedes: []
---

# Java Memory Tuning

## Guidance

Reserve headroom for native JVM buffers.
`, 'utf8');
    await writeFile(join(kRoot, 'concepts', 'CON-102.md'), `---
id: CON-102
schema_version: 1.0.0
kind: concept
title: Conflicted caching rule
status: verified
scope:
  workspace: sandbox
  languages: [javascript]
claim: JavaScript memory cache should stay unbounded across requests.
evidence:
  - type: observation
    ref: obs:cache
    result: supports
    note: Observed on prototype bench.
provenance:
  type: repository_verification
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: sandbox
last_verified: 2026-12-30
review_interval_days: 180
supersedes: []
contradictions:
  - with: ADR-101
    status: open
---

# Conflicted Caching Rule

## Guidance

Keep cache bounded instead.
`, 'utf8');
    await writeFile(join(kRoot, 'decisions', 'ADR-101.md'), `---
id: ADR-101
schema_version: 1.0.0
kind: decision
title: Bound in-memory caches strictly
status: accepted
implementation_status: implemented
scope:
  workspace: sandbox
  languages: [javascript]
claim: JavaScript memory caches must enforce explicit entry caps.
evidence:
  - type: observation
    ref: obs:cap
    result: supports
    note: Verified cap eviction behavior.
provenance:
  type: accepted_decision
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: sandbox
last_verified: 2025-01-01
review_interval_days: 30
supersedes: []
---

# Bound In-Memory Caches

## Decision

Cap every cache to bounded capacity.
`, 'utf8');

    const synIndex = await buildKnowledgeIndexFromRoot(kRoot);
    const synReq = {
      query: 'JavaScript memory cache tuning',
      context: {
        workspace: 'sandbox',
        task: 'JavaScript memory cache tuning',
        language: 'javascript',
        platform: 'windows',
        ide: 'antigravity',
      },
      byteBudget: 4096,
      now: new Date('2026-12-30T00:00:00Z'),
    };
    const res = queryKnowledge(synIndex, synReq);

    assert.equal(res.selected.some(m => m.id === 'CON-101'), false, 'java scope must not match javascript');
    assert.ok(res.skipped.some(s => s.id === 'CON-102' && s.reason === 'contradiction_open'));
    const adrMatch = res.selected.find(m => m.id === 'ADR-101');
    assert.ok(adrMatch && adrMatch.stale === true);
    const synPack = buildContextPack(synIndex, synReq);
    assert.match(synPack.text, /\[STALE — last verified 2025-01-01\]/);
    assert.match(synPack.text, /Action: Cap every cache to bounded capacity\./);
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
});

test('lifecycle hardening: promote preserves reproduced + atomically supersedes, verify/supersede work, and linter catches SHA-256 tamper', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'knowledge-lifecycle-hardening-'));
  try {
    await mkdir(join(sandbox, 'src'), { recursive: true });
    await writeFile(join(sandbox, 'src', 'modal.ts'), 'export const focusModal = () => true;\n', 'utf8');
    await mkdir(join(sandbox, '.agent', 'knowledge'), { recursive: true });

    // 1. Capture mirrors repo_file source into evidence[] when evidence omitted + trims whitespace title
    const cap = await captureKnowledge(makeCapture({ title: '   ' }), { projectRoot: sandbox, apply: true });
    assert.equal(cap.status, 'passed');

    // 2. Promote reproduced signal -> gotcha preserves status=reproduced and atomically supersedes SIG-001
    const prom = await promoteKnowledge('SIG-001', 'gotcha', { projectRoot: sandbox, apply: true });
    assert.equal(prom.status, 'passed');
    const gotchaRaw = await readFile(join(sandbox, '.agent', 'knowledge', 'gotchas', 'GOTCHA-001.md'), 'utf8');
    const gotchaMeta = parse(gotchaRaw.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '') as Record<string, unknown>;
    assert.equal(gotchaMeta.status, 'reproduced');
    assert.deepEqual(gotchaMeta.supersedes, ['SIG-001']);
    const sigRaw = await readFile(join(sandbox, '.agent', 'knowledge', 'signals', 'SIG-001.md'), 'utf8');
    const sigMeta = parse(sigRaw.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '') as Record<string, unknown>;
    assert.equal(sigMeta.status, 'superseded');
    assert.equal(sigMeta.superseded_by, 'GOTCHA-001');

    // 3. Duplicate ID rejected across slugged filenames
    await writeFile(
      join(sandbox, '.agent', 'knowledge', 'decisions', 'ADR-002-custom-slug.md'),
      gotchaRaw.replace('id: GOTCHA-001', 'id: ADR-002').replace('kind: gotcha', 'kind: decision').replace('status: reproduced', 'status: accepted\nimplementation_status: implemented'),
      'utf8',
    ).catch(async () => {
      await mkdir(join(sandbox, '.agent', 'knowledge', 'decisions'), { recursive: true });
      await writeFile(
        join(sandbox, '.agent', 'knowledge', 'decisions', 'ADR-002-custom-slug.md'),
        `---
id: ADR-002
schema_version: 1.0.0
kind: decision
title: Existing slugged ADR
status: accepted
implementation_status: implemented
scope:
  workspace: sandbox
claim: Existing decision already occupies ADR-002 under a slugged filename.
evidence:
  - type: repo_file
    ref: src/modal.ts
    result: supports
provenance:
  type: accepted_decision
  refs: [src/modal.ts]
confidence: high
valid_when:
  - field: workspace
    operator: equals
    value: sandbox
last_verified: 2026-12-30
review_interval_days: 180
supersedes: []
---

# Existing Slugged ADR

## Decision

Keep existing ADR.
`,
        'utf8',
      );
    });
    await captureKnowledge(makeCapture({ id: 'SIG-002', evidence_id: 'EVD-002', status: 'verified' }), { projectRoot: sandbox, apply: true });
    await assert.rejects(
      promoteKnowledge('SIG-002', 'decision', { projectRoot: sandbox, apply: true, provenanceOverride: 'accepted_decision' }),
      (error: unknown) => error instanceof KnowledgeCompilerError && error.code === 'ERR_TARGET_EXISTS',
    );

    // 4. Promote SIG-003 -> decision with --provenance accepted_decision works, verify + supersede work
    await captureKnowledge(makeCapture({ id: 'SIG-003', evidence_id: 'EVD-003', status: 'verified' }), { projectRoot: sandbox, apply: true });
    const decProm = await promoteKnowledge('SIG-003', 'decision', {
      projectRoot: sandbox,
      apply: true,
      provenanceOverride: 'accepted_decision',
    });
    assert.equal(decProm.status, 'passed');

    const verRes = await verifyKnowledge('ADR-003', { projectRoot: sandbox, apply: true });
    assert.equal(verRes.status, 'passed');

    const supRes = await supersedeKnowledge('ADR-002', 'ADR-003', { projectRoot: sandbox, apply: true });
    assert.equal(supRes.status, 'passed');

    const comp = await compileKnowledgeArtifacts({ projectRoot: sandbox, apply: true });
    assert.equal(comp.status, 'passed');
    const cleanAudit = await auditKnowledge(join(sandbox, '.agent', 'knowledge'), new Date(), { repositoryRoot: sandbox });
    assert.equal(cleanAudit.status, 'passed', JSON.stringify(cleanAudit.issues));

    // 5. Tamper with evidence/EVD-001.yaml -> linter MUST flag EVIDENCE_DIGEST_MISMATCH
    const evdPath = join(sandbox, '.agent', 'knowledge', 'evidence', 'EVD-001.yaml');
    const evdOriginal = await readFile(evdPath, 'utf8');
    await writeFile(evdPath, evdOriginal.replace('Transcript history row', 'Tampered observation text'), 'utf8');
    const tamperedAudit = await auditKnowledge(join(sandbox, '.agent', 'knowledge'), new Date(), { repositoryRoot: sandbox });
    assert.equal(tamperedAudit.status, 'failed');
    assert.ok(tamperedAudit.issues.some(i => i.code === 'EVIDENCE_DIGEST_MISMATCH'));
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
});

test('security, symlink isMain, empty scaffold & resolver hardening', async () => {
  // 1. secret-scanner SEC-09 no false positive on JS property, detects new URI/PEM schemes and EXAMPLE-in-body token
  const cleanCode = 'const out = s.generated_artifact_path_value;\n';
  assert.equal(scanForSecrets(cleanCode, 'src/ok.ts').violations.length, 0);
  const fakePg = ['postgresql', '://admin:', 'Sup3rS3cretPass', '@db.prod.internal:5432/app'].join('');
  const fakeMongo = ['mongodb+srv', '://admin:', 'Sup3rS3cretPass', '@cluster0.prod.mongodb.net/app'].join('');
  const fakePem = ['-----BEGIN ', 'ENCRYPTED PRIVATE ', 'KEY-----\nMIIF...'].join('');
  const fakeGh = ['ghp', 'realSecretWithEXAMPLEinBody123456'].join('_');
  assert.ok(scanForSecrets(`const db = "${fakePg}";`, 'src/a.ts').found);
  assert.ok(scanForSecrets(`const m = "${fakeMongo}";`, 'src/b.ts').found);
  assert.ok(scanForSecrets(fakePem, 'src/c.pem').found);
  assert.ok(scanForSecrets(`const t = "${fakeGh}";`, 'src/d.ts').found);

  // 2. Empty scaffold passes auditKnowledge and sets has_knowledge=false in detectProjectContext
  const emptyProj = await mkdtemp(join(tmpdir(), 'knowledge-empty-scaffold-'));
  try {
    await mkdir(join(emptyProj, '.agent', 'knowledge', 'signals'), { recursive: true });
    await mkdir(join(emptyProj, '.agent', 'knowledge', 'decisions'), { recursive: true });
    const ctx = detectProjectContext(emptyProj);
    assert.equal(ctx.has_knowledge, undefined);
    const report = await auditKnowledge(join(emptyProj, '.agent', 'knowledge'), new Date(), { repositoryRoot: emptyProj });
    assert.equal(report.status, 'passed');

    // 3. Symlinked/junction invocation of secret-scanner MUST execute (not silently exit 0 with empty stdout!)
    const linkTarget = join(REPO_ROOT, '.agent', 'skills', 'knowledge-compiler');
    const linkDest = join(emptyProj, '.agent', 'skills', 'knowledge-compiler');
    await mkdir(join(emptyProj, '.agent', 'skills'), { recursive: true });
    await symlink(linkTarget, linkDest, process.platform === 'win32' ? 'junction' : 'dir');
    const stdout = execFileSync(
      process.execPath,
      ['--import', 'tsx', join(linkDest, 'scripts', 'secret-scanner.ts'), '--root', emptyProj, '--format', 'json'],
      { cwd: REPO_ROOT, encoding: 'utf8', windowsHide: true },
    );
    const parsed = JSON.parse(stdout) as { status: string; files_checked: number };
    assert.equal(parsed.status, 'CLEAN');
  } finally {
    await rm(emptyProj, { recursive: true, force: true });
  }

  // 4. workflow-resolver marks knowledge-linter `lint` as read_only: true
  const resolved = resolveWorkflow({ workflow: 'knowledge', context: { has_knowledge: true }, format: 'json' });
  const lintCmd = resolved.recommended_commands.find(c => c.skill === 'knowledge-linter' && c.entrypoint === 'lint');
  assert.ok(lintCmd && lintCmd.read_only === true, 'knowledge-linter lint command must be read_only: true');
});
