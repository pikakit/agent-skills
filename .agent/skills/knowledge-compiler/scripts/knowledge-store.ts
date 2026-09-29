import { randomBytes } from 'node:crypto';
import { lstat, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, relative, resolve, sep } from 'node:path';
import { scanForSecrets, scanPath } from './secret-scanner.ts';
import { KnowledgeCompilerError } from './knowledge-types.ts';

export interface PendingWrite {
  path: string;
  content: Buffer | string;
  mustCreate?: boolean;
}

interface Snapshot {
  path: string;
  bytes: Buffer | null;
}

function isInside(root: string, target: string): boolean {
  const rel = relative(root, target);
  return rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel));
}

async function assertNoSymlink(root: string, target: string): Promise<void> {
  try {
    if ((await lstat(root)).isSymbolicLink()) {
      throw new KnowledgeCompilerError('ERR_SYMLINK_TARGET', 'Refusing symbolic-link knowledge root', 2);
    }
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
  const rel = relative(root, target);
  let cursor = root;
  for (const segment of rel.split(sep).filter(Boolean)) {
    cursor = resolve(cursor, segment);
    try {
      if ((await lstat(cursor)).isSymbolicLink()) {
        throw new KnowledgeCompilerError('ERR_SYMLINK_TARGET', `Refusing symbolic-link write target: ${relative(root, cursor)}`, 2);
      }
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
      throw error;
    }
  }
}

export function assertCandidateClean(write: PendingWrite): void {
  const content = typeof write.content === 'string' ? write.content : write.content.toString('utf8');
  const scan = scanForSecrets(content, write.path);
  if (scan.found) {
    const locations = scan.violations.map(item => `${item.type}:${item.line}`).join(', ');
    throw new KnowledgeCompilerError('ERR_SECRET_DETECTED', `Secret scan blocked candidate content (${locations})`, 1);
  }
}

async function atomicReplace(target: string, bytes: Buffer): Promise<void> {
  await mkdir(dirname(target), { recursive: true });
  const temporary = `${target}.${process.pid}.${randomBytes(6).toString('hex')}.tmp`;
  try {
    await writeFile(temporary, bytes, { flag: 'wx' });
    await rename(temporary, target);
  } finally {
    await rm(temporary, { force: true }).catch(() => undefined);
  }
}

async function restore(snapshots: Snapshot[]): Promise<void> {
  const failures: string[] = [];
  for (const snapshot of [...snapshots].reverse()) {
    try {
      if (snapshot.bytes === null) await rm(snapshot.path, { force: true });
      else await atomicReplace(snapshot.path, snapshot.bytes);
    } catch (error: unknown) {
      failures.push(`${snapshot.path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failures.length > 0) throw new KnowledgeCompilerError('ERR_ROLLBACK_FAILED', failures.join('; '), 2);
}

export async function writeTransaction(
  knowledgeRoot: string,
  writes: PendingWrite[],
  postWriteCheck?: () => Promise<void>,
): Promise<void> {
  const root = resolve(knowledgeRoot);
  const normalized = writes.map(write => ({ ...write, path: resolve(write.path) }));
  if (new Set(normalized.map(write => write.path)).size !== normalized.length) {
    throw new KnowledgeCompilerError('ERR_DUPLICATE_TARGET', 'A transaction cannot write the same target twice', 2);
  }
  for (const write of normalized) {
    if (!isInside(root, write.path) || write.path === root) {
      throw new KnowledgeCompilerError('ERR_OUTSIDE_ROOT', `Write target escapes knowledge root: ${write.path}`, 2);
    }
    await assertNoSymlink(root, write.path);
    assertCandidateClean(write);
    if (write.mustCreate) {
      try {
        await lstat(write.path);
        throw new KnowledgeCompilerError('ERR_TARGET_EXISTS', `Immutable target already exists: ${relative(root, write.path)}`, 1);
      } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }

  const snapshots: Snapshot[] = [];
  for (const write of normalized) {
    try {
      snapshots.push({ path: write.path, bytes: await readFile(write.path) });
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') snapshots.push({ path: write.path, bytes: null });
      else throw error;
    }
  }

  try {
    for (const write of normalized) {
      const bytes = typeof write.content === 'string' ? Buffer.from(write.content, 'utf8') : write.content;
      await atomicReplace(write.path, bytes);
    }
    for (const write of normalized) {
      const scan = scanPath(write.path);
      if (scan.errors.length > 0) throw new KnowledgeCompilerError('ERR_SECRET_SCAN', 'Post-write secret scan failed', 2);
      if (scan.violations.length > 0) throw new KnowledgeCompilerError('ERR_SECRET_DETECTED', 'Post-write secret scan found sensitive content', 1);
    }
    await postWriteCheck?.();
  } catch (error: unknown) {
    try {
      await restore(snapshots);
    } catch (rollbackError: unknown) {
      throw rollbackError;
    }
    throw error;
  }
}
