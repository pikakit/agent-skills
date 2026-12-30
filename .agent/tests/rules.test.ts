import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  auditGlobalRuleContent,
  auditGlobalRules,
  main as ruleAuditMain,
} from '../scripts/audit_rules.ts';

const RULE_FILES = [
  'GEMINI.md',
  'auto-knowledge-ingest.md',
  'autopilot.md',
  'code-rules.md',
  'dynamic-skill-detection.md',
];

interface Fixture {
  root: string;
  rules: string;
  migration: string;
}

function descriptor(id: string): string {
  return `---
name: ${id}
description: Fixture skill used only to validate global rule coordination targets.
metadata:
  id: ${id}
---
# ${id}
`;
}

function todayIso(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function rule(file: string, topic: string, reviewedDate = todayIso()): string {
  const id = file.slice(0, -3).toLowerCase();
  return `---
id: ${id}
schema_version: 2.0.0
version: 1.0.0
type: governance
risk_tier: critical
activation: always_on
trigger: always_on
canonical_topics: [${topic}]
applies_to: [all-tasks]
coordinates_with:
  skills: [fixture-skill]
  workflows: [build]
  knowledge: [.agent/knowledge/_index.md]
last_reviewed: ${reviewedDate}
review_interval_days: 90
sources:
  - internal_ref: ../standards/governance.md
---
# ${id}

Use the schema-validated contract. Run \`npm run validate\` and route through \`/build\`.
`;
}

async function fixtureRepository(reviewedDate = todayIso()): Promise<Fixture> {
  const root = await mkdtemp(join(tmpdir(), 'pikakit-global-rules-'));
  const rules = join(root, '.agent', 'rules');
  const standards = join(root, '.agent', 'standards');
  await mkdir(rules, { recursive: true });
  await mkdir(standards, { recursive: true });
  await mkdir(join(root, '.agent', 'skills', 'fixture-skill'), { recursive: true });
  await mkdir(join(root, '.agent', 'workflows'), { recursive: true });
  await mkdir(join(root, '.agent', 'knowledge'), { recursive: true });
  await writeFile(
    join(standards, 'global-rule.schema.json'),
    await readFile(join(process.cwd(), '.agent', 'standards', 'global-rule.schema.json'), 'utf8'),
    'utf8',
  );
  await writeFile(
    join(standards, 'source-policy.yml'),
    `allowed_hosts: [www.w3.org]\nblocked_urls: []\ninternal_roots: [.agent/standards]\n`,
    'utf8',
  );
  await writeFile(join(standards, 'governance.md'), '# Governance\n', 'utf8');
  await writeFile(join(root, '.agent', 'skills', 'fixture-skill', 'SKILL.md'), descriptor('fixture-skill'), 'utf8');
  await writeFile(join(root, '.agent', 'workflows', 'build.md'), '# Build\n', 'utf8');
  await writeFile(join(root, '.agent', 'knowledge', '_index.md'), '# Index\n', 'utf8');
  await writeFile(join(root, 'package.json'), JSON.stringify({ scripts: { validate: 'node validate.mjs' } }), 'utf8');
  for (const [index, file] of RULE_FILES.entries()) {
    await writeFile(join(rules, file), rule(file, `topic-${index + 1}`, reviewedDate), 'utf8');
  }
  const migration = join(standards, 'rule-migration-map.json');
  await writeFile(migration, JSON.stringify({
    schema_version: '1.0.0',
    policy: 'Every legacy heading has an explicit disposition.',
    files: RULE_FILES.map(file => ({
      file,
      legacy_headings: [`Legacy ${file}`],
      mappings: [{
        from: `Legacy ${file}`,
        target: `.agent/rules/${file}`,
        disposition: 'Retained by the v2 governance contract.',
      }],
    })),
  }, null, 2), 'utf8');
  return { root, rules, migration };
}

async function capture<T>(action: () => T | Promise<T>): Promise<{ value: T; stdout: string; stderr: string }> {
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

test('global rule audit accepts a complete schema-v2 ruleset', async () => {
  const fixture = await fixtureRepository('2026-09-29');
  const report = auditGlobalRules(fixture.root, new Date('2026-09-29T12:00:00Z'));
  assert.equal(report.status, 'passed');
  assert.equal(report.rules, 5);
  assert.deepEqual(report.issues, []);
});

test('global rule parser fails closed for empty, malformed, stale, and oversized input', async () => {
  const fixture = await fixtureRepository();
  const valid = await readFile(join(fixture.rules, 'GEMINI.md'), 'utf8');
  assert.match(auditGlobalRuleContent('GEMINI.md', '', fixture.root).issues.join('\n'), /input is empty/);
  assert.match(auditGlobalRuleContent('GEMINI.md', '---\nid: [\n---\n# Invalid\n', fixture.root).issues.join('\n'), /Invalid YAML/);
  assert.match(
    auditGlobalRuleContent(
      'GEMINI.md',
      valid.replace(/last_reviewed: \d{4}-\d{2}-\d{2}/, 'last_reviewed: 2020-01-01'),
      fixture.root,
      new Date('2026-09-29T12:00:00Z'),
    ).issues.join('\n'),
    /review is stale/,
  );
  assert.match(
    auditGlobalRuleContent(
      'GEMINI.md',
      valid.replace(/last_reviewed: \d{4}-\d{2}-\d{2}/, 'last_reviewed: 2099-01-01'),
      fixture.root,
      new Date('2026-09-29T12:00:00Z'),
    ).issues.join('\n'),
    /review is stale/,
  );
  assert.match(
    auditGlobalRuleContent('GEMINI.md', `${valid}\n${'x'.repeat(9000)}`, fixture.root).issues.join('\n'),
    /exceeds 8192 bytes/,
  );
  assert.match(
    auditGlobalRuleContent(
      'GEMINI.md',
      valid.replace('type: governance\n', '').replace('applies_to: [all-tasks]', 'applies_to: all-tasks'),
      fixture.root,
    ).issues.join('\n'),
    /required property 'type'.*applies_to.*array/,
  );
  assert.match(
    auditGlobalRuleContent(
      'GEMINI.md',
      valid.replace('internal_ref: ../standards/governance.md', 'url: http://www.w3.org/TR/'),
      fixture.root,
    ).issues.join('\n'),
    /must match pattern.*https/,
  );
});

test('global rule audit validates coordination, commands, routes, sources, and safety patterns', async () => {
  const fixture = await fixtureRepository();
  const valid = await readFile(join(fixture.rules, 'GEMINI.md'), 'utf8');
  const invalid = valid
    .replace('skills: [fixture-skill]', 'skills: [missing-skill]')
    .replace('workflows: [build]', 'workflows: [missing-workflow]')
    .replace('internal_ref: ../standards/governance.md', 'url: https://example.com/blog')
    .replace('npm run validate', 'npm run missing-check')
    .replace('`/build`', '`/missing-route`')
    .concat('\nRun git reset --hard HEAD.\n');
  const issues = auditGlobalRuleContent('GEMINI.md', invalid, fixture.root).issues.join('\n');
  assert.match(issues, /unknown skill coordination target: missing-skill/);
  assert.match(issues, /unknown workflow coordination target: missing-workflow/);
  assert.match(issues, /unapproved source host: example.com/);
  assert.match(issues, /unknown npm script: missing-check/);
  assert.match(issues, /unknown workflow route: \/missing-route/);
  assert.match(issues, /destructive repository reset/);
});

test('global rule audit rejects duplicate topic ownership and incomplete migration coverage', async () => {
  const fixture = await fixtureRepository('2026-09-29');
  const autopilotPath = join(fixture.rules, 'autopilot.md');
  const autopilot = await readFile(autopilotPath, 'utf8');
  await writeFile(autopilotPath, autopilot.replace('topic-3', 'topic-1'), 'utf8');
  const migration = JSON.parse(await readFile(fixture.migration, 'utf8')) as {
    files: Array<{ mappings: unknown[] }>;
  };
  migration.files[0].mappings = [];
  await writeFile(fixture.migration, JSON.stringify(migration), 'utf8');
  const report = auditGlobalRules(fixture.root, new Date('2026-09-29T12:00:00Z'));
  const issues = report.issues.map(issue => issue.message).join('\n');
  assert.match(issues, /canonical topic already owned/);
  assert.match(issues, /unmapped legacy heading/);
});

test('global rule CLI returns 0, 1, and 2 with clean JSON output', async () => {
  const valid = await fixtureRepository();
  const success = await capture(() => ruleAuditMain([valid.root, '--format', 'json']));
  assert.equal(success.value, 0);
  assert.equal(success.stderr, '');
  assert.equal((JSON.parse(success.stdout) as { status: string }).status, 'passed');

  await writeFile(join(valid.rules, 'GEMINI.md'), '', 'utf8');
  const failed = await capture(() => ruleAuditMain([valid.root, '--format', 'json']));
  assert.equal(failed.value, 1);
  assert.equal(failed.stderr, '');
  assert.equal((JSON.parse(failed.stdout) as { status: string }).status, 'failed');

  const missing = await capture(() => ruleAuditMain([join(valid.root, 'missing'), '--format', 'json']));
  assert.equal(missing.value, 2);
  assert.equal(missing.stderr, '');
  assert.equal((JSON.parse(missing.stdout) as { status: string }).status, 'error');

  const usage = await capture(() => ruleAuditMain(['one', 'two', '--format', 'json']));
  assert.equal(usage.value, 2);
  assert.equal(usage.stderr, '');
  assert.equal((JSON.parse(usage.stdout) as { status: string }).status, 'error');
});
