#!/usr/bin/env node
/** Comprehensive validation suite with maintainer/consumer mode parity and honest skip semantics. */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { access } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { printHeader, printStep, printSuccess, printWarning, printError } from './utils/colors.ts';
import {
    findNativeLinterBinary,
    NATIVE_LINTERS,
    runCommand,
    runScript,
    scriptExists,
    ScriptTimeoutError,
    type NativeLinterSpec
} from './utils/runner.ts';
import {
    createCheckResult,
    formatJsonOutput,
    getReportVerdict,
    printFinalReport,
    type CheckResult
} from './utils/reporter.ts';

export function resolveKitRoot(metaUrl: string): string {
    const dir = dirname(fileURLToPath(metaUrl));
    if (basename(dir) === 'chunks' && basename(dirname(dir)) === 'runtime') {
        return resolve(dir, '../../..');
    }
    if (basename(dir) === 'runtime' && basename(dirname(dir)) === '.agent') {
        return resolve(dir, '../..');
    }
    return resolve(dir, '../..');
}

const KIT_ROOT = resolveKitRoot(import.meta.url);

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

export type VerifyMode = 'auto' | 'maintainer' | 'consumer';

interface CheckContext {
    projectPath: string;
    kitRoot: string;
    url: string | null;
    mode: 'maintainer' | 'consumer';
}

interface CheckConfig {
    name: string;
    script: string;
    required: boolean;
    sourceRoot?: 'project' | 'kit';
    args: (context: CheckContext) => string[];
}

interface VerificationCategory {
    category: string;
    checks: CheckConfig[];
}

const projectArg = (context: CheckContext) => [context.projectPath];

export function detectVerifyMode(projectPath: string): 'maintainer' | 'consumer' {
    const resolved = resolve(projectPath);
    const hasMaintainerScripts =
        existsSync(join(resolved, '.agent', 'scripts', 'validate-all.ts'))
        && existsSync(join(resolved, '.agent', 'scripts', 'audit_workflows.ts'));
    if (!hasMaintainerScripts) return 'consumer';
    const pkgPath = join(resolved, 'package.json');
    if (existsSync(pkgPath)) {
        try {
            const pkg = JSON.parse(readFileSync(pkgPath, 'utf8')) as { name?: unknown };
            if (pkg.name !== 'agent-skill-kit') return 'consumer';
        } catch {
            return 'consumer';
        }
    }
    return 'maintainer';
}

function parseSkippedReason(stdout: string): string | null {
    const trimmed = stdout.trim();
    if (!trimmed) return null;
    const textMatch = /^SKIPPED\s*\(([^)]+)\):/im.exec(trimmed);
    if (textMatch) return textMatch[1].trim();
    if (trimmed.startsWith('{')) {
        try {
            const parsed = JSON.parse(trimmed) as { status?: unknown; reason?: unknown };
            if (parsed.status === 'skipped') {
                return typeof parsed.reason === 'string' && parsed.reason.trim()
                    ? parsed.reason.trim()
                    : 'not_configured';
            }
        } catch {
            // Ignore non-JSON output.
        }
    }
    return null;
}

const MAINTAINER_SUITE: VerificationCategory[] = [
    {
        category: 'Core Integrity',
        checks: [
            { name: 'Workflow Audit', script: '.agent/scripts/audit_workflows.ts', required: true, args: () => [] },
            { name: 'Global Rule Audit', script: '.agent/scripts/audit_rules.ts', required: true, args: () => [] },
            { name: 'Skill Audit', script: '.agent/scripts/skill-audit.ts', required: true, args: () => [] },
            { name: 'Knowledge Audit', script: '.agent/skills/knowledge-linter/scripts/audit_knowledge.ts', required: true, args: () => [] },
            { name: 'TypeScript Typecheck', script: '.agent/scripts/typecheck.ts', required: true, args: () => [] },
            { name: 'Test Suite', script: '.agent/scripts/run-tests.ts', required: true, args: () => [] },
            { name: 'Studio Data Integrity', script: '.agent/skills/studio/scripts/validate_data.ts', required: true, args: () => [] },
            { name: 'Documentation Integrity', script: '.agent/scripts/validate_docs.ts', required: true, args: () => [] }
        ]
    },
    {
        category: 'Security',
        checks: [
            { name: 'Security Scan', script: '.agent/skills/knowledge-compiler/scripts/secret-scanner.ts', required: true, args: () => ['--all'] },
            { name: 'Static Security Audit', script: '.agent/skills/security-scanner/scripts/security_audit.ts', required: false, args: projectArg }
        ]
    },
    {
        category: 'Code Quality',
        checks: [
            { name: 'TypeScript Hygiene Audit', script: '.agent/skills/typescript-expert/scripts/ts_hygiene_audit.ts', required: false, args: projectArg }
        ]
    },
    {
        category: 'Cloudflare & Framework',
        checks: [
            { name: 'Wrangler Config Audit', script: '.agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts', required: false, args: projectArg },
            { name: 'Next.js Audit', script: '.agent/skills/nextjs-pro/scripts/nextjs_audit.ts', required: false, args: projectArg },
            { name: 'API Contract Audit', script: '.agent/skills/api-architect/scripts/api_contract_audit.ts', required: false, args: projectArg }
        ]
    },
    {
        category: 'Data Layer',
        checks: [
            { name: 'Schema Validation', script: '.agent/skills/data-modeler/scripts/schema_validator.ts', required: false, args: projectArg }
        ]
    },
    {
        category: 'UX & Accessibility',
        checks: [
            { name: 'UX Audit', script: '.agent/skills/design-system/scripts/ux_audit.ts', required: false, args: projectArg }
        ]
    },
    {
        category: 'SEO & Content',
        checks: [
            { name: 'SEO Check', script: '.agent/skills/seo-optimizer/scripts/seo_checker.ts', required: false, args: projectArg }
        ]
    },
    {
        category: 'Mobile',
        checks: [
            { name: 'Mobile Audit', script: '.agent/skills/mobile-design/scripts/mobile_audit.ts', required: false, args: projectArg }
        ]
    }
];

const CONSUMER_SUITE: VerificationCategory[] = [
    {
        category: 'Security',
        checks: [
            { name: 'Security Scan', script: '.agent/skills/knowledge-compiler/scripts/secret-scanner.ts', required: true, sourceRoot: 'kit', args: projectArg },
            { name: 'Static Security Audit', script: '.agent/skills/security-scanner/scripts/security_audit.ts', required: false, sourceRoot: 'kit', args: projectArg }
        ]
    },
    {
        category: 'Code Quality',
        checks: [
            { name: 'TypeScript Diagnostics', script: '.agent/skills/problem-checker/scripts/check_problems.ts', required: false, sourceRoot: 'kit', args: context => ['--root', context.projectPath] },
            { name: 'TypeScript Hygiene Audit', script: '.agent/skills/typescript-expert/scripts/ts_hygiene_audit.ts', required: false, sourceRoot: 'kit', args: projectArg }
        ]
    },
    {
        category: 'Cloudflare & Framework',
        checks: [
            { name: 'Wrangler Config Audit', script: '.agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts', required: false, sourceRoot: 'kit', args: projectArg },
            { name: 'Next.js Audit', script: '.agent/skills/nextjs-pro/scripts/nextjs_audit.ts', required: false, sourceRoot: 'kit', args: projectArg },
            { name: 'API Contract Audit', script: '.agent/skills/api-architect/scripts/api_contract_audit.ts', required: false, sourceRoot: 'kit', args: projectArg }
        ]
    },
    {
        category: 'Data Layer',
        checks: [
            { name: 'Schema Validation', script: '.agent/skills/data-modeler/scripts/schema_validator.ts', required: false, sourceRoot: 'kit', args: projectArg }
        ]
    },
    {
        category: 'UX & Accessibility',
        checks: [
            { name: 'UX Audit', script: '.agent/skills/design-system/scripts/ux_audit.ts', required: false, sourceRoot: 'kit', args: projectArg }
        ]
    },
    {
        category: 'SEO & Content',
        checks: [
            { name: 'SEO Check', script: '.agent/skills/seo-optimizer/scripts/seo_checker.ts', required: false, sourceRoot: 'kit', args: projectArg }
        ]
    },
    {
        category: 'Mobile',
        checks: [
            { name: 'Mobile Audit', script: '.agent/skills/mobile-design/scripts/mobile_audit.ts', required: false, sourceRoot: 'kit', args: projectArg }
        ]
    }
];

async function runCheck(
    check: CheckConfig,
    category: string,
    context: CheckContext,
    quiet: boolean
): Promise<CheckResult> {
    const baseRoot = check.sourceRoot === 'kit' ? context.kitRoot : context.projectPath;
    const fullPath = join(baseRoot, check.script);
    if (!(await scriptExists(fullPath))) {
        const status = check.required ? 'error' : 'skipped';
        const reason = check.required ? 'required_script_missing' : 'not_configured';
        if (!quiet) {
            const message = `${check.name}: Script not found (${check.script})`;
            if (check.required) printError(message);
            else printWarning(`${message}, skipping`);
        }
        return createCheckResult({
            name: check.name,
            category,
            required: check.required,
            status,
            reason,
            stderr: check.required ? `Required script not found: ${check.script}` : '',
            durationMs: 0,
            exitCode: null
        });
    }

    if (!quiet) printStep(`Running: ${check.name}`);
    const startTime = Date.now();
    try {
        const result = await runScript(fullPath, check.args(context), {
            timeout: 600000,
            cwd: context.projectPath
        });
        const durationMs = Date.now() - startTime;
        const skippedReason = result.code === 0 ? parseSkippedReason(result.stdout) : null;
        if (!check.required && skippedReason) {
            if (!quiet) printWarning(`${check.name}: SKIPPED (${skippedReason})`);
            return createCheckResult({
                name: check.name,
                category,
                required: check.required,
                status: 'skipped',
                reason: skippedReason,
                stdout: result.stdout,
                stderr: result.stderr,
                durationMs,
                exitCode: result.code
            });
        }
        const status = result.code === 0 ? 'passed' : result.code === 1 ? 'failed' : 'error';
        if (!quiet) {
            if (status === 'passed') printSuccess(`${check.name}: PASSED (${(durationMs / 1000).toFixed(1)}s)`);
            else if (status === 'failed') printError(`${check.name}: FAILED (${(durationMs / 1000).toFixed(1)}s)`);
            else printError(`${check.name}: ERROR (exit ${result.code})`);
            if (result.stderr) console.error(result.stderr.trimEnd());
        }
        return createCheckResult({
            name: check.name,
            category,
            required: check.required,
            status,
            stdout: result.stdout,
            stderr: result.stderr || (status === 'error' ? `Checker exited with code ${result.code}` : ''),
            durationMs,
            exitCode: result.code
        });
    } catch (error) {
        const durationMs = Date.now() - startTime;
        const message = error instanceof Error ? error.message : String(error);
        const status = error instanceof ScriptTimeoutError ? 'timeout' : 'error';
        if (!quiet) printError(`${check.name}: ${status === 'timeout' ? 'TIMEOUT' : `ERROR - ${message}`}`);
        return createCheckResult({
            name: check.name,
            category,
            required: check.required,
            status,
            stdout: error instanceof ScriptTimeoutError ? error.stdout : '',
            stderr: error instanceof ScriptTimeoutError
                ? [error.stderr, message].filter(Boolean).join('\n')
                : message,
            durationMs,
            exitCode: null
        });
    }
}

async function runNativeLinterCheck(
    spec: NativeLinterSpec,
    context: CheckContext,
    quiet: boolean
): Promise<CheckResult> {
    const hasManifest = spec.manifests.some(manifest => existsSync(join(context.projectPath, manifest)));
    if (!hasManifest) {
        return createCheckResult({
            name: spec.name,
            category: spec.category,
            required: false,
            status: 'skipped',
            reason: 'not_configured',
            stdout: `SKIPPED (not_configured): No ${spec.manifests.join(' or ')} found.`,
            durationMs: 0,
            exitCode: null
        });
    }

    const binaryPath = findNativeLinterBinary(spec);
    if (!binaryPath) {
        if (!quiet) printWarning(`${spec.name}: SKIPPED (not_configured - ${spec.binary} not installed)`);
        return createCheckResult({
            name: spec.name,
            category: spec.category,
            required: false,
            status: 'skipped',
            reason: 'not_configured',
            stdout: `SKIPPED (not_configured): ${spec.binary} binary not found on PATH.`,
            durationMs: 0,
            exitCode: null
        });
    }

    if (!quiet) printStep(`Running: ${spec.name}`);
    const startTime = Date.now();
    try {
        const result = await runCommand(binaryPath, [...spec.args], {
            timeout: 60000,
            cwd: context.projectPath
        });
        const durationMs = Date.now() - startTime;
        if (result.code !== 0 && spec.unavailableStderrPattern?.test(result.stderr)) {
            if (!quiet) printWarning(`${spec.name}: SKIPPED (not_configured)`);
            return createCheckResult({
                name: spec.name,
                category: spec.category,
                required: false,
                status: 'skipped',
                reason: 'not_configured',
                stdout: result.stdout,
                stderr: result.stderr,
                durationMs,
                exitCode: null
            });
        }
        const status = result.code === 0 ? 'passed' : 'failed';
        if (!quiet) {
            if (status === 'passed') printSuccess(`${spec.name}: PASSED (${(durationMs / 1000).toFixed(1)}s)`);
            else printError(`${spec.name}: FAILED (${(durationMs / 1000).toFixed(1)}s)`);
            if (result.stderr) console.error(result.stderr.trimEnd());
        }
        return createCheckResult({
            name: spec.name,
            category: spec.category,
            required: false,
            status,
            stdout: result.stdout,
            stderr: result.stderr,
            durationMs,
            exitCode: result.code
        });
    } catch (error) {
        const durationMs = Date.now() - startTime;
        const errCode = (error as NodeJS.ErrnoException)?.code;
        if (errCode === 'ENOENT' || errCode === 'EINVAL' || errCode === 'EACCES') {
            if (!quiet) printWarning(`${spec.name}: SKIPPED (not_configured)`);
            return createCheckResult({
                name: spec.name,
                category: spec.category,
                required: false,
                status: 'skipped',
                reason: 'not_configured',
                stdout: `SKIPPED (not_configured): ${spec.binary} could not be executed (${errCode}).`,
                durationMs,
                exitCode: null
            });
        }
        const message = error instanceof Error ? error.message : String(error);
        const status = error instanceof ScriptTimeoutError ? 'timeout' : 'error';
        if (!quiet) printError(`${spec.name}: ${status === 'timeout' ? 'TIMEOUT' : `ERROR - ${message}`}`);
        return createCheckResult({
            name: spec.name,
            category: spec.category,
            required: false,
            status,
            stdout: error instanceof ScriptTimeoutError ? error.stdout : '',
            stderr: error instanceof ScriptTimeoutError
                ? [error.stderr, message].filter(Boolean).join('\n')
                : message,
            durationMs,
            exitCode: null
        });
    }
}

function emitReport(
    results: CheckResult[],
    format: 'text' | 'json',
    projectPath: string,
    url: string | null,
    startTime: Date
): void {
    if (format === 'json') console.log(formatJsonOutput(results, projectPath, url, startTime));
    else printFinalReport(results, startTime);
}

function requestedJson(args: string[]): boolean {
    return args.includes('--json')
        || args.includes('--format=json')
        || args.some((arg, index) => arg === '--format' && args[index + 1] === 'json');
}

function emitConfigurationError(args: string[], message: string, reason: string): 2 {
    if (requestedJson(args)) {
        console.log(formatJsonOutput([createCheckResult({
            name: 'Configuration',
            category: 'Configuration',
            required: true,
            status: 'error',
            reason,
            stderr: message,
        })], resolve('.'), null, new Date()));
    } else {
        console.error(message);
    }
    return 2;
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
    let values: {
        root?: string;
        url?: string;
        'no-e2e': boolean;
        'stop-on-fail': boolean;
        format?: string;
        json: boolean;
        mode: string;
    };
    let positionals: string[];
    try {
        ({ values, positionals } = parseArgs({
            args,
            allowPositionals: true,
            options: {
                root: { type: 'string' },
                url: { type: 'string' },
                'no-e2e': { type: 'boolean', default: false },
                'stop-on-fail': { type: 'boolean', default: false },
                format: { type: 'string' },
                json: { type: 'boolean', default: false },
                mode: { type: 'string', default: 'auto' }
            }
        }) as { values: typeof values; positionals: string[] });
    } catch (error) {
        return emitConfigurationError(args, error instanceof Error ? error.message : String(error), 'invalid_arguments');
    }

    if (
        positionals.length > 1
        || (values.root !== undefined && positionals.length > 0)
        || (values.root !== undefined && values.root.trim() === '')
        || (values.format !== undefined && values.format !== 'text' && values.format !== 'json')
        || (values.mode !== 'auto' && values.mode !== 'maintainer' && values.mode !== 'consumer')
    ) {
        return emitConfigurationError(
            args,
            'Usage: node --import tsx .agent/scripts/verify_all.ts [project] [--root <dir>] [--url URL] [--mode auto|maintainer|consumer] [--no-e2e] [--stop-on-fail] [--format text|json] [--json]',
            'invalid_arguments'
        );
    }

    const format: 'text' | 'json' = values.json || values.format === 'json' ? 'json' : 'text';
    const quiet = format === 'json';
    const projectPath = resolve(values.root ?? positionals[0] ?? '.');
    try {
        await access(projectPath);
    } catch {
        return emitConfigurationError(args, `Project path does not exist: ${projectPath}`, 'project_not_found');
    }

    const resolvedMode: 'maintainer' | 'consumer' = values.mode === 'auto'
        ? detectVerifyMode(projectPath)
        : (values.mode as 'maintainer' | 'consumer');

    const url = values.url ?? null;
    const context: CheckContext = {
        projectPath,
        kitRoot: KIT_ROOT,
        url,
        mode: resolvedMode,
    };
    const startTime = new Date();
    const results: CheckResult[] = [];
    if (!quiet) {
        printHeader('🚀 PikaKit - FULL VERIFICATION SUITE');
        console.log(`Project: ${projectPath}`);
        console.log(`Mode: ${resolvedMode}${values.mode === 'auto' ? ' (auto-detected)' : ''}`);
        console.log(`URL: ${url || 'Not provided'}`);
        console.log(`Started: ${startTime.toLocaleString()}`);
    }

    const suites = resolvedMode === 'maintainer' ? MAINTAINER_SUITE : CONSUMER_SUITE;
    let stopped = false;
    for (const suite of suites) {
        if (!quiet) printHeader(`📋 ${suite.category.toUpperCase()}`);
        for (const check of suite.checks) {
            const result = await runCheck(check, suite.category, context, quiet);
            results.push(result);
            if (values['stop-on-fail'] && check.required && result.status !== 'passed') {
                stopped = true;
                if (!quiet) printError(`CRITICAL: ${check.name} did not pass. Stopping verification.`);
                break;
            }
        }
        if (stopped) break;
    }

    if (!stopped && resolvedMode === 'consumer') {
        if (!quiet) printHeader('📋 NATIVE LINTERS');
        for (const linter of NATIVE_LINTERS) {
            results.push(await runNativeLinterCheck(linter, context, quiet));
        }
    }

    emitReport(results, format, projectPath, url, startTime);
    return getReportVerdict(results).exitCode;
}

const isMain = Boolean(
    process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) {
    main().then(code => {
        process.exitCode = code;
    }).catch(error => {
        process.exitCode = emitConfigurationError(
            process.argv.slice(2),
            error instanceof Error ? error.message : String(error),
            'unexpected_error'
        );
    });
}
