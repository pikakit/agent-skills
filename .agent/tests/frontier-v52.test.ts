import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { discoverSkillDocuments } from '../scripts/utils/skill-docs.ts';
import { main as verifyMain } from '../scripts/verify_all.ts';
import { buildResolverSchema, main as resolverMain, resolveWorkflow } from '../scripts/workflow-resolver.ts';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function runNode(args: string[], cwd = KIT_ROOT, input?: string) {
  return spawnSync(process.execPath, ['--import', 'tsx', ...args], {
    cwd,
    input,
    encoding: 'utf8',
    windowsHide: true,
    timeout: 60000,
  });
}

test('v5.2: every recommended_command across --all has valid read_only & args, and --schema covers validate_handoff verdict', async () => {
  // 1. Resolve all 20 workflows and check key read_only + argv invariants
  const stage = resolveWorkflow({ workflow: 'stage', context: {}, format: 'json' });
  const previewCmd = stage.recommended_commands.find(c => c.entrypoint === 'auto-preview');
  assert.ok(previewCmd, '/stage must emit auto-preview command');
  assert.equal(previewCmd.argv[4], 'status', 'auto-preview default argv must start with status subcommand');

  const validate = resolveWorkflow({
    workflow: 'validate',
    context: { has_seo: true, has_ui: true, has_mobile: true, has_knowledge: true, language: 'typescript' },
    format: 'json',
  });
  const seoCmd = validate.recommended_commands.find(c => c.entrypoint === 'seo-check');
  assert.ok(seoCmd && seoCmd.read_only === true, 'seo-check must be read_only: true');

  const studio = resolveWorkflow({ workflow: 'studio', context: {}, format: 'json' });
  const studioCmd = studio.recommended_commands.find(c => c.entrypoint === 'search');
  assert.ok(studioCmd && studioCmd.read_only === true, 'studio search must be read_only: true');

  const knowledge = resolveWorkflow({ workflow: 'knowledge', context: { has_knowledge: true }, format: 'json' });
  const knowledgeStatusCmd = knowledge.recommended_commands.find(c => c.entrypoint === 'knowledge');
  assert.ok(knowledgeStatusCmd && knowledgeStatusCmd.read_only === true, 'knowledge status must be read_only: true');

  // Every on_failure route's emitted commands across all workflows must be read_only: true
  const allRes = runNode([join(KIT_ROOT, '.agent', 'scripts', 'workflow-resolver.ts'), '--all', '--format', 'json']);
  assert.equal(allRes.status, 0, allRes.stderr);
  const allParsed = JSON.parse(allRes.stdout) as {
    workflows: Array<{
      workflow: string;
      recommended_commands: Array<{ skill: string; entrypoint: string; load_mode: string; read_only: boolean }>;
    }>;
  };
  assert.equal(allParsed.workflows.length, 20);
  for (const wf of allParsed.workflows) {
    for (const cmd of wf.recommended_commands) {
      if (cmd.load_mode === 'on_failure') {
        assert.equal(
          cmd.read_only,
          true,
          `${wf.workflow}:${cmd.skill}.${cmd.entrypoint} (on_failure) must be read_only: true`,
        );
      }
    }
  }

  // 2. --schema includes handoff_kind, input, kit_root and supports verdict
  const schema = buildResolverSchema() as {
    inputSchema: { properties: Record<string, unknown> };
  };
  assert.ok('handoff_kind' in schema.inputSchema.properties);
  assert.ok('input' in schema.inputSchema.properties);
  assert.ok('kit_root' in schema.inputSchema.properties);

  // 3. --validate-handoff verdict validates good & rejects malformed verdicts
  const validVerdict = JSON.stringify({
    schema_version: '1.0.0',
    status: 'VERIFIED',
    reviewer_mode: 'independent_subagent',
    reviewed_at: '2026-12-31T00:00:00Z',
    commands_checked: [{ command: 'npm run validate', exit_code: 0, status: 'passed' }],
    findings: [],
  });
  const okVerdict = runNode(
    [join(KIT_ROOT, '.agent', 'scripts', 'workflow-resolver.ts'), '--validate-handoff', 'verdict', '--input', '-', '--format', 'json'],
    KIT_ROOT,
    validVerdict,
  );
  assert.equal(okVerdict.status, 0, okVerdict.stdout + okVerdict.stderr);

  const badVerdict = runNode(
    [join(KIT_ROOT, '.agent', 'scripts', 'workflow-resolver.ts'), '--validate-handoff', 'verdict', '--input', '-', '--format', 'json'],
    KIT_ROOT,
    JSON.stringify({ schema_version: '1.0.0', status: 'BOGUS' }),
  );
  assert.equal(badVerdict.status, 1);

  // 4. Invalid workflowId fails closed with exit 2
  let captured = '';
  const origWrite = process.stdout.write;
  process.stdout.write = ((chunk: string | Uint8Array) => { captured += chunk.toString(); return true; }) as typeof process.stdout.write;
  let exitCode = 0;
  try {
    exitCode = await resolverMain(['../evil', '--format', 'json']);
  } finally {
    process.stdout.write = origWrite;
  }
  assert.equal(exitCode, 2);
  assert.equal((JSON.parse(captured) as { status: string }).status, 'error');
});

test('v5.2: symlinked skills are discovered, symlinked verifiers execute, nonexistent --root fails closed (exit 2), and secret-scanner catches .pem/.dev.vars', async () => {
  const sandbox = await mkdtemp(join(tmpdir(), 'pikakit-v52-symlink-'));
  try {
    // 1. Symlink/junction skill dir into sandbox/.agent/skills/security-scanner
    await mkdir(join(sandbox, '.agent', 'skills'), { recursive: true });
    await symlink(
      join(KIT_ROOT, '.agent', 'skills', 'security-scanner'),
      join(sandbox, '.agent', 'skills', 'security-scanner'),
      process.platform === 'win32' ? 'junction' : 'dir',
    );
    const docs = discoverSkillDocuments(join(sandbox, '.agent', 'skills'));
    assert.ok(docs.some(d => d.id === 'security-scanner'), 'discoverSkillDocuments must follow symlinks/junctions');

    // 2. Invoking symlinked verifier executes isMain (not silent exit 0 empty stdout)
    const linkedSec = join(sandbox, '.agent', 'skills', 'security-scanner', 'scripts', 'security_audit.ts');
    const missingRoot = join(sandbox, 'does-not-exist');
    const resMissing = runNode([linkedSec, '--root', missingRoot, '--format', 'json']);
    assert.equal(resMissing.status, 2, `Expected exit 2 on missing root, got ${resMissing.status}: ${resMissing.stdout}${resMissing.stderr}`);
    assert.equal(resMissing.stderr.trim(), '');
    assert.equal((JSON.parse(resMissing.stdout) as { status: string }).status, 'error');

    // 3. secret-scanner directory scan catches .pem and .dev.vars
    const secretBox = join(sandbox, 'secrets-proj');
    await mkdir(secretBox, { recursive: true });
    await writeFile(
      join(secretBox, 'private.pem'),
      ['-----BEGIN ', 'ENCRYPTED PRIVATE ', 'KEY-----\nMIIF...\n'].join(''),
      'utf8',
    );
    await writeFile(
      join(secretBox, '.dev.vars.production'),
      ['API_TOKEN=', 'ghp', '_AbCdEfGhIjKlMnOpQrStUvWxYz1234567890\n'].join(''),
      'utf8',
    );
    const scanRes = runNode([
      join(KIT_ROOT, '.agent', 'skills', 'knowledge-compiler', 'scripts', 'secret-scanner.ts'),
      '--root',
      secretBox,
      '--format',
      'json',
    ]);
    assert.equal(scanRes.status, 1, `Expected secret-scanner to catch .pem and .dev.vars: ${scanRes.stdout}`);
    const scanParsed = JSON.parse(scanRes.stdout) as { violations: Array<{ file: string }> };
    assert.ok(scanParsed.violations.some(v => v.file.endsWith('private.pem')));
    assert.ok(scanParsed.violations.some(v => v.file.endsWith('.dev.vars.production')));

    // 4. Non-Node (Python) repo with .agent/ auto-detects consumer mode in verify_all.ts (not maintainer exit 2)
    const pyProj = join(sandbox, 'py-app');
    await mkdir(join(pyProj, '.agent'), { recursive: true });
    await writeFile(join(pyProj, 'pyproject.toml'), '[project]\nname = "demo"\n', 'utf8');
    await writeFile(join(pyProj, 'main.py'), 'def ok():\n    return 1\n', 'utf8');
    let verifyOut = '';
    const origOut = process.stdout.write;
    process.stdout.write = ((chunk: string | Uint8Array) => { verifyOut += chunk.toString(); return true; }) as typeof process.stdout.write;
    let vCode = -1;
    try {
      vCode = await verifyMain([pyProj, '--format', 'json']);
    } finally {
      process.stdout.write = origOut;
    }
    assert.equal(vCode, 0, `Python consumer repo should pass consumer verify_all, got ${vCode}: ${verifyOut}`);
    const vReport = JSON.parse(verifyOut) as {
      summary: { deployment_ready: boolean };
      results: Array<{ name: string }>;
    };
    assert.equal(vReport.summary.deployment_ready, true);
    assert.equal(vReport.results.some(r => r.name === 'Workflow Audit'), false, 'Python repo must run consumer suite, not maintainer suite');
  } finally {
    await rm(sandbox, { recursive: true, force: true });
  }
});

test('v5.2: catalog.json exposes rich 1-read metadata and auto-generated SKILL_INDEX.md has zero legacy contradictions', async () => {
  const catalog = JSON.parse(await readFile(join(KIT_ROOT, '.agent', 'catalog.json'), 'utf8')) as {
    skills: Array<{ id: string; entrypoints: Record<string, { read_only?: boolean; args_template?: string[] }> }>;
    workflows: Array<{ id: string; effort_profiles?: string[]; approval_gates?: unknown[] }>;
  };
  const seo = catalog.skills.find(s => s.id === 'seo-optimizer');
  assert.equal(seo?.entrypoints['seo-check']?.read_only, true);
  assert.ok(Array.isArray(seo?.entrypoints['seo-check']?.args_template));

  const migrate = catalog.workflows.find(w => w.id === 'migrate');
  assert.ok(Array.isArray(migrate?.effort_profiles) && migrate.effort_profiles.length > 0);
  assert.ok(Array.isArray(migrate?.approval_gates) && migrate.approval_gates.length >= 2);

  const skillIndex = await readFile(join(KIT_ROOT, '.agent', 'skills', 'SKILL_INDEX.md'), 'utf8');
  assert.doesNotMatch(skillIndex, /mistake wrong fix-this/i);
  assert.doesNotMatch(skillIndex, /Task start\/end notifications/i);
  assert.doesNotMatch(skillIndex, /dall-e/i);
  assert.doesNotMatch(skillIndex, /≥5 patterns/);
});
