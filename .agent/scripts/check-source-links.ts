#!/usr/bin/env node

import { readFileSync, realpathSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverRuleFiles, discoverSkillDocuments, parseMarkdown } from './utils/skill-docs.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SKILLS = resolve(ROOT, '.agent/skills');
const TIMEOUT_MS = 15_000;
const CONCURRENCY = 6;
const PER_HOST_DELAY_MS = 300;
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 1_000;
const MAX_RETRY_DELAY_MS = 15_000;
const USER_AGENT = 'PikaKit-source-audit/1.0';
const HEAD_FALLBACK_STATUSES = new Set([400, 403, 404, 405, 501]);
const RETRYABLE_STATUSES = new Set([429, 503]);

export type LinkStatus = 'ok' | 'dead' | 'rate_limited';

export interface LinkCheckResult {
  url: string;
  status: LinkStatus;
  httpStatus?: number;
  attempts: number;
  detail: string;
}

class HostRateLimiter {
  private readonly hostLocks = new Map<string, Promise<void>>();
  private readonly hostNextAllowedAt = new Map<string, number>();

  async schedule<T>(host: string, minDelayMs: number, task: () => Promise<T>): Promise<T> {
    const previous = this.hostLocks.get(host) ?? Promise.resolve();
    let release!: () => void;
    const current = new Promise<void>(resolveLock => {
      release = resolveLock;
    });
    const chained = previous.then(() => current);
    this.hostLocks.set(host, chained);

    await previous;
    try {
      const waitMs = (this.hostNextAllowedAt.get(host) ?? 0) - Date.now();
      if (waitMs > 0) await sleep(waitMs);
      const result = await task();
      const nextFloor = Date.now() + minDelayMs;
      this.hostNextAllowedAt.set(host, Math.max(this.hostNextAllowedAt.get(host) ?? 0, nextFloor));
      return result;
    } finally {
      release();
      if (this.hostLocks.get(host) === chained) this.hostLocks.delete(host);
    }
  }

  pushBack(host: string, delayMs: number): void {
    const target = Date.now() + delayMs;
    this.hostNextAllowedAt.set(host, Math.max(this.hostNextAllowedAt.get(host) ?? 0, target));
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise(resolveTimer => setTimeout(resolveTimer, ms));
}

export function parseRetryAfter(headerValue: string | null, nowMs = Date.now()): number | null {
  if (!headerValue) return null;
  const trimmed = headerValue.trim();
  if (/^\d+$/.test(trimmed)) {
    return Math.min(Math.max(0, Number.parseInt(trimmed, 10) * 1_000), MAX_RETRY_DELAY_MS);
  }
  const timestamp = Date.parse(trimmed);
  if (Number.isFinite(timestamp)) {
    return Math.min(Math.max(0, timestamp - nowMs), MAX_RETRY_DELAY_MS);
  }
  return null;
}

function computeRetryDelay(attempt: number, retryAfterHeader: string | null): number {
  const fromHeader = parseRetryAfter(retryAfterHeader);
  if (fromHeader !== null && fromHeader > 0) return fromHeader;
  return Math.min(BASE_BACKOFF_MS * (2 ** attempt), MAX_RETRY_DELAY_MS);
}

function collectUrls(): string[] {
  const urls = new Set<string>();
  for (const skill of discoverSkillDocuments(SKILLS)) {
    for (const rule of discoverRuleFiles(skill.directory)) {
      const metadata = parseMarkdown(readFileSync(rule, 'utf8'), rule).frontmatter;
      if (!Array.isArray(metadata.sources)) continue;
      for (const source of metadata.sources) {
        if (typeof source === 'object' && source !== null && typeof (source as { url?: unknown }).url === 'string') {
          urls.add((source as { url: string }).url);
        }
      }
    }
  }
  return [...urls].sort();
}

function interleaveByHost(urls: string[]): string[] {
  const buckets = new Map<string, string[]>();
  for (const url of urls) {
    const host = new URL(url).hostname.toLowerCase();
    const list = buckets.get(host) ?? [];
    list.push(url);
    buckets.set(host, list);
  }
  const orderedBuckets = [...buckets.values()].sort((a, b) => b.length - a.length);
  const interleaved: string[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const bucket of orderedBuckets) {
      const next = bucket.shift();
      if (next !== undefined) {
        interleaved.push(next);
        added = true;
      }
    }
  }
  return interleaved;
}

async function fetchOnce(url: string, method: 'HEAD' | 'GET'): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, {
      method,
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': USER_AGENT },
    });
  } finally {
    clearTimeout(timeout);
  }
}

async function drainBody(response: Response): Promise<void> {
  try {
    await response.body?.cancel();
  } catch {
    // Ignore body cancellation errors on closed streams.
  }
}

export async function checkUrl(url: string, limiter = new HostRateLimiter()): Promise<LinkCheckResult> {
  const host = new URL(url).hostname.toLowerCase();
  let method: 'HEAD' | 'GET' = 'HEAD';
  let lastStatus: number | undefined;
  let lastDetail = 'unknown error';

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const response = await limiter.schedule(host, PER_HOST_DELAY_MS, () => fetchOnce(url, method));
      lastStatus = response.status;
      const retryAfter = response.headers.get('retry-after');
      await drainBody(response);

      if (response.ok) {
        return { url, status: 'ok', httpStatus: response.status, attempts: attempt + 1, detail: `HTTP ${response.status}` };
      }

      if (method === 'HEAD' && HEAD_FALLBACK_STATUSES.has(response.status)) {
        const getResponse = await limiter.schedule(host, PER_HOST_DELAY_MS, () => fetchOnce(url, 'GET'));
        lastStatus = getResponse.status;
        const getRetryAfter = getResponse.headers.get('retry-after');
        await drainBody(getResponse);

        if (getResponse.ok) {
          return { url, status: 'ok', httpStatus: getResponse.status, attempts: attempt + 1, detail: `HTTP ${getResponse.status} (GET fallback)` };
        }
        if (RETRYABLE_STATUSES.has(getResponse.status) && attempt < MAX_RETRIES) {
          method = 'GET';
          const delayMs = computeRetryDelay(attempt, getRetryAfter);
          limiter.pushBack(host, delayMs);
          await sleep(delayMs);
          continue;
        }
        lastDetail = `HTTP ${getResponse.status}`;
        return {
          url,
          status: getResponse.status === 429 ? 'rate_limited' : 'dead',
          httpStatus: getResponse.status,
          attempts: attempt + 1,
          detail: lastDetail,
        };
      }

      if (RETRYABLE_STATUSES.has(response.status)) {
        lastDetail = `HTTP ${response.status}`;
        if (attempt < MAX_RETRIES) {
          // Some CDNs throttle HEAD harder than GET; switch to GET on retry after backoff.
          if (response.status === 429) method = 'GET';
          const delayMs = computeRetryDelay(attempt, retryAfter);
          limiter.pushBack(host, delayMs);
          await sleep(delayMs);
          continue;
        }
        return {
          url,
          status: response.status === 429 ? 'rate_limited' : 'dead',
          httpStatus: response.status,
          attempts: attempt + 1,
          detail: `${lastDetail} after ${attempt + 1} attempts`,
        };
      }

      return {
        url,
        status: 'dead',
        httpStatus: response.status,
        attempts: attempt + 1,
        detail: `HTTP ${response.status}`,
      };
    } catch (error: unknown) {
      lastDetail = error instanceof Error ? error.message : String(error);
      if (attempt < MAX_RETRIES) {
        const delayMs = computeRetryDelay(attempt, null);
        limiter.pushBack(host, delayMs);
        await sleep(delayMs);
        continue;
      }
      return {
        url,
        status: 'dead',
        httpStatus: lastStatus,
        attempts: attempt + 1,
        detail: lastDetail,
      };
    }
  }

  return {
    url,
    status: lastStatus === 429 ? 'rate_limited' : 'dead',
    httpStatus: lastStatus,
    attempts: MAX_RETRIES + 1,
    detail: lastDetail,
  };
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
  const strictRateLimit = args.includes('--strict-rate-limit');
  const unknown = args.filter(arg => arg !== '--strict-rate-limit');
  if (unknown.length > 0) {
    console.error('Usage: node --import tsx .agent/scripts/check-source-links.ts [--strict-rate-limit]');
    return 2;
  }

  const urls = collectUrls();
  if (urls.length === 0) throw new Error('No source URLs found');

  const queue = interleaveByHost(urls);
  const limiter = new HostRateLimiter();
  const results: LinkCheckResult[] = [];
  let cursor = 0;

  async function worker(): Promise<void> {
    while (cursor < queue.length) {
      const index = cursor++;
      results.push(await checkUrl(queue[index], limiter));
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, () => worker()));

  const dead = results.filter(result => result.status === 'dead').sort((a, b) => a.url.localeCompare(b.url));
  const rateLimited = results.filter(result => result.status === 'rate_limited').sort((a, b) => a.url.localeCompare(b.url));
  const okCount = results.length - dead.length - rateLimited.length;

  for (const item of dead) console.error(`[DEAD] ${item.url}: ${item.detail}`);
  for (const item of rateLimited) console.warn(`[RATE-LIMITED] ${item.url}: ${item.detail}`);

  console.log(
    `Source link audit checked ${urls.length} unique URLs: `
    + `${okCount} ok, ${dead.length} dead, ${rateLimited.length} rate-limited.`,
  );

  if (dead.length > 0) return 1;
  if (strictRateLimit && rateLimited.length > 0) return 1;
  return 0;
}

function normalizeModulePath(target: string): string {
  const resolved = resolve(target);
  let canonical: string;
  try {
    canonical = realpathSync(resolved);
  } catch {
    canonical = resolved;
  }
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

const isMain = Boolean(
  process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) {
  void main().then(code => {
    process.exitCode = code;
  }).catch((error: unknown) => {
    console.error(`Source link audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
