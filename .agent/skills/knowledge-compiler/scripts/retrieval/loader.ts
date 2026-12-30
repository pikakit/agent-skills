import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { basename, extname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseDocument } from 'yaml';
import type {
  CatalogDocument,
  EvidenceSummary,
  KnowledgeCatalog,
  KnowledgeCondition,
  KnowledgeContradiction,
  KnowledgeDocument,
  KnowledgeGraph,
  KnowledgeGraphEdge,
  KnowledgeIndex,
  KnowledgeKind,
  KnowledgeScope,
  KnowledgeStatus,
  LexicalIndex,
} from './types.ts';
import { KnowledgeRetrievalError } from './types.ts';

const CONTENT_DIRECTORIES = new Set([
  'adr', 'decisions', 'concepts', 'gotchas', 'playbooks', 'invariants', 'raw-signals', 'signals',
]);

const VALID_KINDS = new Set<KnowledgeKind>([
  'decision', 'concept', 'gotcha', 'playbook', 'invariant', 'signal', 'unknown',
]);

const VALID_STATUSES = new Set<KnowledgeStatus>([
  'observed', 'reproduced', 'verified', 'accepted', 'proposed', 'superseded', 'deprecated', 'unknown',
]);

const VALID_EDGE_TYPES = new Set<KnowledgeGraphEdge['type']>([
  'evidence', 'related', 'supersedes', 'links',
]);

const CLAIM_SECTIONS = ['Summary', 'Decision', 'Problem', 'Overview', 'Observation'];
const ACTION_SECTIONS = [
  'Action',
  'Solution',
  'Mitigation',
  'Guidance',
  'Decision',
  'Procedure',
  'Rule',
  'Rules',
  'Practical Rules',
  'Safe Recommendation',
  'Recommendation',
  'Application',
  'Lifecycle',
];

function portablePath(path: string): string {
  return path.split(sep).join('/');
}

export function isPathWithin(root: string, target: string): boolean {
  const child = relative(resolve(root), resolve(target));
  return child === '' || (!child.startsWith(`..${sep}`) && child !== '..' && !isAbsolute(child));
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
}

function strings(value: unknown): string[] {
  if (typeof value === 'string' && value.trim()) return [value.trim()];
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).map(item => item.trim());
}

function normalizeScope(value: unknown): KnowledgeScope {
  const records = Array.isArray(value) ? value.map(asRecord).filter(Boolean) as Record<string, unknown>[] : [asRecord(value)].filter(Boolean) as Record<string, unknown>[];
  const scope: KnowledgeScope = {};
  for (const record of records) {
    for (const [rawKey, rawValue] of Object.entries(record)) {
      const aliases: Record<string, string> = {
        path: 'paths', file: 'paths', symbol: 'symbols', language: 'languages', platform: 'platforms',
        workflow: 'workflows', component: 'component', components: 'component', workspace: 'workspace', ide: 'ide',
        framework: 'frameworks', frameworks: 'frameworks', runtime: 'runtime',
      };
      const key = aliases[rawKey] ?? rawKey;
      const values = strings(rawValue);
      if (values.length > 0) scope[key] = [...new Set([...(scope[key] ?? []), ...values])].sort();
    }
  }
  return scope;
}

function conditions(value: unknown): KnowledgeCondition[] {
  if (!Array.isArray(value)) {
    return Object.entries(normalizeScope(value)).flatMap(([key, values]) => (values ?? []).map(item => ({
      field: (key === 'languages' ? 'language' : key === 'platforms' ? 'platform' : key === 'workspace' || key === 'component' || key === 'ide' ? key : 'component') as KnowledgeCondition['field'],
      operator: 'equals' as const,
      value: item,
    })));
  }
  return value.flatMap(item => {
    const record = asRecord(item);
    if (!record) return [];
    const field = record.field;
    const operator = record.operator;
    const conditionValue = record.value;
    if (!['workspace', 'component', 'language', 'platform', 'ide', 'runtime', 'framework'].includes(String(field))) return [];
    if (!['equals', 'contains', 'exists'].includes(String(operator)) || typeof conditionValue !== 'string') return [];
    return [{ field: field as KnowledgeCondition['field'], operator: operator as KnowledgeCondition['operator'], value: conditionValue }];
  }).sort((left, right) => `${left.field}:${left.operator}:${left.value}`.localeCompare(`${right.field}:${right.operator}:${right.value}`));
}

function extractSectionBody(body: string, headingName: string): string | undefined {
  const lines = body.split(/\r?\n/);
  const target = headingName.trim().toLowerCase();
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;
  let capturing = false;
  const captured: string[] = [];

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1]!;
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0]!;
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen && line.trim() === marker) {
        inFence = false;
        fenceChar = '';
        fenceLen = 0;
      }
      if (capturing) captured.push(line);
      continue;
    }

    if (!inFence) {
      const headingMatch = line.match(/^(#{1,3})\s+(.+?)\s*#*\s*$/);
      if (headingMatch) {
        if (capturing) break;
        const level = headingMatch[1]!.length;
        const title = headingMatch[2]!.trim().toLowerCase();
        if ((level === 2 || level === 3) && title === target) {
          capturing = true;
          continue;
        }
      }
    }

    if (capturing) captured.push(line);
  }

  return capturing ? captured.join('\n') : undefined;
}

function section(body: string, names: string[]): string | undefined {
  for (const name of names) {
    const raw = extractSectionBody(body, name);
    if (!raw) continue;
    const paragraph = raw
      .replace(/```[\s\S]*?```/g, '')
      .replace(/~~~[\s\S]*?~~~/g, '')
      .split(/\r?\n\s*\r?\n/)
      .map(value => value.replace(/^[-*>\s]+/gm, ' ').replace(/\s+/g, ' ').trim())
      .find(Boolean);
    if (paragraph) return paragraph;
  }
  return undefined;
}

function inferKind(relativePath: string, metadata: Record<string, unknown>): KnowledgeKind {
  const declared = String(metadata.kind ?? metadata.type ?? '').toLowerCase();
  if (['decision', 'concept', 'gotcha', 'playbook', 'invariant', 'signal'].includes(declared)) return declared as KnowledgeKind;
  const directory = relativePath.split('/')[0];
  if (directory === 'adr' || directory === 'decisions') return 'decision';
  if (directory === 'raw-signals' || directory === 'signals') return 'signal';
  if (directory === 'concepts') return 'concept';
  if (directory === 'gotchas') return 'gotcha';
  if (directory === 'playbooks') return 'playbook';
  if (directory === 'invariants') return 'invariant';
  return 'unknown';
}

function inferStatus(kind: KnowledgeKind, metadata: Record<string, unknown>): KnowledgeStatus {
  const status = String(metadata.status ?? '').toLowerCase();
  if (['observed', 'reproduced', 'verified', 'accepted', 'proposed', 'superseded', 'deprecated'].includes(status)) {
    return status as KnowledgeStatus;
  }
  if (kind === 'signal') return 'observed';
  if (kind === 'gotcha') return 'reproduced';
  return 'unknown';
}

function parseContradictions(value: unknown): KnowledgeContradiction[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item): KnowledgeContradiction[] => {
    const record = asRecord(item);
    if (!record) return [];
    const withId = typeof record.with === 'string' ? record.with.trim() : '';
    const status: 'open' | 'resolved' | undefined = record.status === 'open' || record.status === 'resolved'
      ? record.status
      : undefined;
    if (!withId || !status) return [];
    const rationale = typeof record.rationale === 'string' && record.rationale.trim()
      ? record.rationale.trim()
      : undefined;
    return [rationale ? { with: withId, status, rationale } : { with: withId, status }];
  }).sort((left, right) => `${left.with}:${left.status}:${left.rationale ?? ''}`.localeCompare(`${right.with}:${right.status}:${right.rationale ?? ''}`));
}

function evidence(value: unknown): EvidenceSummary[] {
  const values = Array.isArray(value) ? value : value === undefined ? [] : [value];
  return values.flatMap(item => {
    if (typeof item === 'string' && item.trim()) return [{ type: 'note', ref: item.trim() }];
    const record = asRecord(item);
    if (!record) return [];
    const ref = record.ref ?? record.path ?? record.url ?? record.command;
    if (typeof ref !== 'string' || !ref.trim()) return [];
    const result = record.result === 'supports' || record.result === 'contradicts' || record.result === 'inconclusive' ? record.result : undefined;
    return [{ type: typeof record.type === 'string' ? record.type : 'reference', ref: ref.trim(), result }];
  }).sort((left, right) => `${left.type}:${left.ref}`.localeCompare(`${right.type}:${right.ref}`));
}

function parseMarkdown(content: string, relativePath: string): KnowledgeDocument {
  const normalizedContent = content.replace(/^\uFEFF/, '');
  const match = normalizedContent.match(/^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n([\s\S]*)|$)/);
  if (!match) throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `${relativePath}: missing YAML frontmatter`);
  const yaml = parseDocument(match[1]);
  if (yaml.errors.length > 0) {
    throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `${relativePath}: invalid YAML frontmatter: ${yaml.errors[0]?.message ?? 'unknown error'}`);
  }
  const metadata = asRecord(yaml.toJS());
  if (!metadata) throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `${relativePath}: frontmatter must be a mapping`);
  const body = (match[2] ?? '').replace(/\r\n/g, '\n').trim();
  const heading = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const title = String(metadata.title ?? heading ?? basename(relativePath, extname(relativePath))).trim();
  const kind = inferKind(relativePath, metadata);
  const id = String(metadata.id ?? basename(relativePath, extname(relativePath))).trim();
  const claim = String(metadata.claim ?? section(body, CLAIM_SECTIONS) ?? title).replace(/\s+/g, ' ').trim();
  const action = (typeof metadata.action === 'string' && metadata.action.trim())
    ? metadata.action.replace(/\s+/g, ' ').trim()
    : section(body, ACTION_SECTIONS);
  const confidence = String(metadata.confidence ?? 'unknown').toLowerCase();
  const implementationStatus = typeof metadata.implementation_status === 'string' && metadata.implementation_status.trim()
    ? metadata.implementation_status.trim().toLowerCase()
    : undefined;
  const interval = Number(metadata.review_interval_days);

  const lastVerified = typeof metadata.last_verified === 'string'
    ? metadata.last_verified
    : typeof metadata.last_reviewed === 'string' ? metadata.last_reviewed : undefined;
  const reviewIntervalDays = Number.isInteger(interval) && interval > 0 ? interval : undefined;

  return {
    id,
    kind,
    status: inferStatus(kind, metadata),
    ...(implementationStatus ? { implementationStatus } : {}),
    relativePath,
    title,
    claim,
    ...(action ? { action } : {}),
    scope: normalizeScope(metadata.scope),
    validWhen: conditions(metadata.valid_when),
    evidence: evidence(metadata.evidence),
    confidence: confidence === 'low' || confidence === 'medium' || confidence === 'high' ? confidence : 'unknown',
    ...(lastVerified ? { lastVerified } : {}),
    ...(reviewIntervalDays !== undefined ? { reviewIntervalDays } : {}),
    supersedes: strings(metadata.supersedes),
    related: strings(metadata.related),
    contradictions: parseContradictions(metadata.contradictions),
    body,
    metadata,
  };
}

async function markdownFiles(root: string, directory = root): Promise<string[]> {
  const paths: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const entryPath = resolve(directory, entry.name);
    if (entry.isSymbolicLink()) {
      const destination = await realpath(entryPath);
      if (!isPathWithin(root, destination)) {
        throw new KnowledgeRetrievalError('ERR_PATH_OUTSIDE_ROOT', `symbolic link escapes knowledge root: ${portablePath(relative(root, entryPath))}`);
      }
      continue;
    }
    if (entry.isDirectory()) paths.push(...await markdownFiles(root, entryPath));
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) paths.push(entryPath);
  }
  return paths.sort();
}

export async function loadKnowledgeDocuments(knowledgeRoot: string): Promise<KnowledgeDocument[]> {
  const root = resolve(knowledgeRoot);
  try {
    const stats = await lstat(root);
    if (!stats.isDirectory()) throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', 'knowledge root is not a directory');
    const canonicalRoot = await realpath(root);
    const documents: KnowledgeDocument[] = [];
    for (const path of await markdownFiles(canonicalRoot)) {
      const relativePath = portablePath(relative(canonicalRoot, path));
      const [directory] = relativePath.split('/');
      if (!CONTENT_DIRECTORIES.has(directory) || relativePath.startsWith('archive/') || relativePath.startsWith('generated/')) continue;
      documents.push(parseMarkdown(await readFile(path, 'utf8'), relativePath));
    }
    const priority = (path: string): number => path.startsWith('decisions/') || path.startsWith('signals/') ? 2 : path.startsWith('adr/') || path.startsWith('raw-signals/') ? 1 : 2;
    const byId = new Map<string, KnowledgeDocument>();
    for (const document of documents) {
      const previous = byId.get(document.id);
      if (!previous || priority(document.relativePath) > priority(previous.relativePath)) byId.set(document.id, document);
      else if (priority(document.relativePath) === priority(previous.relativePath)) {
        throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `duplicate knowledge id: ${document.id}`);
      }
    }
    return [...byId.values()].sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  } catch (error: unknown) {
    if (error instanceof KnowledgeRetrievalError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `unable to load knowledge root: ${message}`);
  }
}

export function contentDigest(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(item => item === undefined ? 'null' : canonicalJson(item)).join(',')}]`;
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const entries = Object.keys(record)
      .filter(key => record[key] !== undefined)
      .sort()
      .map(key => `${JSON.stringify(key)}:${canonicalJson(record[key])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

export function buildCatalogEntries(documents: KnowledgeDocument[]): {
  catalogDocuments: CatalogDocument[];
  sourceDigest: string;
} {
  const ordered = [...documents].sort((left, right) => left.relativePath.localeCompare(right.relativePath));
  const catalogDocuments: CatalogDocument[] = ordered.map(({ body, metadata, ...document }) => ({
    ...document,
    contentDigest: contentDigest(`${canonicalJson(metadata)}\0${body}`),
  }));
  const sourceDigest = contentDigest(
    catalogDocuments.map(document => `${document.relativePath}\0${document.contentDigest}`).join('\n'),
  );
  return { catalogDocuments, sourceDigest };
}

function isValidCatalog(value: unknown): value is KnowledgeCatalog {
  const record = asRecord(value);
  return Boolean(
    record
    && record.schemaVersion === '1.0.0'
    && typeof record.sourceDigest === 'string'
    && Array.isArray(record.documents),
  );
}

function isValidGraph(value: unknown): value is KnowledgeGraph {
  const record = asRecord(value);
  if (!record || record.schemaVersion !== '1.0.0' || !Array.isArray(record.nodes) || !Array.isArray(record.edges)) {
    return false;
  }
  const nodeIds = new Set<string>();
  for (const rawNode of record.nodes) {
    const node = asRecord(rawNode);
    if (
      !node
      || typeof node.id !== 'string'
      || node.id.length === 0
      || !VALID_KINDS.has(node.kind as KnowledgeKind)
      || typeof node.path !== 'string'
      || node.path.length === 0
      || !VALID_STATUSES.has(node.status as KnowledgeStatus)
    ) {
      return false;
    }
    if (nodeIds.has(node.id)) return false;
    nodeIds.add(node.id);
  }
  for (const rawEdge of record.edges) {
    const edge = asRecord(rawEdge);
    if (
      !edge
      || typeof edge.from !== 'string'
      || typeof edge.to !== 'string'
      || edge.from === edge.to
      || !nodeIds.has(edge.from)
      || !nodeIds.has(edge.to)
      || !VALID_EDGE_TYPES.has(edge.type as KnowledgeGraphEdge['type'])
    ) {
      return false;
    }
  }
  return true;
}

function isValidLexicalIndex(value: unknown): value is LexicalIndex {
  const record = asRecord(value);
  if (
    !record
    || record.schemaVersion !== '1.0.0'
    || typeof record.documentCount !== 'number'
    || !Number.isInteger(record.documentCount)
    || record.documentCount < 0
    || typeof record.averageDocumentLength !== 'number'
    || !Number.isFinite(record.averageDocumentLength)
    || record.averageDocumentLength < 0
  ) {
    return false;
  }
  const documentFrequencies = asRecord(record.documentFrequencies);
  const documents = asRecord(record.documents);
  if (!documentFrequencies || !documents) return false;

  const docEntries = Object.entries(documents);
  if (docEntries.length !== record.documentCount) return false;

  const computedDf = new Map<string, number>();
  let totalLength = 0;

  for (const [, entry] of docEntries) {
    const item = asRecord(entry);
    if (
      !item
      || typeof item.length !== 'number'
      || !Number.isInteger(item.length)
      || item.length < 0
    ) {
      return false;
    }
    const termFrequencies = asRecord(item.termFrequencies);
    if (!termFrequencies) return false;

    let tfSum = 0;
    for (const [term, frequency] of Object.entries(termFrequencies)) {
      if (typeof frequency !== 'number' || !Number.isInteger(frequency) || frequency < 1) {
        return false;
      }
      tfSum += frequency;
      computedDf.set(term, (computedDf.get(term) ?? 0) + 1);
    }
    if (tfSum !== item.length) return false;
    totalLength += item.length;
  }

  const dfKeys = Object.keys(documentFrequencies);
  if (dfKeys.length !== computedDf.size) return false;
  for (const [term, expectedCount] of computedDf.entries()) {
    if (!Object.hasOwn(documentFrequencies, term)) return false;
    const recorded = documentFrequencies[term];
    if (typeof recorded !== 'number' || !Number.isInteger(recorded) || recorded !== expectedCount) {
      return false;
    }
  }

  const expectedAvg = record.documentCount === 0 ? 0 : totalLength / record.documentCount;
  if (Math.abs(record.averageDocumentLength - expectedAvg) > 1e-9) return false;

  return true;
}

async function readGeneratedJson(canonicalRoot: string, filePath: string): Promise<unknown> {
  try {
    const resolvedTarget = await realpath(filePath);
    if (!isPathWithin(canonicalRoot, resolvedTarget)) return undefined;
    return JSON.parse(await readFile(resolvedTarget, 'utf8'));
  } catch {
    return undefined;
  }
}

export async function tryLoadCompiledKnowledgeIndex(
  knowledgeRoot: string,
  preloadedDocuments?: KnowledgeDocument[],
): Promise<KnowledgeIndex | null> {
  const root = resolve(knowledgeRoot);
  let canonicalRoot: string;
  try {
    const stats = await lstat(root);
    if (!stats.isDirectory()) return null;
    canonicalRoot = await realpath(root);
  } catch {
    return null;
  }

  const generatedDir = join(canonicalRoot, 'generated');
  const [rawCatalog, rawGraph, rawLexical] = await Promise.all([
    readGeneratedJson(canonicalRoot, join(generatedDir, 'catalog.json')),
    readGeneratedJson(canonicalRoot, join(generatedDir, 'graph.json')),
    readGeneratedJson(canonicalRoot, join(generatedDir, 'lexical-index.json')),
  ]);

  if (!isValidCatalog(rawCatalog) || !isValidGraph(rawGraph) || !isValidLexicalIndex(rawLexical)) {
    return null;
  }

  const documents = preloadedDocuments ?? await loadKnowledgeDocuments(canonicalRoot);
  if (
    rawCatalog.documents.length !== documents.length
    || rawGraph.nodes.length !== documents.length
    || rawLexical.documentCount !== documents.length
  ) {
    return null;
  }

  const { catalogDocuments: expectedCatalogDocuments, sourceDigest: expectedSourceDigest } = buildCatalogEntries(documents);
  if (rawCatalog.sourceDigest !== expectedSourceDigest) return null;

  for (const doc of expectedCatalogDocuments) {
    if (!Object.hasOwn(rawLexical.documents, doc.id)) return null;
  }

  const expectedNodes = documents.map(document => ({
    id: document.id,
    kind: document.kind,
    path: document.relativePath,
    status: document.status,
  }));
  if (canonicalJson(rawGraph.nodes) !== canonicalJson(expectedNodes)) {
    return null;
  }

  if (canonicalJson(rawCatalog.documents) !== canonicalJson(expectedCatalogDocuments)) {
    return null;
  }

  return {
    catalog: {
      schemaVersion: '1.0.0',
      sourceDigest: expectedSourceDigest,
      documents: expectedCatalogDocuments,
    },
    graph: rawGraph,
    lexical: rawLexical,
    documents,
  };
}

export async function loadKnowledgeIndex(
  knowledgeRoot: string,
  options: { useCache?: boolean } = {},
): Promise<KnowledgeIndex> {
  const documents = await loadKnowledgeDocuments(knowledgeRoot);
  if (options.useCache !== false) {
    const compiled = await tryLoadCompiledKnowledgeIndex(knowledgeRoot, documents);
    if (compiled) return compiled;
  }
  const { buildKnowledgeIndex } = await import('./indexer.ts');
  return buildKnowledgeIndex(documents);
}
