#!/usr/bin/env node
/** Runs all 17 repository validation checks with bounded concurrency without spawning cmd.exe subshells. */

import { realpathSync } from 'node:fs';
import { availableParallelism, cpus } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { runScript, scriptExists, ScriptTimeoutError } from './utils/runner.ts';

export interface ValidationStep {
    readonly name: string;
    readonly script: string;
    readonly args: readonly string[];
}

export interface StepOutcome {
    readonly name: string;
    readonly exitCode: 0 | 1 | 2;
    readonly durationMs: number;
}

interface BufferedStepResult {
    readonly index: number;
    readonly outcome: StepOutcome;
    readonly stdout: string;
    readonly stderr: string;
    readonly statusLine: string;
    readonly isFailure: boolean;
}

export const VALIDATION_STEPS: readonly ValidationStep[] = [
    { name: 'typecheck', script: '.agent/scripts/typecheck.ts', args: [] },
    { name: 'test', script: '.agent/scripts/run-tests.ts', args: [] },
    { name: 'validate:data', script: '.agent/skills/studio/scripts/validate_data.ts', args: [] },
    { name: 'validate:docs', script: '.agent/scripts/validate_docs.ts', args: [] },
    { name: 'validate:secrets', script: '.agent/skills/knowledge-compiler/scripts/secret-scanner.ts', args: ['--all'] },
    { name: 'validate:rules', script: '.agent/scripts/audit_rules.ts', args: [] },
    { name: 'validate:knowledge', script: '.agent/skills/knowledge-linter/scripts/audit_knowledge.ts', args: [] },
    {
        name: 'validate:knowledge:generated',
        script: '.agent/skills/knowledge-compiler/scripts/knowledge.ts',
        args: ['compile', '--check', '--format', 'json'],
    },
    { name: 'audit:workflows', script: '.agent/scripts/audit_workflows.ts', args: [] },
    { name: 'sync:workflows --check', script: '.agent/scripts/sync_workflows.ts', args: ['--check'] },
    { name: 'validate:skills', script: '.agent/scripts/skill-audit.ts', args: [] },
    { name: 'validate:routing', script: '.agent/scripts/routing-eval.ts', args: [] },
    { name: 'validate:workflow-routing', script: '.agent/scripts/workflow-routing-eval.ts', args: [] },
    { name: 'validate:migration', script: '.agent/scripts/migration-map.ts', args: [] },
    { name: 'compile:agents --check', script: '.agent/scripts/compile-agents.ts', args: ['--check'] },
    { name: 'validate:catalog', script: '.agent/scripts/generate-catalog.ts', args: ['--check'] },
    { name: 'validate:runtime', script: '.agent/scripts/build-runtime.ts', args: ['--check'] },
];

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_TIMEOUT_MS = 300_000;
const MAX_DEFAULT_CONCURRENCY = 6;

export function defaultConcurrency(): number {
    const detected = typeof availableParallelism === 'function' ? availableParallelism() : cpus().length;
    return Math.min(MAX_DEFAULT_CONCURRENCY, Math.max(1, detected));
}

function normalizeExitCode(code: number, signal: NodeJS.Signals | null): 0 | 1 | 2 {
    if (signal !== null) return 2;
    if (code === 0) return 0;
    return code === 1 ? 1 : 2;
}

function formatDuration(durationMs: number): string {
    return durationMs >= 1000 ? `${(durationMs / 1000).toFixed(2)}s` : `${durationMs}ms`;
}

function printOutput(stdout: string, stderr: string): void {
    const trimmedStdout = stdout.trimEnd();
    const trimmedStderr = stderr.trimEnd();
    if (trimmedStdout) console.log(trimmedStdout);
    if (trimmedStderr) console.error(trimmedStderr);
}

function flushBufferedStep(result: BufferedStepResult, total: number): void {
    const label = `[${result.index + 1}/${total}] ${result.outcome.name}`;
    console.log(`\n=== ${label} ===`);
    printOutput(result.stdout, result.stderr);
    if (result.isFailure) console.error(result.statusLine);
    else console.log(result.statusLine);
}

async function runSingleStep(
    step: ValidationStep,
    index: number,
    total: number,
    root: string,
): Promise<BufferedStepResult> {
    const label = `[${index + 1}/${total}] ${step.name}`;
    const startedAt = Date.now();
    const fullPath = resolve(root, step.script);

    if (!(await scriptExists(fullPath))) {
        const durationMs = Date.now() - startedAt;
        return {
            index,
            outcome: { name: step.name, exitCode: 2, durationMs },
            stdout: '',
            stderr: `Missing validation script: ${step.script}`,
            statusLine: `ERROR ${label} (exit 2, ${formatDuration(durationMs)})`,
            isFailure: true,
        };
    }

    try {
        const result = await runScript(step.script, [...step.args], {
            cwd: root,
            timeout: DEFAULT_TIMEOUT_MS,
        });
        const durationMs = Date.now() - startedAt;
        const exitCode = normalizeExitCode(result.code, result.signal);
        const detail = result.signal ? `signal ${result.signal}` : `exit ${result.code}`;
        return {
            index,
            outcome: { name: step.name, exitCode, durationMs },
            stdout: result.stdout,
            stderr: result.stderr,
            statusLine: exitCode === 0
                ? `PASS ${label} (${formatDuration(durationMs)})`
                : `FAIL ${label} (${detail}, ${formatDuration(durationMs)})`,
            isFailure: exitCode !== 0,
        };
    } catch (error: unknown) {
        const durationMs = Date.now() - startedAt;
        const capturedStdout = error instanceof ScriptTimeoutError ? error.stdout : '';
        const capturedStderr = error instanceof ScriptTimeoutError ? error.stderr : '';
        const message = error instanceof Error ? error.message : String(error);
        const stderr = [capturedStderr.trimEnd(), message].filter(Boolean).join('\n');
        return {
            index,
            outcome: { name: step.name, exitCode: 2, durationMs },
            stdout: capturedStdout,
            stderr,
            statusLine: `ERROR ${label} (exit 2, ${formatDuration(durationMs)})`,
            isFailure: true,
        };
    }
}

export async function runValidationSuite(options: {
    root?: string;
    continueOnError?: boolean;
    concurrency?: number;
    steps?: readonly ValidationStep[];
} = {}): Promise<0 | 1 | 2> {
    const root = resolve(options.root ?? ROOT);
    const continueOnError = options.continueOnError ?? false;
    const steps = options.steps ?? VALIDATION_STEPS;
    const requestedConcurrency = options.concurrency ?? defaultConcurrency();
    const concurrency = Math.max(1, Math.min(steps.length || 1, Math.floor(requestedConcurrency)));
    const startedAt = Date.now();
    const completed = new Array<BufferedStepResult | undefined>(steps.length);

    let nextToStart = 0;
    let nextToFlush = 0;
    let stopScheduling = false;
    let stoppedFailure: BufferedStepResult | undefined;

    const flushReady = (): void => {
        while (nextToFlush < steps.length && completed[nextToFlush] !== undefined) {
            if (!continueOnError && stoppedFailure !== undefined) break;
            const current = completed[nextToFlush]!;
            nextToFlush += 1;
            flushBufferedStep(current, steps.length);
            if (!continueOnError && current.outcome.exitCode !== 0) {
                stoppedFailure = current;
                stopScheduling = true;
                break;
            }
        }
    };

    const worker = async (): Promise<void> => {
        while (true) {
            if (stopScheduling) return;
            const index = nextToStart;
            if (index >= steps.length) return;
            nextToStart += 1;
            const result = await runSingleStep(steps[index]!, index, steps.length, root);
            completed[index] = result;
            if (!continueOnError && result.outcome.exitCode !== 0) {
                stopScheduling = true;
            }
            flushReady();
        }
    };

    await Promise.all(Array.from({ length: concurrency }, () => worker()));
    flushReady();

    if (!continueOnError && stoppedFailure === undefined) {
        for (let index = nextToFlush; index < steps.length; index += 1) {
            const current = completed[index];
            if (!current) continue;
            flushBufferedStep(current, steps.length);
            if (current.outcome.exitCode !== 0) {
                stoppedFailure = current;
                break;
            }
        }
    }

    if (!continueOnError && stoppedFailure !== undefined) {
        const totalDuration = Date.now() - startedAt;
        console.error(
            `\nValidation stopped at step ${stoppedFailure.index + 1}/${steps.length} (${stoppedFailure.outcome.name}) `
            + `with exit code ${stoppedFailure.outcome.exitCode} after ${formatDuration(totalDuration)}.`,
        );
        return stoppedFailure.outcome.exitCode;
    }

    const outcomes = completed
        .filter((item): item is BufferedStepResult => item !== undefined)
        .map(item => item.outcome);
    const totalDuration = Date.now() - startedAt;
    const passed = outcomes.filter(item => item.exitCode === 0).length;
    const failed = outcomes.filter(item => item.exitCode === 1);
    const errored = outcomes.filter(item => item.exitCode === 2);

    console.log(
        `\nValidation summary: ${passed}/${steps.length} passed, `
        + `${failed.length} failed, ${errored.length} errors (${formatDuration(totalDuration)}, concurrency=${concurrency}).`,
    );

    if (errored.length > 0) return 2;
    if (failed.length > 0) return 1;
    return 0;
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
    let values: { 'continue-on-error': boolean; concurrency?: string; help: boolean };
    let positionals: string[];
    try {
        ({ values, positionals } = parseArgs({
            args,
            allowPositionals: false,
            options: {
                'continue-on-error': { type: 'boolean', default: false },
                concurrency: { type: 'string' },
                help: { type: 'boolean', short: 'h', default: false },
            },
        }) as { values: typeof values; positionals: string[] });
    } catch (error: unknown) {
        console.error(error instanceof Error ? error.message : String(error));
        return 2;
    }

    const usage = 'Usage: node --import tsx .agent/scripts/validate-all.ts [--continue-on-error] [--concurrency <n>]';
    if (positionals.length > 0) {
        console.error(usage);
        return 2;
    }

    if (values.help) {
        console.log(usage);
        return 0;
    }

    let concurrency: number | undefined;
    if (values.concurrency !== undefined) {
        const trimmed = values.concurrency.trim();
        if (!/^[1-9]\d*$/.test(trimmed)) {
            console.error(`Invalid --concurrency value: ${values.concurrency} (expected positive integer)`);
            return 2;
        }
        concurrency = Number(trimmed);
    }

    return runValidationSuite({
        continueOnError: values['continue-on-error'],
        concurrency,
    });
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
    main().then(code => {
        process.exitCode = code;
    }).catch((error: unknown) => {
        console.error(error instanceof Error ? error.message : String(error));
        process.exitCode = 2;
    });
}
