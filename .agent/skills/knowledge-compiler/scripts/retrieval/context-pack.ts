import { queryKnowledge } from './query.ts';
import type { ContextPack, ContextPackRequest, KnowledgeIndex, QueryMatch, SkippedMatch } from './types.ts';
import { KnowledgeRetrievalError } from './types.ts';

function entry(match: QueryMatch): string {
  const staleTag = match.stale
    ? ` [STALE — last verified ${match.lastVerified ?? 'unknown'}]`
    : '';
  const lines = [`## ${match.id}: ${match.title}${staleTag}`, `Claim: ${match.claim}`];
  if (match.action) lines.push(`Action: ${match.action}`);
  const supportingEvidence = match.evidence.filter(item => item.result !== 'contradicts' && item.result !== 'inconclusive').slice(0, 2);
  if (supportingEvidence.length > 0) {
    lines.push(`Evidence: ${supportingEvidence.map(item => `${item.type}:${item.ref}`).join('; ')}`);
  }
  lines.push(`Source: ${match.relativePath}`);
  return `${lines.join('\n')}\n`;
}

function withBudgetSkip(skipped: SkippedMatch[], match: QueryMatch): void {
  if (!skipped.some(item => item.id === match.id && item.reason === 'budget_exceeded')) {
    skipped.push({ id: match.id, relativePath: match.relativePath, reason: 'budget_exceeded' });
  }
}

export function buildContextPack(index: KnowledgeIndex, request: ContextPackRequest): ContextPack {
  if (!Number.isInteger(request.byteBudget) || request.byteBudget < 1024 || request.byteBudget > 65_536) {
    throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', 'byteBudget must be an integer between 1024 and 65536');
  }
  const response = queryKnowledge(index, request);
  const selected: QueryMatch[] = [];
  const skipped = [...response.skipped];
  let text = '# Knowledge Context\n';

  for (const match of response.selected) {
    const candidate = `${text.endsWith('\n\n') || text.endsWith('Context\n') ? '' : '\n'}${entry(match)}`;
    if (Buffer.byteLength(text + candidate, 'utf8') > request.byteBudget) {
      withBudgetSkip(skipped, match);
      continue;
    }
    text += candidate;
    selected.push(match);
  }

  skipped.sort((left, right) => left.relativePath.localeCompare(right.relativePath) || left.reason.localeCompare(right.reason));
  return {
    text,
    byteLength: Buffer.byteLength(text, 'utf8'),
    byteBudget: request.byteBudget,
    selected,
    skipped,
  };
}
