import type { LexicalDocument, LexicalIndex } from './types.ts';

const TOKEN_PATTERN = /[\p{L}\p{M}\p{N}_./:\\#@-]+/gu;
const EDGE_PUNCTUATION = /^[./:\\#@-]+|[./:\\#@-]+$/g;
const HAN_PATTERN = /\p{Script=Han}/u;

const STOPWORDS = new Set([
  'the', 'and', 'for', 'are', 'but', 'not', 'you', 'all', 'any', 'can',
  'had', 'her', 'was', 'one', 'our', 'out', 'has', 'have', 'been', 'were',
  'they', 'their', 'this', 'that', 'these', 'those', 'with', 'from', 'into',
  'only', 'when', 'must', 'used', 'using', 'will', 'would', 'should', 'could',
  'shall', 'may', 'might', 'such', 'than', 'then', 'also', 'more', 'most',
  'some', 'each', 'other', 'which', 'where', 'while', 'about', 'after',
  'before', 'through', 'without', 'between', 'under', 'over',
  'an', 'as', 'at', 'be', 'by', 'in', 'is', 'it', 'of', 'on', 'or', 'to', 'so', 'we',
]);

function isIndexableToken(token: string): boolean {
  return token.length > 1 || HAN_PATTERN.test(token);
}

function foldDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd');
}

function splitCamelCase(value: string): string[] {
  return value
    .replace(/([\p{Ll}\p{N}])(\p{Lu})/gu, '$1 $2')
    .replace(/(\p{Lu}+)(\p{Lu}\p{Ll})/gu, '$1 $2')
    .split(/\s+/)
    .filter(Boolean);
}

function addTokenWithFold(target: Set<string>, raw: string): void {
  const token = raw.replace(EDGE_PUNCTUATION, '').toLocaleLowerCase('en-US');
  if (!token || !isIndexableToken(token)) return;
  target.add(token);
  const folded = foldDiacritics(token);
  if (folded !== token && isIndexableToken(folded)) {
    target.add(folded);
  }
}

export function tokenizeRaw(value: string): string[] {
  const normalized = value.normalize('NFKC');
  const matches = normalized.match(TOKEN_PATTERN);
  if (!matches) return [];

  const tokens: string[] = [];
  for (const rawChunk of matches) {
    const trimmed = rawChunk.replace(EDGE_PUNCTUATION, '');
    if (!trimmed) continue;

    const emitted = new Set<string>();
    const pathSegments = trimmed.split(/[/\\]+/).filter(Boolean);

    for (const pathSeg of pathSegments) {
      const dotColonSegments = pathSeg.split(/[.:#@]+/).filter(Boolean);
      for (const segment of dotColonSegments) {
        const cleanSegment = segment.replace(EDGE_PUNCTUATION, '');
        if (!cleanSegment) continue;

        // Keep exact compound identifiers (e.g. adr-002, gotcha-001, skill-audit, __proto__, repo_file)
        // while avoiding multi-word filename slugs (4+ hyphen/underscore segments)
        const compoundParts = cleanSegment.split(/[-_]+/).filter(Boolean);
        if (compoundParts.length <= 3) {
          addTokenWithFold(emitted, cleanSegment);
        }

        // Split hyphenated/underscored parts into atomic identifiers and camelCase pieces
        for (const atomic of compoundParts) {
          addTokenWithFold(emitted, atomic);

          const camelParts = splitCamelCase(atomic);
          if (camelParts.length > 1) {
            for (const part of camelParts) {
              addTokenWithFold(emitted, part);
            }
          }
        }
      }
    }

    for (const token of emitted) {
      tokens.push(token);
    }
  }

  return tokens;
}

export function tokenize(value: string): string[] {
  return tokenizeRaw(value).filter(token => !STOPWORDS.has(token));
}

function sortedRecord(entries: Iterable<[string, number]>): Record<string, number> {
  return Object.fromEntries([...entries].sort(([left], [right]) => left.localeCompare(right)));
}

export function buildLexicalIndex(entries: Array<{ id: string; text: string }>): LexicalIndex {
  const documentEntries: Array<[string, LexicalDocument]> = [];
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
    documentEntries.push([
      entry.id,
      {
        length: tokens.length,
        termFrequencies: sortedRecord(frequencies.entries()),
      },
    ]);
  }

  const documentCount = entries.length;
  return {
    schemaVersion: '1.0.0',
    documentCount,
    averageDocumentLength: documentCount === 0 ? 0 : totalLength / documentCount,
    documentFrequencies: sortedRecord(documentFrequencies.entries()),
    documents: Object.fromEntries(documentEntries),
  };
}

export function bm25Score(
  index: LexicalIndex,
  documentId: string,
  query: string,
  options: { k1?: number; b?: number } = {},
): number {
  const document = Object.hasOwn(index.documents, documentId) ? index.documents[documentId] : undefined;
  if (!document || index.documentCount === 0) return 0;
  const k1 = options.k1 ?? 1.2;
  const b = options.b ?? 0.75;
  const averageLength = index.averageDocumentLength > 0 && Number.isFinite(index.averageDocumentLength)
    ? index.averageDocumentLength
    : 1;
  let score = 0;

  for (const term of new Set(tokenize(query))) {
    const frequency = Object.hasOwn(document.termFrequencies, term) ? document.termFrequencies[term]! : 0;
    if (!Number.isFinite(frequency) || frequency <= 0) continue;
    const rawContaining = Object.hasOwn(index.documentFrequencies, term) ? index.documentFrequencies[term]! : 0;
    if (!Number.isFinite(rawContaining) || rawContaining < 0) continue;
    const containingDocuments = Math.min(rawContaining, index.documentCount);
    const inverseFrequency = Math.log(
      1 + ((index.documentCount - containingDocuments + 0.5) / (containingDocuments + 0.5)),
    );
    const denominator = frequency + k1 * (1 - b + b * (document.length / averageLength));
    if (!Number.isFinite(inverseFrequency) || !Number.isFinite(denominator) || denominator <= 0) continue;
    score += inverseFrequency * ((frequency * (k1 + 1)) / denominator);
  }
  return Number.isFinite(score) ? score : 0;
}
