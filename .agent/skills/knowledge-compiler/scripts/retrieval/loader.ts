import { createHash } from 'node:crypto';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { basename, extname, isAbsolute, relative, resolve, sep } from 'node:path';
import { parseDocument } from 'yaml';
import type {
  EvidenceSummary,
  KnowledgeCondition,
  KnowledgeDocument,
  KnowledgeKind,
  KnowledgeScope,
  KnowledgeStatus,
} from './types.ts';
import { KnowledgeRetrievalError } from './types.ts';

const CONTENT_DIRECTORIES = new Set([
  'adr', 'decisions', 'concepts', 'gotchas', 'playbooks', 'invariants', 'raw-signals', 'signals',
]);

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

function section(body: string, names: string[]): string | undefined {
  const escaped = names.map(name => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const match = body.match(new RegExp(`^#{2,3}\\s+(?:${escaped})\\s*$([\\s\\S]*?)(?=^#{1,3}\\s+|$)`, 'im'));
  if (!match) return undefined;
  const paragraph = match[1]
    .replace(/```[\s\S]*?```/g, '')
    .split(/\r?\n\s*\r?\n/)
    .map(value => value.replace(/^[-*>\s]+/gm, ' ').replace(/\s+/g, ' ').trim())
    .find(Boolean);
  return paragraph || undefined;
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
  if (['observed', 'reproduced', 'verified', 'accepted', 'proposed', 'superseded'].includes(status)) return status as KnowledgeStatus;
  if (kind === 'signal') return 'observed';
  if (kind === 'gotcha') return 'reproduced';
  return 'unknown';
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
  const match = content.match(/^---\s*\r?\n([\s\S]*?)\r?\n---\s*\r?\n([\s\S]*)$/);
  if (!match) throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `${relativePath}: missing YAML frontmatter`);
  const yaml = parseDocument(match[1]);
  if (yaml.errors.length > 0) {
    throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `${relativePath}: invalid YAML frontmatter: ${yaml.errors[0]?.message ?? 'unknown error'}`);
  }
  const metadata = asRecord(yaml.toJS());
  if (!metadata) throw new KnowledgeRetrievalError('ERR_KNOWLEDGE_LOAD', `${relativePath}: frontmatter must be a mapping`);
  const body = match[2].replace(/\r\n/g, '\n').trim();
  const heading = body.match(/^#\s+(.+)$/m)?.[1]?.trim();
  const title = String(metadata.title ?? heading ?? basename(relativePath, extname(relativePath))).trim();
  const kind = inferKind(relativePath, metadata);
  const id = String(metadata.id ?? basename(relativePath, extname(relativePath))).trim();
  const claim = String(metadata.claim ?? section(body, ['Summary', 'Decision', 'Problem']) ?? title).replace(/\s+/g, ' ').trim();
  const action = section(body, ['Action', 'Solution', 'Decision', 'Procedure', 'Guidance']);
  const confidence = String(metadata.confidence ?? 'unknown').toLowerCase();
  const interval = Number(metadata.review_interval_days);

  return {
    id,
    kind,
    status: inferStatus(kind, metadata),
    relativePath,
    title,
    claim,
    action,
    scope: normalizeScope(metadata.scope),
    validWhen: conditions(metadata.valid_when),
    evidence: evidence(metadata.evidence),
    confidence: confidence === 'low' || confidence === 'medium' || confidence === 'high' ? confidence : 'unknown',
    lastVerified: typeof metadata.last_verified === 'string'
      ? metadata.last_verified
      : typeof metadata.last_reviewed === 'string' ? metadata.last_reviewed : undefined,
    reviewIntervalDays: Number.isInteger(interval) && interval > 0 ? interval : undefined,
    supersedes: strings(metadata.supersedes),
    related: strings(metadata.related),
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
