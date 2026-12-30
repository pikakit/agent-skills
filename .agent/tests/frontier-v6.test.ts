import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('v6.0: 2-tier execution protocol and always-on context stay strictly within token budgets', async () => {
  const agents = await readFile(join(KIT_ROOT, 'AGENTS.md'), 'utf8');
  const core = await readFile(join(KIT_ROOT, '.agent', 'workflows', 'references', 'execution-core.md'), 'utf8');
  const orch = await readFile(join(KIT_ROOT, '.agent', 'workflows', 'references', 'execution-orchestration.md'), 'utf8');
  const proto = await readFile(join(KIT_ROOT, '.agent', 'workflows', 'references', 'execution-protocol.md'), 'utf8');

  assert.ok(Buffer.byteLength(agents, 'utf8') <= 3072, 'AGENTS.md must stay <= 3 KiB');
  assert.ok(Buffer.byteLength(core, 'utf8') <= 3600, 'execution-core.md must stay <= 3600 B');
  assert.ok(Buffer.byteLength(orch, 'utf8') <= 5600, 'execution-orchestration.md must stay <= 5600 B');
  assert.ok(Buffer.byteLength(proto, 'utf8') <= 7500, 'execution-protocol.md must stay slim');
  assert.match(agents, /Fast-Path Bypass|fast-path/i);
  assert.match(proto, /execution-core\.md/);
  assert.match(proto, /execution-orchestration\.md/);
});

test('v6.0: zero-dep .agent/runtime/*.mjs bundles execute with bare node (0 tsx) and support --max-full-skills & --with-knowledge', async () => {
  const manifestRaw = await readFile(join(KIT_ROOT, '.agent', 'runtime', 'manifest.json'), 'utf8');
  const manifest = JSON.parse(manifestRaw) as { entry_count: number; entries: Record<string, string> };
  assert.equal(manifest.entry_count, 19);

  // Bare `node` (NO --import tsx!) on workflow-resolver.mjs with --max-full-skills & --with-knowledge
  const resolverMjs = join(KIT_ROOT, '.agent', 'runtime', 'workflow-resolver.mjs');
  const res = spawnSync(
    process.execPath,
    [
      resolverMjs,
      'build',
      '--effort',
      'standard',
      '--max-full-skills',
      '2',
      '--with-knowledge',
      '--task',
      'TypeScript import resolution and Markdown knowledge source of truth',
      '--context',
      'has_ui=true',
      '--context',
      'framework=nextjs',
      '--context',
      'language=typescript',
      '--format',
      'json',
    ],
    { cwd: KIT_ROOT, encoding: 'utf8', windowsHide: true, timeout: 30000 },
  );
  assert.equal(res.status, 0, res.stdout + res.stderr);
  assert.equal(res.stderr.trim(), '');
  const parsed = JSON.parse(res.stdout) as {
    status: string;
    recommended_commands: Array<{ runtime_argv?: string[] }>;
    knowledge_context?: { bytes: number; selected_ids: string[]; markdown: string } | null;
  };
  assert.equal(parsed.status, 'passed');
  assert.ok(parsed.recommended_commands.some(c => Array.isArray(c.runtime_argv) && c.runtime_argv[0] === 'node'));
  assert.ok(parsed.knowledge_context && parsed.knowledge_context.bytes > 0 && parsed.knowledge_context.bytes <= 2048);
  assert.ok(parsed.knowledge_context.selected_ids.length > 0);
});

test('v6.0: eval-ab 12-task benchmark passes 12/12 on zero-dep .mjs runtime', () => {
  const res = spawnSync(
    process.execPath,
    ['--import', 'tsx', join(KIT_ROOT, '.agent', 'scripts', 'eval-ab.ts'), '--runtime', 'mjs', '--format', 'json'],
    { cwd: KIT_ROOT, encoding: 'utf8', windowsHide: true, timeout: 90000 },
  );
  assert.equal(res.status, 0, res.stdout + res.stderr);
  const report = JSON.parse(res.stdout) as {
    status: string;
    summary: { total: number; passed: number; failed: number };
    context_budget: { always_on_bytes: number; core_protocol_bytes: number };
  };
  assert.equal(report.status, 'passed');
  assert.equal(report.summary.total, 12);
  assert.equal(report.summary.passed, 12);
  assert.equal(report.summary.failed, 0);
  assert.ok(report.context_budget.always_on_bytes <= 13000);
  assert.ok(report.context_budget.core_protocol_bytes <= 3600);
});

test('v6.0: version-sync is dry-run by default, passes --check, and syncs package/lock/README/docs/scripts safely in sandbox', async () => {
  const { mkdtemp, mkdir, rm, writeFile } = await import('node:fs/promises');
  const { tmpdir } = await import('node:os');
  const { syncVersion } = await import('../scripts/version-sync.ts');

  // 1. Live repo passes --check cleanly (0 drifted files)
  const liveCheck = syncVersion({ root: KIT_ROOT, check: true });
  assert.equal(liveCheck.status, 'passed', JSON.stringify(liveCheck));
  assert.deepEqual(liveCheck.changed_files, []);

  // 2. Dry-run preview does not mutate sandbox; --apply updates package.json, package-lock.json, README.md, docs/README.md, and @version
  const sandbox = await mkdtemp(join(tmpdir(), 'pikakit-ver-sync-'));
  try {
    await mkdir(join(sandbox, 'docs'), { recursive: true });
    await mkdir(join(sandbox, '.agent', 'skills', 'demo', 'scripts'), { recursive: true });
    await mkdir(join(sandbox, '.agent', 'workflows'), { recursive: true });
    await mkdir(join(sandbox, '.agent', 'rules'), { recursive: true });
    await writeFile(
      join(sandbox, 'package.json'),
      '{\n  "name": "demo",\n  "version": "3.9.224",\n  "description": "1 public (1 total) skills, 1 workflows, 0 executable entrypoints"\n}\n',
      'utf8',
    );
    await writeFile(
      join(sandbox, 'package-lock.json'),
      '{\n  "name": "demo",\n  "version": "3.9.224",\n  "packages": {\n    "": {\n      "name": "demo",\n      "version": "3.9.224"\n    }\n  }\n}\n',
      'utf8',
    );
    await writeFile(
      join(sandbox, 'README.md'),
      'npm-v3.9.224\n**PikaKit v3.9.224** · 1 Public (1 Total) Skills · 1 Workflows · 0 Entrypoints · 1 Rules\n',
      'utf8',
    );
    await writeFile(
      join(sandbox, 'docs', 'README.md'),
      '> PikaKit v3.9.224 | 1 public (1 total) skills | 1 workflows | 0 executable entrypoints | 1 rules\n',
      'utf8',
    );
    await writeFile(
      join(sandbox, '.agent', 'skills', 'demo', 'SKILL.md'),
      '---\nname: demo\ndescription: demo\nmetadata:\n  id: demo\n---\n# Demo\n',
      'utf8',
    );
    await writeFile(
      join(sandbox, '.agent', 'skills', 'demo', 'scripts', 'tool.ts'),
      '/**\n * @version 3.9.224\n */\nexport const ok = true;\n',
      'utf8',
    );
    await writeFile(join(sandbox, '.agent', 'workflows', 'cook.md'), '# cook\n', 'utf8');
    await writeFile(join(sandbox, '.agent', 'rules', 'GEMINI.md'), '# rule\n', 'utf8');

    const dry = syncVersion({ root: sandbox, target: '4.0.0' });
    assert.equal(dry.mode, 'dry_run');
    assert.equal(dry.applied, false);
    assert.equal(dry.changed_files.length, 5);
    assert.match(await readFile(join(sandbox, 'package.json'), 'utf8'), /"3\.9\.224"/);

    const applied = syncVersion({ root: sandbox, target: '4.0.0', apply: true, rebuild: false });
    assert.equal(applied.status, 'passed');
    assert.equal(applied.applied, true);
    assert.match(await readFile(join(sandbox, 'package.json'), 'utf8'), /"4\.0\.0"/);
    assert.equal((await readFile(join(sandbox, 'package-lock.json'), 'utf8')).match(/"4\.0\.0"/g)?.length, 2);
    assert.match(await readFile(join(sandbox, 'README.md'), 'utf8'), /npm-v4\.0\.0/);
    assert.match(await readFile(join(sandbox, 'docs', 'README.md'), 'utf8'), /PikaKit v4\.0\.0/);
    assert.match(await readFile(join(sandbox, '.agent', 'skills', 'demo', 'scripts', 'tool.ts'), 'utf8'), /@version 4\.0\.0/);

    const postCheck = syncVersion({ root: sandbox, check: true });
    assert.equal(postCheck.status, 'passed', JSON.stringify(postCheck));
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
});
