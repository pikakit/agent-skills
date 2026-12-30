import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { detectProjectContext } from '../scripts/utils/workflow-contract.ts';
import {
  buildResolverSchema,
  main as resolverMain,
  resolveWorkflow,
  validateHandoffPayload,
} from '../scripts/workflow-resolver.ts';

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

test('v5.1 P0 fix: --auto-context + --context merges multi-valued sets without wiping detected values', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-v51-merge-'));
  try {
    await writeFile(join(repo, 'package.json'), JSON.stringify({
      name: 'merge-test',
      devDependencies: { '@playwright/test': '^1.50.0', vitest: '^3.0.0', typescript: '^5.8.0' },
    }), 'utf8');
    await writeFile(join(repo, 'wrangler.json'), JSON.stringify({ name: 'edge', main: 'src/index.ts' }), 'utf8');

    const validateRes = resolveWorkflow({
      workflow: 'validate',
      project: repo,
      autoContext: true,
      context: { test: 'visual' },
      format: 'json',
    });
    const ids = new Set(validateRes.selected.map(r => r.id));
    assert.ok(ids.has('e2e-automation'), 'auto-detected test=e2e must survive --context test=visual');
    assert.ok(ids.has('chrome-devtools'), 'explicit --context test=visual must also take effect');
    assert.ok(ids.has('cloudflare-deploy'), 'wrangler.json must detect provider=cloudflare');

    const launchRes = resolveWorkflow({
      workflow: 'launch',
      project: repo,
      autoContext: true,
      context: { provider: 'vercel' },
      format: 'json',
    });
    const launchIds = new Set(launchRes.selected.map(r => r.id));
    assert.ok(launchIds.has('cloudflare-deploy'), 'auto-detected provider=cloudflare must survive --context provider=vercel');
    assert.ok(launchIds.has('vercel-deploy'), 'explicit --context provider=vercel must also resolve');
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('v5.1 P0 fix: Bun/Deno route nodejs-pro, CF Workers+Hono stays isolate-only, Python AI/API/MCP/DB/pytest detected', async () => {
  const bunRepo = await mkdtemp(join(tmpdir(), 'pikakit-v51-bun-'));
  const cfHonoRepo = await mkdtemp(join(tmpdir(), 'pikakit-v51-cfhono-'));
  const pyRepo = await mkdtemp(join(tmpdir(), 'pikakit-v51-py-'));
  try {
    await writeFile(join(bunRepo, 'bun.lock'), '', 'utf8');
    await writeFile(join(bunRepo, 'package.json'), JSON.stringify({
      name: 'bun-api',
      dependencies: { hono: '^4.7.0' },
    }), 'utf8');
    const bunCtx = detectProjectContext(bunRepo);
    assert.deepEqual(bunCtx.runtime, ['bun']);
    assert.equal(bunCtx.has_api, true);
    const bunApi = resolveWorkflow({ workflow: 'api', project: bunRepo, autoContext: true, context: {}, format: 'json' });
    assert.ok(bunApi.selected.some(r => r.id === 'nodejs-pro'), 'Bun repo must route nodejs-pro');

    await writeFile(join(cfHonoRepo, 'wrangler.json'), JSON.stringify({
      name: 'cf-hono',
      main: 'src/index.ts',
      d1_databases: [{ binding: 'DB', database_name: 'app' }],
    }), 'utf8');
    await writeFile(join(cfHonoRepo, 'package.json'), JSON.stringify({
      name: 'cf-hono',
      dependencies: { hono: '^4.7.0' },
      devDependencies: { wrangler: '^4.0.0', typescript: '^5.8.0' },
    }), 'utf8');
    const cfCtx = detectProjectContext(cfHonoRepo);
    assert.equal(cfCtx.runtime, undefined, 'Pure CF Workers + Hono must NOT force runtime=node');
    assert.deepEqual(cfCtx.provider, ['cloudflare']);
    assert.equal(cfCtx.has_api, true);
    assert.equal(cfCtx.has_database, true);
    const cfApi = resolveWorkflow({ workflow: 'api', project: cfHonoRepo, autoContext: true, context: {}, format: 'json' });
    assert.ok(cfApi.selected.some(r => r.id === 'cloudflare-workers'));
    assert.ok(!cfApi.selected.some(r => r.id === 'nodejs-pro'));

    await writeFile(join(pyRepo, 'pyproject.toml'), [
      '[project]',
      'name = "ai-service"',
      'dependencies = ["fastapi>=0.115", "openai>=1.60", "fastmcp>=2.0", "sqlalchemy>=2.0"]',
      '[project.optional-dependencies]',
      'dev = ["pytest>=8.0"]',
    ].join('\n'), 'utf8');
    const pyCtx = detectProjectContext(pyRepo);
    assert.deepEqual(pyCtx.runtime, ['python']);
    assert.equal(pyCtx.has_api, true);
    assert.equal(pyCtx.has_ai, true);
    assert.equal(pyCtx.has_mcp, true);
    assert.equal(pyCtx.has_database, true);
    assert.equal(pyCtx.tests, true);
    const pyApi = resolveWorkflow({ workflow: 'api', project: pyRepo, autoContext: true, context: {}, format: 'json' });
    const pyIds = new Set(pyApi.selected.map(r => r.id));
    assert.ok(pyIds.has('python-pro'));
    assert.ok(pyIds.has('ai-engineering'));
    assert.ok(pyIds.has('mcp-builder'));
  } finally {
    await rm(bunRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    await rm(cfHonoRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    await rm(pyRepo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('v5.1 P0 fix: kit schema fallback survives consumer repo with legacy workflow.schema.json + PaaS launch warning parity', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-v51-legacy-schema-'));
  try {
    await mkdir(join(repo, '.agent', 'standards'), { recursive: true });
    await writeFile(join(repo, '.agent', 'standards', 'workflow.schema.json'), JSON.stringify({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: { type: 'string' } },
    }), 'utf8');
    await writeFile(join(repo, 'fly.toml'), 'app = "demo-fly"\n', 'utf8');

    const res = resolveWorkflow({
      workflow: 'launch',
      project: repo,
      autoContext: true,
      context: {},
      format: 'json',
    });
    assert.equal(res.status, 'passed');
    assert.equal(res.resolver_mode, 'external_kit_fallback');
    assert.equal(res.warnings.length, 0, 'Fly.io is covered by cicd-pipeline paas-deploy-gates.md and should not warn');
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('v5.1 Frontier: --effort gating, fail-closed exit 2, load_mode on_failure, execution_plan, recommended_commands, and --schema', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-v51-effort-'));
  try {
    await writeFile(join(repo, 'package.json'), JSON.stringify({
      name: 'ui-edge-app',
      dependencies: { react: '^19.0.0', hono: '^4.7.0' },
      devDependencies: { vite: '^6.0.0', typescript: '^5.8.0', tailwindcss: '^4.0.0', vitest: '^3.0.0' },
    }), 'utf8');
    await writeFile(join(repo, 'wrangler.toml'), 'name = "app"\nmain = "src/index.ts"\n', 'utf8');

    const cookQuick = resolveWorkflow({
      workflow: 'cook',
      project: repo,
      autoContext: true,
      effort: 'quick',
      context: {},
      format: 'json',
    });
    assert.equal(cookQuick.effort, 'quick');
    assert.ok(cookQuick.selected.some(r => r.id === 'react-pro'));
    assert.ok(!cookQuick.selected.some(r => r.id === 'api-architect'), '--effort quick must skip standard-gated api-architect');
    assert.ok(
      cookQuick.skipped.some(r => r.id === 'api-architect' && r.reason === 'effort_below_minimum'),
      'skipped route must report effort_below_minimum',
    );

    const cookStd = resolveWorkflow({
      workflow: 'cook',
      project: repo,
      autoContext: true,
      effort: 'standard',
      context: {},
      format: 'json',
    });
    assert.ok(cookStd.selected.some(r => r.id === 'api-architect'));
    assert.ok(cookStd.execution_plan.length >= 4);
    assert.ok(cookStd.recommended_commands.length >= 2);
    assert.ok(cookStd.recommended_commands.every(cmd => Array.isArray(cmd.argv) && cmd.argv[0] === 'node'));

    // Fail-closed exit 2 when requesting unsupported effort on /launch
    const badEffort = runScript('.agent/scripts/workflow-resolver.ts', [
      'launch', '--effort', 'quick', '--format', 'json',
    ]);
    assert.equal(badEffort.status, 2);
    assert.match((JSON.parse(badEffort.stdout) as { message: string }).message, /not supported by workflow "launch"/);

    // /validate uses verification mode + load_mode: on_failure for CLI auditors
    const valRes = resolveWorkflow({
      workflow: 'validate',
      project: repo,
      autoContext: true,
      context: {},
      format: 'json',
    });
    assert.equal(valRes.contract.execution_mode, 'verification');
    const secRoute = valRes.selected.find(r => r.id === 'security-scanner');
    assert.ok(secRoute && secRoute.load_mode === 'on_failure');
    const fullCount = valRes.selected.filter(r => r.load_mode === 'full').length;
    assert.equal(fullCount, 1, 'Only test-architect should load full SKILL.md on green /validate');

    // --schema outputs Draft 2020-12 MCP-ready tool contract
    const schema = buildResolverSchema();
    assert.equal(schema.$schema, 'https://json-schema.org/draft/2020-12/schema');
    assert.equal(schema.tool_name, 'workflow_resolve');
    const schemaCli = runScript('.agent/scripts/workflow-resolver.ts', ['--schema']);
    assert.equal(schemaCli.status, 0);
    assert.equal((JSON.parse(schemaCli.stdout) as { tool_name: string }).tool_name, 'workflow_resolve');
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('v5.1 Frontier: /migrate dual approval gates, /optimize surface scoping, and monorepo --scope narrowing', async () => {
  const mono = await mkdtemp(join(tmpdir(), 'pikakit-v51-scope-'));
  try {
    await writeFile(join(mono, 'pnpm-workspace.yaml'), 'packages:\n  - "apps/*"\n', 'utf8');
    await mkdir(join(mono, 'apps', 'web'), { recursive: true });
    await writeFile(join(mono, 'apps', 'web', 'package.json'), JSON.stringify({
      name: '@mono/web',
      dependencies: { react: '^19.0.0', next: '^15.2.0' },
      devDependencies: { typescript: '^5.8.0' },
    }), 'utf8');
    await mkdir(join(mono, 'apps', 'edge'), { recursive: true });
    await writeFile(join(mono, 'apps', 'edge', 'wrangler.toml'), 'name = "edge"\nmain = "src/index.ts"\n', 'utf8');
    await writeFile(join(mono, 'apps', 'edge', 'package.json'), JSON.stringify({
      name: '@mono/edge',
      dependencies: { hono: '^4.7.0', 'drizzle-orm': '^0.38.0' },
    }), 'utf8');

    const webOnly = resolveWorkflow({
      workflow: 'build',
      project: mono,
      autoContext: true,
      scope: ['apps/web/src/page.tsx'],
      context: {},
      format: 'json',
    });
    assert.deepEqual(webOnly.detected_context?.affected_workspaces, ['apps/web']);
    assert.ok(webOnly.selected.some(r => r.id === 'nextjs-pro'));
    assert.ok(!webOnly.selected.some(r => r.id === 'cloudflare-workers'), 'Scoped apps/web must not pull apps/edge worker skill');
    assert.ok(!webOnly.selected.some(r => r.id === 'data-modeler'), 'Scoped apps/web must not pull apps/edge DB skill');

    // /migrate dual approval gates + verifiers
    const migrateRes = resolveWorkflow({
      workflow: 'migrate',
      project: mono,
      autoContext: true,
      context: {},
      format: 'json',
    });
    assert.equal(migrateRes.contract.risk_tier, 'critical');
    assert.deepEqual(
      migrateRes.contract.approval_gates.map(gate => gate.before_phase),
      ['expand', 'cutover'],
    );
    assert.ok(migrateRes.selected.some(r => r.id === 'data-modeler'));
    assert.ok(migrateRes.selected.some(r => r.id === 'nextjs-pro'));
    assert.ok(migrateRes.selected.some(r => r.id === 'cloudflare-workers'));

    // /optimize surface=database on a UI+SEO+DB repo must NOT pull chrome-devtools or seo-optimizer
    const optDb = resolveWorkflow({
      workflow: 'optimize',
      project: mono,
      autoContext: true,
      context: { surface: 'database' },
      format: 'json',
    });
    assert.ok(optDb.selected.some(r => r.id === 'data-modeler'));
    assert.ok(!optDb.selected.some(r => r.id === 'chrome-devtools'));
    assert.ok(!optDb.selected.some(r => r.id === 'seo-optimizer'));
  } finally {
    await rm(mono, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});

test('v5.1 Frontier: --validate-handoff validates checkpoint & lesson schemas and pipes cleanly into knowledge capture', async () => {
  const repo = await mkdtemp(join(tmpdir(), 'pikakit-v51-handoff-'));
  try {
    await mkdir(join(repo, 'src'), { recursive: true });
    await writeFile(join(repo, 'src', 'worker.ts'), 'export default { fetch: () => new Response("ok") };\n', 'utf8');

    const checkpoint = {
      schema_version: '1.0.0',
      workflow_id: 'autopilot',
      effort: 'deep',
      updated_at: '2026-12-30T17:00:00Z',
      objective: 'Ship v5.1 frontier workflow upgrades with verified schema contracts',
      accepted_decisions: ['Use worktree merge-train for parallel builds'],
      workstreams: [{ id: 'W1', status: 'completed', owned_paths: ['src/worker.ts'] }],
      executed_checks: [{ command: 'npm run typecheck', status: 'passed', exit_code: 0 }],
      residual_risks: [],
      next_action: 'Run Independent Read-Only Verifier',
      verifier_status: 'pending',
    };
    assert.equal(validateHandoffPayload('checkpoint', checkpoint, KIT_ROOT).status, 'passed');
    assert.equal(validateHandoffPayload('checkpoint', { workflow_id: 'autopilot' }, KIT_ROOT).status, 'failed');

    const lesson = {
      id: 'SIG-510',
      title: 'Candidate lesson validates and pipes directly to knowledge capture',
      claim: 'Schema-validated Candidate Lessons pipe directly into knowledge capture without manual reshaping.',
      status: 'verified',
      confidence: 'high',
      observed_at: '2026-12-30T17:00:00Z',
      scope: { workspace: 'handoff-app', components: ['workflows'] },
      source: { type: 'repo_file', ref: 'src/worker.ts' },
      evidence: [{ type: 'repo_file', ref: 'src/worker.ts', result: 'supports', verified_at: '2026-12-30T17:00:00Z' }],
      provenance: { type: 'repository_verification', refs: ['src/worker.ts'] },
    };
    const lessonJson = JSON.stringify(lesson);

    const validateCli = runScript('.agent/scripts/workflow-resolver.ts', [
      '--validate-handoff', 'lesson', '--input', '-', '--format', 'json',
    ], { input: lessonJson });
    assert.equal(validateCli.status, 0, validateCli.stdout + validateCli.stderr);
    assert.equal((JSON.parse(validateCli.stdout) as { status: string }).status, 'passed');

    // Pipe the exact same JSON straight into knowledge capture --input - --apply!
    const captureCli = runScript('.agent/skills/knowledge-compiler/scripts/knowledge.ts', [
      'capture', '--input', '-', '--apply', '--root', repo, '--format', 'json',
    ], { input: lessonJson });
    assert.equal(captureCli.status, 0, captureCli.stdout + captureCli.stderr);

    // Invalid lesson exits 1 cleanly
    const badValidate = runScript('.agent/scripts/workflow-resolver.ts', [
      '--validate-handoff', 'lesson', '--input', '-', '--format', 'json',
    ], { input: JSON.stringify({ claim: 'too short' }) });
    assert.equal(badValidate.status, 1);

    // Usage error exits 2 cleanly
    const logs: string[] = [];
    const origLog = console.log;
    console.log = (...a: unknown[]) => logs.push(a.map(String).join(' '));
    try {
      const code = resolverMain(['--validate-handoff', 'lesson', '--format', 'json']);
      assert.equal(code, 2);
    } finally {
      console.log = origLog;
    }
  } finally {
    await rm(repo, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
  }
});
