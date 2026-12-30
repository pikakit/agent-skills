import { createHash } from 'node:crypto';
import { lstat, stat } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { stringify } from 'yaml';
import {
  firstHeading,
  normalizePath,
  resolveKnowledgeRoot,
  sourceDocuments,
  type SourceDocument,
  stringValue,
  valueArray,
} from './knowledge-documents.ts';
import { prepareCompiledWrites } from './knowledge-index.ts';
import { assertEvidenceRecord, assertKnowledgeMetadata } from './knowledge-schema.ts';
import { assertCandidateClean, withKnowledgeTransaction, type PendingWrite } from './knowledge-store.ts';
import {
  type CaptureInput,
  type EvidenceReference,
  type KnowledgeKind,
  type KnowledgeMetadata,
  KnowledgeCompilerError,
  type OperationResult,
  type ProvenanceType,
} from './knowledge-types.ts';

const PROMOTION_DIRECTORIES: Record<Exclude<KnowledgeKind, 'signal'>, string> = {
  decision: 'decisions', concept: 'concepts', gotcha: 'gotchas', playbook: 'playbooks', invariant: 'invariants',
};
const PROVENANCE_TYPES = new Set<ProvenanceType>([
  'repository_verification',
  'user_report',
  'accepted_decision',
  'official_source',
  'historical_migration',
]);
const MIRRORED_SOURCE_TYPES = new Set<EvidenceReference['type']>(['repo_file', 'regression_test', 'official_url']);
const SHA256_DIGEST_RE = /^sha256:[a-f0-9]{64}$/;
const EVIDENCE_FILE_REF_RE = /^(?:\.\.\/|\.\/)?evidence\/.+\.ya?ml$/i;

export interface CompilerOptions {
  projectRoot: string;
  apply?: boolean;
}

export interface PromoteOptions extends CompilerOptions {
  provenanceOverride?: ProvenanceType;
}

export interface VerifyOptions extends CompilerOptions {
  now?: Date;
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

function assertHttpsUrl(ref: string, label: string): void {
  let parsed: URL;
  try {
    parsed = new URL(ref);
  } catch {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', `${label} requires a valid HTTPS URL: ${ref}`, 1);
  }
  if (parsed.protocol !== 'https:') {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', `${label} requires an HTTPS URL`, 1);
  }
}

function isInsideRoot(root: string, target: string): boolean {
  const rel = relative(resolve(root), resolve(target));
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
}

function findDocumentById(documents: SourceDocument[], id: string): SourceDocument | undefined {
  const matches = documents.filter(document => stringValue(document.metadata.id) === id);
  if (matches.length <= 1) return matches[0];
  return matches.find(doc => doc.relativePath.startsWith('signals/') || doc.relativePath.startsWith('decisions/'))
    ?? matches[0];
}

function assertNoDuplicateId(documents: SourceDocument[], id: string, label: string): void {
  const existing = documents.find(document => stringValue(document.metadata.id) === id);
  if (existing) {
    throw new KnowledgeCompilerError('ERR_TARGET_EXISTS', `${label} already exists (${existing.relativePath}): ${id}`, 1);
  }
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
  if (input.source.type === 'official_url') {
    assertHttpsUrl(input.source.ref, 'official_url evidence');
  }
  for (const item of input.evidence ?? []) {
    if (!item || !item.type || !item.ref || !item.result) throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', 'evidence requires type, ref, and result', 1);
    if ((item.type === 'observation' || item.type === 'user_decision')
      && (typeof item.note !== 'string' || item.note.trim().length === 0)) {
      throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', `${item.type} evidence requires a non-empty note`, 1);
    }
    if (item.type === 'official_url') {
      assertHttpsUrl(item.ref, 'official_url evidence');
    }
    if (item.type === 'command_result') {
      if (typeof item.digest !== 'string' || !SHA256_DIGEST_RE.test(item.digest)) {
        throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', 'command_result evidence requires a sha256 digest', 1);
      }
      if (typeof item.verified_at !== 'string' || item.verified_at.trim().length === 0) {
        throw new KnowledgeCompilerError('ERR_EVIDENCE_INVALID', 'command_result evidence requires verified_at', 1);
      }
    }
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

function serializeMarkdownWithFrontmatter(metadata: Record<string, unknown>, body: string): string {
  const normalizedBody = body.replace(/\r\n/g, '\n').replace(/^\n+/, '');
  const suffix = normalizedBody.length === 0 || normalizedBody.endsWith('\n') ? '' : '\n';
  return `---\n${yamlDocument(metadata)}---\n\n${normalizedBody}${suffix}`;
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
  const generatedEvidence: EvidenceReference = {
    type: 'observation',
    ref: `../evidence/${evidenceId}.yaml`,
    result: 'supports',
    verified_at: input.observed_at,
    note: `Structured evidence record ${evidenceId} (${input.source.type}: ${input.source.ref})`.slice(0, 500),
  };
  const mirroredSourceEvidence: EvidenceReference[] =
    (!input.evidence || input.evidence.length === 0) && MIRRORED_SOURCE_TYPES.has(input.source.type)
      ? [{
          type: input.source.type,
          ref: input.source.ref.trim(),
          result: 'supports',
          verified_at: input.observed_at,
        }]
      : [];
  const evidenceList: EvidenceReference[] = [
    generatedEvidence,
    ...mirroredSourceEvidence,
    ...(input.evidence ?? []),
  ];
  const title = (input.title?.trim() || claim).slice(0, 160);
  const metadata: KnowledgeMetadata = {
    id: signalId,
    schema_version: '1.0.0',
    kind: 'signal',
    title,
    status: input.status,
    scope: input.scope,
    claim,
    evidence: evidenceList,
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
  assertEvidenceRecord(evidenceRecord, root);
  assertKnowledgeMetadata(metadata, root);
  const evidenceContent = yamlDocument(evidenceRecord);
  const signalContent = markdownDocument(metadata, title, [
    ['Observation', input.observation || claim],
    ['Evidence', evidenceList.map(item => `- ${item.type}: ${item.ref}`).join('\n')],
    ['Next Step', input.status === 'observed' ? 'Reproduce and verify this signal before promotion.' : 'Review this signal for durable promotion.'],
  ]);
  const writes: PendingWrite[] = [
    { path: evidencePath, content: evidenceContent, mustCreate: true },
    { path: signalPath, content: signalContent, mustCreate: true },
  ];
  for (const write of writes) assertCandidateClean(write);
  if (options.apply) {
    await withKnowledgeTransaction(root, async session => {
      assertNoDuplicateId(await sourceDocuments(root), signalId, 'Signal ID');
      await session.write(writes);
    });
  } else {
    assertNoDuplicateId(await sourceDocuments(root), signalId, 'Signal ID');
  }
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

async function preparePromotion(
  root: string,
  signalId: string,
  kind: Exclude<KnowledgeKind, 'signal'>,
  provenanceOverride?: ProvenanceType,
): Promise<{ targetId: string; writes: PendingWrite[] }> {
  const allDocuments = await sourceDocuments(root);
  const signalDocuments = allDocuments.filter(document => ['signals', 'raw-signals'].includes(document.relativePath.split('/')[0] ?? ''));
  const signal = findDocumentById(signalDocuments, signalId);
  if (!signal) throw new KnowledgeCompilerError('ERR_SIGNAL_NOT_FOUND', `Signal not found: ${signalId}`, 1);
  const metadata = signal.metadata;
  const status = stringValue(metadata.status, 'observed');
  if (!promotionAllowed(kind, status)) {
    throw new KnowledgeCompilerError('ERR_PROMOTION_GATE', `${kind} promotion requires sufficient verification`, 1);
  }
  const baseProvenance = metadata.provenance && typeof metadata.provenance === 'object' && !Array.isArray(metadata.provenance)
    ? (metadata.provenance as Record<string, unknown>)
    : undefined;
  const effectiveProvenance = baseProvenance
    ? (provenanceOverride ? { ...baseProvenance, type: provenanceOverride } : baseProvenance)
    : undefined;
  if (kind === 'decision' && effectiveProvenance?.type !== 'accepted_decision') {
    throw new KnowledgeCompilerError('ERR_PROMOTION_GATE', 'Decision promotion requires accepted_decision provenance', 1);
  }
  if (!metadata.scope || !effectiveProvenance || valueArray(metadata.evidence).length === 0) {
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
  assertNoDuplicateId(allDocuments, targetId, 'Promotion target ID');
  const target = join(root, PROMOTION_DIRECTORIES[kind], `${targetId}.md`);
  try {
    if ((await lstat(target)).isFile()) throw new KnowledgeCompilerError('ERR_TARGET_EXISTS', `Promotion target already exists: ${targetId}`, 1);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const claim = stringValue(metadata.claim, firstHeading(signal.body));
  const title = stringValue(metadata.title, claim).slice(0, 160);
  const promotedStatus = kind === 'decision'
    ? 'accepted'
    : (kind === 'gotcha' && status === 'reproduced' ? 'reproduced' : 'verified');
  const existingSupersedes = valueArray(metadata.supersedes)
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map(item => item.trim());
  const supersedes = existingSupersedes.includes(signalId)
    ? existingSupersedes
    : [...existingSupersedes, signalId];

  const promoted: Record<string, unknown> = {
    id: targetId,
    schema_version: metadata.schema_version,
    kind,
    title,
    status: promotedStatus,
    scope: metadata.scope,
    claim,
    evidence: metadata.evidence,
    provenance: effectiveProvenance,
    confidence: metadata.confidence,
    valid_when: metadata.valid_when,
    last_verified: metadata.last_verified,
    review_interval_days: metadata.review_interval_days,
    supersedes,
    ...(metadata.contradictions ? { contradictions: metadata.contradictions } : {}),
    ...(kind === 'decision' ? { implementation_status: 'planned' } : {}),
  };
  assertKnowledgeMetadata(promoted, root);
  const content = markdownDocument(promoted, title, promotionSections(kind, claim, signalId));

  const updatedSignalMetadata: Record<string, unknown> = {
    ...metadata,
    status: 'superseded',
    superseded_by: targetId,
  };
  assertKnowledgeMetadata(updatedSignalMetadata, root);
  const updatedSignalContent = serializeMarkdownWithFrontmatter(updatedSignalMetadata, signal.body);

  const writes: PendingWrite[] = [
    { path: target, content, mustCreate: true },
    { path: signal.path, content: updatedSignalContent },
  ];
  for (const write of writes) assertCandidateClean(write);
  return { targetId, writes };
}

export async function promoteKnowledge(
  signalId: string,
  kind: Exclude<KnowledgeKind, 'signal'>,
  options: PromoteOptions,
): Promise<OperationResult> {
  if (options.provenanceOverride && !PROVENANCE_TYPES.has(options.provenanceOverride)) {
    throw new KnowledgeCompilerError('ERR_INVALID_INPUT', `Invalid provenance type: ${options.provenanceOverride}`, 1);
  }
  const root = resolveKnowledgeRoot(options.projectRoot);
  const prepared = options.apply
    ? await withKnowledgeTransaction(root, async session => {
        const plan = await preparePromotion(root, signalId, kind, options.provenanceOverride);
        await session.write(plan.writes);
        return plan;
      })
    : await preparePromotion(root, signalId, kind, options.provenanceOverride);
  return {
    status: 'passed', operation: 'promote', applied: Boolean(options.apply), changed: true,
    files: prepared.writes.map(write => normalizePath(relative(options.projectRoot, write.path))),
    details: { signal_id: signalId, knowledge_id: prepared.targetId, kind },
  };
}

async function verifyArtifactEvidenceRefs(
  document: SourceDocument,
  projectRoot: string,
  knowledgeRoot: string,
): Promise<string[]> {
  const evidenceEntries = valueArray(document.metadata.evidence);
  if (evidenceEntries.length === 0) {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_REQUIRED', `Artifact has no evidence entries: ${stringValue(document.metadata.id)}`, 1);
  }
  const resolvedProject = resolve(projectRoot);
  const resolvedKnowledge = resolve(knowledgeRoot);
  const verifiedRefs: string[] = [];
  const failures: string[] = [];

  for (const raw of evidenceEntries) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      failures.push('evidence entry must be an object');
      continue;
    }
    const item = raw as Record<string, unknown>;
    const type = stringValue(item.type);
    const ref = stringValue(item.ref);
    if (!type || !ref) {
      failures.push('evidence entry requires type and ref');
      continue;
    }
    if (type === 'repo_file' || type === 'regression_test') {
      const targetRef = ref.split('#', 1)[0]?.trim() ?? '';
      if (!targetRef || isAbsolute(targetRef) || /^[a-z][a-z0-9+.-]*:/i.test(targetRef)) {
        failures.push(`invalid relative ${type} ref: ${ref}`);
        continue;
      }
      const targetPath = resolve(resolvedProject, targetRef.replace(/^\.\//, ''));
      if (!isInsideRoot(resolvedProject, targetPath)) {
        failures.push(`${type} escapes repository root: ${ref}`);
        continue;
      }
      try {
        if (!(await stat(targetPath)).isFile()) {
          failures.push(`${type} is not a file: ${ref}`);
          continue;
        }
      } catch {
        failures.push(`${type} does not exist: ${ref}`);
        continue;
      }
      verifiedRefs.push(ref);
      continue;
    }

    const refPath = ref.split('#', 1)[0]?.trim() ?? '';
    if (EVIDENCE_FILE_REF_RE.test(refPath)) {
      if (isAbsolute(refPath) || /^[a-z][a-z0-9+.-]*:/i.test(refPath)) {
        failures.push(`invalid evidence file ref: ${ref}`);
        continue;
      }
      const targetPath = refPath.startsWith('../') || refPath.startsWith('./')
        ? resolve(dirname(document.path), refPath)
        : resolve(resolvedKnowledge, refPath);
      if (!isInsideRoot(resolvedKnowledge, targetPath)) {
        failures.push(`evidence file ref escapes knowledge root: ${ref}`);
        continue;
      }
      try {
        if (!(await stat(targetPath)).isFile()) {
          failures.push(`evidence file ref is not a file: ${ref}`);
          continue;
        }
      } catch {
        failures.push(`evidence file ref does not exist: ${ref}`);
        continue;
      }
      verifiedRefs.push(ref);
      continue;
    }

    if (type === 'official_url') {
      try {
        assertHttpsUrl(ref, 'official_url evidence');
      } catch (error: unknown) {
        failures.push(error instanceof Error ? error.message : String(error));
      }
      continue;
    }

    if (type === 'command_result') {
      if (typeof item.digest !== 'string' || !SHA256_DIGEST_RE.test(item.digest)) {
        failures.push(`command_result evidence missing valid sha256 digest: ${ref}`);
      }
    }
  }

  if (failures.length > 0) {
    throw new KnowledgeCompilerError('ERR_EVIDENCE_MISSING', `Evidence verification failed: ${failures.join('; ')}`, 1);
  }
  return verifiedRefs;
}

async function prepareVerification(
  projectRoot: string,
  root: string,
  id: string,
  now: Date,
): Promise<{
  write: PendingWrite;
  lastVerified: string;
  verifiedAt: string;
  verifiedRefs: string[];
}> {
  const trimmedId = id.trim();
  if (!trimmedId) throw new KnowledgeCompilerError('ERR_INVALID_ID', 'verify requires a non-empty artifact ID', 1);
  const documents = await sourceDocuments(root);
  const document = findDocumentById(documents, trimmedId);
  if (!document) throw new KnowledgeCompilerError('ERR_ARTIFACT_NOT_FOUND', `Knowledge artifact not found: ${trimmedId}`, 1);

  const verifiedRefs = await verifyArtifactEvidenceRefs(document, projectRoot, root);
  const lastVerified = now.toISOString().slice(0, 10);
  const verifiedAt = now.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const updatedEvidence = valueArray(document.metadata.evidence).map(entry => ({
    ...(entry as Record<string, unknown>),
    verified_at: verifiedAt,
  }));
  const updatedMetadata: Record<string, unknown> = {
    ...document.metadata,
    last_verified: lastVerified,
    evidence: updatedEvidence,
  };
  assertKnowledgeMetadata(updatedMetadata, root);
  const content = serializeMarkdownWithFrontmatter(updatedMetadata, document.body);
  const write: PendingWrite = { path: document.path, content };
  assertCandidateClean(write);
  return { write, lastVerified, verifiedAt, verifiedRefs };
}

export async function verifyKnowledge(id: string, options: VerifyOptions): Promise<OperationResult> {
  const root = resolveKnowledgeRoot(options.projectRoot);
  const now = options.now ?? new Date();
  if (options.apply) {
    const applied = await withKnowledgeTransaction(root, async session => {
      const plan = await prepareVerification(options.projectRoot, root, id, now);
      await session.write([plan.write]);
      const compiled = await prepareCompiledWrites(options.projectRoot);
      if (compiled.changedWrites.length > 0) await session.write(compiled.changedWrites);
      const written = [plan.write, ...compiled.changedWrites];
      return { ...plan, written };
    });
    const files = [...new Set(applied.written.map(write => normalizePath(relative(options.projectRoot, write.path))))];
    return {
      status: 'passed',
      operation: 'verify',
      applied: true,
      changed: true,
      files,
      details: {
        id: id.trim(),
        last_verified: applied.lastVerified,
        verified_at: applied.verifiedAt,
        verified_refs: applied.verifiedRefs,
      },
    };
  }

  const preview = await prepareVerification(options.projectRoot, root, id, now);
  return {
    status: 'passed',
    operation: 'verify',
    applied: false,
    changed: true,
    files: [normalizePath(relative(options.projectRoot, preview.write.path))],
    details: {
      id: id.trim(),
      last_verified: preview.lastVerified,
      verified_at: preview.verifiedAt,
      verified_refs: preview.verifiedRefs,
    },
  };
}

async function prepareSupersession(
  root: string,
  oldId: string,
  newId: string,
): Promise<{ oldId: string; newId: string; writes: PendingWrite[] }> {
  const trimmedOld = oldId.trim();
  const trimmedNew = newId.trim();
  if (!trimmedOld || !trimmedNew) {
    throw new KnowledgeCompilerError('ERR_INVALID_ID', 'supersede requires non-empty old and replacement IDs', 1);
  }
  if (trimmedOld === trimmedNew) {
    throw new KnowledgeCompilerError('ERR_SELF_SUPERSEDE', `Artifact cannot supersede itself: ${trimmedOld}`, 1);
  }
  const documents = await sourceDocuments(root);
  const oldDoc = findDocumentById(documents, trimmedOld);
  if (!oldDoc) throw new KnowledgeCompilerError('ERR_ARTIFACT_NOT_FOUND', `Knowledge artifact not found: ${trimmedOld}`, 1);
  const newDoc = findDocumentById(documents, trimmedNew);
  if (!newDoc) throw new KnowledgeCompilerError('ERR_ARTIFACT_NOT_FOUND', `Replacement artifact not found: ${trimmedNew}`, 1);
  if (stringValue(newDoc.metadata.status) === 'superseded') {
    throw new KnowledgeCompilerError('ERR_SUPERSEDE_TARGET_INVALID', `Replacement artifact is already superseded: ${trimmedNew}`, 1);
  }

  const updatedOldMetadata: Record<string, unknown> = {
    ...oldDoc.metadata,
    status: 'superseded',
    superseded_by: trimmedNew,
  };
  assertKnowledgeMetadata(updatedOldMetadata, root);

  const existingSupersedes = valueArray(newDoc.metadata.supersedes)
    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    .map(item => item.trim());
  const updatedSupersedes = existingSupersedes.includes(trimmedOld)
    ? existingSupersedes
    : [...existingSupersedes, trimmedOld];
  const updatedNewMetadata: Record<string, unknown> = {
    ...newDoc.metadata,
    supersedes: updatedSupersedes,
  };
  assertKnowledgeMetadata(updatedNewMetadata, root);

  const writes: PendingWrite[] = [
    { path: oldDoc.path, content: serializeMarkdownWithFrontmatter(updatedOldMetadata, oldDoc.body) },
    { path: newDoc.path, content: serializeMarkdownWithFrontmatter(updatedNewMetadata, newDoc.body) },
  ];
  for (const write of writes) assertCandidateClean(write);
  return { oldId: trimmedOld, newId: trimmedNew, writes };
}

export async function supersedeKnowledge(
  oldId: string,
  newId: string,
  options: CompilerOptions,
): Promise<OperationResult> {
  const root = resolveKnowledgeRoot(options.projectRoot);
  if (options.apply) {
    const applied = await withKnowledgeTransaction(root, async session => {
      const plan = await prepareSupersession(root, oldId, newId);
      await session.write(plan.writes);
      const compiled = await prepareCompiledWrites(options.projectRoot);
      if (compiled.changedWrites.length > 0) await session.write(compiled.changedWrites);
      const written = [...plan.writes, ...compiled.changedWrites];
      return { ...plan, written };
    });
    const files = [...new Set(applied.written.map(write => normalizePath(relative(options.projectRoot, write.path))))];
    return {
      status: 'passed',
      operation: 'supersede',
      applied: true,
      changed: true,
      files,
      details: { superseded_id: applied.oldId, superseded_by: applied.newId },
    };
  }

  const preview = await prepareSupersession(root, oldId, newId);
  return {
    status: 'passed',
    operation: 'supersede',
    applied: false,
    changed: true,
    files: preview.writes.map(write => normalizePath(relative(options.projectRoot, write.path))),
    details: { superseded_id: preview.oldId, superseded_by: preview.newId },
  };
}
