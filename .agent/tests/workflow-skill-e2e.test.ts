import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { main as workflowResolverMain, resolveWorkflow } from '../scripts/workflow-resolver.ts';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TSX_IMPORT = pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;

function runScript(
  relativeScript: string,
  args: string[],
  options: { cwd?: string; input?: string } = {},
): { status: number | null; stdout: string; stderr: string } {
  const scriptPath = join(KIT_ROOT, relativeScript);
  const result = spawnSync(process.execPath, ['--import', TSX_IMPORT, scriptPath, ...args], {
    cwd: options.cwd ?? KIT_ROOT,
    input: options.input,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60_000,
  });
  return {
    status: result.status,
    stdout: result.stdout ?? '',
    stderr: result.stderr ?? '',
  };
}

test('E2E /knowledge: stdin capture -> promote -> compile -> lint passes on fresh and curated consumer repos', async () => {
  const freshRepo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-knowledge-fresh-'));
  const curatedRepo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-knowledge-curated-'));
  try {
    await mkdir(join(freshRepo, 'src'), { recursive: true });
    await writeFile(join(freshRepo, 'src', 'app.ts'), 'export const answer = 42;\n', 'utf8');

    const payload = JSON.stringify({
      id: 'SIG-101',
      title: 'Solution tsconfig references require project-specific typecheck',
      claim: 'Vite solution-style tsconfig references must check each referenced config with tsc --noEmit -p.',
      status: 'verified',
      confidence: 'high',
      scope: { workspace: 'consumer-app', components: ['typecheck'] },
      source: { type: 'repo_file', ref: 'src/app.ts' },
      evidence: [
        { type: 'repo_file', ref: 'src/app.ts', result: 'supports', verified_at: '2026-12-30T10:00:00Z' },
      ],
      provenance: { type: 'repository_verification', refs: ['src/app.ts'] },
      observed_at: '2026-12-30T10:00:00Z',
    });

    const capture = runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'capture', '--input', '-', '--apply', '--root', freshRepo, '--format', 'json',
    ], { input: payload });
    assert.equal(capture.status, 0, capture.stdout + capture.stderr);

    const promote = runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'promote', 'SIG-101', '--kind', 'gotcha', '--apply', '--root', freshRepo, '--format', 'json',
    ]);
    assert.equal(promote.status, 0, promote.stdout + promote.stderr);

    const compile = runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'compile', '--apply', '--root', freshRepo, '--format', 'json',
    ]);
    assert.equal(compile.status, 0, compile.stdout + compile.stderr);

    const lintFresh = runScript('.agent/skills/knowledge-linter/scripts/audit_knowledge.ts', [
      '--root', freshRepo, '--format', 'json',
    ]);
    assert.equal(lintFresh.status, 0, lintFresh.stdout + lintFresh.stderr);
    const freshReport = JSON.parse(lintFresh.stdout) as { status: string; issues: unknown[] };
    assert.equal(freshReport.status, 'passed');
    assert.equal(freshReport.issues.length, 0);

    // Reject unscoped observation without note fail-closed
    const badObservationPayload = JSON.stringify({
      id: 'SIG-102',
      claim: 'Unscoped observation evidence without note must fail fast before writing files.',
      status: 'verified',
      confidence: 'high',
      scope: { workspace: 'consumer-app' },
      source: { type: 'repo_file', ref: 'src/app.ts' },
      evidence: [{ type: 'observation', ref: 'src/app.ts', result: 'supports' }],
      provenance: { type: 'repository_verification', refs: ['src/app.ts'] },
      observed_at: '2026-12-30T10:00:00Z',
    });
    const badCapture = runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'capture', '--input', '-', '--apply', '--root', freshRepo, '--format', 'json',
    ], { input: badObservationPayload });
    assert.equal(badCapture.status, 1);

    // Curated repo with existing _index.md & _graph.md stays synced after compile --apply
    await mkdir(join(curatedRepo, 'src'), { recursive: true });
    await writeFile(join(curatedRepo, 'src', 'app.ts'), 'export const curated = true;\n', 'utf8');
    await mkdir(join(curatedRepo, '.agent', 'knowledge'), { recursive: true });
    await writeFile(join(curatedRepo, '.agent', 'knowledge', '_index.md'), [
      '# Knowledge Index',
      '',
      '## Active Knowledge',
      '',
      '## Inventory',
      '',
      '| Kind | Active |',
      '|---|---:|',
      '| Decisions | 0 |',
      '| Concepts | 0 |',
      '| Gotchas | 0 |',
      '| Signals | 0 |',
      '| Playbooks | 0 |',
      '| Invariants | 0 |',
      '| **Total durable artifacts** | **0** |',
      '',
    ].join('\n'), 'utf8');
    await writeFile(join(curatedRepo, '.agent', 'knowledge', '_graph.md'), '# Knowledge Graph\n\n## Nodes\n\n', 'utf8');

    assert.equal(runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'capture', '--input', '-', '--apply', '--root', curatedRepo, '--format', 'json',
    ], { input: payload }).status, 0);
    assert.equal(runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'promote', 'SIG-101', '--kind', 'gotcha', '--apply', '--root', curatedRepo, '--format', 'json',
    ]).status, 0);
    assert.equal(runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'compile', '--apply', '--root', curatedRepo, '--format', 'json',
    ]).status, 0);
    const lintCurated = runScript('.agent/skills/knowledge-linter/scripts/audit_knowledge.ts', [
      '--root', curatedRepo, '--format', 'json',
    ]);
    assert.equal(lintCurated.status, 0, lintCurated.stdout + lintCurated.stderr);
  } finally {
    await rm(freshRepo, { recursive: true, force: true });
    await rm(curatedRepo, { recursive: true, force: true });
  }
});

test('E2E secret-scanner: --all scans consumer cwd and supports --format json cleanly', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-secret-'));
  try {
    const fakeToken = ['ghp', '_', '1234567890abcdef1234567890abcdef1234'].join('');
    await writeFile(join(repo, 'leak.txt'), `token=${fakeToken}\n`, 'utf8');

    const scan = runScript('.agent/skills/knowledge-compiler/scripts/secret-scanner.ts', [
      '--all', '--format', 'json',
    ], { cwd: repo });
    assert.equal(scan.status, 1, scan.stdout + scan.stderr);
    const parsed = JSON.parse(scan.stdout) as { status: string; violations: Array<{ file: string }> };
    assert.equal(parsed.status, 'FAILED');
    assert.ok(parsed.violations.some(item => item.file.includes('leak.txt')));

    const badFlag = runScript('.agent/skills/knowledge-compiler/scripts/secret-scanner.ts', [
      '--unknown-flag', '--format', 'json',
    ], { cwd: repo });
    assert.equal(badFlag.status, 2);
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('E2E problem-checker: catches errors in Vite solution-style tsconfig references and honors --format json', async () => {
  const viteRepo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-vite-ts-'));
  const plainRepo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-nots-'));
  try {
    await mkdir(join(viteRepo, 'src'), { recursive: true });
    await writeFile(join(viteRepo, 'tsconfig.json'), JSON.stringify({
      files: [],
      references: [{ path: './tsconfig.app.json' }],
    }, null, 2), 'utf8');
    await writeFile(join(viteRepo, 'tsconfig.app.json'), JSON.stringify({
      compilerOptions: {
        strict: true,
        noEmit: true,
        target: 'ES2022',
        module: 'ESNext',
      },
      include: ['src'],
    }, null, 2), 'utf8');
    await writeFile(join(viteRepo, 'src', 'broken.ts'), 'export const count: number = "not-a-number";\n', 'utf8');

    const jsonRun = runScript('.agent/skills/problem-checker/scripts/check_problems.ts', [
      '--root', viteRepo, '--format', 'json',
    ]);
    assert.equal(jsonRun.status, 1, jsonRun.stdout + jsonRun.stderr);
    const report = JSON.parse(jsonRun.stdout) as {
      status: string;
      errors: Array<{ code: string; file: string }>;
      configsChecked?: string[];
    };
    assert.equal(report.status, 'BLOCKED');
    assert.ok(report.errors.some(err => err.code === 'TS2322' && err.file.includes('broken.ts')));
    assert.ok(report.configsChecked?.some(cfg => cfg.includes('tsconfig.app.json')));

    const textRun = runScript('.agent/skills/problem-checker/scripts/check_problems.ts', [viteRepo]);
    assert.equal(textRun.status, 1);
    assert.match(textRun.stdout + textRun.stderr, /TS2322/);

    const skipRun = runScript('.agent/skills/problem-checker/scripts/check_problems.ts', ['--root', plainRepo]);
    assert.equal(skipRun.status, 0);
    assert.match(skipRun.stdout, /SKIPPED \(not_configured\):/);

    const badFlag = runScript('.agent/skills/problem-checker/scripts/check_problems.ts', ['--bogus-flag']);
    assert.equal(badFlag.status, 2);
  } finally {
    await rm(viteRepo, { recursive: true, force: true });
    await rm(plainRepo, { recursive: true, force: true });
  }
});

test('E2E auto_preview: verify subcommand, exit 2 on bad flags, and no deadlock stopping unhealthy owned PID', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-preview-'));
  let sleeper: ReturnType<typeof spawn> | null = null;
  try {
    const bad = runScript('.agent/scripts/auto_preview.ts', ['unknown-action', '--root', repo]);
    assert.equal(bad.status, 2);

    // Spawn an owned detached sleeper process that does NOT listen on port 43991 (unhealthy state)
    sleeper = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], {
      cwd: tmpdir(),
      detached: true,
      windowsHide: true,
      stdio: 'ignore',
    });
    sleeper.unref();
    assert.ok(sleeper.pid && sleeper.pid > 0);

    // Capture exact process identity via auto_preview status/process helper on this platform
    let identity = '';
    if (process.platform === 'win32') {
      const ps = spawnSync('powershell.exe', [
        '-NoProfile', '-NonInteractive', '-Command',
        `(Get-Process -Id ${sleeper.pid} -ErrorAction Stop).StartTime.ToUniversalTime().Ticks`,
      ], { encoding: 'utf8', windowsHide: true });
      assert.equal(ps.status, 0, ps.stderr);
      identity = `win:${ps.stdout.trim()}`;
    } else if (process.platform === 'linux') {
      const stat = await readFile(`/proc/${sleeper.pid}/stat`, 'utf8');
      const startTicks = stat.slice(stat.lastIndexOf(')') + 2).trim().split(/\s+/)[19];
      identity = `proc:${startTicks}`;
    } else {
      const ps = spawnSync('ps', ['-o', 'lstart=', '-p', String(sleeper.pid)], { encoding: 'utf8' });
      assert.equal(ps.status, 0, ps.stderr);
      identity = `ps:${ps.stdout.trim()}`;
    }

    await mkdir(join(repo, '.pikakit-cache'), { recursive: true });
    await writeFile(join(repo, '.pikakit-cache', 'preview.json'), JSON.stringify({
      version: 1,
      pid: sleeper.pid,
      port: 43991,
      url: 'http://127.0.0.1:43991',
      cwd: repo,
      command: [process.execPath, '-e', 'setTimeout(() => {}, 30000)'],
      startedAt: new Date().toISOString(),
      processIdentity: identity,
    }, null, 2), 'utf8');

    const status = runScript('.agent/scripts/auto_preview.ts', ['status', '--root', repo, '--format', 'json']);
    assert.equal(status.status, 1, status.stdout + status.stderr);
    assert.equal((JSON.parse(status.stdout) as { status: string }).status, 'unhealthy');

    const verify = runScript('.agent/scripts/auto_preview.ts', ['verify', '--root', repo, '--format', 'json']);
    assert.equal(verify.status, 1);

    // Stopping an unhealthy owned PID MUST succeed (no deadlock!)
    const stop = runScript('.agent/scripts/auto_preview.ts', ['stop', '--root', repo, '--format', 'json']);
    assert.equal(stop.status, 0, stop.stdout + stop.stderr);
    assert.equal((JSON.parse(stop.stdout) as { status: string }).status, 'stopped');
    assert.equal(existsSync(join(repo, '.pikakit-cache', 'preview.json')), false);
  } finally {
    if (sleeper && sleeper.pid && !sleeper.killed) {
      try { sleeper.kill('SIGKILL'); } catch { /* already stopped */ }
    }
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('E2E studio: zero-dep CSV search, --design-system --json, path-traversal sanitization, and accessible CSS', async () => {
  const outRoot = await mkdtemp(join(tmpdir(), 'pikakit-e2e-studio-'));
  try {
    const dsJson = runScript('.agent/skills/studio/scripts/search.ts', [
      'fintech dashboard', '--design-system', '-p', '../../escape-test', '--persist', '--output-dir', outRoot, '--json',
    ]);
    assert.equal(dsJson.status, 0, dsJson.stdout + dsJson.stderr);
    const parsed = JSON.parse(dsJson.stdout) as { project_name?: string; persisted?: { master_file?: string } };
    assert.ok(parsed.project_name);

    const safeMaster = join(outRoot, 'design-system', 'escape-test', 'MASTER.md');
    assert.equal(existsSync(safeMaster), true, 'Expected sanitized slug strictly under output-dir');
    const masterText = await readFile(safeMaster, 'utf8');
    assert.doesNotMatch(masterText, /transition:\s*all\b/i);
    assert.doesNotMatch(masterText, /outline:\s*none\s*;/i);
  } finally {
    await rm(outRoot, { recursive: true, force: true });
  }
});

test('E2E domain auditors: default text mode prints warnings instead of silently hiding them', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-auditors-'));
  try {
    await writeFile(join(repo, 'index.html'), '<!doctype html><html><head><title>App</title></head><body><img src="/logo.png"><h1>One</h1><h1>Two</h1></body></html>', 'utf8');
    await writeFile(join(repo, 'migration.sql'), 'DROP TABLE users;\n', 'utf8');

    const schema = runScript('.agent/skills/data-modeler/scripts/schema_validator.ts', ['--root', repo]);
    assert.equal(schema.status, 0, schema.stdout + schema.stderr);
    assert.match(schema.stdout, /WARN \[schema\]/);

    const ux = runScript('.agent/skills/design-system/scripts/ux_audit.ts', ['--root', repo]);
    assert.equal(ux.status, 0, ux.stdout + ux.stderr);
    assert.match(ux.stdout, /WARN \[ux\]/);

    const mobile = runScript('.agent/skills/mobile-design/scripts/mobile_audit.ts', ['--root', repo]);
    assert.equal(mobile.status, 0, mobile.stdout + mobile.stderr);
    assert.match(mobile.stdout, /WARN \[mobile\]/);

    const seo = runScript('.agent/skills/seo-optimizer/scripts/seo_checker.ts', ['--root', repo]);
    assert.equal(seo.status, 0, seo.stdout + seo.stderr);
    assert.match(seo.stdout, /WARN \[seo\]/);
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('E2E workflow-resolver: Cloudflare Workers + Vite + D1 consumer repo routes accurately with script paths', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-e2e-cf-vite-'));
  try {
    await writeFile(join(repo, 'package.json'), JSON.stringify({
      name: 'edge-app',
      dependencies: { react: '^18.3.0' },
      devDependencies: { vite: '^6.0.0', typescript: '^5.7.0', tailwindcss: '^3.4.0', vitest: '^2.0.0' },
    }), 'utf8');
    await writeFile(join(repo, 'tsconfig.json'), '{"files":[],"references":[]}', 'utf8');
    await writeFile(join(repo, 'wrangler.toml'), 'name = "edge-app"\n', 'utf8');
    await mkdir(join(repo, 'worker', 'migrations'), { recursive: true });
    await writeFile(join(repo, 'worker', 'migrations', '0001_init.sql'), 'CREATE TABLE IF NOT EXISTS items (id INTEGER PRIMARY KEY);\n', 'utf8');
    await mkdir(join(repo, 'public'), { recursive: true });
    await writeFile(join(repo, 'public', 'manifest.json'), '{"name":"EdgeApp","icons":[]}', 'utf8');

    const buildRes = resolveWorkflow({ workflow: 'build', project: repo, autoContext: true, context: {}, format: 'json' });
    const buildIds = new Set(buildRes.selected.map(r => r.id));
    assert.ok(buildIds.has('data-modeler'));
    assert.ok(buildIds.has('context-engineering'));
    assert.ok(!buildIds.has('nodejs-pro'));
    assert.ok(!buildIds.has('mobile-design'));

    const launchRes = resolveWorkflow({ workflow: 'launch', project: repo, autoContext: true, context: {}, format: 'json' });
    assert.ok(launchRes.selected.some(r => r.id === 'cloudflare-deploy'));
    assert.equal(launchRes.warnings.length, 0);

    const awsLaunch = resolveWorkflow({ workflow: 'launch', context: { provider: 'aws' }, format: 'json' });
    assert.ok(awsLaunch.warnings.some(w => w.includes('Provider "aws"')));

    const fixRes = resolveWorkflow({ workflow: 'fix', project: repo, autoContext: true, context: {}, format: 'json' });
    assert.ok(fixRes.selected.some(r => r.id === 'debug-pro/verification-before-completion'));

    const autoRes = resolveWorkflow({ workflow: 'autopilot', project: repo, autoContext: true, context: {}, format: 'json' });
    assert.ok(autoRes.selected.some(r => r.id === 'code-constitution'));

    const stageRes = resolveWorkflow({ workflow: 'stage', project: repo, autoContext: true, context: {}, format: 'json' });
    assert.ok(typeof stageRes.detected_context?.host_platform === 'string');

    // Text mode prints entrypoint script paths
    const logs: string[] = [];
    const origLog = console.log;
    console.log = (...a: unknown[]) => logs.push(a.map(String).join(' '));
    try {
      const code = workflowResolverMain(['build', '--auto-context', '--project', repo]);
      assert.equal(code, 0);
    } finally {
      console.log = origLog;
    }
    assert.match(logs.join('\n'), /schema_validator\.ts/);
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
