import { readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { isAbsolute, resolve, sep } from 'node:path';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import type { KnowledgeIssue, MarkdownDocument } from './knowledge-validation.ts';
import { addIssue } from './knowledge-validation.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');

const ACTIVE_FOLDERS: Record<string, string> = {
  decisions: 'decision',
  concepts: 'concept',
  gotchas: 'gotcha',
  playbooks: 'playbook',
  invariants: 'invariant',
  signals: 'signal',
  adr: 'decision',
  'raw-signals': 'signal',
};

export interface ContractContext {
  repositoryRoot: string;
  knowledgeRoot: string;
  validateKnowledge: ValidateFunction;
  validateEvidence: ValidateFunction;
}

interface EvidenceReference {
  type?: unknown;
  ref?: unknown;
  result?: unknown;
  verified_at?: unknown;
  digest?: unknown;
  note?: unknown;
}

function schemaErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? [])
    .map(error => `${error.instancePath || '/'} ${error.message ?? 'is invalid'}`)
    .join('; ');
}

export function createContractContext(
  repositoryRoot: string,
  knowledgeRoot: string,
  standardsRoot: string,
): ContractContext {
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const load = (name: string): object => JSON.parse(readFileSync(resolve(standardsRoot, name), 'utf8')) as object;
  return {
    repositoryRoot: resolve(repositoryRoot),
    knowledgeRoot: resolve(knowledgeRoot),
    validateKnowledge: ajv.compile(load('knowledge.schema.json')),
    validateEvidence: ajv.compile(load('evidence.schema.json')),
  };
}

function within(root: string, target: string): boolean {
  const resolvedRoot = resolve(root);
  const resolvedTarget = resolve(target);
  return resolvedTarget === resolvedRoot || resolvedTarget.startsWith(`${resolvedRoot}${sep}`);
}

function fileTarget(reference: string, context: ContractContext): string | null {
  const path = reference.split('#', 1)[0]?.trim() ?? '';
  if (!path || isAbsolute(path) || /^[a-z][a-z0-9+.-]*:/i.test(path)) return null;
  return resolve(context.repositoryRoot, path.replace(/^\.\//, ''));
}

function validateEvidenceReference(
  evidence: EvidenceReference,
  document: MarkdownDocument,
  context: ContractContext,
  issues: KnowledgeIssue[],
): void {
  if (typeof evidence.ref !== 'string' || typeof evidence.type !== 'string') return;
  if (evidence.type === 'official_url') {
    try {
      const url = new URL(evidence.ref);
      if (url.protocol !== 'https:') addIssue(issues, 'EVIDENCE_URL_INSECURE', document.relativePath, 'official evidence URL must use HTTPS');
    } catch {
      addIssue(issues, 'EVIDENCE_URL_INVALID', document.relativePath, `invalid official evidence URL: ${evidence.ref}`);
    }
    return;
  }
  if (evidence.type === 'repo_file' || evidence.type === 'regression_test') {
    const target = fileTarget(evidence.ref, context);
    if (!target || !within(context.repositoryRoot, target)) {
      addIssue(issues, 'EVIDENCE_OUTSIDE_ROOT', document.relativePath, `evidence reference escapes repository root: ${evidence.ref}`);
      return;
    }
    try {
      if (!statSync(target).isFile()) addIssue(issues, 'EVIDENCE_NOT_FILE', document.relativePath, `evidence target is not a file: ${evidence.ref}`);
    } catch {
      addIssue(issues, 'EVIDENCE_MISSING', document.relativePath, `evidence target does not exist: ${evidence.ref}`);
    }
  }
  if (evidence.type === 'command_result' && (typeof evidence.digest !== 'string' || typeof evidence.verified_at !== 'string')) {
    addIssue(issues, 'COMMAND_EVIDENCE_UNVERIFIABLE', document.relativePath, 'command_result evidence requires digest and verified_at');
  }
  if ((evidence.type === 'observation' || evidence.type === 'user_decision') && typeof evidence.note !== 'string') {
    addIssue(issues, 'NARRATIVE_EVIDENCE_UNSCOPED', document.relativePath, `${evidence.type} evidence requires a note`);
  }
}

function validateStatus(document: MarkdownDocument, issues: KnowledgeIssue[]): void {
  const metadata = document.metadata ?? {};
  const status = metadata.status;
  const evidence = Array.isArray(metadata.evidence) ? metadata.evidence as EvidenceReference[] : [];
  const supporting = evidence.filter(item => item.result === 'supports');
  if (['reproduced', 'verified', 'accepted'].includes(String(status)) && supporting.length === 0) {
    addIssue(issues, 'STATUS_WITHOUT_SUPPORT', document.relativePath, `${String(status)} knowledge requires supporting evidence`);
  }
  if (metadata.implementation_status === 'implemented'
    && !supporting.some(item => item.type === 'repo_file' || item.type === 'regression_test')) {
    addIssue(issues, 'IMPLEMENTATION_UNVERIFIED', document.relativePath, 'implemented decision requires repository or regression-test evidence');
  }
}

export function validateKnowledgeContract(
  document: MarkdownDocument,
  context: ContractContext,
  issues: KnowledgeIssue[],
): void {
  const topLevel = document.relativePath.split('/')[0] ?? '';
  const expectedKind = ACTIVE_FOLDERS[topLevel];
  if (!expectedKind) return;
  if (!document.metadata) {
    addIssue(issues, 'KNOWLEDGE_METADATA_MISSING', document.relativePath, 'active knowledge requires schema-v1 frontmatter');
    return;
  }
  if (!context.validateKnowledge(document.metadata)) {
    addIssue(issues, 'KNOWLEDGE_SCHEMA_INVALID', document.relativePath, schemaErrors(context.validateKnowledge.errors));
    return;
  }
  if (document.metadata.kind !== expectedKind) {
    addIssue(issues, 'KNOWLEDGE_KIND_MISMATCH', document.relativePath, `${topLevel}/ requires kind ${expectedKind}`);
  }
  for (const evidence of document.metadata.evidence as EvidenceReference[]) {
    validateEvidenceReference(evidence, document, context, issues);
  }
  validateStatus(document, issues);
}

export function validateEvidenceRecord(
  value: unknown,
  file: string,
  context: ContractContext,
  issues: KnowledgeIssue[],
): void {
  if (!context.validateEvidence(value)) {
    addIssue(issues, 'EVIDENCE_SCHEMA_INVALID', file, schemaErrors(context.validateEvidence.errors));
  }
}

export function validateKnowledgeRelations(
  document: MarkdownDocument,
  identities: Map<string, string>,
  issues: KnowledgeIssue[],
): void {
  if (!document.metadata || !isActiveKnowledgePath(document.relativePath)) return;
  const references = [
    ...(Array.isArray(document.metadata.supersedes) ? document.metadata.supersedes : []),
    ...(typeof document.metadata.superseded_by === 'string' ? [document.metadata.superseded_by] : []),
    ...(Array.isArray(document.metadata.contradictions)
      ? document.metadata.contradictions.flatMap(item => item && typeof item === 'object' && typeof (item as { with?: unknown }).with === 'string'
        ? [(item as { with: string }).with]
        : [])
      : []),
  ];
  for (const reference of references) {
    if (typeof reference === 'string' && !identities.has(reference)) {
      addIssue(issues, 'KNOWLEDGE_RELATION_MISSING', document.relativePath, `related knowledge identity does not exist: ${reference}`);
    }
  }
}

export function isActiveKnowledgePath(path: string): boolean {
  return Object.hasOwn(ACTIVE_FOLDERS, path.split('/')[0] ?? '');
}
