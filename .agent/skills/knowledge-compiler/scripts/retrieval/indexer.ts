import { posix } from 'node:path';
import { buildLexicalIndex } from './bm25.ts';
import { buildCatalogEntries, loadKnowledgeDocuments } from './loader.ts';
import type {
  KnowledgeDocument,
  KnowledgeGraphEdge,
  KnowledgeIndex,
  LexicalIndex,
} from './types.ts';

function lexicalText(document: KnowledgeDocument): string {
  const scope = Object.values(document.scope).flat().join(' ');
  const conditions = document.validWhen.map(condition => `${condition.field} ${condition.value}`).join(' ');
  return [document.id, document.kind, document.title, document.claim, document.action, scope, conditions, document.body]
    .filter(Boolean)
    .join('\n');
}

function relationCandidates(value: string, fromPath: string): string[] {
  const clean = value.split('#')[0]?.trim().replace(/\\/g, '/') ?? '';
  if (!clean) return [];
  const base = clean.endsWith('.md') ? clean.slice(0, -3) : clean;
  const relativeTarget = base.startsWith('.') ? posix.normalize(posix.join(posix.dirname(fromPath), base)) : base;
  return [value, clean, base, relativeTarget, posix.basename(base)];
}

function graphEdges(documents: KnowledgeDocument[]): KnowledgeGraphEdge[] {
  const lookup = new Map<string, string>();
  for (const document of documents) {
    const pathWithoutExtension = document.relativePath.replace(/\.md$/i, '');
    for (const key of [document.id, document.relativePath, pathWithoutExtension, posix.basename(pathWithoutExtension)]) {
      if (!lookup.has(key)) lookup.set(key, document.id);
    }
  }

  const edges: KnowledgeGraphEdge[] = [];
  const append = (from: KnowledgeDocument, target: string, type: KnowledgeGraphEdge['type']): void => {
    const resolved = relationCandidates(target, from.relativePath).map(candidate => lookup.get(candidate)).find(Boolean);
    if (resolved && resolved !== from.id) edges.push({ from: from.id, to: resolved, type });
  };

  for (const document of documents) {
    for (const target of document.related) append(document, target, 'related');
    for (const target of document.supersedes) append(document, target, 'supersedes');
    for (const item of document.evidence) append(document, item.ref, 'evidence');
    for (const match of document.body.matchAll(/\[[^\]]+\]\(([^)]+)\)|\[\[([^\]]+)\]\]/g)) {
      append(document, match[1] ?? match[2] ?? '', 'links');
    }
  }

  return [...new Map(edges.map(edge => [`${edge.from}\0${edge.to}\0${edge.type}`, edge])).values()]
    .sort((left, right) => `${left.from}:${left.to}:${left.type}`.localeCompare(`${right.from}:${right.to}:${right.type}`));
}

export function buildKnowledgeIndex(documents: KnowledgeDocument[]): KnowledgeIndex {
  const ordered = [...documents].sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  const { catalogDocuments, sourceDigest } = buildCatalogEntries(ordered);
  return {
    catalog: { schemaVersion: '1.0.0', sourceDigest, documents: catalogDocuments },
    graph: {
      schemaVersion: '1.0.0',
      nodes: ordered.map(document => ({ id: document.id, kind: document.kind, path: document.relativePath, status: document.status })),
      edges: graphEdges(ordered),
    },
    lexical: buildLexicalIndex(ordered.map(document => ({ id: document.id, text: lexicalText(document) }))),
    documents: ordered,
  };
}

export async function buildKnowledgeIndexFromRoot(knowledgeRoot: string): Promise<KnowledgeIndex> {
  return buildKnowledgeIndex(await loadKnowledgeDocuments(knowledgeRoot));
}

export function generatedKnowledgeArtifacts(index: KnowledgeIndex): {
  catalog: KnowledgeIndex['catalog'];
  graph: KnowledgeIndex['graph'];
  lexicalIndex: KnowledgeIndex['lexical'];
} {
  return { catalog: index.catalog, graph: index.graph, lexicalIndex: index.lexical };
}

export interface SerializedCompiledArtifacts {
  catalog: string;
  graph: string;
  lexicalIndex: string;
}

function serializeLexicalIndex(lexical: LexicalIndex): string {
  const docLines = Object.entries(lexical.documents)
    .map(([id, doc]) => `    ${JSON.stringify(id)}: ${JSON.stringify(doc)}`);
  const docsBlock = docLines.length === 0 ? '{}' : `{\n${docLines.join(',\n')}\n  }`;
  return [
    '{',
    `  "schemaVersion": ${JSON.stringify(lexical.schemaVersion)},`,
    `  "documentCount": ${JSON.stringify(lexical.documentCount)},`,
    `  "averageDocumentLength": ${JSON.stringify(lexical.averageDocumentLength)},`,
    `  "documentFrequencies": ${JSON.stringify(lexical.documentFrequencies)},`,
    `  "documents": ${docsBlock}`,
    '}',
    '',
  ].join('\n');
}

export function serializeCompiledArtifacts(index: KnowledgeIndex): SerializedCompiledArtifacts {
  const artifacts = generatedKnowledgeArtifacts(index);
  return {
    catalog: `${JSON.stringify(artifacts.catalog, null, 2)}\n`,
    graph: `${JSON.stringify(artifacts.graph, null, 2)}\n`,
    lexicalIndex: serializeLexicalIndex(artifacts.lexicalIndex),
  };
}
