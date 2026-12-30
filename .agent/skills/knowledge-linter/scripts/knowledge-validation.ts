import { existsSync, readFileSync } from 'node:fs';
import { lstat } from 'node:fs/promises';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { parseDocument } from 'yaml';

const STRUCTURED_REFERENCE_KEYS = new Set(['evidence', 'provenance', 'source', 'sources', 'artifact', 'artifacts']);
const INVENTORY_ROWS = {
  Decisions: 'decisions/',
  Concepts: 'concepts/',
  Gotchas: 'gotchas/',
  Signals: 'signals/',
  Playbooks: 'playbooks/',
  Invariants: 'invariants/',
} as const;
const ACTIVE_PREFIXES = Object.values(INVENTORY_ROWS);
const LEXICAL_ACTIVE_PREFIXES = [...ACTIVE_PREFIXES, 'adr/', 'raw-signals/'];
const LEGACY_INGEST_PATTERNS = [
  /\bPhase 0\.5\b/i,
  /\bGit scanner\s*\|\s*Active\b/i,
  /\bSession reflection\s*\|\s*Active\b/i,
  /\bauto-compile trigger\b/i,
  /\bsignals? (?:are|is|will be) automatically (?:generated|captured|created)\b/i,
  /\bpatterns? (?:are|will be) captured automatically\b/i,
];

export type IssueSeverity = 'error' | 'warning';

export interface KnowledgeIssue {
  code: string;
  severity: IssueSeverity;
  file: string;
  message: string;
}

export interface MarkdownDocument {
  absolutePath: string;
  relativePath: string;
  content: string;
  body: string;
  metadata: Record<string, unknown> | null;
}

export function normalizePath(value: string): string {
  return value.split(sep).join('/');
}

export function redact(value: string, roots: string[] = []): string {
  let output = value;
  for (const root of [...roots].sort((left, right) => right.length - left.length)) {
    if (root) output = output.replaceAll(root, '<root>');
  }
  return output
    .replace(/\b(?:sk|pk|ghp|github_pat|xox[baprs])[-_][A-Za-z0-9_-]{8,}\b/gi, '<redacted>')
    .replace(/\b(?:token|secret|password|api[_-]?key)\s*[:=]\s*\S+/gi, '<redacted>');
}

export function parseFrontmatter(content: string, file: string): Pick<MarkdownDocument, 'body' | 'metadata'> {
  const clean = content.startsWith('\uFEFF') ? content.slice(1) : content;
  if (!clean.startsWith('---\n') && !clean.startsWith('---\r\n')) return { body: clean, metadata: null };
  const match = clean.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) throw new Error('frontmatter is not terminated');
  const parsed = parseDocument(match[1]);
  if (parsed.errors.length > 0) throw new Error(`invalid YAML frontmatter: ${parsed.errors[0]?.message ?? 'unknown error'}`);
  const value: unknown = parsed.toJS();
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`frontmatter in ${file} must be a mapping`);
  return { body: clean.slice(match[0].length), metadata: value as Record<string, unknown> };
}

export function addIssue(
  issues: KnowledgeIssue[],
  code: string,
  file: string,
  message: string,
  severity: IssueSeverity = 'error',
): void {
  issues.push({ code, severity, file, message: redact(message) });
}

function metadataString(metadata: Record<string, unknown>, key: string): string | undefined {
  const value = metadata[key];
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

function metadataEvidence(metadata: Record<string, unknown>, key: string): boolean {
  const value = metadata[key];
  if (typeof value === 'string') return value.trim() !== '';
  if (Array.isArray(value)) return value.length > 0;
  return Boolean(value && typeof value === 'object' && Object.keys(value as object).length > 0);
}

function hasHeading(body: string, heading: string): boolean {
  const escaped = heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^#{2,6}\\s+${escaped}(?:\\s|$)`, 'im').test(body);
}

function validateRawSignal(document: MarkdownDocument, issues: KnowledgeIssue[]): void {
  const metadata = document.metadata;
  if (!metadata) {
    addIssue(issues, 'RAW_METADATA_MISSING', document.relativePath, 'raw signal requires YAML frontmatter');
    return;
  }
  for (const key of ['id', 'type', 'category', 'trigger', 'date', 'scope', 'confidence', 'provenance']) {
    if (!metadataString(metadata, key)) addIssue(issues, 'RAW_METADATA_INVALID', document.relativePath, `raw signal requires non-empty ${key}`);
  }
  const confidence = metadataString(metadata, 'confidence')?.toLowerCase();
  if (confidence && !['low', 'medium', 'high'].includes(confidence)) {
    addIssue(issues, 'RAW_CONFIDENCE_INVALID', document.relativePath, 'raw signal confidence must be low, medium, or high');
  }
  if (!metadataEvidence(metadata, 'evidence')) addIssue(issues, 'RAW_METADATA_INVALID', document.relativePath, 'raw signal requires non-empty evidence');
  for (const heading of ['Problem', 'Evidence', 'Solution']) {
    if (!hasHeading(document.body, heading)) addIssue(issues, 'RAW_EVIDENCE_MISSING', document.relativePath, `raw signal requires a ${heading} section`);
  }
}

function validateAdr(document: MarkdownDocument, issues: KnowledgeIssue[]): void {
  const metadata = document.metadata;
  if (!metadata) {
    addIssue(issues, 'ADR_METADATA_MISSING', document.relativePath, 'ADR requires YAML frontmatter');
    return;
  }
  if (!metadataString(metadata, 'title') && !metadataString(metadata, 'id')) addIssue(issues, 'ADR_IDENTITY_MISSING', document.relativePath, 'ADR requires title or id');
  for (const key of ['status', 'date']) {
    if (!metadataString(metadata, key)) addIssue(issues, 'ADR_METADATA_INVALID', document.relativePath, `ADR requires non-empty ${key}`);
  }
  for (const key of ['evidence', 'provenance']) {
    if (!metadataEvidence(metadata, key)) addIssue(issues, 'ADR_TRACEABILITY_MISSING', document.relativePath, `ADR requires non-empty ${key}`);
  }
  for (const heading of ['Context', 'Decision', 'Consequences']) {
    if (!hasHeading(document.body, heading)) addIssue(issues, 'ADR_SECTION_MISSING', document.relativePath, `ADR requires a ${heading} section`);
  }
}

function validateConcept(document: MarkdownDocument, issues: KnowledgeIssue[]): void {
  const metadata = document.metadata;
  if (!metadata) {
    addIssue(issues, 'CONCEPT_METADATA_MISSING', document.relativePath, 'concept requires YAML frontmatter');
    return;
  }
  for (const key of ['evidence', 'provenance']) {
    if (!metadataEvidence(metadata, key)) addIssue(issues, 'CONCEPT_TRACEABILITY_MISSING', document.relativePath, `concept requires non-empty ${key}`);
  }
}

function isDurableArchitecturalMetadata(metadata: Record<string, unknown>): boolean {
  const kind = metadataString(metadata, 'kind')?.toLowerCase();
  const status = metadataString(metadata, 'status')?.toLowerCase();
  const implementationStatus = metadataString(metadata, 'implementation_status')?.toLowerCase();
  if (kind === 'decision') {
    return status === 'accepted' && implementationStatus === 'implemented';
  }
  if (kind === 'invariant') {
    return status === 'verified' || status === 'accepted';
  }
  return false;
}

function validateReviewPolicy(document: MarkdownDocument, issues: KnowledgeIssue[], now = new Date()): void {
  const metadata = document.metadata;
  if (!metadata) return;
  const reviewed = metadataString(metadata, 'last_verified') ?? metadataString(metadata, 'last_reviewed');
  const interval = metadata.review_interval_days;
  if (!reviewed && interval === undefined) return;
  if (!reviewed || typeof interval !== 'number' || !Number.isInteger(interval) || interval <= 0) {
    addIssue(issues, 'REVIEW_POLICY_INVALID', document.relativePath, 'last_verified and a positive integer review_interval_days must be declared together');
    return;
  }
  const reviewedAt = new Date(`${reviewed}T00:00:00Z`);
  if (Number.isNaN(reviewedAt.getTime())) {
    addIssue(issues, 'REVIEW_POLICY_INVALID', document.relativePath, `invalid verification date: ${reviewed}`);
    return;
  }
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  if (reviewedAt.getTime() > today) {
    addIssue(issues, 'REVIEW_FUTURE', document.relativePath, `last_verified is in the future: ${reviewed}`);
  } else if (today - reviewedAt.getTime() > interval * 86_400_000) {
    const severity: IssueSeverity = isDurableArchitecturalMetadata(metadata) ? 'warning' : 'error';
    addIssue(
      issues,
      'REVIEW_STALE',
      document.relativePath,
      severity === 'warning'
        ? `durable artifact review is older than ${interval} days (retained in retrieval; schedule re-verification)`
        : `review is older than ${interval} days`,
      severity,
    );
  }
}

function validateContradictions(document: MarkdownDocument, issues: KnowledgeIssue[]): number {
  const value = document.metadata?.contradictions;
  if (value === undefined) return 0;
  if (!Array.isArray(value)) {
    addIssue(issues, 'CONTRADICTION_METADATA_INVALID', document.relativePath, 'contradictions must be an array');
    return 0;
  }
  for (const item of value) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      addIssue(issues, 'CONTRADICTION_METADATA_INVALID', document.relativePath, 'each contradiction must be a mapping');
      continue;
    }
    const record = item as Record<string, unknown>;
    if (typeof record.with !== 'string' || !record.with.trim() || !['open', 'resolved'].includes(String(record.status))) {
      addIssue(issues, 'CONTRADICTION_METADATA_INVALID', document.relativePath, 'contradiction requires with and status open|resolved');
    } else if (record.status === 'open') addIssue(issues, 'CONTRADICTION_OPEN', document.relativePath, `unresolved contradiction with ${record.with}`);
    else if (typeof record.rationale !== 'string' || !record.rationale.trim()) addIssue(issues, 'CONTRADICTION_METADATA_INVALID', document.relativePath, 'resolved contradiction requires rationale');
  }
  return value.length;
}

export function validateDocument(document: MarkdownDocument, issues: KnowledgeIssue[], now = new Date()): number {
  const isVersioned = Boolean(document.metadata && metadataString(document.metadata, 'schema_version'));
  if (document.relativePath.startsWith('raw-signals/') && !isVersioned) validateRawSignal(document, issues);
  if (document.relativePath.startsWith('adr/') && !isVersioned) validateAdr(document, issues);
  if (document.relativePath.startsWith('concepts/')) validateConcept(document, issues);
  validateReviewPolicy(document, issues, now);
  if (LEGACY_INGEST_PATTERNS.some(pattern => pattern.test(document.content))) {
    addIssue(issues, 'LEGACY_AUTO_INGEST', document.relativePath, 'automatic Git/session/threshold ingestion conflicts with evidence-backed conditional capture');
  }
  return validateContradictions(document, issues);
}

export function documentIdentity(document: MarkdownDocument): string | undefined {
  return document.metadata && (metadataString(document.metadata, 'id') ?? metadataString(document.metadata, 'title')) || undefined;
}

function markdownTargets(content: string): string[] {
  const withoutFences = content.replace(/```[\s\S]*?```/g, '');
  return [...withoutFences.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)]
    .map(match => match[1]?.trim() ?? '')
    .map(value => value.startsWith('<') && value.includes('>') ? value.slice(1, value.indexOf('>')) : value.split(/\s+["']/)[0] ?? '')
    .filter(Boolean);
}

function wikiTargets(content: string): string[] {
  const withoutFences = content.replace(/```[\s\S]*?```/g, '');
  return [...withoutFences.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]+)?(?:\|[^\]]+)?\]\]/g)]
    .map(match => match[1]?.trim() ?? '')
    .filter(Boolean);
}

function structuredTargets(metadata: Record<string, unknown> | null): string[] {
  if (!metadata) return [];
  const targets: string[] = [];
  for (const [key, value] of Object.entries(metadata)) {
    if (!STRUCTURED_REFERENCE_KEYS.has(key.toLowerCase())) continue;
    for (const item of Array.isArray(value) ? value : [value]) {
      if (typeof item === 'string' && /(?:^|\/)\.?[A-Za-z0-9_.-]+\.md(?:#.*)?$/i.test(item.trim())) targets.push(item.trim());
    }
  }
  return targets;
}

function normalizeTarget(target: string): string | null {
  const withoutFragment = target.split('#', 1)[0] ?? '';
  if (!withoutFragment || /^[a-z][a-z0-9+.-]*:/i.test(withoutFragment) || withoutFragment.startsWith('//')) return null;
  try {
    return decodeURIComponent(withoutFragment.replace(/^<|>$/g, ''));
  } catch {
    return withoutFragment;
  }
}

export async function validateReferences(document: MarkdownDocument, root: string, issues: KnowledgeIssue[]): Promise<void> {
  for (const rawTarget of [...markdownTargets(document.content), ...structuredTargets(document.metadata)]) {
    const target = normalizeTarget(rawTarget);
    if (!target) continue;
    if (isAbsolute(target)) {
      addIssue(issues, 'ABSOLUTE_REFERENCE', document.relativePath, `knowledge reference must be relative: ${rawTarget}`);
      continue;
    }
    const resolved = resolve(dirname(document.absolutePath), target);
    if (resolved !== root && !resolved.startsWith(`${root}${sep}`)) {
      addIssue(issues, 'REFERENCE_OUTSIDE_ROOT', document.relativePath, `knowledge reference escapes the root: ${rawTarget}`);
      continue;
    }
    try {
      const targetStat = await lstat(resolved);
      if (!targetStat.isFile()) addIssue(issues, 'REFERENCE_NOT_FILE', document.relativePath, `referenced artifact is not a file: ${rawTarget}`);
    } catch (error: unknown) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') addIssue(issues, 'REFERENCE_MISSING', document.relativePath, `referenced artifact does not exist: ${rawTarget}`);
      else throw error;
    }
  }
}

export function validateIndexEntries(document: MarkdownDocument, allFiles: Set<string>, issues: KnowledgeIssue[]): void {
  for (const match of document.content.matchAll(/`([^`\r\n]+\.md)`/gi)) {
    const entry = match[1] ?? '';
    const normalized = normalizePath(entry).replace(/^\.\//, '');
    const candidates = normalized.includes('/')
      ? (allFiles.has(normalized) ? [normalized] : [])
      : [...allFiles].filter(file => file === normalized || file.endsWith(`/${normalized}`));
    if (candidates.length === 0) addIssue(issues, 'INDEX_ENTRY_ORPHANED', document.relativePath, `index entry has no artifact: ${entry}`);
  }
}

export function validateWikiLinks(
  document: MarkdownDocument,
  identities: Map<string, string>,
  allFiles: Set<string>,
  issues: KnowledgeIssue[],
): void {
  for (const target of wikiTargets(document.content)) {
    const normalized = normalizePath(target).replace(/^\.\//, '').replace(/\.md$/i, '');
    const matchesFile = [...allFiles].some(file => file.replace(/\.md$/i, '') === normalized || file.replace(/\.md$/i, '').endsWith(`/${normalized}`));
    if (!matchesFile && !identities.has(target)) {
      addIssue(issues, 'WIKILINK_MISSING', document.relativePath, `WikiLink target does not exist: ${target}`);
    }
  }
}

function linkedArtifacts(document: MarkdownDocument, root: string): Set<string> {
  const links = new Set<string>();
  for (const rawTarget of markdownTargets(document.content)) {
    const target = normalizeTarget(rawTarget);
    if (!target || isAbsolute(target)) continue;
    const resolved = resolve(dirname(document.absolutePath), target);
    if (resolved.startsWith(`${root}${sep}`)) links.add(normalizePath(relative(root, resolved)));
  }
  return links;
}

function validateGeneratedCatalog(
  catalogPath: string,
  artifacts: string[],
  allFiles: Set<string>,
  issues: KnowledgeIssue[],
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(catalogPath, 'utf8'));
  } catch (error: unknown) {
    addIssue(issues, 'GENERATED_CATALOG_INVALID', 'generated/catalog.json', `invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  const docs = (parsed && typeof parsed === 'object' ? (parsed as { documents?: unknown }).documents : undefined);
  if (!Array.isArray(docs)) {
    addIssue(issues, 'GENERATED_CATALOG_INVALID', 'generated/catalog.json', 'generated catalog must contain a documents array');
    return;
  }
  const paths = new Set(
    docs
      .map(entry => (entry && typeof entry === 'object' ? (entry as { relativePath?: unknown }).relativePath : undefined))
      .filter((value): value is string => typeof value === 'string'),
  );
  for (const artifact of artifacts) {
    if (!paths.has(artifact)) {
      addIssue(issues, 'GENERATED_CATALOG_STALE', 'generated/catalog.json', `active artifact is absent from generated catalog: ${artifact}`);
    }
  }
  for (const entryPath of paths) {
    if (!allFiles.has(entryPath)) {
      addIssue(issues, 'GENERATED_CATALOG_STALE', 'generated/catalog.json', `generated catalog references missing artifact: ${entryPath}`);
    }
  }
}

function validateGeneratedGraph(
  graphPath: string,
  artifacts: string[],
  allFiles: Set<string>,
  issues: KnowledgeIssue[],
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(graphPath, 'utf8'));
  } catch (error: unknown) {
    addIssue(issues, 'GENERATED_GRAPH_INVALID', 'generated/graph.json', `invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  const nodes = (parsed && typeof parsed === 'object' ? (parsed as { nodes?: unknown }).nodes : undefined);
  if (!Array.isArray(nodes)) {
    addIssue(issues, 'GENERATED_GRAPH_INVALID', 'generated/graph.json', 'generated graph must contain a nodes array');
    return;
  }
  const paths = new Set(
    nodes
      .map(entry => (entry && typeof entry === 'object' ? (entry as { path?: unknown }).path : undefined))
      .filter((value): value is string => typeof value === 'string'),
  );
  for (const artifact of artifacts) {
    if (!paths.has(artifact)) {
      addIssue(issues, 'GENERATED_GRAPH_STALE', 'generated/graph.json', `active artifact is absent from generated graph: ${artifact}`);
    }
  }
  for (const nodePath of paths) {
    if (!allFiles.has(nodePath)) {
      addIssue(issues, 'GENERATED_GRAPH_STALE', 'generated/graph.json', `generated graph references missing artifact: ${nodePath}`);
    }
  }
}

function validateGeneratedLexical(
  lexicalPath: string,
  documents: MarkdownDocument[],
  issues: KnowledgeIssue[],
): void {
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(lexicalPath, 'utf8'));
  } catch (error: unknown) {
    addIssue(issues, 'GENERATED_LEXICAL_INVALID', 'generated/lexical-index.json', `invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return;
  }
  const record = parsed && typeof parsed === 'object' && !Array.isArray(parsed)
    ? parsed as Record<string, unknown>
    : null;
  const rawDocs = record?.documents;
  const documentCount = record?.documentCount;
  if (
    !record
    || !rawDocs
    || typeof rawDocs !== 'object'
    || Array.isArray(rawDocs)
    || typeof documentCount !== 'number'
    || !Number.isInteger(documentCount)
    || documentCount < 0
  ) {
    addIssue(issues, 'GENERATED_LEXICAL_INVALID', 'generated/lexical-index.json', 'generated lexical index must declare integer documentCount and documents object');
    return;
  }

  const indexedIds = new Set(Object.keys(rawDocs as Record<string, unknown>));
  if (documentCount !== indexedIds.size) {
    addIssue(
      issues,
      'GENERATED_LEXICAL_INVALID',
      'generated/lexical-index.json',
      `documentCount is ${documentCount}, expected ${indexedIds.size}`,
    );
  }

  const expectedIds = new Set<string>();
  for (const document of documents) {
    if (!LEXICAL_ACTIVE_PREFIXES.some(prefix => document.relativePath.startsWith(prefix))) continue;
    const id = (document.metadata && metadataString(document.metadata, 'id'))
      || basename(document.relativePath, '.md');
    expectedIds.add(id);
  }

  for (const id of expectedIds) {
    if (!indexedIds.has(id)) {
      addIssue(issues, 'GENERATED_LEXICAL_STALE', 'generated/lexical-index.json', `active artifact is absent from generated lexical index: ${id}`);
    }
  }
  for (const id of indexedIds) {
    if (!expectedIds.has(id)) {
      addIssue(issues, 'GENERATED_LEXICAL_STALE', 'generated/lexical-index.json', `generated lexical index references missing artifact: ${id}`);
    }
  }
}

export function validateInventory(documents: MarkdownDocument[], allFiles: Set<string>, root: string, issues: KnowledgeIssue[]): void {
  const index = documents.find(document => document.relativePath === '_index.md');
  const graph = documents.find(document => document.relativePath === '_graph.md');
  const catalogPath = join(root, 'generated', 'catalog.json');
  const graphJsonPath = join(root, 'generated', 'graph.json');
  const lexicalPath = join(root, 'generated', 'lexical-index.json');
  const hasGeneratedCatalog = existsSync(catalogPath);
  const hasGeneratedGraph = existsSync(graphJsonPath);
  const hasGeneratedLexical = existsSync(lexicalPath);
  const artifacts = [...allFiles].filter(file => ACTIVE_PREFIXES.some(prefix => file.startsWith(prefix))).sort();

  if (hasGeneratedCatalog) validateGeneratedCatalog(catalogPath, artifacts, allFiles, issues);
  if (hasGeneratedGraph) validateGeneratedGraph(graphJsonPath, artifacts, allFiles, issues);
  if (hasGeneratedLexical) validateGeneratedLexical(lexicalPath, documents, issues);
  else if (hasGeneratedCatalog || hasGeneratedGraph) {
    addIssue(issues, 'GENERATED_LEXICAL_MISSING', 'generated/lexical-index.json', 'generated lexical index is missing while other generated artifacts exist');
  }

  if (!index && !hasGeneratedCatalog) {
    addIssue(issues, 'INDEX_MISSING', '_index.md', 'knowledge index is required (create _index.md or run compile --apply)');
  }
  if (!graph && !hasGeneratedGraph) {
    addIssue(issues, 'GRAPH_MISSING', '_graph.md', 'knowledge graph is required (create _graph.md or run compile --apply)');
  }

  if (index) {
    const indexLinks = linkedArtifacts(index, root);
    for (const artifact of artifacts) {
      if (!indexLinks.has(artifact)) addIssue(issues, 'INDEX_ARTIFACT_MISSING', '_index.md', `artifact is absent from index: ${artifact}`);
    }
    for (const [label, prefix] of Object.entries(INVENTORY_ROWS)) {
      const expected = artifacts.filter(file => file.startsWith(prefix)).length;
      const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = index.content.match(new RegExp(`^\\|\\s*${escaped}\\s*\\|\\s*(\\d+)\\s*\\|`, 'mi'));
      if (!match) addIssue(issues, 'INDEX_COUNT_MISSING', '_index.md', `missing inventory row: ${label}`);
      else if (Number(match[1]) !== expected) addIssue(issues, 'INDEX_COUNT_STALE', '_index.md', `${label} is ${match[1]}, expected ${expected}`);
    }
    const totalMatch = index.content.match(/^\|\s*\*?\*?Total durable artifacts\*?\*?\s*\|\s*\*?\*?(\d+)\*?\*?\s*\|/mi);
    if (totalMatch && Number(totalMatch[1]) !== artifacts.length) {
      addIssue(issues, 'INDEX_COUNT_STALE', '_index.md', `Total durable artifacts is ${totalMatch[1]}, expected ${artifacts.length}`);
    }
  }

  if (graph) {
    const graphLinks = linkedArtifacts(graph, root);
    for (const artifact of artifacts) {
      if (!graphLinks.has(artifact)) addIssue(issues, 'GRAPH_BACKLINK_MISSING', '_graph.md', `artifact is absent from graph: ${artifact}`);
    }
  }
}
