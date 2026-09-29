import { lstat, readFile, readdir } from 'node:fs/promises';
import { extname, join, relative, resolve, sep } from 'node:path';
import { parse } from 'yaml';
import { KnowledgeCompilerError } from './knowledge-types.ts';

const SOURCE_DIRECTORIES = ['concepts', 'gotchas', 'playbooks', 'invariants'];

export interface SourceDocument {
  path: string;
  relativePath: string;
  metadata: Record<string, unknown>;
  body: string;
}

export function normalizePath(value: string): string {
  return value.split(sep).join('/');
}

export function resolveKnowledgeRoot(projectRoot: string): string {
  return resolve(projectRoot, '.agent', 'knowledge');
}

export function stringValue(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

export function valueArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  return value === undefined || value === null || value === '' ? [] : [value];
}

export function firstHeading(body: string): string {
  return body.match(/^#\s+(.+)$/m)?.[1]?.trim() ?? '';
}

function parseMarkdown(content: string, file: string): { metadata: Record<string, unknown>; body: string } {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) throw new KnowledgeCompilerError('ERR_METADATA_MISSING', `Missing frontmatter: ${file}`, 1);
  let metadata: unknown;
  try {
    metadata = parse(match[1] ?? '');
  } catch (error: unknown) {
    throw new KnowledgeCompilerError('ERR_METADATA_INVALID', `Invalid frontmatter in ${file}: ${error instanceof Error ? error.message : String(error)}`, 1);
  }
  if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new KnowledgeCompilerError('ERR_METADATA_INVALID', `Frontmatter must be a mapping: ${file}`, 1);
  }
  return { metadata: metadata as Record<string, unknown>, body: content.slice(match[0].length) };
}

async function walkMarkdown(directory: string, root: string): Promise<SourceDocument[]> {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const documents: SourceDocument[] = [];
  for (const entry of entries.sort((left, right) => left.name.localeCompare(right.name))) {
    const path = join(directory, entry.name);
    if (entry.isSymbolicLink()) continue;
    if (entry.isDirectory()) documents.push(...await walkMarkdown(path, root));
    else if (entry.isFile() && extname(entry.name).toLowerCase() === '.md') {
      const parsed = parseMarkdown(await readFile(path, 'utf8'), path);
      documents.push({ path, relativePath: normalizePath(relative(root, path)), ...parsed });
    }
  }
  return documents;
}

async function hasDirectory(root: string, name: string): Promise<boolean> {
  try {
    return (await lstat(join(root, name))).isDirectory();
  } catch {
    return false;
  }
}

export async function sourceDocuments(root: string): Promise<SourceDocument[]> {
  const signalDirectory = await hasDirectory(root, 'signals') ? 'signals' : 'raw-signals';
  const decisionDirectory = await hasDirectory(root, 'decisions') ? 'decisions' : 'adr';
  const directories = [...SOURCE_DIRECTORIES, signalDirectory, decisionDirectory];
  const nested = await Promise.all(directories.map(directory => walkMarkdown(join(root, directory), root)));
  return nested.flat().sort((left, right) => left.relativePath.localeCompare(right.relativePath));
}
