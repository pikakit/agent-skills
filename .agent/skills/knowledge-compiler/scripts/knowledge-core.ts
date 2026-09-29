import { createHash } from 'node:crypto';
import { lstat } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { stringify } from 'yaml';
import {
  firstHeading,
  normalizePath,
  resolveKnowledgeRoot,
  sourceDocuments,
  stringValue,
  valueArray,
} from './knowledge-documents.ts';
import { assertEvidenceRecord, assertKnowledgeMetadata } from './knowledge-schema.ts';
import { assertCandidateClean, writeTransaction, type PendingWrite } from './knowledge-store.ts';
import {
  type CaptureInput,
  type KnowledgeKind,
  type KnowledgeMetadata,
  KnowledgeCompilerError,
  type OperationResult,
} from './knowledge-types.ts';

const PROMOTION_DIRECTORIES: Record<Exclude<KnowledgeKind, 'signal'>, string> = {
  decision: 'decisions', concept: 'concepts', gotcha: 'gotchas', playbook: 'playbooks', invariant: 'invariants',
};

export interface CompilerOptions {
  projectRoot: string;
  apply?: boolean;
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(([key, item]) => `${JSON.stringify(key)}:${canonical(item)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function stableId(prefix: string, value: unknown): string {
  const digest = createHash('sha256').update(canonical(value)).digest();
  return `${prefix}-${digest.readBigUInt64BE(0).toString().slice(0, 12).padStart(12, '0')}`;
}

function requireId(value: string | undefined, prefix: string, input: unknown): string {
  const id = value?.trim() || stableId(prefix, input);
  if (!new RegExp(`^${prefix}-[0-9]{3,}$`).test(id)) {
    throw new KnowledgeCompilerError('ERR_INVALID_ID', `Invalid identifier: ${id}`, 1);
  }
  return id;
}

function validateCapture(input: CaptureInput): void {
  const claim = input.claim?.trim() || input.observation?.trim();
  if (!claim) throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'capture requires claim or observation', 1);
  if (claim.length < 20 || claim.length > 1_000) {
    throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'claim must contain 20 to 1000 characters', 1);
  }
  if (!['observed', 'reproduced', 'verified'].includes(input.status)) {
    throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'capture status must be observed, reproduced, or verified', 1);
  }
  if (!['low', 'medium', 'high'].includes(input.confidence)) {
    throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'capture confidence must be low, medium, or high', 1);
  }
  if (!input.scope?.workspace || !input.provenance?.type) throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'capture requires structured scope and provenance', 1);
  if (input.status === 'verified' && input.confidence === 'low') {
    throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'verified signals require medium or high confidence', 1);
  }
  if (!input.source || !input.source.type || !input.source.ref) {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_REQUIRED', 'capture requires a structured source', 1);
  }
  if (input.source.type === 'command_result' && !Number.isInteger(input.source.exit_code)) {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', 'command_result source requires exit_code', 1);
  }
  if (input.source.type !== 'command_result' && input.source.exit_code !== undefined) {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', 'exit_code is valid only for command_result evidence', 1);
  }
  if (input.source.type === 'official_url' && !input.source.ref.startsWith('https://')) {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', 'official_url evidence requires an HTTPS URL', 1);
  }
  for (const item of input.evidence ?? []) {
    if (!item || !item.type || !item.ref || !item.result) throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', 'evidence requires type, ref, and result', 1);
  }
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(input.observed_at)) {
    throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'observed_at must be a UTC date-time', 1);
  }
  if (input.review_interval_days !== undefined
    && (!Number.isInteger(input.review_interval_days) || input.review_interval_days <= 0)) {
    throw new KnowledgeCompilerError('ERR_INVALID_INPUT', 'review_interval_days must be a positive integer', 1);
  }
}

function yamlDocument(value: Record<string, unknown>): string {
  return stringify(value, {
    lineWidth: 0,
    sortMapEntries: true,
    defaultStringType: 'QUOTE_DOUBLE',
    defaultKeyType: 'PLAIN',
  }).replace(/\r\n/g, '\n');
}

function markdownDocument(metadata: Record<string, unknown>, title: string, sections: Array<[string, string]>): string {
  const body = sections.map(([heading, content]) => `## ${heading}\n\n${content.trim()}\n`).join('\n');
  return `---\n${yamlDocument(metadata)}---\n\n# ${title.trim()}\n\n${body}`;
}

export async function captureKnowledge(input: CaptureInput, options: CompilerOptions): Promise<OperationResult> {
  validateCapture(input);
  const root = resolveKnowledgeRoot(options.projectRoot);
  const claim = (input.claim || input.observation || '').trim();
  const signalId = requireId(input.id, 'SIG', input);
  const evidenceId = requireId(input.evidence_id, 'EVD', { ...input, id: signalId });
  const date = input.observed_at.slice(0, 10);
  const evidencePath = join(root, 'evidence', `${evidenceId}.yaml`);
  const signalPath = join(root, 'signals', `${signalId}.md`);
  const generatedEvidence = {
    type: 'observation' as const,
    ref: `../evidence/${evidenceId}.yaml`,
    result: 'supports' as const,
    verified_at: input.observed_at,
  };
  const title = (input.title || claim).trim().slice(0, 160);
  const metadata: KnowledgeMetadata = {
    id: signalId,
    schema_version: '1.0.0',
    kind: 'signal',
    title,
    status: input.status,
    scope: input.scope,
    claim,
    evidence: [generatedEvidence, ...(input.evidence ?? [])],
    provenance: input.provenance,
    confidence: input.confidence,
    valid_when: input.valid_when ?? [{ field: 'workspace', operator: 'equals', value: input.scope.workspace }],
    last_verified: date,
    review_interval_days: input.review_interval_days ?? 180,
    supersedes: [],
  };
  const evidenceBasis = {
    id: evidenceId,
    schema_version: '1.0.0',
    immutable: true,
    captured_at: input.observed_at,
    source: input.source,
    scope: {
      workspace: input.scope.workspace,
      ...(input.scope.components?.[0] ? { component: input.scope.components[0] } : {}),
      ...(input.scope.platforms?.[0] ? { platform: input.scope.platforms[0] } : {}),
      ...(input.scope.ide?.[0] ? { ide: input.scope.ide[0] } : {}),
    },
    observation: input.observation || claim,
    redaction: { scanned: true, secrets_found: 0 },
  };
  const evidenceRecord = {
    ...evidenceBasis,
    integrity: { algorithm: 'sha256', digest: createHash('sha256').update(canonical(evidenceBasis)).digest('hex') },
  };
  assertEvidenceRecord(evidenceRecord);
  assertKnowledgeMetadata(metadata);
  const evidenceContent = yamlDocument(evidenceRecord);
  const signalContent = markdownDocument(metadata, title, [
    ['Observation', input.observation || claim],
    ['Evidence', [generatedEvidence, ...(input.evidence ?? [])].map(item => `- ${item.type}: ${item.ref}`).join('\n')],
    ['Next Step', input.status === 'observed' ? 'Reproduce and verify this signal before promotion.' : 'Review this signal for durable promotion.'],
  ]);
  const writes: PendingWrite[] = [
    { path: evidencePath, content: evidenceContent, mustCreate: true },
    { path: signalPath, content: signalContent, mustCreate: true },
  ];
  for (const write of writes) assertCandidateClean(write);
  if (options.apply) await writeTransaction(root, writes);
  return {
    status: 'passed', operation: 'capture', applied: Boolean(options.apply), changed: true,
    files: writes.map(write => normalizePath(relative(options.projectRoot, write.path))),
    details: { signal_id: signalId, evidence_id: evidenceId },
  };
}

function promotionAllowed(kind: Exclude<KnowledgeKind, 'signal'>, status: string): boolean {
  if (kind === 'decision') return status === 'verified';
  if (kind === 'gotcha') return ['reproduced', 'verified', 'accepted'].includes(status);
  return ['verified', 'accepted'].includes(status);
}

function promotionSections(kind: Exclude<KnowledgeKind, 'signal'>, claim: string, signalId: string): Array<[string, string]> {
  if (kind === 'decision') return [['Context', claim], ['Decision', claim], ['Consequences', `Track implementation separately from accepted status. Source signal: ${signalId}.`]];
  if (kind === 'playbook') return [['Preconditions', `Evidence in ${signalId} is applicable.`], ['Procedure', claim], ['Rollback', 'Restore the previous state and retain failure evidence.'], ['Exit Gate', 'Pass only after the cited evidence is re-verified.']];
  if (kind === 'gotcha') return [['Context', claim], ['Guidance', claim], ['Verification', `Re-run the evidence referenced by ${signalId}.`]];
  if (kind === 'invariant') return [['Constraint', claim], ['Failure Mode', 'Treat violation as a validation failure.'], ['Verification', `Use evidence from ${signalId}.`]];
  return [['Summary', claim], ['Guidance', claim], ['Evidence', `Derived from ${signalId}.`]];
}

export async function promoteKnowledge(
  signalId: string,
  kind: Exclude<KnowledgeKind, 'signal'>,
  options: CompilerOptions,
): Promise<OperationResult> {
  const root = resolveKnowledgeRoot(options.projectRoot);
  const documents = (await sourceDocuments(root)).filter(document => ['signals', 'raw-signals'].includes(document.relativePath.split('/')[0] ?? ''));
  const signal = documents.find(document => stringValue(document.metadata.id) === signalId);
  if (!signal) throw new KnowledgeCompilerError('ERR_SIGNAL_NOT_FOUND', `Signal not found: ${signalId}`, 1);
  const metadata = signal.metadata;
  const status = stringValue(metadata.status, 'observed');
  if (!promotionAllowed(kind, status)) {
    throw new KnowledgeCompilerError('ERR_PROMOTION_GATE', `${kind} promotion requires sufficient verification`, 1);
  }
  if (kind === 'decision' && (metadata.provenance as Record<string, unknown> | undefined)?.type !== 'accepted_decision') {
    throw new KnowledgeCompilerError('ERR_PROMOTION_GATE', 'Decision promotion requires accepted_decision provenance', 1);
  }
  if (!metadata.scope || !metadata.provenance || valueArray(metadata.evidence).length === 0) {
    throw new KnowledgeCompilerError('ERR_PROMOTION_GATE', 'Promotion requires scope, provenance, and evidence', 1);
  }
  if (stringValue(metadata.confidence, 'low') === 'low') {
    throw new KnowledgeCompilerError('ERR_PROMOTION_GATE', 'Low-confidence signals cannot be promoted', 1);
  }
  const contradictions = valueArray(metadata.contradictions);
  if (contradictions.some(item => (item as Record<string, unknown> | null)?.status === 'open')) {
    throw new KnowledgeCompilerError('ERR_PROMOTION_GATE', 'Signals with open contradictions cannot be promoted', 1);
  }
  const prefix = ({ decision: 'ADR', concept: 'CON', gotcha: 'GOTCHA', playbook: 'PB', invariant: 'INV' } as const)[kind];
  const targetId = `${prefix}-${signalId.replace(/^[A-Z]+-/, '')}`;
  const target = join(root, PROMOTION_DIRECTORIES[kind], `${targetId}.md`);
  try {
    if ((await lstat(target)).isFile()) throw new KnowledgeCompilerError('ERR_TARGET_EXISTS', `Promotion target already exists: ${targetId}`, 1);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const claim = stringValue(metadata.claim, firstHeading(signal.body));
  const promoted: Record<string, unknown> = {
    id: targetId,
    schema_version: metadata.schema_version,
    kind,
    title: metadata.title,
    status: kind === 'decision' ? 'accepted' : 'verified',
    scope: metadata.scope,
    claim,
    evidence: metadata.evidence,
    provenance: metadata.provenance,
    confidence: metadata.confidence,
    valid_when: metadata.valid_when,
    last_verified: metadata.last_verified,
    review_interval_days: metadata.review_interval_days,
    supersedes: metadata.supersedes ?? [],
    ...(metadata.contradictions ? { contradictions: metadata.contradictions } : {}),
    ...(kind === 'decision' ? { implementation_status: 'planned' } : {}),
  };
  assertKnowledgeMetadata(promoted);
  const content = markdownDocument(promoted, claim, promotionSections(kind, claim, signalId));
  assertCandidateClean({ path: target, content });
  if (options.apply) await writeTransaction(root, [{ path: target, content, mustCreate: true }]);
  return {
    status: 'passed', operation: 'promote', applied: Boolean(options.apply), changed: true,
    files: [normalizePath(relative(options.projectRoot, target))], details: { signal_id: signalId, knowledge_id: targetId, kind },
  };
}
