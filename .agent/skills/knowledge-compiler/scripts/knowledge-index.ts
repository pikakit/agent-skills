import { readFile } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { normalizePath, resolveKnowledgeRoot } from './knowledge-documents.ts';
import { assertCandidateClean, writeTransaction, type PendingWrite } from './knowledge-store.ts';
import { buildKnowledgeIndexFromRoot, serializeCompiledArtifacts } from './retrieval/indexer.ts';
import type { KnowledgeDocument, KnowledgeIndex } from './retrieval/types.ts';
import type { OperationResult } from './knowledge-types.ts';

const GENERATED_FILES = ['catalog.json', 'graph.json', 'lexical-index.json'] as const;
const INVENTORY_ROWS = {
  Decisions: 'decisions/',
  Concepts: 'concepts/',
  Gotchas: 'gotchas/',
  Signals: 'signals/',
  Playbooks: 'playbooks/',
  Invariants: 'invariants/',
} as const;
const ACTIVE_PREFIXES = Object.values(INVENTORY_ROWS);
const PRUNABLE_PREFIXES = [...ACTIVE_PREFIXES, 'archive/', 'adr/', 'raw-signals/'] as const;
const EMPTY_SECTION_PLACEHOLDER = /^\s*No active artifacts yet\.\s*Empty categories are not counted as knowledge\.\s*$/i;
const INLINE_STATUS_LINK_RE = /(\[[^\]]*\]\(([^)]+)\))(\s*(?:\((?:decision|concept|gotcha|playbook|invariant|signal),\s*(observed|reproduced|verified|accepted|proposed|superseded)\)|[—–-]\s*(observed|reproduced|verified|accepted|proposed|superseded)\b))/gi;
const KIND_SECTION_LABEL: Record<string, keyof typeof INVENTORY_ROWS> = {
  decision: 'Decisions',
  concept: 'Concepts',
  gotcha: 'Gotchas',
  signal: 'Signals',
  playbook: 'Playbooks',
  invariant: 'Invariants',
};

export async function compileKnowledge(projectRoot: string): Promise<KnowledgeIndex> {
  return buildKnowledgeIndexFromRoot(resolveKnowledgeRoot(projectRoot));
}

function generatedWrites(projectRoot: string, index: KnowledgeIndex): PendingWrite[] {
  const directory = join(resolveKnowledgeRoot(projectRoot), 'generated');
  const artifacts = serializeCompiledArtifacts(index);
  const values = [artifacts.catalog, artifacts.graph, artifacts.lexicalIndex];
  return GENERATED_FILES.map((file, idx) => ({
    path: join(directory, file),
    content: values[idx]!,
  }));
}

function resolveMarkdownTarget(rawTarget: string, knowledgeRoot: string): string | null {
  const raw = rawTarget.trim();
  const cleaned = raw.startsWith('<') && raw.includes('>')
    ? raw.slice(1, raw.indexOf('>'))
    : raw.split(/\s+["']/)[0] ?? '';
  const withoutFragment = cleaned.split('#', 1)[0] ?? '';
  if (!withoutFragment || /^[a-z][a-z0-9+.-]*:/i.test(withoutFragment) || withoutFragment.startsWith('//')) return null;
  let decoded = withoutFragment;
  try {
    decoded = decodeURIComponent(withoutFragment.replace(/^<|>$/g, ''));
  } catch {
    decoded = withoutFragment;
  }
  if (isAbsolute(decoded)) return null;
  const resolved = resolve(knowledgeRoot, decoded);
  return resolved.startsWith(`${knowledgeRoot}${sep}`)
    ? normalizePath(relative(knowledgeRoot, resolved))
    : null;
}

function extractLinkedArtifacts(content: string, knowledgeRoot: string): Set<string> {
  const links = new Set<string>();
  const withoutFences = content.replace(/```[\s\S]*?```/g, '');
  for (const match of withoutFences.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
    const resolved = resolveMarkdownTarget(match[1] ?? '', knowledgeRoot);
    if (resolved) links.add(resolved);
  }
  return links;
}

function extractLineArtifactLinks(line: string, knowledgeRoot: string): string[] {
  const links: string[] = [];
  for (const match of line.matchAll(/!?\[[^\]]*\]\(([^)]+)\)/g)) {
    const resolved = resolveMarkdownTarget(match[1] ?? '', knowledgeRoot);
    if (resolved) links.push(resolved);
  }
  return links;
}

function pruneAndSyncStatusLines(
  lines: string[],
  knowledgeRoot: string,
  knownByPath: Map<string, KnowledgeDocument>,
): string[] {
  const result: string[] = [];
  let inFence = false;
  let prunedAny = false;

  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      result.push(line);
      continue;
    }
    if (inFence) {
      result.push(line);
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      const links = extractLineArtifactLinks(line, knowledgeRoot);
      const hasMissingArtifact = links.some(target =>
        PRUNABLE_PREFIXES.some(prefix => target.startsWith(prefix)) && !knownByPath.has(target),
      );
      if (hasMissingArtifact) {
        prunedAny = true;
        continue;
      }
      const updatedLine = line.replace(
        INLINE_STATUS_LINK_RE,
        (full, linkPart: string, rawTarget: string, suffix: string, parenStatus?: string, dashStatus?: string) => {
          const resolvedRel = resolveMarkdownTarget(rawTarget, knowledgeRoot);
          const doc = resolvedRel ? knownByPath.get(resolvedRel) : undefined;
          if (!doc || doc.status === 'unknown') return full;
          const currentStatus = (parenStatus ?? dashStatus ?? '').toLowerCase();
          if (!currentStatus || currentStatus === doc.status) return full;
          const updatedSuffix = parenStatus
            ? suffix.replace(new RegExp(`(,\\s*)${parenStatus}(\\))`, 'i'), `$1${doc.status}$2`)
            : suffix.replace(new RegExp(`([—–-]\\s*)${dashStatus}\\b`, 'i'), `$1${doc.status}`);
          return `${linkPart}${updatedSuffix}`;
        },
      );
      result.push(updatedLine);
      continue;
    }
    result.push(line);
  }

  if (!prunedAny) return result;
  const cleaned: string[] = [];
  for (const line of result) {
    if (line.trim() === '' && cleaned.length > 0 && cleaned[cleaned.length - 1]!.trim() === '') continue;
    cleaned.push(line);
  }
  return cleaned;
}

function activeDocuments(index: KnowledgeIndex): KnowledgeDocument[] {
  return index.documents
    .filter(doc => ACTIVE_PREFIXES.some(prefix => doc.relativePath.startsWith(prefix)))
    .sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}

function insertBulletsIntoSection(lines: string[], headingIndex: number, bullets: string[]): string[] {
  let sectionEnd = lines.length;
  for (let i = headingIndex + 1; i < lines.length; i++) {
    if (/^#{1,3}\s+/.test(lines[i]!)) {
      sectionEnd = i;
      break;
    }
  }
  const hadTrailingNewline = sectionEnd === lines.length && lines.length > 0 && lines[lines.length - 1] === '';
  const sectionBody = lines.slice(headingIndex + 1, sectionEnd)
    .filter(line => !EMPTY_SECTION_PLACEHOLDER.test(line));
  while (sectionBody.length > 0 && sectionBody[0]!.trim() === '') sectionBody.shift();
  while (sectionBody.length > 0 && sectionBody[sectionBody.length - 1]!.trim() === '') sectionBody.pop();

  const updatedBody: string[] = [''];
  if (sectionBody.length > 0) {
    updatedBody.push(...sectionBody);
    const lastLine = sectionBody[sectionBody.length - 1]!.trim();
    if (!lastLine.startsWith('- ') && !lastLine.startsWith('* ')) updatedBody.push('');
  }
  updatedBody.push(...bullets);
  if (sectionEnd < lines.length || hadTrailingNewline) updatedBody.push('');

  return [...lines.slice(0, headingIndex + 1), ...updatedBody, ...lines.slice(sectionEnd)];
}

async function syncIndexMarkdown(knowledgeRoot: string, index: KnowledgeIndex): Promise<PendingWrite | null> {
  const indexPath = join(knowledgeRoot, '_index.md');
  let raw: string;
  try {
    raw = await readFile(indexPath, 'utf8');
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const normalized = raw.replace(/\r\n/g, '\n');
  const active = activeDocuments(index);
  const knownByPath = new Map(index.documents.map(doc => [doc.relativePath, doc]));

  let lines = pruneAndSyncStatusLines(normalized.split('\n'), knowledgeRoot, knownByPath);
  const existingLinks = extractLinkedArtifacts(lines.join('\n'), knowledgeRoot);
  const missing = active.filter(doc => !existingLinks.has(doc.relativePath));

  if (missing.length > 0) {
    const byLabel = new Map<string, KnowledgeDocument[]>();
    for (const doc of missing) {
      const label = KIND_SECTION_LABEL[doc.kind] ?? 'Signals';
      const bucket = byLabel.get(label) ?? [];
      bucket.push(doc);
      byLabel.set(label, bucket);
    }
    const fallbackDocs: KnowledgeDocument[] = [];
    for (const [label, docs] of byLabel) {
      const bullets = docs.map(doc => `- [${doc.id}: ${doc.title}](${doc.relativePath}) — ${doc.status}`);
      const exactRe = new RegExp(`^###\\s+${label}\\s*$`, 'i');
      const combinedRe = new RegExp(`^###\\s+.*\\b${label}\\b`, 'i');
      let headingIdx = lines.findIndex(line => exactRe.test(line));
      if (headingIdx < 0) headingIdx = lines.findIndex(line => combinedRe.test(line));
      if (headingIdx >= 0) lines = insertBulletsIntoSection(lines, headingIdx, bullets);
      else fallbackDocs.push(...docs);
    }
    if (fallbackDocs.length > 0) {
      const bullets = fallbackDocs
        .sort((left, right) => left.relativePath.localeCompare(right.relativePath))
        .map(doc => `- [${doc.id}: ${doc.title}](${doc.relativePath}) — ${doc.status}`);
      let insertAt = lines.findIndex(line => /^##\s+Inventory\b/i.test(line) || /^\|\s*Kind\s*\|/i.test(line));
      if (insertAt < 0) insertAt = lines.length;
      while (insertAt > 0 && lines[insertAt - 1]!.trim() === '') insertAt--;
      const needsBlank = insertAt > 0
        && !lines[insertAt - 1]!.trim().startsWith('- ')
        && !lines[insertAt - 1]!.trim().startsWith('* ');
      lines = [...lines.slice(0, insertAt), ...(needsBlank ? [''] : []), ...bullets, ...lines.slice(insertAt)];
    }
  }

  let updated = lines.join('\n');
  for (const [label, prefix] of Object.entries(INVENTORY_ROWS)) {
    const expected = active.filter(doc => doc.relativePath.startsWith(prefix)).length;
    const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    updated = updated.replace(new RegExp(`^(\\|\\s*${escaped}\\s*\\|\\s*)\\d+(\\s*\\|)`, 'mi'), `$1${expected}$2`);
  }
  updated = updated.replace(
    /^(\|\s*\*\*Total durable artifacts\*\*\s*\|\s*\*\*)\d+(\*\*\s*\|)/mi,
    `$1${active.length}$2`,
  );

  const rendered = eol === '\r\n' ? updated.replace(/\n/g, '\r\n') : updated;
  return rendered === raw ? null : { path: indexPath, content: rendered };
}

async function syncGraphMarkdown(knowledgeRoot: string, index: KnowledgeIndex): Promise<PendingWrite | null> {
  const graphPath = join(knowledgeRoot, '_graph.md');
  let raw: string;
  try {
    raw = await readFile(graphPath, 'utf8');
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  }
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const normalized = raw.replace(/\r\n/g, '\n');
  const active = activeDocuments(index);
  const knownByPath = new Map(index.documents.map(doc => [doc.relativePath, doc]));

  let lines = pruneAndSyncStatusLines(normalized.split('\n'), knowledgeRoot, knownByPath);
  const existingLinks = extractLinkedArtifacts(lines.join('\n'), knowledgeRoot);
  const missing = active.filter(doc => !existingLinks.has(doc.relativePath));

  if (missing.length > 0) {
    const bullets = missing.map(doc => `- [${doc.id}: ${doc.title}](${doc.relativePath}) (${doc.kind}, ${doc.status}).`);
    const compiledIdx = lines.findIndex(line => /^##\s+Compiled Relationships\s*$/i.test(line));
    if (compiledIdx >= 0) {
      lines = insertBulletsIntoSection(lines, compiledIdx, bullets);
    } else {
      const boundaryIdx = lines.findIndex(line => /^##\s+Retrieval Boundary\s*$/i.test(line));
      if (boundaryIdx >= 0) {
        lines = [
          ...lines.slice(0, boundaryIdx),
          '## Compiled Relationships',
          '',
          ...bullets,
          '',
          ...lines.slice(boundaryIdx),
        ];
      } else {
        while (lines.length > 0 && lines[lines.length - 1]!.trim() === '') lines.pop();
        lines = [...lines, '', '## Compiled Relationships', '', ...bullets, ''];
      }
    }
  }
  const updated = lines.join('\n');
  const rendered = eol === '\r\n' ? updated.replace(/\n/g, '\r\n') : updated;
  return rendered === raw ? null : { path: graphPath, content: rendered };
}

async function compileWrites(projectRoot: string, index: KnowledgeIndex): Promise<PendingWrite[]> {
  const knowledgeRoot = resolveKnowledgeRoot(projectRoot);
  const writes = generatedWrites(projectRoot, index);
  const indexWrite = await syncIndexMarkdown(knowledgeRoot, index);
  const graphWrite = await syncGraphMarkdown(knowledgeRoot, index);
  if (indexWrite) writes.push(indexWrite);
  if (graphWrite) writes.push(graphWrite);
  return writes;
}

function normalizeEol(value: string): string {
  return value.replace(/\r\n/g, '\n');
}

async function differs(path: string, content: Buffer | string): Promise<boolean> {
  try {
    const existing = await readFile(path);
    if (typeof content === 'string') {
      return normalizeEol(existing.toString('utf8')) !== normalizeEol(content);
    }
    return !existing.equals(content);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return true;
    throw error;
  }
}

export async function prepareCompiledWrites(projectRoot: string): Promise<{
  index: KnowledgeIndex;
  writes: PendingWrite[];
  changedWrites: PendingWrite[];
}> {
  const index = await compileKnowledge(projectRoot);
  const writes = await compileWrites(projectRoot, index);
  for (const write of writes) assertCandidateClean(write);
  const diffFlags = await Promise.all(writes.map(write => differs(write.path, write.content)));
  const changedWrites = writes.filter((_, idx) => diffFlags[idx]);
  return { index, writes, changedWrites };
}

export async function compileKnowledgeArtifacts(options: {
  projectRoot: string;
  apply?: boolean;
  check?: boolean;
}): Promise<OperationResult> {
  const index = await compileKnowledge(options.projectRoot);
  const writes = await compileWrites(options.projectRoot, index);
  for (const write of writes) assertCandidateClean(write);
  const stale = (await Promise.all(writes.map(write => differs(write.path, write.content))))
    .map((changed, idx) => changed ? normalizePath(relative(options.projectRoot, writes[idx]!.path)) : null)
    .filter((item): item is string => item !== null);
  if (options.check && stale.length > 0) {
    return {
      status: 'failed', operation: 'compile', applied: false, changed: true,
      code: 'ERR_GENERATED_STALE', message: 'Generated knowledge artifacts are stale', files: stale,
    };
  }
  if (options.apply && stale.length > 0) {
    await writeTransaction(resolveKnowledgeRoot(options.projectRoot), writes);
  }
  return {
    status: 'passed', operation: 'compile', applied: Boolean(options.apply), changed: stale.length > 0,
    files: stale, details: { entries: index.documents.length, edges: index.graph.edges.length },
  };
}

export async function knowledgeStatus(projectRoot: string): Promise<OperationResult> {
  const index = await compileKnowledge(projectRoot);
  const writes = await compileWrites(projectRoot, index);
  const stale = (await Promise.all(writes.map(write => differs(write.path, write.content)))).filter(Boolean).length;
  const counts: Record<string, number> = {};
  for (const document of index.documents) counts[document.kind] = (counts[document.kind] ?? 0) + 1;
  return {
    status: 'passed', operation: 'status', changed: stale > 0,
    details: { entries: index.documents.length, edges: index.graph.edges.length, stale_generated_files: stale, counts },
  };
}
