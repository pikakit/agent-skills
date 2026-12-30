import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runCatalogGenerator as catalogMain } from '../scripts/generate-catalog.ts';
import { detectProjectContext } from '../scripts/utils/workflow-contract.ts';
import { listWorkflows, resolveAllWorkflows } from '../scripts/workflow-resolver.ts';
import { writeTransaction } from '../skills/knowledge-compiler/scripts/knowledge-store.ts';
import { captureKnowledge } from '../skills/knowledge-compiler/scripts/knowledge-core.ts';
import { compileKnowledgeArtifacts } from '../skills/knowledge-compiler/scripts/knowledge-index.ts';
import { buildKnowledgeIndexFromRoot } from '../skills/knowledge-compiler/scripts/retrieval/indexer.ts';
import { loadKnowledgeIndex, tryLoadCompiledKnowledgeIndex } from '../skills/knowledge-compiler/scripts/retrieval/loader.ts';
import { KnowledgeCompilerError } from '../skills/knowledge-compiler/scripts/knowledge-types.ts';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('cross-IDE discovery artifacts (root AGENTS.md, llms.txt, .agent/catalog.json) stay compact and in sync', async () => {
  const agentsText = await readFile(join(KIT_ROOT, 'AGENTS.md'), 'utf8');
  const llmsText = await readFile(join(KIT_ROOT, 'llms.txt'), 'utf8');
  const catalogRaw = await readFile(join(KIT_ROOT, '.agent', 'catalog.json'), 'utf8');

  assert.ok(Buffer.byteLength(agentsText, 'utf8') <= 3 * 1024, 'root AGENTS.md should stay <= 3 KiB');
  assert.ok(Buffer.byteLength(llmsText, 'utf8') <= 6 * 1024, 'root llms.txt should stay <= 6 KiB');

  const catalog = JSON.parse(catalogRaw) as {
    schema_version: string;
    skills: Array<{ id: string }>;
    workflows: Array<{ id: string }>;
    rules: Array<{ id: string }>;
  };
  assert.equal(catalog.schema_version, '1.0.0');
  assert.equal(catalog.skills.length, 58);
  assert.equal(catalog.workflows.length, 20);
  assert.equal(catalog.rules.length, 5);
  assert.ok(catalog.workflows.some(workflow => workflow.id === 'migrate'));
  assert.ok(catalog.skills.some(skill => skill.id === 'cloudflare-deploy'));
  assert.ok(catalog.skills.some(skill => skill.id === 'cloudflare-workers'));
  assert.ok(catalog.skills.some(skill => skill.id === 'ai-engineering'));

  assert.equal(catalogMain(['--check']), 0);
  assert.equal(catalogMain(['--unknown-flag']), 2);
});

test('knowledge-store enforces atomic .knowledge.lock, evicts dead locks, and handles concurrent transactions', async () => {
  const root = await mkdtemp(join(tmpdir(), 'pikakit-lock-test-'));
  try {
    const lockPath = join(root, '.knowledge.lock');

    // Live lock held by current process triggers ERR_LOCK_TIMEOUT under short timeout
    await writeFile(lockPath, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }), 'utf8');
    await assert.rejects(
      () => writeTransaction(root, [{ path: join(root, 'a.txt'), content: 'blocked' }], undefined, { timeoutMs: 120 }),
      (error: unknown) => error instanceof KnowledgeCompilerError && error.code === 'ERR_LOCK_TIMEOUT',
    );
    await rm(lockPath, { force: true });

    // Stale lock (> 30s old) is automatically evicted and transaction succeeds
    const staleDate = new Date(Date.now() - 60_000).toISOString();
    await writeFile(lockPath, JSON.stringify({ pid: 999_999_999, startedAt: staleDate }), 'utf8');
    await writeTransaction(root, [{ path: join(root, 'recovered.txt'), content: 'ok\n' }]);
    assert.equal(await readFile(join(root, 'recovered.txt'), 'utf8'), 'ok\n');
    assert.equal(existsSync(lockPath), false, 'lockfile must be cleaned up after commit');

    // Concurrent transactions serialize safely without corrupting files
    await Promise.all([
      writeTransaction(root, [{ path: join(root, 'w1.txt'), content: 'one\n', mustCreate: true }]),
      writeTransaction(root, [{ path: join(root, 'w2.txt'), content: 'two\n', mustCreate: true }]),
      writeTransaction(root, [{ path: join(root, 'w3.txt'), content: 'three\n', mustCreate: true }]),
    ]);
    assert.equal(await readFile(join(root, 'w1.txt'), 'utf8'), 'one\n');
    assert.equal(await readFile(join(root, 'w2.txt'), 'utf8'), 'two\n');
    assert.equal(await readFile(join(root, 'w3.txt'), 'utf8'), 'three\n');
    assert.equal(existsSync(lockPath), false);
  } finally {
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('retrieval loader consumes compiled generated index fast-path and invalidates cleanly on drift', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-fastpath-'));
  try {
    await mkdir(join(repo, 'src'), { recursive: true });
    await writeFile(join(repo, 'src', 'index.ts'), 'export const fast = true;\n', 'utf8');

    await captureKnowledge({
      id: 'SIG-201',
      title: 'Fast-path compiled retrieval index matches live parse',
      claim: 'Compiled lexical index fast-path must match live Markdown parsing and fall back on drift.',
      status: 'verified',
      confidence: 'high',
      scope: { workspace: 'fast-app', components: ['retrieval'] },
      source: { type: 'repo_file', ref: 'src/index.ts' },
      evidence: [{ type: 'repo_file', ref: 'src/index.ts', result: 'supports', verified_at: '2026-12-30T10:00:00Z' }],
      provenance: { type: 'repository_verification', refs: ['src/index.ts'] },
      observed_at: '2026-12-30T10:00:00Z',
    }, { projectRoot: repo, apply: true });

    const knowledgeRoot = join(repo, '.agent', 'knowledge');
    await compileKnowledgeArtifacts({ projectRoot: repo, apply: true });

    const compiled = await tryLoadCompiledKnowledgeIndex(knowledgeRoot);
    assert.ok(compiled, 'Expected compiled generated index fast-path hit after compile --apply');
    const live = await buildKnowledgeIndexFromRoot(knowledgeRoot);
    assert.deepEqual(compiled, live);

    // Mutate Markdown source -> fast-path must detect drift and return null, while loadKnowledgeIndex falls back live
    const sigFile = join(knowledgeRoot, 'signals', 'SIG-201.md');
    const original = await readFile(sigFile, 'utf8');
    await writeFile(sigFile, `${original}\nExtra uncompiled observation line.\n`, 'utf8');
    assert.equal(await tryLoadCompiledKnowledgeIndex(knowledgeRoot), null);
    const fallback = await loadKnowledgeIndex(knowledgeRoot);
    assert.equal(fallback.documents.length, 1);
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('detectProjectContext handles monorepos and 2026 stacks; workflow-resolver supports --list and --all', async () => {
  const mono = await mkdtemp(join(tmpdir(), 'pikakit-mono-2026-'));
  try {
    await writeFile(join(mono, 'pnpm-workspace.yaml'), 'packages:\n  - "apps/*"\n  - "services/*"\n', 'utf8');
    await writeFile(join(mono, 'bun.lock'), '', 'utf8');
    await writeFile(join(mono, 'fly.toml'), 'app = "demo"\n', 'utf8');
    await mkdir(join(mono, 'apps', 'web'), { recursive: true });
    await writeFile(join(mono, 'apps', 'web', 'package.json'), JSON.stringify({
      name: '@mono/web',
      dependencies: { astro: '^5.0.0', 'better-auth': '^1.0.0', '@libsql/client': '^0.14.0' },
      devDependencies: { '@tailwindcss/vite': '^4.0.0', typescript: '^5.7.0' },
    }), 'utf8');
    await mkdir(join(mono, 'services', 'worker'), { recursive: true });
    await writeFile(join(mono, 'services', 'worker', 'go.mod'), 'module example.com/worker\n\ngo 1.23\n', 'utf8');

    const detected = detectProjectContext(mono);
    assert.equal(detected.is_monorepo, true);
    assert.ok((detected.runtime as string[]).includes('bun'));
    assert.ok((detected.framework as string[]).includes('astro'));
    assert.ok((detected.styling as string[]).includes('tailwind'));
    assert.equal(detected.auth, true);
    assert.equal(detected.has_database, true);
    assert.ok((detected.provider as string[]).includes('fly'));

    const listed = listWorkflows({ project: KIT_ROOT });
    assert.equal(listed.count, 20);
    const resolvedAll = resolveAllWorkflows({ project: mono, autoContext: true, context: {}, format: 'json' });
    assert.equal(resolvedAll.count, 20);
    assert.equal(resolvedAll.workflows.length, 20);
  } finally {
    await rm(mono, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
