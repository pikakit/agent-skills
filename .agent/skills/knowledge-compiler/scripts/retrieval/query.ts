import { bm25Score, tokenize, tokenizeRaw } from './bm25.ts';
import type {
  ApplicabilityContext,
  KnowledgeDocument,
  KnowledgeCondition,
  KnowledgeIndex,
  KnowledgeScope,
  QueryRequest,
  QueryResponse,
  SkipReason,
} from './types.ts';
import { KnowledgeRetrievalError } from './types.ts';

function normalized(value: string): string {
  return value.normalize('NFKC').toLocaleLowerCase('en-US');
}

function normalizeRelativePath(value: string): string {
  return normalized(value)
    .replace(/\\/g, '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/\/+/g, '/');
}

function pathMatches(pattern: string, file: string): boolean {
  const candidate = normalizeRelativePath(file).replace(/\/$/, '');
  const expected = normalizeRelativePath(pattern);
  if (expected === '**') return candidate.length > 0;
  if (expected === '*') return candidate.length > 0 && !candidate.includes('/');
  if (expected.endsWith('/**')) {
    const prefix = expected.slice(0, -2);
    return candidate.startsWith(prefix) && candidate.length > prefix.length;
  }
  if (expected.endsWith('/*')) {
    const prefix = expected.slice(0, -1);
    if (!candidate.startsWith(prefix)) return false;
    const remainder = candidate.slice(prefix.length);
    return remainder.length > 0 && !remainder.includes('/');
  }
  const cleanExpected = expected.replace(/\/$/, '');
  return candidate === cleanExpected || candidate.startsWith(`${cleanExpected}/`);
}

function contextValue(key: string, context: ApplicabilityContext): string | undefined {
  const values: Record<string, string | undefined> = {
    workspace: context.workspace,
    component: [context.active_file, context.task].filter(Boolean).join(' '),
    paths: context.active_file,
    symbols: context.symbol,
    languages: context.language,
    language: context.language,
    platforms: context.platform,
    platform: context.platform,
    workflows: context.workflow,
    workflow: context.workflow,
    ide: context.ide,
    runtime: context.runtime,
    framework: context.frameworks?.join(' '),
    frameworks: context.frameworks?.join(' '),
  };
  return Object.hasOwn(values, key) ? values[key] : undefined;
}

function conditionsMatch(conditions: KnowledgeCondition[], context: ApplicabilityContext): { matches: boolean; score: number } {
  let score = 0;
  for (const condition of conditions) {
    if (condition.field === 'framework') {
      const frameworks = context.frameworks ?? [];
      if (frameworks.length === 0) return { matches: false, score: 0 };
      const right = normalized(condition.value);
      const matches = condition.operator === 'exists'
        ? true
        : condition.operator === 'contains'
          ? frameworks.some(fw => normalized(fw).includes(right))
          : frameworks.some(fw => normalized(fw) === right);
      if (!matches) return { matches: false, score: 0 };
      score += 1;
      continue;
    }

    const actual = contextValue(condition.field, context);
    if (!actual) return { matches: false, score: 0 };
    const left = normalized(actual);
    const right = normalized(condition.value);
    const matches = condition.operator === 'exists'
      ? true
      : condition.operator === 'contains'
        ? left.includes(right)
        : condition.field === 'component'
          ? tokenizeRaw(actual).includes(right)
          : left === right;
    if (!matches) return { matches: false, score: 0 };
    score += 1;
  }
  return { matches: true, score };
}

function exactScopeMatch(actual: string, expected: string): boolean {
  return expected === '*' || normalized(actual) === normalized(expected);
}

function scopeCompatibility(scope: KnowledgeScope, context: ApplicabilityContext, strict: boolean): { matches: boolean; score: number } {
  let score = 0;
  for (const [key, expectedValues] of Object.entries(scope)) {
    if (!expectedValues || expectedValues.length === 0) continue;
    const actual = contextValue(key, context);

    if (key === 'component') {
      if (actual) {
        const actualTokens = new Set(tokenizeRaw(actual));
        const matched = expectedValues.some(expected => expected === '*' || actualTokens.has(normalized(expected)));
        if (matched) score += 0.35;
      }
      continue;
    }

    if (!actual) {
      if (strict) return { matches: false, score: 0 };
      continue;
    }

    let matches: boolean;
    if (key === 'paths') {
      matches = expectedValues.some(expected => expected === '*' || pathMatches(expected, actual));
    } else if (key === 'framework' || key === 'frameworks') {
      const actualFrameworks = (context.frameworks ?? []).map(normalized);
      matches = expectedValues.some(expected => expected === '*' || actualFrameworks.includes(normalized(expected)));
    } else {
      matches = expectedValues.some(expected => exactScopeMatch(actual, expected));
    }

    if (!matches) return { matches: false, score: 0 };
    score += key === 'paths' || key === 'symbols' ? 2 : 1;
  }
  return { matches: true, score };
}

function implementationStatusOf(document: KnowledgeDocument): string | undefined {
  if (typeof document.implementationStatus === 'string') return document.implementationStatus.toLowerCase();
  const raw = document.metadata?.implementation_status;
  return typeof raw === 'string' && raw.trim() ? raw.trim().toLowerCase() : undefined;
}

function isDurableArchitecturalArtifact(document: KnowledgeDocument): boolean {
  if (document.kind === 'decision') {
    return document.status === 'accepted' && implementationStatusOf(document) === 'implemented';
  }
  if (document.kind === 'invariant') {
    return document.status === 'verified';
  }
  return false;
}

function freshness(document: KnowledgeDocument, now: Date): { eligible: boolean; reason?: SkipReason; score: number } {
  if (!document.lastVerified || !document.reviewIntervalDays) return { eligible: true, score: 0 };
  const reviewed = new Date(`${document.lastVerified}T00:00:00Z`);
  if (!Number.isFinite(reviewed.getTime())) return { eligible: false, reason: 'stale', score: 0 };
  const currentDay = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (reviewed.getTime() > currentDay) return { eligible: false, reason: 'future_review_date', score: 0 };
  const ageDays = Math.floor((currentDay - reviewed.getTime()) / 86_400_000);
  if (ageDays > document.reviewIntervalDays) return { eligible: false, reason: 'stale', score: 0 };
  return { eligible: true, score: Math.max(0, 1 - ageDays / document.reviewIntervalDays) };
}

function exactScore(document: KnowledgeDocument, query: string): number {
  const phrase = normalized(query.trim());
  if (!phrase) return 0;
  let score = 0;
  if (normalized(document.id) === phrase) score += 12;
  if (normalized(document.title) === phrase) score += 10;
  if (normalized(document.title).includes(phrase)) score += 5;
  if (normalized(document.claim).includes(phrase)) score += 4;
  const fields = new Set(tokenize(`${document.id} ${document.title} ${document.claim}`));
  score += tokenize(query).filter(token => fields.has(token)).length * 0.35;
  return score;
}

export function queryKnowledge(index: KnowledgeIndex, request: QueryRequest): QueryResponse {
  if (!request.query.trim()) throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', 'query must be a non-empty string');
  const topK = request.topK ?? 8;
  if (!Number.isInteger(topK) || topK < 1 || topK > 100) {
    throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', 'topK must be an integer between 1 and 100');
  }
  const now = request.now ?? new Date();
  const selected: QueryResponse['selected'] = [];
  const skipped: QueryResponse['skipped'] = [];

  const supersededIds = new Set<string>();
  for (const doc of index.documents) {
    if (doc.status === 'superseded' || doc.status === 'deprecated') continue;
    for (const target of doc.supersedes) {
      if (target && target !== doc.id) supersededIds.add(target);
    }
  }

  for (const document of index.documents) {
    let reason: SkipReason | undefined;
    const requestedStatuses = request.statuses ?? ['accepted', 'verified', 'reproduced'];
    const isSuperseded = document.status === 'superseded' || supersededIds.has(document.id);
    if (isSuperseded && !requestedStatuses.includes('superseded')) reason = 'superseded';
    else if (!isSuperseded && !requestedStatuses.includes(document.status)) reason = 'status_filtered';
    if (!reason && (document.contradictions ?? []).some(item => item.status === 'open')) {
      reason = 'contradiction_open';
    }

    const currentFreshness = freshness(document, now);
    const staleDurableRetained = currentFreshness.reason === 'stale' && isDurableArchitecturalArtifact(document);
    if (!reason && !currentFreshness.eligible) {
      if (currentFreshness.reason === 'future_review_date') {
        reason = currentFreshness.reason;
      } else if (!request.includeStale && !staleDurableRetained) {
        reason = currentFreshness.reason;
      }
    }
    const scope = scopeCompatibility(document.scope, request.context, false);
    if (!reason && !scope.matches) reason = 'scope_mismatch';
    const validWhen = conditionsMatch(document.validWhen, request.context);
    if (!reason && !validWhen.matches) reason = 'valid_when_mismatch';

    const rawLexicalScore = bm25Score(index.lexical, document.id, request.query);
    const lexicalScore = Number.isFinite(rawLexicalScore) ? rawLexicalScore : 0;
    const exact = exactScore(document, request.query);
    if (!reason && lexicalScore === 0 && exact === 0) reason = 'no_lexical_match';
    if (reason) {
      skipped.push({ id: document.id, relativePath: document.relativePath, reason });
      continue;
    }

    const supportingEvidenceCount = document.evidence.filter(item => item.result === 'supports').length;
    const evidenceScore = Math.min(supportingEvidenceCount, 3) * 0.2;
    const confidenceScore = document.confidence === 'high' ? 0.3 : document.confidence === 'medium' ? 0.15 : 0;
    const score = lexicalScore + exact + scope.score + validWhen.score + currentFreshness.score + evidenceScore + confidenceScore;
    const reasons = [
      exact > 0 ? 'exact_or_field_match' : undefined,
      lexicalScore > 0 ? 'lexical_match' : undefined,
      scope.score > 0 ? 'scope_match' : undefined,
      validWhen.score > 0 ? 'valid_when_match' : undefined,
      supportingEvidenceCount > 0 ? 'evidence_available' : undefined,
      staleDurableRetained ? 'stale_durable_retained' : undefined,
    ].filter((value): value is string => Boolean(value));
    selected.push({
      id: document.id,
      relativePath: document.relativePath,
      title: document.title,
      claim: document.claim,
      action: document.action,
      evidence: document.evidence,
      score: Number(score.toFixed(6)),
      reasons,
      ...(document.lastVerified ? { lastVerified: document.lastVerified } : {}),
      ...(currentFreshness.reason === 'stale' ? { stale: true } : {}),
    });
  }

  selected.sort((left, right) => right.score - left.score || left.relativePath.localeCompare(right.relativePath));
  for (const match of selected.slice(topK)) skipped.push({ id: match.id, relativePath: match.relativePath, reason: 'rank_limit' });
  skipped.sort((left, right) => left.relativePath.localeCompare(right.relativePath) || left.reason.localeCompare(right.reason));
  return { selected: selected.slice(0, topK), skipped };
}
