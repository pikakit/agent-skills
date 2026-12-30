#!/usr/bin/env node
/**
 * Scientific 12-Task A/B Benchmark Eval Harness (eval:ab)
 * Materializes isolated temp sandboxes for each defect scenario, measures deterministic
 * detection accuracy (12/12), real tsx vs bundled .agent/runtime/*.mjs latency + speedup,
 * context-budget bytes, and optional --compare <baselineJson> <kitJson> live A/B scoring.
 *
 * Exit codes: 0 (all pass / valid compare), 1 (one or more benchmark tasks failed), 2 (usage/config error).
 */

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_BENCHMARK_PATH = join(KIT_ROOT, '.agent', 'evals', 'ab-benchmark.json');
const TSX_IMPORT = (() => {
  try {
    return pathToFileURL(createRequire(import.meta.url).resolve('tsx')).href;
  } catch {
    return 'tsx';
  }
})();

export type RuntimeMode = 'tsx' | 'mjs' | 'both';

export interface BenchmarkTask {
  id: string;
  domain: string;
  title: string;
  verifier: string;
  expected_exit_code: number;
  expected_rule_or_pattern: string;
  fixture_files: Record<string, string>;
  baseline_miss_reason: string;
}

export interface BenchmarkSpec {
  schema_version: string;
  suite: string;
  description: string;
  tasks: BenchmarkTask[];
}

export interface SingleRunOutcome {
  runtime: 'tsx' | 'mjs';
  exit_code: number | null;
  duration_ms: number;
  exit_matched: boolean;
  pattern_matched: boolean;
  passed: boolean;
  error?: string;
}

export interface TaskEvaluationResult {
  id: string;
  domain: string;
  title: string;
  verifier: string;
  expected_exit_code: number;
  expected_rule_or_pattern: string;
  passed: boolean;
  tsx_ms: number | null;
  mjs_ms: number | null;
  speedup_x: number | null;
  runs: SingleRunOutcome[];
}

export interface ContextBudgetMetrics {
  agents_md_bytes: number;
  always_on_rules_bytes: number;
  always_on_bytes: number;
  core_protocol_bytes: number;
  orchestration_protocol_bytes: number;
  full_protocol_bytes: number;
}

export interface BenchmarkReport {
  schema_version: '1.0.0';
  status: 'passed' | 'failed' | 'error';
  mode: 'benchmark';
  suite: string;
  runtime: RuntimeMode;
  summary: {
    total: number;
    passed: number;
    failed: number;
    accuracy_pct: number;
    total_tsx_ms: number | null;
    total_mjs_ms: number | null;
    avg_tsx_ms: number | null;
    avg_mjs_ms: number | null;
    speedup_x: number | null;
  };
  context_budget: ContextBudgetMetrics;
  tasks: TaskEvaluationResult[];
  message?: string;
}

interface LiveRunEntry {
  id: string;
  passed: boolean;
  defect_caught?: boolean;
  latency_ms?: number;
  tokens?: number;
}

export interface CompareReport {
  schema_version: '1.0.0';
  status: 'passed';
  mode: 'compare';
  baseline_label: string;
  kit_label: string;
  summary: {
    shared_tasks: number;
    baseline_passed: number;
    kit_passed: number;
    baseline_pass_rate_pct: number;
    kit_pass_rate_pct: number;
    pass_rate_lift_pp: number;
    kit_wins: number;
    ties: number;
    kit_regressions: number;
    avg_latency_delta_ms: number | null;
    avg_token_delta: number | null;
  };
  tasks: Array<{
    id: string;
    baseline_passed: boolean;
    kit_passed: boolean;
    outcome: 'kit_win' | 'tie_pass' | 'tie_fail' | 'kit_regression';
    latency_delta_ms: number | null;
    token_delta: number | null;
  }>;
}

interface CliOptions {
  mode: 'benchmark' | 'compare';
  format: 'text' | 'json';
  runtime?: RuntimeMode;
  benchmarkPath: string;
  compareFiles?: [string, string];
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

function normalizeRelPath(value: string): string {
  return value.replace(/\\/g, '/').replace(/^\.\//, '');
}

function isContainedPath(root: string, candidate: string): boolean {
  const rel = relative(resolve(root), resolve(candidate));
  if (isAbsolute(rel)) return false;
  const posixRel = rel.replace(/\\/g, '/');
  return posixRel !== '..' && !posixRel.startsWith('../');
}

function expandFixturePlaceholders(content: string): string {
  const fakePemHeader = ['-----BEGIN ', 'ENCRYPTED PRIVATE ', 'KEY-----'].join('');
  const fakeGhToken = ['ghp', '_EvalBench0123456789AbCdEfGhIjKlMnOp'].join('');
  const fakeWebhookSecret = ['whsec', '_bench_9f8e7d6c5b4a3210fedcba'].join('');
  const fakeAwsKey = ['AKIA', 'IOSFODNN7BENCH01'].join('');
  return content
    .replace(/\{\{FAKE_PEM_HEADER\}\}/g, fakePemHeader)
    .replace(/\{\{FAKE_GH_TOKEN\}\}/g, fakeGhToken)
    .replace(/\{\{FAKE_WEBHOOK_SECRET\}\}/g, fakeWebhookSecret)
    .replace(/\{\{FAKE_AWS_KEY\}\}/g, fakeAwsKey);
}

function extractBundleRelPath(entry: unknown): string | null {
  if (typeof entry === 'string' && entry.trim()) return entry.trim();
  if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
    const rec = entry as Record<string, unknown>;
    for (const key of ['output', 'bundle', 'file', 'path', 'runtime']) {
      const val = rec[key];
      if (typeof val === 'string' && val.trim()) return val.trim();
    }
  }
  return null;
}

function loadRuntimeManifest(kitRoot: string): Map<string, string> {
  const out = new Map<string, string>();
  const manifestPath = join(kitRoot, '.agent', 'runtime', 'manifest.json');
  if (!existsSync(manifestPath)) return out;
  let parsed: unknown;
  try {
    parsed = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch {
    return out;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  const record = parsed as Record<string, unknown>;

  const register = (sourceKey: string, rawBundlePath: string | null): void => {
    if (!sourceKey || !rawBundlePath) return;
    const normalizedSource = normalizeRelPath(sourceKey);
    if (out.has(normalizedSource)) return;
    const cleanBundle = normalizeRelPath(rawBundlePath);
    const candidates = [
      resolve(kitRoot, cleanBundle),
      resolve(kitRoot, '.agent', 'runtime', cleanBundle),
    ];
    for (const absPath of candidates) {
      if (isContainedPath(kitRoot, absPath) && absPath.endsWith('.mjs') && existsSync(absPath)) {
        out.set(normalizedSource, absPath);
        return;
      }
    }
  };

  const processCollection = (collection: unknown): void => {
    if (Array.isArray(collection)) {
      for (const item of collection) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
        const rec = item as Record<string, unknown>;
        const source = typeof rec.source === 'string'
          ? rec.source
          : typeof rec.entry === 'string'
            ? rec.entry
            : typeof rec.script === 'string'
              ? rec.script
              : '';
        register(source, extractBundleRelPath(rec));
      }
      return;
    }
    if (collection && typeof collection === 'object') {
      for (const [key, val] of Object.entries(collection as Record<string, unknown>)) {
        const rec = val && typeof val === 'object' && !Array.isArray(val) ? (val as Record<string, unknown>) : null;
        const source = typeof rec?.source === 'string'
          ? rec.source
          : typeof rec?.entry === 'string'
            ? rec.entry
            : typeof rec?.script === 'string'
              ? rec.script
              : key;
        register(source, extractBundleRelPath(val));
      }
    }
  };

  for (const containerKey of ['bundles', 'entries', 'scripts']) {
    if (containerKey in record) processCollection(record[containerKey]);
  }
  for (const [key, val] of Object.entries(record)) {
    if (key.endsWith('.ts') && typeof val === 'string' && val.endsWith('.mjs')) {
      register(key, val);
    }
  }
  return out;
}

function safeFileBytes(filePath: string): number {
  try {
    return statSync(filePath).size;
  } catch {
    return 0;
  }
}

export function measureContextBudget(kitRoot = KIT_ROOT): ContextBudgetMetrics {
  const agents_md_bytes = safeFileBytes(join(kitRoot, 'AGENTS.md'));
  const alwaysOnRules = [
    join(kitRoot, '.agent', 'rules', 'GEMINI.md'),
    join(kitRoot, '.agent', 'rules', 'code-rules.md'),
    join(kitRoot, '.agent', 'rules', 'dynamic-skill-detection.md'),
  ];
  const always_on_rules_bytes = alwaysOnRules.reduce((sum, path) => sum + safeFileBytes(path), 0);
  const core_protocol_bytes = safeFileBytes(join(kitRoot, '.agent', 'workflows', 'references', 'execution-core.md'));
  const orchestration_protocol_bytes = safeFileBytes(
    join(kitRoot, '.agent', 'workflows', 'references', 'execution-orchestration.md'),
  );
  const full_protocol_bytes = safeFileBytes(
    join(kitRoot, '.agent', 'workflows', 'references', 'execution-protocol.md'),
  );
  return {
    agents_md_bytes,
    always_on_rules_bytes,
    always_on_bytes: agents_md_bytes + always_on_rules_bytes,
    core_protocol_bytes,
    orchestration_protocol_bytes,
    full_protocol_bytes,
  };
}

function runVerifierProcess(
  runtime: 'tsx' | 'mjs',
  scriptPath: string,
  sandboxDir: string,
  task: BenchmarkTask,
  kitRoot: string,
): SingleRunOutcome {
  const argv = runtime === 'tsx'
    ? ['--import', TSX_IMPORT, scriptPath, '--root', sandboxDir, '--format', 'json']
    : [scriptPath, '--root', sandboxDir, '--format', 'json'];

  const started = performance.now();
  const proc = spawnSync(process.execPath, argv, {
    cwd: kitRoot,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 60_000,
  });
  const duration_ms = Number((performance.now() - started).toFixed(2));

  if (proc.error) {
    return {
      runtime,
      exit_code: null,
      duration_ms,
      exit_matched: false,
      pattern_matched: false,
      passed: false,
      error: proc.error.message,
    };
  }

  const combinedOutput = `${proc.stdout ?? ''}\n${proc.stderr ?? ''}`;
  const exit_matched = proc.status === task.expected_exit_code;
  const pattern_matched = new RegExp(task.expected_rule_or_pattern).test(combinedOutput);
  return {
    runtime,
    exit_code: proc.status,
    duration_ms,
    exit_matched,
    pattern_matched,
    passed: exit_matched && pattern_matched,
    ...(!exit_matched || !pattern_matched
      ? {
        error: `exit=${String(proc.status)} (expected ${task.expected_exit_code}), pattern=${pattern_matched ? 'matched' : 'missed'} (${task.expected_rule_or_pattern})`,
      }
      : {}),
  };
}

export async function runBenchmarkSuite(options: {
  runtime?: RuntimeMode;
  benchmarkPath?: string;
  kitRoot?: string;
} = {}): Promise<BenchmarkReport> {
  const kitRoot = resolve(options.kitRoot ?? KIT_ROOT);
  const benchmarkPath = resolve(options.benchmarkPath ?? DEFAULT_BENCHMARK_PATH);
  const spec = JSON.parse(readFileSync(benchmarkPath, 'utf8')) as BenchmarkSpec;
  if (!Array.isArray(spec.tasks) || spec.tasks.length === 0) {
    throw new Error(`Benchmark file contains no tasks: ${benchmarkPath}`);
  }

  const manifest = loadRuntimeManifest(kitRoot);
  const hasManifest = manifest.size > 0;
  const runtime: RuntimeMode = options.runtime ?? (hasManifest ? 'both' : 'tsx');

  if ((runtime === 'mjs' || runtime === 'both') && !hasManifest) {
    throw new Error('Runtime manifest (.agent/runtime/manifest.json) not found; run build:runtime or pass --runtime tsx');
  }

  const activeRuntimes: Array<'tsx' | 'mjs'> = runtime === 'both' ? ['tsx', 'mjs'] : [runtime];
  const results: TaskEvaluationResult[] = [];

  for (const task of spec.tasks) {
    const tsScriptPath = resolve(kitRoot, task.verifier);
    if (!isContainedPath(kitRoot, tsScriptPath) || !existsSync(tsScriptPath)) {
      throw new Error(`Benchmark task "${task.id}" references missing verifier: ${task.verifier}`);
    }
    const bundlePath = manifest.get(normalizeRelPath(task.verifier));
    if (activeRuntimes.includes('mjs') && !bundlePath) {
      throw new Error(`Runtime bundle missing in manifest for verifier: ${task.verifier}`);
    }

    const sandbox = await mkdtemp(join(tmpdir(), `pikakit-eval-${task.id}-`));
    try {
      for (const [relFile, rawContent] of Object.entries(task.fixture_files)) {
        const dest = resolve(sandbox, relFile);
        if (!isContainedPath(sandbox, dest)) {
          throw new Error(`Fixture path escapes sandbox in task "${task.id}": ${relFile}`);
        }
        await mkdir(dirname(dest), { recursive: true });
        await writeFile(dest, expandFixturePlaceholders(rawContent), 'utf8');
      }

      const runs: SingleRunOutcome[] = [];
      for (const rt of activeRuntimes) {
        const targetScript = rt === 'mjs' ? bundlePath! : tsScriptPath;
        runs.push(runVerifierProcess(rt, targetScript, sandbox, task, kitRoot));
      }

      const tsxRun = runs.find(r => r.runtime === 'tsx');
      const mjsRun = runs.find(r => r.runtime === 'mjs');
      const tsx_ms = tsxRun ? tsxRun.duration_ms : null;
      const mjs_ms = mjsRun ? mjsRun.duration_ms : null;
      const speedup_x = tsx_ms !== null && mjs_ms !== null
        ? Number((tsx_ms / Math.max(1, mjs_ms)).toFixed(2))
        : null;

      results.push({
        id: task.id,
        domain: task.domain,
        title: task.title,
        verifier: task.verifier,
        expected_exit_code: task.expected_exit_code,
        expected_rule_or_pattern: task.expected_rule_or_pattern,
        passed: runs.every(r => r.passed),
        tsx_ms,
        mjs_ms,
        speedup_x,
        runs,
      });
    } finally {
      await rm(sandbox, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    }
  }

  const passedCount = results.filter(r => r.passed).length;
  const failedCount = results.length - passedCount;
  const tsxValues = results.map(r => r.tsx_ms).filter((v): v is number => v !== null);
  const mjsValues = results.map(r => r.mjs_ms).filter((v): v is number => v !== null);
  const total_tsx_ms = tsxValues.length > 0 ? Number(tsxValues.reduce((a, b) => a + b, 0).toFixed(2)) : null;
  const total_mjs_ms = mjsValues.length > 0 ? Number(mjsValues.reduce((a, b) => a + b, 0).toFixed(2)) : null;
  const avg_tsx_ms = total_tsx_ms !== null ? Number((total_tsx_ms / tsxValues.length).toFixed(2)) : null;
  const avg_mjs_ms = total_mjs_ms !== null ? Number((total_mjs_ms / mjsValues.length).toFixed(2)) : null;
  const speedup_x = total_tsx_ms !== null && total_mjs_ms !== null
    ? Number((total_tsx_ms / Math.max(1, total_mjs_ms)).toFixed(2))
    : null;

  return {
    schema_version: '1.0.0',
    status: failedCount === 0 ? 'passed' : 'failed',
    mode: 'benchmark',
    suite: spec.suite,
    runtime,
    summary: {
      total: results.length,
      passed: passedCount,
      failed: failedCount,
      accuracy_pct: Number(((passedCount / results.length) * 100).toFixed(1)),
      total_tsx_ms,
      total_mjs_ms,
      avg_tsx_ms,
      avg_mjs_ms,
      speedup_x,
    },
    context_budget: measureContextBudget(kitRoot),
    tasks: results,
  };
}

function parseLiveRunFile(filePath: string): { label: string; entries: Map<string, LiveRunEntry> } {
  const parsed = JSON.parse(readFileSync(resolve(filePath), 'utf8')) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`Compare file must contain a JSON object: ${filePath}`);
  }
  const record = parsed as Record<string, unknown>;
  const rawList = Array.isArray(record.results)
    ? record.results
    : Array.isArray(record.tasks)
      ? record.tasks
      : null;
  if (!rawList || rawList.length === 0) {
    throw new Error(`Compare file must contain a non-empty "results" or "tasks" array: ${filePath}`);
  }
  const label = typeof record.label === 'string' && record.label.trim() ? record.label.trim() : filePath;
  const entries = new Map<string, LiveRunEntry>();
  for (const item of rawList) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const rec = item as Record<string, unknown>;
    if (typeof rec.id !== 'string' || !rec.id.trim()) continue;
    const passed = typeof rec.passed === 'boolean'
      ? rec.passed
      : typeof rec.defect_caught === 'boolean'
        ? rec.defect_caught
        : false;
    const latency_ms = typeof rec.latency_ms === 'number'
      ? rec.latency_ms
      : typeof rec.mjs_ms === 'number'
        ? rec.mjs_ms
        : typeof rec.tsx_ms === 'number'
          ? rec.tsx_ms
          : undefined;
    const tokens = typeof rec.tokens === 'number' ? rec.tokens : undefined;
    entries.set(rec.id.trim(), { id: rec.id.trim(), passed, latency_ms, tokens });
  }
  if (entries.size === 0) {
    throw new Error(`Compare file contained no valid task entries with "id": ${filePath}`);
  }
  return { label, entries };
}

export function compareLiveRuns(baselinePath: string, kitPath: string): CompareReport {
  const baseline = parseLiveRunFile(baselinePath);
  const kit = parseLiveRunFile(kitPath);
  const sharedIds = [...baseline.entries.keys()].filter(id => kit.entries.has(id)).sort();
  if (sharedIds.length === 0) {
    throw new Error('No shared task IDs found between baseline and kit compare JSON files');
  }

  let baselinePassed = 0;
  let kitPassed = 0;
  let kitWins = 0;
  let ties = 0;
  let kitRegressions = 0;
  const latencyDeltas: number[] = [];
  const tokenDeltas: number[] = [];

  const tasks = sharedIds.map(id => {
    const b = baseline.entries.get(id)!;
    const k = kit.entries.get(id)!;
    if (b.passed) baselinePassed += 1;
    if (k.passed) kitPassed += 1;

    let outcome: 'kit_win' | 'tie_pass' | 'tie_fail' | 'kit_regression';
    if (!b.passed && k.passed) {
      outcome = 'kit_win';
      kitWins += 1;
    } else if (b.passed && !k.passed) {
      outcome = 'kit_regression';
      kitRegressions += 1;
    } else {
      outcome = b.passed ? 'tie_pass' : 'tie_fail';
      ties += 1;
    }

    const latency_delta_ms = b.latency_ms !== undefined && k.latency_ms !== undefined
      ? Number((k.latency_ms - b.latency_ms).toFixed(2))
      : null;
    if (latency_delta_ms !== null) latencyDeltas.push(latency_delta_ms);

    const token_delta = b.tokens !== undefined && k.tokens !== undefined
      ? Math.round(k.tokens - b.tokens)
      : null;
    if (token_delta !== null) tokenDeltas.push(token_delta);

    return {
      id,
      baseline_passed: b.passed,
      kit_passed: k.passed,
      outcome,
      latency_delta_ms,
      token_delta,
    };
  });

  const baselineRate = Number(((baselinePassed / sharedIds.length) * 100).toFixed(1));
  const kitRate = Number(((kitPassed / sharedIds.length) * 100).toFixed(1));
  const avgLatencyDelta = latencyDeltas.length > 0
    ? Number((latencyDeltas.reduce((a, b) => a + b, 0) / latencyDeltas.length).toFixed(2))
    : null;
  const avgTokenDelta = tokenDeltas.length > 0
    ? Math.round(tokenDeltas.reduce((a, b) => a + b, 0) / tokenDeltas.length)
    : null;

  return {
    schema_version: '1.0.0',
    status: 'passed',
    mode: 'compare',
    baseline_label: baseline.label,
    kit_label: kit.label,
    summary: {
      shared_tasks: sharedIds.length,
      baseline_passed: baselinePassed,
      kit_passed: kitPassed,
      baseline_pass_rate_pct: baselineRate,
      kit_pass_rate_pct: kitRate,
      pass_rate_lift_pp: Number((kitRate - baselineRate).toFixed(1)),
      kit_wins: kitWins,
      ties,
      kit_regressions: kitRegressions,
      avg_latency_delta_ms: avgLatencyDelta,
      avg_token_delta: avgTokenDelta,
    },
    tasks,
  };
}

function requestedJson(args: string[]): boolean {
  return args.includes('--json')
    || args.includes('--format=json')
    || args.some((arg, idx) => arg === '--format' && args[idx + 1] === 'json');
}

function parseRuntime(raw: string | undefined): RuntimeMode {
  if (raw === 'tsx' || raw === 'mjs' || raw === 'both') return raw;
  throw new Error('--runtime must be tsx, mjs, or both');
}

function parseCliArgs(args: string[]): CliOptions {
  let format: 'text' | 'json' = 'text';
  let runtime: RuntimeMode | undefined;
  let benchmarkPath = DEFAULT_BENCHMARK_PATH;
  let compareFiles: [string, string] | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i]!;
    if (arg === '--json' || arg === '--format=json') {
      format = 'json';
    } else if (arg === '--format=text') {
      format = 'text';
    } else if (arg === '--format') {
      const value = args[++i];
      if (value !== 'text' && value !== 'json') throw new Error('--format must be text or json');
      format = value;
    } else if (arg === '--runtime') {
      runtime = parseRuntime(args[++i]);
    } else if (arg.startsWith('--runtime=')) {
      runtime = parseRuntime(arg.slice('--runtime='.length));
    } else if (arg === '--benchmark') {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error('--benchmark requires a file path');
      benchmarkPath = value;
    } else if (arg.startsWith('--benchmark=')) {
      const value = arg.slice('--benchmark='.length);
      if (!value) throw new Error('--benchmark requires a file path');
      benchmarkPath = value;
    } else if (arg === '--compare') {
      const baseFile = args[++i];
      const kitFile = args[++i];
      if (!baseFile || !kitFile || baseFile.startsWith('--') || kitFile.startsWith('--')) {
        throw new Error('--compare requires two JSON paths: --compare <baselineJson> <kitJson>');
      }
      compareFiles = [baseFile, kitFile];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return {
    mode: compareFiles ? 'compare' : 'benchmark',
    format,
    runtime,
    benchmarkPath,
    compareFiles,
  };
}

function printBenchmarkText(report: BenchmarkReport): void {
  console.log(`PikaKit A/B Benchmark (${report.suite}) — runtime=${report.runtime}`);
  console.log('');
  console.log('Task ID                        Domain         Status  tsx(ms)  mjs(ms)  Speedup');
  console.log('-----------------------------  -------------  ------  -------  -------  -------');
  for (const task of report.tasks) {
    const idCol = task.id.padEnd(29);
    const domainCol = task.domain.padEnd(13);
    const statusCol = (task.passed ? 'PASS' : 'FAIL').padEnd(6);
    const tsxCol = (task.tsx_ms !== null ? task.tsx_ms.toFixed(1) : '-').padStart(7);
    const mjsCol = (task.mjs_ms !== null ? task.mjs_ms.toFixed(1) : '-').padStart(7);
    const spdCol = (task.speedup_x !== null ? `${task.speedup_x.toFixed(2)}x` : '-').padStart(7);
    console.log(`${idCol}  ${domainCol}  ${statusCol}  ${tsxCol}  ${mjsCol}  ${spdCol}`);
    if (!task.passed) {
      for (const run of task.runs.filter(r => !r.passed)) {
        console.error(`  FAIL [${run.runtime}] ${run.error ?? 'mismatch'}`);
      }
    }
  }
  console.log('');
  const s = report.summary;
  const b = report.context_budget;
  console.log(`Score: ${s.passed}/${s.total} (${s.accuracy_pct}%)`
    + (s.total_tsx_ms !== null ? ` · tsx total=${s.total_tsx_ms}ms (avg ${s.avg_tsx_ms}ms)` : '')
    + (s.total_mjs_ms !== null ? ` · mjs total=${s.total_mjs_ms}ms (avg ${s.avg_mjs_ms}ms)` : '')
    + (s.speedup_x !== null ? ` · speedup=${s.speedup_x}x` : ''));
  console.log(`Context Budget: always_on=${b.always_on_bytes}B (AGENTS.md=${b.agents_md_bytes}B + rules=${b.always_on_rules_bytes}B), core=${b.core_protocol_bytes}B, orch=${b.orchestration_protocol_bytes}B, full=${b.full_protocol_bytes}B`);
}

function printCompareText(report: CompareReport): void {
  const s = report.summary;
  console.log(`PikaKit A/B Compare: ${report.baseline_label} vs ${report.kit_label}`);
  console.log(`Baseline: ${s.baseline_passed}/${s.shared_tasks} (${s.baseline_pass_rate_pct}%)`);
  console.log(`Kit:      ${s.kit_passed}/${s.shared_tasks} (${s.kit_pass_rate_pct}%) [lift: ${s.pass_rate_lift_pp >= 0 ? '+' : ''}${s.pass_rate_lift_pp}pp]`);
  console.log(`Outcomes: ${s.kit_wins} kit_win, ${s.ties} tie, ${s.kit_regressions} kit_regression`);
  if (s.avg_latency_delta_ms !== null) console.log(`Avg Latency Delta: ${s.avg_latency_delta_ms}ms`);
  if (s.avg_token_delta !== null) console.log(`Avg Token Delta: ${s.avg_token_delta}`);
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
  const jsonRequested = requestedJson(args);
  let options: CliOptions;
  try {
    options = parseCliArgs(args);
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (jsonRequested) {
      console.log(JSON.stringify({ schema_version: '1.0.0', status: 'error', message }, null, 2));
    } else {
      console.error(`eval-ab error: ${message}`);
    }
    return 2;
  }

  try {
    if (options.mode === 'compare') {
      const report = compareLiveRuns(options.compareFiles![0], options.compareFiles![1]);
      if (options.format === 'json') console.log(JSON.stringify(report, null, 2));
      else printCompareText(report);
      return 0;
    }

    const report = await runBenchmarkSuite({
      runtime: options.runtime,
      benchmarkPath: options.benchmarkPath,
    });
    if (options.format === 'json') console.log(JSON.stringify(report, null, 2));
    else printBenchmarkText(report);
    return report.status === 'passed' ? 0 : 1;
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    if (options.format === 'json') {
      console.log(JSON.stringify({ schema_version: '1.0.0', status: 'error', message }, null, 2));
    } else {
      console.error(`eval-ab error: ${message}`);
    }
    return 2;
  }
}

const isMain = Boolean(
  process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) {
  main().then(code => {
    process.exitCode = code;
  }).catch((error: unknown) => {
    console.error(`eval-ab error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
