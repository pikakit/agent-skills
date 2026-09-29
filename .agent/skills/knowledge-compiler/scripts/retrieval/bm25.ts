import type { LexicalIndex } from './types.ts';

const TOKEN_PATTERN = /[\p{L}\p{N}_./:#@-]+/gu;

export function tokenize(value: string): string[] {
  return (value.normalize('NFKC').toLocaleLowerCase('en-US').match(TOKEN_PATTERN) ?? [])
    .map(token => token.replace(/^[./:#@-]+|[./:#@-]+$/g, ''))
    .filter(token => token.length > 1);
}

function sortedRecord(entries: Iterable<[string, number]>): Record<string, number> {
  return Object.fromEntries([...entries].sort(([left], [right]) => left.localeCompare(right)));
}

export function buildLexicalIndex(entries: Array<{ id: string; text: string }>): LexicalIndex {
  const documents: Record<string, { length: number; termFrequencies: Record<string, number> }> = {};
  const documentFrequencies = new Map<string, number>();
  let totalLength = 0;

  for (const entry of [...entries].sort((left, right) => left.id.localeCompare(right.id))) {
    const tokens = tokenize(entry.text);
    const frequencies = new Map<string, number>();
    for (const token of tokens) frequencies.set(token, (frequencies.get(token) ?? 0) + 1);
    for (const token of frequencies.keys()) {
      documentFrequencies.set(token, (documentFrequencies.get(token) ?? 0) + 1);
    }
    totalLength += tokens.length;
    documents[entry.id] = {
      length: tokens.length,
      termFrequencies: sortedRecord(frequencies.entries()),
    };
  }

  const documentCount = entries.length;
  return {
    schemaVersion: '1.0.0',
    documentCount,
    averageDocumentLength: documentCount === 0 ? 0 : totalLength / documentCount,
    documentFrequencies: sortedRecord(documentFrequencies.entries()),
    documents,
  };
}

export function bm25Score(
  index: LexicalIndex,
  documentId: string,
  query: string,
  options: { k1?: number; b?: number } = {},
): number {
  const document = index.documents[documentId];
  if (!document || index.documentCount === 0) return 0;
  const k1 = options.k1 ?? 1.2;
  const b = options.b ?? 0.75;
  const averageLength = index.averageDocumentLength || 1;
  let score = 0;

  for (const term of new Set(tokenize(query))) {
    const frequency = document.termFrequencies[term] ?? 0;
    if (frequency === 0) continue;
    const containingDocuments = index.documentFrequencies[term] ?? 0;
    const inverseFrequency = Math.log(1 + ((index.documentCount - containingDocuments + 0.5) / (containingDocuments + 0.5)));
    const denominator = frequency + k1 * (1 - b + b * (document.length / averageLength));
    score += inverseFrequency * ((frequency * (k1 + 1)) / denominator);
  }
  return score;
}
