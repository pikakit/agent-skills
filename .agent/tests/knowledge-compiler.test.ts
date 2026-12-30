import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import { parse } from 'yaml';
import { captureKnowledge, promoteKnowledge } from '../skills/knowledge-compiler/scripts/knowledge-core.ts';
import { compileKnowledgeArtifacts } from '../skills/knowledge-compiler/scripts/knowledge-index.ts';
import { writeTransaction } from '../skills/knowledge-compiler/scripts/knowledge-store.ts';
import type { CaptureInput } from '../skills/knowledge-compiler/scripts/knowledge-types.ts';
import { KnowledgeCompilerError } from '../skills/knowledge-compiler/scripts/knowledge-types.ts';
import { runKnowledgeCli } from '../skills/knowledge-compiler/scripts/knowledge.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');
const fakeSecret = ['sk', 'abcdefghijklmnopqrstuvwxyz123456789'].join('-');

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), 'knowledge-compiler-'));
  await mkdir(join(root, '.agent', 'knowledge'), { recursive: true });
  return root;
}

function todayIsoUtc(): string {
  return `${new Date().toISOString().slice(0, 10)}T00:00:00Z`;
}

function captureInput(overrides: Partial<CaptureInput> = {}): CaptureInput {
  return {
    id: 'SIG-001',
    evidence_id: 'EVD-001',
    title: 'Modal selector priority',
    claim: 'Antigravity permission prompts must be selected before transcript history rows.',
    observation: 'A transcript history row received the click while an actionable permission prompt was visible.',
    status: 'reproduced',
    scope: { workspace: 'fixture', components: ['cdp'], platforms: ['windows'], ide: ['antigravity'] },
    source: { type: 'regression_test', ref: '.agent/tests/cdp-modal.test.ts' },
    evidence: [{ type: 'regression_test', ref: '.agent/tests/cdp-modal.test.ts', result: 'supports' }],
    provenance: { type: 'repository_verification', refs: ['.agent/tests/cdp-modal.test.ts'] },
    confidence: 'high',
    valid_when: [{ field: 'ide', operator: 'equals', value: 'antigravity' }],
    observed_at: todayIsoUtc(),
    review_interval_days: 180,
    ...overrides,
  };
}

async function captureOutput<T>(action: () => Promise<T>): Promise<{ value: T; stdout: string; stderr: string }> {
  let stdout = '';
  let stderr = '';
  const oldOut = process.stdout.write;
  const oldErr = process.stderr.write;
  process.stdout.write = ((chunk: string | Uint8Array) => { stdout += chunk.toString(); return true; }) as typeof process.stdout.write;
  process.stderr.write = ((chunk: string | Uint8Array) => { stderr += chunk.toString(); return true; }) as typeof process.stderr.write;
  try {
    return { value: await action(), stdout, stderr };
  } finally {
    process.stdout.write = oldOut;
    process.stderr.write = oldErr;
  }
}

test('capture is dry-run by default and apply writes schema-valid immutable evidence and signal', async () => {
  const root = await fixture();
  const input = captureInput();
  const preview = await captureKnowledge(input, { projectRoot: root });
  assert.equal(preview.applied, false);
  await assert.rejects(readFile(join(root, '.agent', 'knowledge', 'evidence', 'EVD-001.yaml')));

  const applied = await captureKnowledge(input, { projectRoot: root, apply: true });
  assert.equal(applied.applied, true);
  const evidence = parse(await readFile(join(root, '.agent', 'knowledge', 'evidence', 'EVD-001.yaml'), 'utf8')) as Record<string, unknown>;
  const schema = JSON.parse(await readFile(join(process.cwd(), '.agent', 'standards', 'evidence.schema.json'), 'utf8')) as object;
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const validateEvidence = ajv.compile(schema);
  assert.equal(validateEvidence(evidence), true, JSON.stringify(validateEvidence.errors));
  const signal = await readFile(join(root, '.agent', 'knowledge', 'signals', 'SIG-001.md'), 'utf8');
  const signalMetadata = parse(signal.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '') as Record<string, unknown>;
  const knowledgeSchema = JSON.parse(await readFile(join(process.cwd(), '.agent', 'standards', 'knowledge.schema.json'), 'utf8')) as object;
  const validateSignal = ajv.compile(knowledgeSchema);
  assert.equal(validateSignal(signalMetadata), true, JSON.stringify(validateSignal.errors));
  assert.match(signal, /schema_version: "1\.0\.0"/);
  assert.match(signal, /\.\.\/evidence\/EVD-001\.yaml/);

  await assert.rejects(
    captureKnowledge({ ...input, claim: `${input.claim} changed` }, { projectRoot: root, apply: true }),
    (error: unknown) => error instanceof KnowledgeCompilerError && error.code === 'ERR_TARGET_EXISTS',
  );
  assert.equal(await readFile(join(root, '.agent', 'knowledge', 'signals', 'SIG-001.md'), 'utf8'), signal);
});

test('capture rejects sensitive candidate content without writing it', async () => {
  const root = await fixture();
  await assert.rejects(
    captureKnowledge(captureInput({ observation: `Observed leaked token ${fakeSecret} in diagnostic output.` }), { projectRoot: root }),
    (error: unknown) => error instanceof KnowledgeCompilerError && error.code === 'ERR_SECRET_DETECTED',
  );
  await assert.rejects(readFile(join(root, '.agent', 'knowledge', 'evidence', 'EVD-001.yaml')));
});

test('promotion enforces verification and writes durable schema-shaped knowledge', async () => {
  const root = await fixture();
  await captureKnowledge(captureInput({ status: 'observed' }), { projectRoot: root, apply: true });
  await assert.rejects(
    promoteKnowledge('SIG-001', 'gotcha', { projectRoot: root, apply: true }),
    (error: unknown) => error instanceof KnowledgeCompilerError && error.code === 'ERR_PROMOTION_GATE',
  );

  const verifiedRoot = await fixture();
  await captureKnowledge(captureInput({ status: 'verified' }), { projectRoot: verifiedRoot, apply: true });
  const promoted = await promoteKnowledge('SIG-001', 'gotcha', { projectRoot: verifiedRoot, apply: true });
  assert.deepEqual(promoted.details, { signal_id: 'SIG-001', knowledge_id: 'GOTCHA-001', kind: 'gotcha' });
  const content = await readFile(join(verifiedRoot, '.agent', 'knowledge', 'gotchas', 'GOTCHA-001.md'), 'utf8');
  assert.match(content, /^---\n/);
  assert.doesNotMatch(content, /source_signal:/);
  const metadata = parse(content.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? '') as Record<string, unknown>;
  const schema = JSON.parse(await readFile(join(process.cwd(), '.agent', 'standards', 'knowledge.schema.json'), 'utf8')) as object;
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  assert.equal(validate(metadata), true, JSON.stringify(validate.errors));
});

test('compile emits deterministic retrieval artifacts and check detects drift', async () => {
  const root = await fixture();
  await captureKnowledge(captureInput({ status: 'verified' }), { projectRoot: root, apply: true });
  const preview = await compileKnowledgeArtifacts({ projectRoot: root });
  assert.equal(preview.changed, true);
  assert.equal(preview.files?.length, 3);
  const stale = await compileKnowledgeArtifacts({ projectRoot: root, check: true });
  assert.equal(stale.status, 'failed');
  assert.equal(stale.code, 'ERR_GENERATED_STALE');

  await compileKnowledgeArtifacts({ projectRoot: root, apply: true });
  const catalogPath = join(root, '.agent', 'knowledge', 'generated', 'catalog.json');
  const first = await readFile(catalogPath);
  const clean = await compileKnowledgeArtifacts({ projectRoot: root, check: true });
  assert.equal(clean.status, 'passed');
  assert.equal(clean.changed, false);
  await compileKnowledgeArtifacts({ projectRoot: root, apply: true });
  assert.deepEqual(await readFile(catalogPath), first);
});

test('write transaction rejects root escape and restores exact bytes after post-write failure', async () => {
  const root = await fixture();
  const knowledgeRoot = join(root, '.agent', 'knowledge');
  const target = join(knowledgeRoot, 'generated', 'catalog.json');
  const original = Buffer.from([0, 1, 2, 13, 10, 255]);
  await mkdir(join(knowledgeRoot, 'generated'), { recursive: true });
  await writeFile(target, original);

  await assert.rejects(
    writeTransaction(knowledgeRoot, [{ path: join(root, 'outside.txt'), content: 'outside' }]),
    (error: unknown) => error instanceof KnowledgeCompilerError && error.code === 'ERR_OUTSIDE_ROOT',
  );
  await assert.rejects(
    writeTransaction(knowledgeRoot, [{ path: target, content: '{"changed":true}\n' }], async () => { throw new Error('verification failed'); }),
    /verification failed/,
  );
  assert.deepEqual(await readFile(target), original);
});

test('CLI JSON mode emits one parseable document and stable exit codes', async () => {
  const root = await fixture();
  const inputPath = join(root, 'event.json');
  await writeFile(inputPath, JSON.stringify(captureInput()), 'utf8');
  const success = await captureOutput(() => runKnowledgeCli(['capture', '--input', inputPath, '--root', root, '--format', 'json']));
  assert.equal(success.value, 0);
  assert.equal(success.stderr, '');
  assert.equal((JSON.parse(success.stdout) as { status: string }).status, 'passed');
  assert.equal(success.stdout.trim().split(/\r?\n/).length, 1);

  const failure = await captureOutput(() => runKnowledgeCli(['capture', '--root', root, '--format=json']));
  assert.equal(failure.value, 2);
  assert.equal(failure.stderr, '');
  assert.equal((JSON.parse(failure.stdout) as { code: string }).code, 'ERR_USAGE');

  const blockedPath = join(root, 'blocked.json');
  await writeFile(blockedPath, JSON.stringify(captureInput({
    observation: `Observed leaked token ${fakeSecret} in diagnostic output.`,
  })), 'utf8');
  const blocked = await captureOutput(() => runKnowledgeCli(['capture', '--input', blockedPath, '--root', root, '--format=json']));
  assert.equal(blocked.value, 1);
  assert.equal(blocked.stderr, '');
  assert.equal((JSON.parse(blocked.stdout) as { code: string }).code, 'ERR_SECRET_DETECTED');
});

test('unified CLI queries and builds an Antigravity context pack from validated IDE JSON', async () => {
  const root = await fixture();
  await captureKnowledge(captureInput({ status: 'verified' }), { projectRoot: root, apply: true });
  const contextPath = join(root, 'ide-context.json');
  await writeFile(contextPath, JSON.stringify({
    schema_version: '1.0.0',
    workspace: 'fixture',
    task: 'Fix the cdp modal selector priority',
    language: 'typescript',
    platform: 'windows',
    ide: 'antigravity',
    budget_bytes: 2048,
  }), 'utf8');

  const query = await captureOutput(() => runKnowledgeCli(['query', '--root', root, '--input', contextPath, '--format=json']));
  assert.equal(query.value, 0);
  assert.equal(query.stderr, '');
  const queryJson = JSON.parse(query.stdout) as { details: { result: { selected: Array<{ id: string }> } } };
  assert.equal(queryJson.details.result.selected[0]?.id, 'SIG-001');

  const context = await captureOutput(() => runKnowledgeCli(['context', '--root', root, '--input', contextPath, '--budget', '2048', '--format=json']));
  assert.equal(context.value, 0);
  const contextJson = JSON.parse(context.stdout) as { details: { result: { text: string; byteLength: number } } };
  assert.match(contextJson.details.result.text, /SIG-001/);
  assert.ok(contextJson.details.result.byteLength <= 2048);
});

test('CLI --input - reads UTF-8 JSON from stdin for capture and retrieval without creating temp files', async () => {
  const root = await fixture();
  const payload = JSON.stringify(captureInput({ status: 'verified' }));
  const captured = await captureOutput(() => runKnowledgeCli(
    ['capture', '--input', '-', '--apply', '--format', 'json', '--root', root],
    async () => payload,
  ));
  assert.equal(captured.value, 0);
  assert.equal(captured.stderr, '');
  const parsed = JSON.parse(captured.stdout) as { status: string; applied: boolean; details: { signal_id: string; evidence_id: string } };
  assert.equal(parsed.status, 'passed');
  assert.equal(parsed.applied, true);
  assert.deepEqual(parsed.details, { signal_id: 'SIG-001', evidence_id: 'EVD-001' });
  assert.deepEqual(await readdir(root), ['.agent']);
  assert.match(await readFile(join(root, '.agent', 'knowledge', 'signals', 'SIG-001.md'), 'utf8'), /SIG-001/);
  assert.match(await readFile(join(root, '.agent', 'knowledge', 'evidence', 'EVD-001.yaml'), 'utf8'), /EVD-001/);

  const idePayload = JSON.stringify({
    schema_version: '1.0.0',
    workspace: 'fixture',
    task: 'Fix the cdp modal selector priority',
    language: 'typescript',
    platform: 'windows',
    ide: 'antigravity',
    budget_bytes: 2048,
  });
  const queried = await captureOutput(() => runKnowledgeCli(
    ['query', '--root', root, '--input=-', '--format=json'],
    async () => idePayload,
  ));
  assert.equal(queried.value, 0);
  assert.equal(queried.stderr, '');
  const queryJson = JSON.parse(queried.stdout) as { details: { result: { selected: Array<{ id: string }> } } };
  assert.equal(queryJson.details.result.selected[0]?.id, 'SIG-001');

  const empty = await captureOutput(() => runKnowledgeCli(
    ['capture', '--input', '-', '--root', root, '--format=json'],
    async () => '   ',
  ));
  assert.equal(empty.value, 2);
  assert.equal(empty.stderr, '');
  assert.equal((JSON.parse(empty.stdout) as { code: string }).code, 'ERR_INPUT_READ');
});
