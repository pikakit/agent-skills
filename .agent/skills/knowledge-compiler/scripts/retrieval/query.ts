import { bm25Score, tokenize } from './bm25.ts';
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

function pathMatches(pattern: string, file: string): boolean {
  const candidate = normalized(file).replace(/\\/g, '/');
  const expected = normalized(pattern).replace(/\\/g, '/').replace(/^\.\//, '');
  if (expected.endsWith('/**')) return candidate.startsWith(expected.slice(0, -3));
  if (expected.endsWith('/*')) return candidate.startsWith(expected.slice(0, -1));
  return candidate === expected || candidate.startsWith(`${expected}/`);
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
  };
  return values[key];
}

function conditionsMatch(conditions: KnowledgeCondition[], context: ApplicabilityContext): { matches: boolean; score: number } {
  let score = 0;
  for (const condition of conditions) {
    const actual = contextValue(condition.field, context);
    if (!actual) return { matches: false, score: 0 };
    const left = normalized(actual);
    const right = normalized(condition.value);
    const matches = condition.operator === 'exists'
      ? true
      : condition.operator === 'contains'
        ? left.includes(right)
        : condition.field === 'component' || condition.field === 'framework'
          ? tokenize(left).includes(right)
          : left === right;
    if (!matches) return { matches: false, score: 0 };
    score += 1;
  }
  return { matches: true, score };
}

function scopeCompatibility(scope: KnowledgeScope, context: ApplicabilityContext, strict: boolean): { matches: boolean; score: number } {
  let score = 0;
  for (const [key, expectedValues] of Object.entries(scope)) {
    if (!expectedValues || expectedValues.length === 0) continue;
    const actual = contextValue(key, context);
    if (!actual) {
      if (strict) return { matches: false, score: 0 };
      continue;
    }
    const matches = expectedValues.some(expected => key === 'paths'
      ? pathMatches(expected, actual)
      : expected === '*' || normalized(actual) === normalized(expected) || normalized(actual).includes(normalized(expected)));
    if (!matches) return { matches: false, score: 0 };
    score += key === 'paths' || key === 'symbols' ? 2 : 1;
  }
  return { matches: true, score };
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

  for (const document of index.documents) {
    let reason: SkipReason | undefined;
    const requestedStatuses = request.statuses ?? ['accepted', 'verified', 'reproduced'];
    if (document.status === 'superseded' && !requestedStatuses.includes('superseded')) reason = 'superseded';
    else if (!requestedStatuses.includes(document.status)) reason = 'status_filtered';
    const currentFreshness = freshness(document, now);
    if (!reason && !currentFreshness.eligible && (currentFreshness.reason === 'future_review_date' || !request.includeStale)) {
      reason = currentFreshness.reason;
    }
    const scope = scopeCompatibility(document.scope, request.context, false);
    if (!reason && !scope.matches) reason = 'scope_mismatch';
    const validWhen = conditionsMatch(document.validWhen, request.context);
    if (!reason && !validWhen.matches) reason = 'valid_when_mismatch';

    const lexicalScore = bm25Score(index.lexical, document.id, request.query);
    const exact = exactScore(document, request.query);
    if (!reason && lexicalScore === 0 && exact === 0) reason = 'no_lexical_match';
    if (reason) {
      skipped.push({ id: document.id, relativePath: document.relativePath, reason });
      continue;
    }

    const evidenceScore = Math.min(document.evidence.length, 3) * 0.2;
    const confidenceScore = document.confidence === 'high' ? 0.3 : document.confidence === 'medium' ? 0.15 : 0;
    const score = lexicalScore + exact + scope.score + validWhen.score + currentFreshness.score + evidenceScore + confidenceScore;
    const reasons = [
      exact > 0 ? 'exact_or_field_match' : undefined,
      lexicalScore > 0 ? 'lexical_match' : undefined,
      scope.score > 0 ? 'scope_match' : undefined,
      validWhen.score > 0 ? 'valid_when_match' : undefined,
      document.evidence.length > 0 ? 'evidence_available' : undefined,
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
    });
  }

  selected.sort((left, right) => right.score - left.score || left.relativePath.localeCompare(right.relativePath));
  for (const match of selected.slice(topK)) skipped.push({ id: match.id, relativePath: match.relativePath, reason: 'rank_limit' });
  skipped.sort((left, right) => left.relativePath.localeCompare(right.relativePath) || left.reason.localeCompare(right.reason));
  return { selected: selected.slice(0, topK), skipped };
}
