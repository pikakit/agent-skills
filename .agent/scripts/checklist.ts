#!/usr/bin/env node
/** Priority-ordered validation orchestrator. */

import { realpathSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { access, readFile } from 'node:fs/promises';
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
    printSummary,
    type CheckResult
} from './utils/reporter.ts';

export type ChecklistMode = 'auto' | 'maintainer' | 'consumer';
export type ResolvedChecklistMode = 'maintainer' | 'consumer';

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

interface CheckContext {
    projectPath: string;
    scriptRoot: string;
    url: string | null;
}

interface CheckConfig {
    name: string;
    category: string;
    script: string;
    required: boolean;
    args: (context: CheckContext) => string[];
}

const DOMAIN_CHECKS: CheckConfig[] = [
    { name: 'Static Security Audit', category: 'Security', script: '.agent/skills/security-scanner/scripts/security_audit.ts', required: false, args: context => [context.projectPath] },
    { name: 'Wrangler Config Audit', category: 'Cloudflare', script: '.agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts', required: false, args: context => [context.projectPath] },
    { name: 'Next.js Audit', category: 'Frontend', script: '.agent/skills/nextjs-pro/scripts/nextjs_audit.ts', required: false, args: context => [context.projectPath] },
    { name: 'TypeScript Hygiene Audit', category: 'Code Quality', script: '.agent/skills/typescript-expert/scripts/ts_hygiene_audit.ts', required: false, args: context => [context.projectPath] },
    { name: 'API Contract Audit', category: 'API', script: '.agent/skills/api-architect/scripts/api_contract_audit.ts', required: false, args: context => [context.projectPath] },
    { name: 'Schema Validation', category: 'Data Layer', script: '.agent/skills/data-modeler/scripts/schema_validator.ts', required: false, args: context => [context.projectPath] },
    { name: 'UX Audit', category: 'UX & Accessibility', script: '.agent/skills/design-system/scripts/ux_audit.ts', required: false, args: context => [context.projectPath] },
    { name: 'SEO Check', category: 'SEO & Content', script: '.agent/skills/seo-optimizer/scripts/seo_checker.ts', required: false, args: context => [context.projectPath] },
    { name: 'Mobile Audit', category: 'Mobile', script: '.agent/skills/mobile-design/scripts/mobile_audit.ts', required: false, args: context => [context.projectPath] }
];

const CORE_CHECKS: CheckConfig[] = [
    { name: 'Workflow Audit', category: 'Core', script: '.agent/scripts/audit_workflows.ts', required: true, args: () => [] },
    { name: 'Global Rule Audit', category: 'Core', script: '.agent/scripts/audit_rules.ts', required: true, args: () => [] },
    { name: 'Skill Audit', category: 'Core', script: '.agent/scripts/skill-audit.ts', required: true, args: () => [] },
    { name: 'Knowledge Audit', category: 'Core', script: '.agent/skills/knowledge-linter/scripts/audit_knowledge.ts', required: true, args: () => [] },
    { name: 'Security Scan', category: 'Core', script: '.agent/skills/knowledge-compiler/scripts/secret-scanner.ts', required: true, args: () => ['--all'] },
    { name: 'TypeScript Typecheck', category: 'Core', script: '.agent/scripts/typecheck.ts', required: true, args: () => [] },
    { name: 'Test Suite', category: 'Core', script: '.agent/scripts/run-tests.ts', required: true, args: () => [] },
    { name: 'Studio Data Integrity', category: 'Core', script: '.agent/skills/studio/scripts/validate_data.ts', required: true, args: () => [] },
    { name: 'Documentation Integrity', category: 'Core', script: '.agent/scripts/validate_docs.ts', required: true, args: () => [] },
    ...DOMAIN_CHECKS
];

const CONSUMER_CHECKS: CheckConfig[] = [
    { name: 'Security Scan', category: 'Security', script: '.agent/skills/knowledge-compiler/scripts/secret-scanner.ts', required: true, args: context => [context.projectPath] },
    ...DOMAIN_CHECKS
];

async function pathExists(target: string): Promise<boolean> {
    try {
        await access(target);
        return true;
    } catch {
        return false;
    }
}

export async function detectChecklistMode(projectPath: string): Promise<ResolvedChecklistMode> {
    const [hasSkillSchema, hasWorkflowCatalog] = await Promise.all([
        pathExists(join(projectPath, '.agent', 'standards', 'skill.schema.json')),
        pathExists(join(projectPath, '.agent', 'scripts', 'workflow-catalog.ts'))
    ]);
    if (!hasSkillSchema || !hasWorkflowCatalog) {
        return 'consumer';
    }
    try {
        const pkg = JSON.parse(await readFile(join(projectPath, 'package.json'), 'utf8')) as { name?: unknown };
        return pkg.name === 'agent-skill-kit' ? 'maintainer' : 'consumer';
    } catch {
        return 'consumer';
    }
}

export function parseSkippedReason(stdout: string): string | null {
    const trimmed = stdout.trim();
    if (!trimmed) return null;

    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
        try {
            const parsed = JSON.parse(trimmed) as { status?: unknown; reason?: unknown };
            if (parsed.status === 'skipped') {
                return typeof parsed.reason === 'string' && parsed.reason.trim()
                    ? parsed.reason.trim()
                    : 'not_configured';
            }
        } catch {
            // Fall through to text marker detection.
        }
    }

    const match = trimmed.match(/^SKIPPED\s*\(([a-z0-9_:-]+)\)\s*:/im);
    return match ? match[1] : null;
}

async function runCheck(
    check: CheckConfig,
    context: CheckContext,
    quiet: boolean,
    verbose: boolean
): Promise<CheckResult> {
    const fullPath = join(context.scriptRoot, check.script);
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
            category: check.category,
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
            timeout: 300000,
            cwd: context.projectPath
        });
        const durationMs = Date.now() - startTime;
        const skippedReason = result.code === 0 && !check.required
            ? parseSkippedReason(result.stdout)
            : null;
        const status = skippedReason
            ? 'skipped'
            : result.code === 0 ? 'passed' : result.code === 1 ? 'failed' : 'error';
        if (!quiet) {
            if (status === 'passed') printSuccess(`${check.name}: PASSED`);
            else if (status === 'skipped') printWarning(`${check.name}: SKIPPED (${skippedReason})`);
            else if (status === 'failed') printError(`${check.name}: FAILED`);
            else printError(`${check.name}: ERROR (exit ${result.code})`);
            if (verbose && result.stdout) console.log(result.stdout.trimEnd());
            if (result.stderr) console.error(result.stderr.trimEnd());
        }
        return createCheckResult({
            name: check.name,
            category: check.category,
            required: check.required,
            status,
            reason: skippedReason ?? '',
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
            category: check.category,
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
    quiet: boolean,
    verbose: boolean
): Promise<CheckResult> {
    const manifestChecks = await Promise.all(
        spec.manifests.map(manifest => pathExists(join(context.projectPath, manifest)))
    );
    if (!manifestChecks.some(Boolean)) {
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
            if (status === 'passed') printSuccess(`${spec.name}: PASSED`);
            else printError(`${spec.name}: FAILED`);
            if (verbose && result.stdout) console.log(result.stdout.trimEnd());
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
    else printSummary(results);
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
        'skip-performance': boolean;
        format?: string;
        json: boolean;
        mode: string;
        verbose: boolean;
    };
    let positionals: string[];
    try {
        ({ values, positionals } = parseArgs({
            args,
            allowPositionals: true,
            options: {
                root: { type: 'string' },
                url: { type: 'string' },
                'skip-performance': { type: 'boolean', default: false },
                format: { type: 'string' },
                json: { type: 'boolean', default: false },
                mode: { type: 'string', default: 'auto' },
                verbose: { type: 'boolean', short: 'v', default: false }
            }
        }) as { values: typeof values; positionals: string[] });
    } catch (error) {
        return emitConfigurationError(args, error instanceof Error ? error.message : String(error), 'invalid_arguments');
    }

    const validModes = new Set<string>(['auto', 'maintainer', 'consumer']);
    if (
        positionals.length > 1
        || (values.root !== undefined && positionals.length > 0)
        || (values.root !== undefined && values.root.trim() === '')
        || (values.format !== undefined && values.format !== 'text' && values.format !== 'json')
        || !validModes.has(values.mode)
    ) {
        return emitConfigurationError(
            args,
            'Usage: node --import tsx .agent/scripts/checklist.ts [project] [--root <dir>] [--url URL] [--skip-performance] [--mode auto|maintainer|consumer] [--format text|json] [--json] [-v]',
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

    const requestedMode = values.mode as ChecklistMode;
    const resolvedMode: ResolvedChecklistMode = requestedMode === 'auto'
        ? await detectChecklistMode(projectPath)
        : requestedMode;
    const scriptRoot = resolvedMode === 'maintainer' ? projectPath : KIT_ROOT;
    const checks = resolvedMode === 'maintainer' ? CORE_CHECKS : CONSUMER_CHECKS;

    const url = values.url ?? null;
    const context: CheckContext = { projectPath, scriptRoot, url };
    const startTime = new Date();
    const results: CheckResult[] = [];

    if (!quiet) {
        printHeader('🚀 PikaKit - MASTER CHECKLIST');
        console.log(`Project: ${projectPath}`);
        console.log(`Mode: ${resolvedMode}${requestedMode === 'auto' ? ' (auto-detected)' : ''}`);
        console.log(`URL: ${url || 'Not provided'}`);
        printHeader(resolvedMode === 'maintainer' ? '📋 CORE CHECKS' : '📋 CONSUMER CHECKS');
    }

    for (const check of checks) {
        const result = await runCheck(check, context, quiet, values.verbose);
        results.push(result);
        if (resolvedMode === 'maintainer' && check.required && result.status !== 'passed') {
            if (!quiet) printError(`CRITICAL: ${check.name} did not pass. Stopping checklist.`);
            emitReport(results, format, projectPath, url, startTime);
            return getReportVerdict(results).exitCode;
        }
    }

    if (resolvedMode === 'consumer') {
        for (const linter of NATIVE_LINTERS) {
            results.push(await runNativeLinterCheck(linter, context, quiet, values.verbose));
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
