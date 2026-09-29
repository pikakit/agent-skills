import { readFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { normalizePath, resolveKnowledgeRoot } from './knowledge-documents.ts';
import { assertCandidateClean, writeTransaction, type PendingWrite } from './knowledge-store.ts';
import { buildKnowledgeIndexFromRoot, generatedKnowledgeArtifacts } from './retrieval/indexer.ts';
import type { KnowledgeIndex } from './retrieval/types.ts';
import type { OperationResult } from './knowledge-types.ts';

const GENERATED_FILES = ['catalog.json', 'graph.json', 'lexical-index.json'] as const;

export async function compileKnowledge(projectRoot: string): Promise<KnowledgeIndex> {
  return buildKnowledgeIndexFromRoot(resolveKnowledgeRoot(projectRoot));
}

function generatedWrites(projectRoot: string, index: KnowledgeIndex): PendingWrite[] {
  const directory = join(resolveKnowledgeRoot(projectRoot), 'generated');
  const artifacts = generatedKnowledgeArtifacts(index);
  const values = [artifacts.catalog, artifacts.graph, artifacts.lexicalIndex];
  return GENERATED_FILES.map((file, index) => ({
    path: join(directory, file),
    content: `${JSON.stringify(values[index], null, 2)}\n`,
  }));
}

async function differs(path: string, content: Buffer | string): Promise<boolean> {
  try {
    return !(await readFile(path)).equals(typeof content === 'string' ? Buffer.from(content) : content);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return true;
    throw error;
  }
}

export async function compileKnowledgeArtifacts(options: {
  projectRoot: string;
  apply?: boolean;
  check?: boolean;
}): Promise<OperationResult> {
  const index = await compileKnowledge(options.projectRoot);
  const writes = generatedWrites(options.projectRoot, index);
  for (const write of writes) assertCandidateClean(write);
  const stale = (await Promise.all(writes.map(write => differs(write.path, write.content))))
    .map((changed, index) => changed ? normalizePath(relative(options.projectRoot, writes[index]!.path)) : null)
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
  const writes = generatedWrites(projectRoot, index);
  const stale = (await Promise.all(writes.map(write => differs(write.path, write.content)))).filter(Boolean).length;
  const counts: Record<string, number> = {};
  for (const document of index.documents) counts[document.kind] = (counts[document.kind] ?? 0) + 1;
  return {
    status: 'passed', operation: 'status', changed: stale > 0,
    details: { entries: index.documents.length, edges: index.graph.edges.length, stale_generated_files: stale, counts },
  };
}
