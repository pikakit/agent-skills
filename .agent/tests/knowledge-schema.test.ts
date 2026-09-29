import assert from 'node:assert/strict';
import { readdir, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { parseDocument } from 'yaml';

type FormatsPlugin = (ajv: Ajv2020) => Ajv2020;

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const STANDARDS = join(ROOT, '.agent', 'standards');
const KNOWLEDGE = join(ROOT, '.agent', 'knowledge');
const ACTIVE_DIRECTORIES = ['decisions', 'concepts', 'gotchas', 'signals', 'playbooks', 'invariants'] as const;

async function schema(name: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(join(STANDARDS, name), 'utf8')) as Record<string, unknown>;
}

function validator(document: Record<string, unknown>) {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  return ajv.compile(document);
}

function frontmatter(content: string, path: string): Record<string, unknown> {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  assert.ok(match, `${path} must have YAML frontmatter`);
  const parsed = parseDocument(match[1]);
  assert.equal(parsed.errors.length, 0, `${path}: ${parsed.errors[0]?.message ?? ''}`);
  const value: unknown = parsed.toJS();
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), `${path} frontmatter must be a mapping`);
  return value as Record<string, unknown>;
}

async function activeArtifacts(): Promise<string[]> {
  const paths: string[] = [];
  for (const directory of ACTIVE_DIRECTORIES) {
    const absolute = join(KNOWLEDGE, directory);
    try {
      for (const entry of await readdir(absolute, { withFileTypes: true })) {
        if (entry.isFile() && entry.name.endsWith('.md')) paths.push(join(absolute, entry.name));
      }
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  return paths.sort();
}

function validKnowledge(): Record<string, unknown> {
  return {
    id: 'GOTCHA-999',
    schema_version: '1.0.0',
    kind: 'gotcha',
    title: 'Fixture selector collision',
    status: 'verified',
    scope: { workspace: 'fixture', components: ['ide-automation'] },
    claim: 'The scoped selector avoids transcript rows in the fixture.',
    evidence: [{ type: 'regression_test', ref: 'tests/selector.test.ts', result: 'supports' }],
    provenance: { type: 'repository_verification', refs: ['tests/selector.test.ts'] },
    confidence: 'high',
    valid_when: [{ field: 'component', operator: 'equals', value: 'ide-automation' }],
    last_verified: '2026-09-29',
    review_interval_days: 90,
    supersedes: [],
  };
}

test('production knowledge, evidence, and IDE context schemas compile in strict mode', async () => {
  for (const name of ['knowledge.schema.json', 'evidence.schema.json', 'ide-context.schema.json']) {
    const document = await schema(name);
    assert.doesNotThrow(() => validator(document), name);
  }
});

test('every active knowledge artifact validates and uses structured evidence', async () => {
  const validate = validator(await schema('knowledge.schema.json'));
  const artifacts = await activeArtifacts();
  assert.equal(artifacts.length, 9);
  for (const path of artifacts) {
    const metadata = frontmatter(await readFile(path, 'utf8'), path);
    assert.equal(validate(metadata), true, `${path}: ${JSON.stringify(validate.errors)}`);
    assert.ok(Array.isArray(metadata.evidence));
    assert.ok((metadata.evidence as unknown[]).every(item => item && typeof item === 'object' && !Array.isArray(item)));
  }
});

test('knowledge schema rejects unsupported lifecycle and unstructured evidence', async () => {
  const validate = validator(await schema('knowledge.schema.json'));
  const acceptedGotcha = { ...validKnowledge(), status: 'accepted' };
  assert.equal(validate(acceptedGotcha), false);

  const freeFormEvidence = { ...validKnowledge(), evidence: ['trust me'] };
  assert.equal(validate(freeFormEvidence), false);

  const implementedConcept = { ...validKnowledge(), kind: 'concept', implementation_status: 'implemented' };
  assert.equal(validate(implementedConcept), false);
});

test('evidence schema requires immutable, redacted, integrity-checked records', async () => {
  const validate = validator(await schema('evidence.schema.json'));
  const record = {
    id: 'EVD-001',
    schema_version: '1.0.0',
    captured_at: '2026-09-29T00:00:00Z',
    immutable: true,
    source: { type: 'command_result', ref: 'npm test', exit_code: 0 },
    scope: { workspace: 'agent-skill-kit' },
    observation: 'The focused regression suite completed successfully.',
    redaction: { scanned: true, secrets_found: 0 },
    integrity: { algorithm: 'sha256', digest: 'a'.repeat(64) },
  };
  assert.equal(validate(record), true, JSON.stringify(validate.errors));
  assert.equal(validate({ ...record, immutable: false }), false);
  assert.equal(validate({ ...record, source: { type: 'command_result', ref: 'npm test' } }), false);
  assert.equal(validate({ ...record, redaction: { scanned: false, secrets_found: 0 } }), false);
});

test('IDE context schema bounds diagnostic payloads and context budgets', async () => {
  const validate = validator(await schema('ide-context.schema.json'));
  const context = {
    schema_version: '1.0.0',
    workspace: 'agent-skill-kit',
    task: 'Fix modal targeting',
    active_file: 'src/cdp.ts',
    symbol: 'findActionButton',
    language: 'typescript',
    diagnostics: [{ severity: 'error', code: 'TS2345', message: 'Fixture diagnostic' }],
    workflow: 'fix',
    platform: 'windows',
    ide: 'antigravity',
    budget_bytes: 4096,
  };
  assert.equal(validate(context), true, JSON.stringify(validate.errors));
  assert.equal(validate({ ...context, budget_bytes: 512 }), false);
  assert.equal(validate({ ...context, permission_granted: true }), false);
});

test('migration map covers all 20 source Markdown files and points to retained targets', async () => {
  const map = JSON.parse(await readFile(join(STANDARDS, 'knowledge-migration-map.json'), 'utf8')) as {
    source_inventory: { markdown_files: number };
    entries: Array<{ from: string; to: string[]; preserved: string }>;
  };
  assert.equal(map.source_inventory.markdown_files, 20);
  assert.equal(map.entries.length, 20);
  assert.equal(new Set(map.entries.map(entry => entry.from)).size, 20);
  for (const entry of map.entries) {
    assert.ok(entry.preserved.length >= 20, entry.from);
    for (const target of entry.to) {
      const targetPath = join(ROOT, target);
      assert.equal((await stat(targetPath)).isFile(), true, target);
    }
  }
});

test('empty pattern registries are templates, not active durable knowledge', async () => {
  const artifacts = await activeArtifacts();
  assert.ok(artifacts.every(path => !path.includes(`${join('knowledge', 'templates')}`)));
  const template = join(KNOWLEDGE, 'templates', 'pattern-register.md.tmpl');
  assert.equal((await stat(template)).isFile(), true);
  const index = await readFile(join(KNOWLEDGE, '_index.md'), 'utf8');
  assert.match(index, /Empty categories are not counted as knowledge/);
  assert.doesNotMatch(index, /Total pattern files/);
});
