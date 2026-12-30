import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  validateSchemas,
  main as schemaValidatorMain,
} from '../skills/data-modeler/scripts/schema_validator.ts';
import {
  runUxAudit,
  main as uxAuditMain,
} from '../skills/design-system/scripts/ux_audit.ts';
import {
  checkSeo,
  main as seoCheckerMain,
} from '../skills/seo-optimizer/scripts/seo_checker.ts';
import {
  runMobileAudit,
  main as mobileAuditMain,
} from '../skills/mobile-design/scripts/mobile_audit.ts';
import {
  detectChecklistMode,
  main as checklistMain,
  parseSkippedReason,
} from '../scripts/checklist.ts';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

async function captureOutput<T>(action: () => Promise<T>): Promise<{
  value: T;
  stdout: string;
  stderr: string;
}> {
  const logs: string[] = [];
  const errs: string[] = [];
  const originalLog = console.log;
  const originalError = console.error;
  console.log = (...args: unknown[]) => logs.push(args.map(String).join(' '));
  console.error = (...args: unknown[]) => errs.push(args.map(String).join(' '));
  try {
    return {
      value: await action(),
      stdout: logs.join('\n'),
      stderr: errs.join('\n'),
    };
  } finally {
    console.log = originalLog;
    console.error = originalError;
  }
}

test('schema_validator validates valid and invalid Prisma schemas', async () => {
  const validDir = await mkdtemp(join(tmpdir(), 'pikakit-prisma-valid-'));
  await writeFile(
    join(validDir, 'schema.prisma'),
    [
      'datasource db {',
      '  provider = "postgresql"',
      '  url      = "postgresql://user:pass@localhost/{db}" // comment with { brace',
      '}',
      '',
      'enum Role {',
      '  USER',
      '  ADMIN',
      '}',
      '',
      'model User {',
      '  id    Int    @id @default(autoincrement())',
      '  model String',
      '  role  Role',
      '}',
      '',
      'model Membership {',
      '  userId Int',
      '  orgId  Int',
      '  @@id([userId, orgId])',
      '}',
      '',
      'view ActiveUsers {',
      '  email String',
      '}',
    ].join('\n'),
    'utf8'
  );

  const validResult = await validateSchemas(validDir);
  assert.equal(validResult.status, 'passed');
  assert.equal(validResult.totalFiles, 1);
  assert.deepEqual(validResult.errors, []);
  assert.deepEqual(validResult.warnings, []);

  const invalidDir = await mkdtemp(join(tmpdir(), 'pikakit-prisma-invalid-'));
  await writeFile(
    join(invalidDir, 'schema.prisma'),
    [
      'model User {',
      '  id Int @id',
      '}',
      '',
      'model User {',
      '  name String',
      '}',
      '',
      'model NoKey {',
      '  email String',
      '}',
      '',
      'enum Role {',
      '  ADMIN',
      '}',
      '',
      'enum Role {',
      '  GUEST',
      '}',
      '',
      'model Broken {',
      '  id Int @id',
    ].join('\n'),
    'utf8'
  );

  const invalidResult = await validateSchemas(invalidDir);
  assert.equal(invalidResult.status, 'failed');
  assert.ok(invalidResult.errors.some(e => e.message.includes('Unclosed opening brace')));
  assert.ok(invalidResult.errors.some(e => e.message.includes('Duplicate model declaration "User"')));
  assert.ok(invalidResult.errors.some(e => e.message.includes('Duplicate enum declaration "Role"')));
  assert.ok(invalidResult.errors.some(e => e.message.includes('missing a datasource block')));
  assert.ok(invalidResult.warnings.some(w => w.message.includes('Prisma model "NoKey" is missing an @id or @@id')));
});

test('schema_validator validates SQL DDL/DML and JSON schema files', async () => {
  const validDir = await mkdtemp(join(tmpdir(), 'pikakit-sql-valid-'));
  await writeFile(
    join(validDir, '0001_init.sql'),
    [
      '-- DROP TABLE legacy_ignored;',
      '/* DELETE FROM ignored_table; UPDATE ignored SET a = 1; */',
      'CREATE TABLE IF NOT EXISTS users (',
      '  id INTEGER PRIMARY KEY,',
      "  note TEXT DEFAULT 'value, )'",
      ');',
      'CREATE TABLE IF NOT EXISTS sessions (',
      '  user_id INTEGER REFERENCES users(id) ON UPDATE CASCADE',
      ');',
      'INSERT INTO users (id, note) VALUES (1, \'ok\') ON CONFLICT(id) DO UPDATE SET note = excluded.note;',
      'DROP TABLE IF EXISTS old_users;',
      'DELETE FROM users WHERE id = 0;',
      'UPDATE users SET note = \'x\' WHERE id = 1;',
    ].join('\n'),
    'utf8'
  );
  await writeFile(
    join(validDir, 'user.schema.json'),
    JSON.stringify({
      $schema: 'https://json-schema.org/draft/2020-12/schema',
      type: 'object',
      properties: { id: { type: 'string' } },
    }),
    'utf8'
  );

  const validResult = await validateSchemas(validDir);
  assert.equal(validResult.status, 'passed');
  assert.equal(validResult.totalFiles, 2);
  assert.deepEqual(validResult.errors, []);
  assert.deepEqual(validResult.warnings, []);

  const invalidDir = await mkdtemp(join(tmpdir(), 'pikakit-sql-invalid-'));
  await writeFile(
    join(invalidDir, 'bad.sql'),
    [
      'CREATE TABLE broken (',
      '  id INT,',
      ');',
      'CREATE TABLE unclosed (id INT;',
      'DROP TABLE users;',
      'DELETE FROM users;',
      'UPDATE users SET active = 0;',
    ].join('\n'),
    'utf8'
  );
  await writeFile(join(invalidDir, 'empty.schema.json'), '{}', 'utf8');
  await writeFile(join(invalidDir, 'array.schema.json'), '[]', 'utf8');

  const invalidResult = await validateSchemas(invalidDir);
  assert.equal(invalidResult.status, 'failed');
  assert.ok(invalidResult.errors.some(e => e.message.includes('Trailing comma before closing parenthesis')));
  assert.ok(invalidResult.errors.some(e => e.message.includes('Unclosed opening parenthesis')));
  assert.ok(invalidResult.errors.some(e => e.message.includes('JSON schema root must be a JSON object')));
  assert.ok(invalidResult.warnings.some(w => w.message.includes('DROP TABLE statement without IF EXISTS')));
  assert.ok(invalidResult.warnings.some(w => w.message.includes('DELETE FROM statement without WHERE')));
  assert.ok(invalidResult.warnings.some(w => w.message.includes('UPDATE statement without WHERE')));
  assert.ok(invalidResult.warnings.some(w => w.message.includes('missing a "$schema"')));
  assert.ok(invalidResult.warnings.some(w => w.message.includes('missing definition keywords')));
});

test('schema_validator reports skipped/not_configured when 0 schema files exist', async () => {
  const emptyDir = await mkdtemp(join(tmpdir(), 'pikakit-schema-empty-'));
  const result = await validateSchemas(emptyDir);
  assert.equal(result.status, 'skipped');
  assert.equal(result.reason, 'not_configured');
  assert.equal(result.totalFiles, 0);

  const textCli = await captureOutput(() => schemaValidatorMain([emptyDir]));
  assert.equal(textCli.value, 0);
  assert.match(textCli.stdout, /^SKIPPED \(not_configured\):/);
  assert.doesNotMatch(textCli.stdout, /passed \(0 checked\)/i);

  const jsonCli = await captureOutput(() => schemaValidatorMain([emptyDir, '--format', 'json']));
  assert.equal(jsonCli.value, 0);
  const parsed = JSON.parse(jsonCli.stdout) as { status: string; reason: string; totalFiles: number };
  assert.equal(parsed.status, 'skipped');
  assert.equal(parsed.reason, 'not_configured');
  assert.equal(parsed.totalFiles, 0);
});

test('ux_audit handles multi-line JSX tags with zero false positives and flags real defects', async () => {
  const cleanDir = await mkdtemp(join(tmpdir(), 'pikakit-ux-clean-'));
  await writeFile(
    join(cleanDir, 'Card.tsx'),
    [
      'export function Card(props: Record<string, unknown>) {',
      '  return (',
      '    <div>',
      '      {/* <img src="/commented.png" /> */}',
      '      <img',
      '        src="/coin.png"',
      '        onError={(e) => { e.currentTarget.src = "/fallback.png"; }}',
      '        alt="Bitcoin logo"',
      '      />',
      '      <img',
      '        src="/decorative.svg"',
      '        alt=""',
      '      />',
      '      <img {...props} />',
      '      <button',
      '        type="button"',
      '        onClick={() => console.log("close")}',
      '        aria-label="Close dialog"',
      '      >',
      '        <svg viewBox="0 0 24 24" />',
      '      </button>',
      '      <button',
      '        type="button"',
      '      >',
      '        Save changes',
      '      </button>',
      '      <label>',
      '        Email',
      '        <input type="email" />',
      '      </label>',
      '    </div>',
      '  );',
      '}',
    ].join('\n'),
    'utf8'
  );
  await writeFile(
    join(cleanDir, 'styles.css'),
    [
      'button:focus-visible {',
      '  outline: none;',
      '  box-shadow: 0 0 0 2px #0f172a;',
      '}',
      'a:focus:not(:focus-visible) {',
      '  outline: 0;',
      '}',
      'input:focus {',
      '  outline: none;',
      '  box-shadow: 0 0 0 2px #0f172a;',
      '}',
      '.field:focus {',
      '  outline: none;',
      '  border-color: #2563eb;',
      '}',
    ].join('\n'),
    'utf8'
  );

  const cleanResult = await runUxAudit(cleanDir);
  assert.equal(cleanResult.status, 'passed');
  assert.equal(cleanResult.totalFiles, 2);
  assert.deepEqual(cleanResult.errors, []);
  assert.deepEqual(cleanResult.warnings, []);

  const badDir = await mkdtemp(join(tmpdir(), 'pikakit-ux-bad-'));
  await writeFile(
    join(badDir, 'Broken.tsx'),
    [
      'export function Broken() {',
      '  return (',
      '    <div>',
      '      <img',
      '        src="/missing-alt.png"',
      '        width={40}',
      '      />',
      '      <button',
      '        type="button"',
      '        onClick={() => {}}',
      '      >',
      '      </button>',
      '    </div>',
      '  );',
      '}',
    ].join('\n'),
    'utf8'
  );
  await writeFile(
    join(badDir, 'bad.css'),
    [
      '.nav-link:focus {',
      '  outline: none;',
      '}',
    ].join('\n'),
    'utf8'
  );

  const badResult = await runUxAudit(badDir);
  assert.equal(badResult.status, 'failed');
  assert.equal(badResult.errors.length, 1);
  assert.equal(badResult.errors[0].line, 8);
  assert.match(badResult.errors[0].message, /Button element is empty/);
  assert.ok(badResult.warnings.some(w => w.line === 4 && w.message.includes('missing an alt attribute')));
  assert.ok(badResult.warnings.some(w => w.line === 2 && w.message.includes('Removing focus outline')));
});

test('ux_audit reports skipped/not_configured when 0 UI files exist', async () => {
  const emptyDir = await mkdtemp(join(tmpdir(), 'pikakit-ux-empty-'));
  const result = await runUxAudit(emptyDir);
  assert.equal(result.status, 'skipped');
  assert.equal(result.reason, 'not_configured');

  const cli = await captureOutput(() => uxAuditMain([emptyDir]));
  assert.equal(cli.value, 0);
  assert.match(cli.stdout, /^SKIPPED \(not_configured\):/);
});

test('seo_checker audits multi-line HTML, multiple h1s, Next.js App Router, and 0-file skip', async () => {
  const validHtmlDir = await mkdtemp(join(tmpdir(), 'pikakit-seo-html-valid-'));
  await writeFile(
    join(validHtmlDir, 'index.html'),
    [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <title>',
      '    CoinPika — Market Tracker',
      '  </title>',
      '  <meta',
      '    content="Live cryptocurrency prices and market data."',
      '    name="description"',
      '  />',
      '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      '  <meta property="og:title" content="CoinPika" />',
      '  <link',
      '    href="https://coinpika.com/"',
      '    rel="canonical"',
      '  />',
      '</head>',
      '<body>',
      '  <h1>Markets</h1>',
      '</body>',
      '</html>',
    ].join('\n'),
    'utf8'
  );

  const validHtmlResult = await checkSeo(validHtmlDir);
  assert.equal(validHtmlResult.status, 'passed');
  assert.equal(validHtmlResult.totalFiles, 1);
  assert.deepEqual(validHtmlResult.errors, []);
  assert.deepEqual(validHtmlResult.warnings, []);

  const badHtmlDir = await mkdtemp(join(tmpdir(), 'pikakit-seo-html-bad-'));
  await writeFile(
    join(badHtmlDir, 'page.html'),
    [
      '<!doctype html>',
      '<html>',
      '<head></head>',
      '<body>',
      '  <h1>First Heading</h1>',
      '  <p>Content</p>',
      '  <h1>Second Heading</h1>',
      '</body>',
      '</html>',
    ].join('\n'),
    'utf8'
  );

  const badHtmlResult = await checkSeo(badHtmlDir);
  assert.equal(badHtmlResult.status, 'failed');
  assert.ok(badHtmlResult.errors.some(e => e.message.includes('missing a <title>')));
  assert.ok(badHtmlResult.warnings.some(w => w.message.includes('meta description')));
  assert.ok(badHtmlResult.warnings.some(w => w.message.includes('viewport')));
  assert.ok(badHtmlResult.warnings.some(w => w.message.includes('canonical')));
  assert.ok(badHtmlResult.warnings.some(w => w.message.includes('og:title')));
  assert.ok(badHtmlResult.warnings.some(w => w.line === 7 && w.message.includes('2 <h1> tags')));

  const nextDir = await mkdtemp(join(tmpdir(), 'pikakit-seo-next-'));
  await mkdir(join(nextDir, 'src', 'app'), { recursive: true });
  await writeFile(
    join(nextDir, 'src', 'app', 'layout.tsx'),
    [
      'import type { Metadata } from "next";',
      'export const metadata: Metadata = {',
      '  title: "My Next App",',
      '  description: "Fast Next.js App Router site",',
      '};',
      'export default function RootLayout({ children }: { children: React.ReactNode }) {',
      '  return <html><body>{children}</body></html>;',
      '}',
    ].join('\n'),
    'utf8'
  );
  await writeFile(
    join(nextDir, 'src', 'app', 'page.tsx'),
    `'use client';\nexport default function HomePage() { return <main>Home</main>; }\n`,
    'utf8'
  );

  const nextResult = await checkSeo(nextDir);
  assert.equal(nextResult.status, 'passed');
  assert.equal(nextResult.totalFiles, 2);
  assert.deepEqual(nextResult.errors, []);
  assert.deepEqual(nextResult.warnings, []);

  const emptyDir = await mkdtemp(join(tmpdir(), 'pikakit-seo-empty-'));
  const emptyResult = await checkSeo(emptyDir);
  assert.equal(emptyResult.status, 'skipped');
  assert.equal(emptyResult.reason, 'not_configured');

  const emptyCli = await captureOutput(() => seoCheckerMain([emptyDir, '--format', 'json']));
  assert.equal(emptyCli.value, 0);
  const parsed = JSON.parse(emptyCli.stdout) as { status: string; reason: string };
  assert.equal(parsed.status, 'skipped');
  assert.equal(parsed.reason, 'not_configured');
});

test('mobile_audit handles multi-line reversed viewport attrs, zoom barriers, PWA manifests, and 0-file skip', async () => {
  const validDir = await mkdtemp(join(tmpdir(), 'pikakit-mobile-valid-'));
  await writeFile(
    join(validDir, 'index.html'),
    [
      '<!doctype html>',
      '<html>',
      '<head>',
      '  <meta',
      '    content="width=device-width, initial-scale=1.0, maximum-scale=5"',
      '    name="viewport"',
      '  />',
      '</head>',
      '</html>',
    ].join('\n'),
    'utf8'
  );
  await writeFile(
    join(validDir, 'site.webmanifest'),
    JSON.stringify({
      name: 'Pika Mobile',
      short_name: 'Pika',
      display: 'standalone',
      icons: [{ src: '/icon-192.png', sizes: '192x192', type: 'image/png' }],
    }),
    'utf8'
  );

  const validResult = await runMobileAudit(validDir);
  assert.equal(validResult.status, 'passed');
  assert.equal(validResult.totalFiles, 2);
  assert.deepEqual(validResult.errors, []);
  assert.deepEqual(validResult.warnings, []);

  const badDir = await mkdtemp(join(tmpdir(), 'pikakit-mobile-bad-'));
  await writeFile(
    join(badDir, 'zoom-blocked.html'),
    [
      '<!doctype html>',
      '<html>',
      '<head>',
      '  <meta',
      '    content="width=device-width, initial-scale=1, user-scalable=no, maximum-scale=1.0"',
      '    name="viewport"',
      '  />',
      '</head>',
      '</html>',
    ].join('\n'),
    'utf8'
  );
  await writeFile(join(badDir, 'manifest.json'), JSON.stringify({ theme_color: '#000000' }), 'utf8');
  await writeFile(join(badDir, 'app.json'), '{ invalid json', 'utf8');

  const badResult = await runMobileAudit(badDir);
  assert.equal(badResult.status, 'failed');
  assert.ok(badResult.errors.some(e => e.message.includes('Invalid JSON in mobile config')));
  assert.ok(badResult.warnings.some(w => w.line === 4 && w.message.includes('user-scalable=no')));
  assert.ok(badResult.warnings.some(w => w.line === 4 && w.message.includes('maximum-scale=1.0')));
  assert.ok(badResult.warnings.some(w => w.message.includes('"name" or "short_name"')));
  assert.ok(badResult.warnings.some(w => w.message.includes('"icons"')));
  assert.ok(badResult.warnings.some(w => w.message.includes('"display"')));

  const emptyDir = await mkdtemp(join(tmpdir(), 'pikakit-mobile-empty-'));
  const emptyResult = await runMobileAudit(emptyDir);
  assert.equal(emptyResult.status, 'skipped');
  assert.equal(emptyResult.reason, 'not_configured');

  const cli = await captureOutput(() => mobileAuditMain([emptyDir]));
  assert.equal(cli.value, 0);
  assert.match(cli.stdout, /^SKIPPED \(not_configured\):/);
});

test('checklist consumer mode validates external projects without maintainer Exit 2 errors', async () => {
  assert.equal(await detectChecklistMode(KIT_ROOT), 'maintainer');
  assert.equal(parseSkippedReason('SKIPPED (not_configured): No files detected.'), 'not_configured');
  assert.equal(
    parseSkippedReason(JSON.stringify({ status: 'skipped', reason: 'not_configured' })),
    'not_configured'
  );

  const consumerProject = await mkdtemp(join(tmpdir(), 'pikakit-consumer-'));
  await writeFile(
    join(consumerProject, 'package.json'),
    JSON.stringify({ name: 'sample-consumer-app', version: '1.0.0' }),
    'utf8'
  );
  await writeFile(
    join(consumerProject, 'index.html'),
    [
      '<!doctype html>',
      '<html lang="en">',
      '<head>',
      '  <title>Sample App</title>',
      '  <meta name="description" content="Sample consumer app description" />',
      '  <meta name="viewport" content="width=device-width, initial-scale=1.0" />',
      '  <meta property="og:title" content="Sample App" />',
      '  <link rel="canonical" href="https://example.com/" />',
      '</head>',
      '<body><h1>Hello</h1></body>',
      '</html>',
    ].join('\n'),
    'utf8'
  );

  assert.equal(await detectChecklistMode(consumerProject), 'consumer');

  const result = await captureOutput(() => checklistMain([
    consumerProject,
    '--mode',
    'consumer',
    '--skip-performance',
    '--format',
    'json',
  ]));

  assert.equal(result.value, 0);
  assert.equal(result.stderr, '');
  const report = JSON.parse(result.stdout) as {
    summary: { verdict: string; exit_code: number; errors: number; failed: number };
    results: Array<{ name: string; status: string; reason: string }>;
  };

  assert.equal(report.summary.exit_code, 0);
  assert.equal(report.summary.errors, 0);
  assert.equal(report.summary.failed, 0);
  assert.equal(report.summary.verdict, 'passed_with_skips');

  const byName = new Map(report.results.map(item => [item.name, item]));
  assert.equal(byName.get('Security Scan')?.status, 'passed');
  assert.equal(byName.get('Schema Validation')?.status, 'skipped');
  assert.equal(byName.get('Schema Validation')?.reason, 'not_configured');
  assert.equal(byName.get('UX Audit')?.status, 'passed');
  assert.equal(byName.get('SEO Check')?.status, 'passed');
  assert.equal(byName.get('Mobile Audit')?.status, 'passed');
  assert.equal(byName.has('Workflow Audit'), false);
  assert.equal(byName.has('Skill Audit'), false);

  // Auto mode on the same consumer repo resolves to consumer cleanly
  const autoResult = await captureOutput(() => checklistMain([
    consumerProject,
    '--skip-performance',
    '--format',
    'json',
  ]));
  assert.equal(autoResult.value, 0);

  // Invalid mode fails closed with exit 2 and valid JSON
  const invalidMode = await captureOutput(() => checklistMain([
    consumerProject,
    '--mode',
    'invalid',
    '--format',
    'json',
  ]));
  assert.equal(invalidMode.value, 2);
  const invalidReport = JSON.parse(invalidMode.stdout) as {
    summary: { verdict: string; exit_code: number };
    results: Array<{ status: string; reason: string }>;
  };
  assert.equal(invalidReport.summary.verdict, 'incomplete');
  assert.equal(invalidReport.results[0].reason, 'invalid_arguments');
});
