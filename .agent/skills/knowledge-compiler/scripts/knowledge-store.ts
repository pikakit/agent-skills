import { randomBytes, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { scanForSecrets, scanPath } from './secret-scanner.ts';
import { KnowledgeCompilerError } from './knowledge-types.ts';

const LOCK_FILENAME = '.knowledge.lock';
const DEFAULT_LOCK_TIMEOUT_MS = 5_000;
const DEFAULT_STALE_LOCK_MS = 30_000;
const WINDOWS_RENAME_RETRIES = 6;
const RETRYABLE_RENAME_CODES = new Set(['EPERM', 'EBUSY', 'EACCES']);

export interface PendingWrite {
  path: string;
  content: Buffer | string;
  mustCreate?: boolean;
}

export interface LockOptions {
  timeoutMs?: number;
  staleMs?: number;
}

interface Snapshot {
  path: string;
  bytes: Buffer | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolvePromise => setTimeout(resolvePromise, ms));
}

function isPidConfirmedDead(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (error: unknown) {
    return (error as NodeJS.ErrnoException).code === 'ESRCH';
  }
}

async function isLockStale(lockPath: string, staleMs: number): Promise<boolean> {
  let fileStat;
  try {
    fileStat = await stat(lockPath);
  } catch (error: unknown) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
    return false;
  }
  const now = Date.now();
  if (now - fileStat.mtimeMs > staleMs) return true;

  try {
    const raw = await readFile(lockPath, 'utf8');
    if (!raw.trim()) return false;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const record = parsed as Record<string, unknown>;
    if (typeof record.startedAt === 'string') {
      const startedAt = Date.parse(record.startedAt);
      if (Number.isFinite(startedAt) && now - startedAt > staleMs) return true;
    }
    if (typeof record.pid === 'number' && record.pid !== process.pid && isPidConfirmedDead(record.pid)) {
      return true;
    }
  } catch {
    // Lockfile may still be mid-write by a fresh owner; defer to mtime staleness.
    return false;
  }
  return false;
}

function dedupePathKey(targetPath: string): string {
  return process.platform === 'win32' || process.platform === 'darwin'
    ? targetPath.toLowerCase()
    : targetPath;
}

async function acquireLock(root: string, options: LockOptions = {}): Promise<() => Promise<void>> {
  const lockPath = join(root, LOCK_FILENAME);
  const timeoutMs = options.timeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
  const staleMs = options.staleMs ?? DEFAULT_STALE_LOCK_MS;
  const startedWaiting = Date.now();
  let evictedStale = false;
  let attempt = 0;

  while (true) {
    try {
      const token = randomUUID();
      const handle = await open(lockPath, 'wx');
      try {
        const payload = `${JSON.stringify({ pid: process.pid, token, startedAt: new Date().toISOString() })}\n`;
        await handle.writeFile(payload, 'utf8');
      } finally {
        await handle.close();
      }
      return async () => {
        try {
          const raw = await readFile(lockPath, 'utf8');
          const parsed: unknown = JSON.parse(raw);
          if (
            parsed
            && typeof parsed === 'object'
            && !Array.isArray(parsed)
            && (parsed as Record<string, unknown>).token === token
          ) {
            await rm(lockPath, { force: true }).catch(() => undefined);
          }
        } catch {
          // Lockfile was already removed, evicted, or replaced by another owner.
        }
      };
    } catch (error: unknown) {
      const code = (error as NodeJS.ErrnoException).code;
      const retryable = code === 'EEXIST'
        || (process.platform === 'win32' && (code === 'EPERM' || code === 'EACCES' || code === 'EBUSY'));
      if (!retryable) throw error;

      if (!evictedStale && await isLockStale(lockPath, staleMs)) {
        evictedStale = true;
        const stalePath = join(root, `${LOCK_FILENAME}.stale.${process.pid}.${randomBytes(4).toString('hex')}`);
        try {
          await rename(lockPath, stalePath);
          await rm(stalePath, { force: true }).catch(() => undefined);
        } catch {
          // Another contender already evicted or replaced the stale lock.
        }
        continue;
      }

      const elapsed = Date.now() - startedWaiting;
      if (elapsed >= timeoutMs) {
        throw new KnowledgeCompilerError(
          'ERR_LOCK_TIMEOUT',
          `Timed out after ${timeoutMs}ms waiting for knowledge lock: ${LOCK_FILENAME}`,
          1,
        );
      }

      attempt += 1;
      const baseDelay = Math.min(120, 20 + attempt * 10);
      const jitter = Math.floor(Math.random() * 25);
      await sleep(Math.max(5, Math.min(baseDelay + jitter, timeoutMs - elapsed)));
    }
  }
}

async function renameWithRetry(source: string, target: string): Promise<void> {
  for (let attempt = 1; attempt <= WINDOWS_RENAME_RETRIES; attempt += 1) {
    try {
      await rename(source, target);
      return;
    } catch (error: unknown) {
      const code = (error as NodeJS.ErrnoException).code;
      if (!code || !RETRYABLE_RENAME_CODES.has(code) || attempt === WINDOWS_RENAME_RETRIES) {
        throw error;
      }
      await sleep(15 * attempt + Math.floor(Math.random() * 15));
    }
  }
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
    await renameWithRetry(temporary, target);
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

export interface TransactionSession {
  write: (writes: PendingWrite[]) => Promise<void>;
}

async function validateBatch(root: string, writes: PendingWrite[]): Promise<PendingWrite[]> {
  const normalized = writes.map(write => ({ ...write, path: resolve(write.path) }));
  if (new Set(normalized.map(write => dedupePathKey(write.path))).size !== normalized.length) {
    throw new KnowledgeCompilerError('ERR_DUPLICATE_TARGET', 'A transaction cannot write the same target twice', 2);
  }
  for (const write of normalized) {
    if (!isInside(root, write.path) || write.path === root) {
      throw new KnowledgeCompilerError('ERR_OUTSIDE_ROOT', `Write target escapes knowledge root: ${write.path}`, 2);
    }
    await assertNoSymlink(root, write.path);
    assertCandidateClean(write);
  }
  return normalized;
}

async function commitBatch(
  root: string,
  writes: PendingWrite[],
  snapshots: Snapshot[],
  snapshotKeys: Set<string>,
): Promise<void> {
  if (writes.length === 0) return;
  const normalized = await validateBatch(root, writes);
  for (const write of normalized) {
    if (write.mustCreate) {
      try {
        await lstat(write.path);
        throw new KnowledgeCompilerError('ERR_TARGET_EXISTS', `Immutable target already exists: ${relative(root, write.path)}`, 1);
      } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
  }

  for (const write of normalized) {
    const key = dedupePathKey(write.path);
    if (snapshotKeys.has(key)) continue;
    snapshotKeys.add(key);
    try {
      snapshots.push({ path: write.path, bytes: await readFile(write.path) });
    } catch (error: unknown) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') snapshots.push({ path: write.path, bytes: null });
      else throw error;
    }
  }

  for (const write of normalized) {
    const bytes = typeof write.content === 'string' ? Buffer.from(write.content, 'utf8') : write.content;
    await atomicReplace(write.path, bytes);
  }
  for (const write of normalized) {
    const scan = scanPath(write.path);
    if (scan.errors.length > 0) throw new KnowledgeCompilerError('ERR_SECRET_SCAN', 'Post-write secret scan failed', 2);
    if (scan.violations.length > 0) throw new KnowledgeCompilerError('ERR_SECRET_DETECTED', 'Post-write secret scan found sensitive content', 1);
  }
}

async function restoreOrThrow(snapshots: Snapshot[], originalError: unknown): Promise<never> {
  if (snapshots.length > 0) {
    try {
      await restore(snapshots);
    } catch (rollbackError: unknown) {
      const originalMessage = originalError instanceof Error ? originalError.message : String(originalError);
      const rollbackMessage = rollbackError instanceof Error ? rollbackError.message : String(rollbackError);
      throw new KnowledgeCompilerError(
        'ERR_ROLLBACK_FAILED',
        `Transaction failed (${originalMessage}) and rollback failed (${rollbackMessage})`,
        2,
        { cause: originalError },
      );
    }
  }
  throw originalError;
}

export async function withKnowledgeTransaction<T>(
  knowledgeRoot: string,
  action: (session: TransactionSession) => Promise<T>,
  lockOptions?: LockOptions,
): Promise<T> {
  const root = resolve(knowledgeRoot);
  await mkdir(root, { recursive: true });
  const releaseLock = await acquireLock(root, lockOptions);
  const snapshots: Snapshot[] = [];
  const snapshotKeys = new Set<string>();
  const session: TransactionSession = {
    write: writes => commitBatch(root, writes, snapshots, snapshotKeys),
  };

  try {
    return await action(session);
  } catch (error: unknown) {
    return await restoreOrThrow(snapshots, error);
  } finally {
    await releaseLock();
  }
}

export async function writeTransaction(
  knowledgeRoot: string,
  writes: PendingWrite[],
  postWriteCheck?: () => Promise<void>,
  lockOptions?: LockOptions,
): Promise<void> {
  const root = resolve(knowledgeRoot);
  const normalized = await validateBatch(root, writes);
  await withKnowledgeTransaction(
    root,
    async session => {
      await session.write(normalized);
      await postWriteCheck?.();
    },
    lockOptions,
  );
}
