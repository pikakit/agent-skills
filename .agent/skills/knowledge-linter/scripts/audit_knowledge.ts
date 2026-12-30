#!/usr/bin/env node

import { existsSync, realpathSync } from 'node:fs';
import { readFile, readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument } from 'yaml';
import {
  createContractContext,
  isActiveKnowledgePath,
  resolveStandardsDirectory,
  validateEvidenceRecord,
  validateKnowledgeContract,
  validateKnowledgeRelations,
} from './knowledge-contract.ts';
import {
  addIssue,
  documentIdentity,
  normalizePath,
  parseFrontmatter,
  redact,
  validateDocument,
  validateIndexEntries,
  validateInventory,
  validateReferences,
  validateWikiLinks,
  type KnowledgeIssue,
  type MarkdownDocument,
} from './knowledge-validation.ts';

function canonicalPath(value: string): string {
  try {
    return realpathSync(value);
  } catch {
    return resolve(value);
  }
}

function normalizeEntrypointPath(value: string): string {
  const canonical = canonicalPath(value);
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

const KIT_REPOSITORY_ROOT = resolve(dirname(canonicalPath(fileURLToPath(import.meta.url))), '../../../../');
const DEFAULT_KNOWLEDGE_ROOT = join(KIT_REPOSITORY_ROOT, '.agent', 'knowledge');
const DIRECT_KNOWLEDGE_MARKERS = [
  'signals', 'raw-signals', 'decisions', 'adr', 'concepts', 'gotchas', 'playbooks', 'invariants', '_index.md', '_graph.md',
];
const SCAFFOLD_MARKERS = new Set([
  ...DIRECT_KNOWLEDGE_MARKERS,
  'evidence', 'generated', 'archive', 'templates', '.gitkeep',
]);

function defaultKnowledgeRoot(): string {
  const cwdAgent = join(resolve(process.cwd()), '.agent');
  if (existsSync(cwdAgent)) return join(cwdAgent, 'knowledge');
  return DEFAULT_KNOWLEDGE_ROOT;
}

function isDirectKnowledgeDir(directory: string): boolean {
  return DIRECT_KNOWLEDGE_MARKERS.some(marker => existsSync(join(directory, marker)));
}

async function isKnowledgeScaffoldDir(directory: string): Promise<boolean> {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    return entries.some(entry => SCAFFOLD_MARKERS.has(entry.name));
  } catch {
    return false;
  }
}

function deriveRepositoryRoot(knowledgeRoot: string, explicitProjectRoot?: string): string {
  if (explicitProjectRoot) return resolve(explicitProjectRoot);
  const resolvedRoot = resolve(knowledgeRoot);
  if (basename(resolvedRoot) === 'knowledge' && basename(dirname(resolvedRoot)) === '.agent') {
    return resolve(resolvedRoot, '../..');
  }
  if (existsSync(join(resolvedRoot, '.git')) || existsSync(join(resolvedRoot, 'package.json'))) {
    return resolvedRoot;
  }
  return existsSync(join(process.cwd(), '.agent')) ? resolve(process.cwd()) : KIT_REPOSITORY_ROOT;
}

export type KnowledgeAuditStatus = 'passed' | 'failed' | 'error';

export interface KnowledgeAuditReport {
  schema_version: '1.0.0';
  status: KnowledgeAuditStatus;
  root: string;
  files: number;
  active_files: number;
  evidence_records: number;
  raw_signals: number;
  adrs: number;
  contradictions: number;
  warnings: number;
  issues: KnowledgeIssue[];
  message?: string;
}

class KnowledgeOperationalError extends Error {}

async function discoverMarkdown(root: string): Promise<string[]> {
  const files: string[] = [];
  async function visit(directory: string): Promise<void> {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error: unknown) {
      throw new KnowledgeOperationalError(redact(error instanceof Error ? error.message : String(error), [root]));
    }
    for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
      const path = join(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) await visit(path);
      else if (entry.isFile() && extname(entry.name).toLowerCase() === '.md') files.push(path);
    }
  }
  await visit(root);
  return files;
}

async function discoverEvidence(root: string): Promise<string[]> {
  const directory = join(root, 'evidence');
  try {
    return (await readdir(directory, { withFileTypes: true }))
      .filter(entry => entry.isFile() && ['.yaml', '.yml'].includes(extname(entry.name).toLowerCase()))
      .map(entry => join(directory, entry.name))
      .sort((left, right) => left.localeCompare(right));
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
}

function emptyReport(root: string, message: string): KnowledgeAuditReport {
  return {
    schema_version: '1.0.0',
    status: 'error',
    root,
    files: 0,
    active_files: 0,
    evidence_records: 0,
    raw_signals: 0,
    adrs: 0,
    contradictions: 0,
    warnings: 0,
    issues: [],
    message,
  };
}

export async function auditKnowledge(
  knowledgeRoot = defaultKnowledgeRoot(),
  now = new Date(),
  options: { repositoryRoot?: string; strict?: boolean } = {},
): Promise<KnowledgeAuditReport> {
  const root = resolve(knowledgeRoot);
  const repositoryRoot = deriveRepositoryRoot(root, options.repositoryRoot);
  const displayRoot = normalizePath(relative(repositoryRoot, root)) || '.';
  try {
    let rootStat;
    try {
      rootStat = await stat(root);
    } catch (error: unknown) {
      throw new KnowledgeOperationalError(redact(error instanceof Error ? error.message : String(error), [root, repositoryRoot]));
    }
    if (!rootStat.isDirectory()) throw new KnowledgeOperationalError('knowledge root is not a directory');
    const paths = await discoverMarkdown(root);
    const evidencePaths = await discoverEvidence(root);
    const issues: KnowledgeIssue[] = [];
    const standardsRoot = resolveStandardsDirectory(root, repositoryRoot);
    const contract = createContractContext(repositoryRoot, root, standardsRoot);

    if (paths.length === 0) {
      if (!(await isKnowledgeScaffoldDir(root))) {
        throw new KnowledgeOperationalError('knowledge root contains no Markdown documents');
      }
      for (const path of evidencePaths) {
        const display = normalizePath(relative(root, path));
        try {
          const raw = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
          const parsed = parseDocument(raw);
          if (parsed.errors.length > 0) addIssue(issues, 'EVIDENCE_PARSE_INVALID', display, parsed.errors[0]?.message ?? 'invalid YAML');
          else validateEvidenceRecord(parsed.toJS(), display, contract, issues);
        } catch (error: unknown) {
          throw new KnowledgeOperationalError(`unable to read evidence ${display}: ${redact(error instanceof Error ? error.message : String(error), [root])}`);
        }
      }
      const errorCount = issues.filter(issue => issue.severity !== 'warning').length;
      const warningCount = issues.filter(issue => issue.severity === 'warning').length;
      const failed = errorCount > 0 || (Boolean(options.strict) && warningCount > 0);
      return {
        schema_version: '1.0.0',
        status: failed ? 'failed' : 'passed',
        root: displayRoot,
        files: 0,
        active_files: 0,
        evidence_records: evidencePaths.length,
        raw_signals: 0,
        adrs: 0,
        contradictions: 0,
        warnings: warningCount,
        issues,
        message: 'Knowledge scaffold initialized with 0 active Markdown documents.',
      };
    }

    const documents: MarkdownDocument[] = [];
    for (const path of paths) {
      const relativePath = normalizePath(relative(root, path));
      let content: string;
      try {
        content = await readFile(path, 'utf8');
      } catch (error: unknown) {
        throw new KnowledgeOperationalError(`unable to read ${relativePath}: ${redact(error instanceof Error ? error.message : String(error), [root])}`);
      }
      if (content.trim() === '') {
        addIssue(issues, 'DOCUMENT_EMPTY', relativePath, 'knowledge document is empty');
        continue;
      }
      try {
        documents.push({ absolutePath: path, relativePath, content, ...parseFrontmatter(content, relativePath) });
      } catch (error: unknown) {
        addIssue(issues, 'FRONTMATTER_INVALID', relativePath, error instanceof Error ? error.message : String(error));
      }
    }

    const identities = new Map<string, string>();
    const allFiles = new Set(paths.map(path => normalizePath(relative(root, path))));
    let contradictions = 0;
    for (const document of documents) {
      contradictions += validateDocument(document, issues, now);
      validateKnowledgeContract(document, contract, issues);
      const identity = documentIdentity(document);
      if (identity) {
        const previous = identities.get(identity);
        if (previous) addIssue(issues, 'IDENTITY_DUPLICATE', document.relativePath, `identity duplicates ${previous}: ${identity}`);
        else identities.set(identity, document.relativePath);
      }
      try {
        await validateReferences(document, root, issues);
      } catch (error: unknown) {
        throw new KnowledgeOperationalError(redact(error instanceof Error ? error.message : String(error), [root]));
      }
      if (document.relativePath === '_index.md') validateIndexEntries(document, allFiles, issues);
    }
    for (const document of documents) {
      validateWikiLinks(document, identities, allFiles, issues);
      validateKnowledgeRelations(document, identities, issues);
    }
    for (const path of evidencePaths) {
      const display = normalizePath(relative(root, path));
      try {
        const raw = (await readFile(path, 'utf8')).replace(/^\uFEFF/, '');
        const parsed = parseDocument(raw);
        if (parsed.errors.length > 0) addIssue(issues, 'EVIDENCE_PARSE_INVALID', display, parsed.errors[0]?.message ?? 'invalid YAML');
        else validateEvidenceRecord(parsed.toJS(), display, contract, issues);
      } catch (error: unknown) {
        throw new KnowledgeOperationalError(`unable to read evidence ${display}: ${redact(error instanceof Error ? error.message : String(error), [root])}`);
      }
    }
    validateInventory(documents, allFiles, root, issues);
    issues.sort((left, right) => left.file.localeCompare(right.file) || left.code.localeCompare(right.code) || left.message.localeCompare(right.message));
    const errorCount = issues.filter(issue => issue.severity !== 'warning').length;
    const warningCount = issues.filter(issue => issue.severity === 'warning').length;
    const failed = errorCount > 0 || (Boolean(options.strict) && warningCount > 0);
    return {
      schema_version: '1.0.0',
      status: failed ? 'failed' : 'passed',
      root: displayRoot,
      files: paths.length,
      active_files: documents.filter(document => isActiveKnowledgePath(document.relativePath)).length,
      evidence_records: evidencePaths.length,
      raw_signals: paths.filter(path => ['signals/', 'raw-signals/'].some(prefix => normalizePath(relative(root, path)).startsWith(prefix))).length,
      adrs: paths.filter(path => ['decisions/', 'adr/'].some(prefix => normalizePath(relative(root, path)).startsWith(prefix))).length,
      contradictions,
      warnings: warningCount,
      issues,
    };
  } catch (error: unknown) {
    return emptyReport(displayRoot, redact(error instanceof Error ? error.message : String(error), [root, repositoryRoot]));
  }
}

interface CliOptions { root: string; repositoryRoot?: string; format: 'text' | 'json'; strict: boolean }

function parseArgs(args: string[]): CliOptions {
  let root = defaultKnowledgeRoot();
  let repositoryRoot: string | undefined;
  let rootSet = false;
  let format: 'text' | 'json' = 'text';
  let strict = false;
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index]!;
    if (argument === '--format') {
      const candidate = args[++index];
      if (candidate !== 'text' && candidate !== 'json') throw new Error('--format must be text or json');
      format = candidate;
    } else if (argument === '--format=json' || argument === '--json') format = 'json';
    else if (argument === '--format=text') format = 'text';
    else if (argument === '--strict') strict = true;
    else if (argument === '--root' || argument.startsWith('--root=')) {
      if (rootSet) throw new Error('only one knowledge root is supported');
      const value = argument === '--root' ? args[++index] : argument.slice('--root='.length);
      if (!value || value.startsWith('-')) throw new Error('--root requires a project root path');
      repositoryRoot = resolve(value);
      root = join(repositoryRoot, '.agent', 'knowledge');
      rootSet = true;
    } else if (argument.startsWith('-')) throw new Error(`unknown option: ${argument}`);
    else if (rootSet) throw new Error('only one knowledge root is supported');
    else {
      const candidate = resolve(argument);
      if (existsSync(join(candidate, '.agent', 'knowledge')) && !isDirectKnowledgeDir(candidate)) {
        repositoryRoot = candidate;
        root = join(candidate, '.agent', 'knowledge');
      } else {
        root = candidate;
      }
      rootSet = true;
    }
  }
  return { root, repositoryRoot, format, strict };
}

function requestedJson(args: string[]): boolean {
  return args.includes('--json')
    || args.includes('--format=json')
    || args.some((argument, index) => argument === '--format' && args[index + 1] === 'json');
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
  let options: CliOptions;
  try {
    options = parseArgs(args);
  } catch (error: unknown) {
    const message = redact(error instanceof Error ? error.message : String(error));
    if (requestedJson(args)) console.log(JSON.stringify(emptyReport('', message)));
    else console.error(message);
    return 2;
  }
  const report = await auditKnowledge(options.root, new Date(), {
    repositoryRoot: options.repositoryRoot,
    strict: options.strict,
  });
  if (options.format === 'json') console.log(JSON.stringify(report, null, 2));
  else if (report.status === 'error') console.error(`Knowledge audit error: ${report.message ?? 'unknown operational error'}`);
  else {
    for (const issue of report.issues) {
      if (issue.severity === 'warning') console.log(`${issue.file}: [WARN ${issue.code}] ${issue.message}`);
      else console.error(`${issue.file}: [${issue.code}] ${issue.message}`);
    }
    const errors = report.issues.filter(issue => issue.severity !== 'warning').length;
    console.log(`Knowledge audit ${report.status}: ${report.files} files, ${report.raw_signals} raw signals, ${report.adrs} ADRs, ${errors} errors, ${report.warnings} warnings.`);
  }
  return report.status === 'passed' ? 0 : report.status === 'failed' ? 1 : 2;
}

const isMain = Boolean(
  process.argv[1] && normalizeEntrypointPath(process.argv[1]) === normalizeEntrypointPath(fileURLToPath(import.meta.url)),
);
if (isMain) void main().then(code => { process.exitCode = code; }, error => {
  console.error(`Knowledge audit error: ${redact(error instanceof Error ? error.message : String(error))}`);
  process.exitCode = 2;
});
