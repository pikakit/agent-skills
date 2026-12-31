#!/usr/bin/env node
/** Transactional TypeScript diagnostic checker and conservative auto-fixer. */

import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs, promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const execFileAsync = promisify(execFile);
const VERSION = '2.2.0';
const MAX_CYCLES = 3;
const MAX_TEXT_DIAGNOSTICS = 25;

export interface Diagnostic {
    file: string | null;
    line: number;
    column: number;
    severity: 'error' | 'warning';
    code: string;
    message: string;
}

export interface TypeCheckResult {
    errors: Diagnostic[];
    warnings: Diagnostic[];
    skipped: boolean;
    configsChecked?: string[];
}

export interface AppliedFix extends Diagnostic {
    file: string;
    fix: string;
}

export interface ProblemCheckerResult {
    version: string;
    directory: string;
    cycles: number;
    status: 'CLEAN' | 'BLOCKED' | 'ERROR' | 'SKIPPED';
    reason?: string;
    configsChecked: string[];
    totalFixed: number;
    errors: Diagnostic[];
    warnings: Diagnostic[];
    fixes: AppliedFix[];
    unfixed: Diagnostic[];
    changedFiles: string[];
    rolledBack: boolean;
    rollbackReason: string | null;
    diagnosticsBefore: { errors: number; warnings: number };
    diagnosticsAfter: { errors: number; warnings: number };
    error?: string;
}

export interface ProblemCheckerOptions {
    directory: string;
    fix?: boolean;
    typeCheck?: (directory: string) => Promise<TypeCheckResult>;
    onLog?: (message: string) => void;
}

interface FixCandidate {
    content: string;
    description: string;
}

interface FixBatch {
    fixed: AppliedFix[];
    unfixed: Diagnostic[];
    snapshots: Map<string, string>;
}

interface ExecFailure extends Error {
    code?: number | string;
    stdout?: string | Buffer;
    stderr?: string | Buffer;
    killed?: boolean;
    signal?: NodeJS.Signals;
}

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function outputText(value: string | Buffer | undefined): string {
    return typeof value === 'string' ? value : value?.toString('utf-8') ?? '';
}

export function parseTypeScriptOutput(output: string, directory: string): Pick<TypeCheckResult, 'errors' | 'warnings'> {
    const errors: Diagnostic[] = [];
    const warnings: Diagnostic[] = [];
    const located = /^(.+?)\((\d+),(\d+)\):\s+(error|warning)\s+(TS\d+):\s+(.+)$/;
    const global = /^(error|warning)\s+(TS\d+):\s+(.+)$/;

    for (const rawLine of output.split(/\r?\n/)) {
        const line = rawLine.trim();
        const match = line.match(located);
        const generic = match ? null : line.match(global);
        if (!match && !generic) continue;
        const severity = (match?.[4] ?? generic?.[1]) === 'warning' ? 'warning' : 'error';
        const diagnostic: Diagnostic = match
            ? {
                file: path.resolve(directory, match[1]),
                line: Number(match[2]),
                column: Number(match[3]),
                severity,
                code: match[5],
                message: match[6].trim(),
            }
            : {
                file: null,
                line: 0,
                column: 0,
                severity,
                code: generic![2],
                message: generic![3].trim(),
            };
        (severity === 'error' ? errors : warnings).push(diagnostic);
    }
    return { errors, warnings };
}

interface TsConfigShape {
    files?: unknown;
    references?: unknown;
}

function stripJsonc(input: string): string {
    const text = input.charCodeAt(0) === 0xFEFF ? input.slice(1) : input;
    let withoutComments = '';
    let i = 0;
    let inString = false;

    while (i < text.length) {
        const ch = text[i];
        const next = text[i + 1];

        if (inString) {
            withoutComments += ch;
            if (ch === '\\' && i + 1 < text.length) {
                withoutComments += next;
                i += 2;
                continue;
            }
            if (ch === '"') inString = false;
            i += 1;
            continue;
        }

        if (ch === '"') {
            inString = true;
            withoutComments += ch;
            i += 1;
            continue;
        }

        if (ch === '/' && next === '/') {
            i += 2;
            while (i < text.length && text[i] !== '\n') i += 1;
            continue;
        }

        if (ch === '/' && next === '*') {
            i += 2;
            while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
            if (i < text.length) i += 2;
            continue;
        }

        withoutComments += ch;
        i += 1;
    }

    // Remove trailing commas before closing '}' or ']' outside strings.
    let cleaned = '';
    inString = false;
    for (let index = 0; index < withoutComments.length; index += 1) {
        const ch = withoutComments[index];
        if (inString) {
            cleaned += ch;
            if (ch === '\\' && index + 1 < withoutComments.length) {
                cleaned += withoutComments[index + 1];
                index += 1;
                continue;
            }
            if (ch === '"') inString = false;
            continue;
        }
        if (ch === '"') {
            inString = true;
            cleaned += ch;
            continue;
        }
        if (ch === ',') {
            let lookahead = index + 1;
            while (lookahead < withoutComments.length && /\s/.test(withoutComments[lookahead])) {
                lookahead += 1;
            }
            if (withoutComments[lookahead] === '}' || withoutComments[lookahead] === ']') {
                continue;
            }
        }
        cleaned += ch;
    }

    return cleaned;
}

function parseTsConfigSafe(configPath: string): TsConfigShape | null {
    try {
        const raw = fs.readFileSync(configPath, 'utf-8');
        const parsed: unknown = JSON.parse(stripJsonc(raw));
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
            ? (parsed as TsConfigShape)
            : null;
    } catch {
        return null;
    }
}

export function resolveTypeScriptProjects(directory: string): string[] {
    const rootConfig = path.join(directory, 'tsconfig.json');
    if (!fs.existsSync(rootConfig)) return [];

    const visited = new Set<string>();
    const runnable: string[] = [];

    const collect = (configPath: string): void => {
        const resolvedPath = path.resolve(configPath);
        const key = process.platform === 'win32' ? resolvedPath.toLowerCase() : resolvedPath;
        if (visited.has(key) || !fs.existsSync(resolvedPath)) return;
        visited.add(key);

        const cfg = parseTsConfigSafe(resolvedPath);
        const isSolutionStyle = cfg !== null
            && Array.isArray(cfg.files)
            && cfg.files.length === 0
            && Array.isArray(cfg.references)
            && cfg.references.length > 0;

        if (!isSolutionStyle) {
            runnable.push(resolvedPath);
            return;
        }

        const beforeCount = runnable.length;
        for (const entry of cfg.references as unknown[]) {
            if (!entry || typeof entry !== 'object') continue;
            const refPath = (entry as { path?: unknown }).path;
            if (typeof refPath !== 'string' || !refPath.trim()) continue;
            let candidate = path.resolve(path.dirname(resolvedPath), refPath);
            if (fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
                candidate = path.join(candidate, 'tsconfig.json');
            } else if (!candidate.endsWith('.json') && fs.existsSync(`${candidate}.json`)) {
                candidate = `${candidate}.json`;
            }
            if (fs.existsSync(candidate)) {
                collect(candidate);
            }
        }

        if (runnable.length === beforeCount) {
            runnable.push(resolvedPath);
        }
    };

    collect(rootConfig);
    return runnable;
}

function diagnosticExactKey(diagnostic: Diagnostic): string {
    const fileKey = diagnostic.file
        ? (process.platform === 'win32' ? diagnostic.file.toLowerCase() : diagnostic.file)
        : '<global>';
    return `${fileKey}|${diagnostic.line}|${diagnostic.column}|${diagnostic.severity}|${diagnostic.code}|${diagnostic.message}`;
}

export async function runTypeCheck(directory: string): Promise<TypeCheckResult> {
    const configs = resolveTypeScriptProjects(directory);
    if (configs.length === 0) {
        return { errors: [], warnings: [], skipped: true, configsChecked: [] };
    }

    let tscPath: string;
    try {
        const projectRequire = createRequire(path.join(directory, 'package.json'));
        tscPath = projectRequire.resolve('typescript/bin/tsc');
    } catch {
        try {
            const kitRequire = createRequire(import.meta.url);
            tscPath = kitRequire.resolve('typescript/bin/tsc');
        } catch (error: unknown) {
            throw new Error(`Unable to resolve TypeScript compiler: ${errorMessage(error)}`);
        }
    }

    const errors: Diagnostic[] = [];
    const warnings: Diagnostic[] = [];
    const seen = new Set<string>();
    const configsChecked: string[] = [];

    const appendUnique = (items: Diagnostic[], target: Diagnostic[]): void => {
        for (const item of items) {
            const key = diagnosticExactKey(item);
            if (seen.has(key)) continue;
            seen.add(key);
            target.push(item);
        }
    };

    for (const configPath of configs) {
        const relConfig = path.relative(directory, configPath).replace(/\\/g, '/') || 'tsconfig.json';
        configsChecked.push(relConfig);
        try {
            await execFileAsync(
                process.execPath,
                [tscPath, '--noEmit', '--pretty', 'false', '-p', configPath],
                {
                    cwd: directory,
                    timeout: 60_000,
                    maxBuffer: 10 * 1024 * 1024,
                    windowsHide: true,
                },
            );
        } catch (error: unknown) {
            const failure = error as ExecFailure;
            const combined = `${outputText(failure.stdout)}\n${outputText(failure.stderr)}`.trim();
            const diagnostics = parseTypeScriptOutput(combined, directory);
            if (diagnostics.errors.length > 0 || diagnostics.warnings.length > 0) {
                appendUnique(diagnostics.errors, errors);
                appendUnique(diagnostics.warnings, warnings);
                continue;
            }
            const detail = combined || failure.message;
            throw new Error(`TypeScript check failed operationally (${relConfig}): ${detail}`);
        }
    }

    return { errors, warnings, skipped: false, configsChecked };
}

function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasImportedName(content: string, name: string): boolean {
    const escaped = escapeRegex(name);
    return new RegExp(`import\\s+(?:type\\s+)?(?:[^;\\n]*\\b${escaped}\\b)[^;\\n]*from\\s*['\"][^'\"]+['\"]`).test(content);
}

function insertImportStatement(content: string, statement: string): string {
    const hasBom = content.startsWith('\uFEFF');
    const body = hasBom ? content.slice(1) : content;
    const newline = body.includes('\r\n') ? '\r\n' : '\n';
    const lines = body.split(/\r?\n/);

    let insertAt = 0;
    if (lines.length > 0 && lines[0].startsWith('#!')) {
        insertAt = 1;
    }

    const directiveRe = /^\s*(['"])(?:use client|use server|use strict)\1\s*;?\s*(?:\/\/.*|\/\*.*\*\/)?\s*$/;
    let scan = insertAt;
    let inBlockComment = false;
    while (scan < lines.length) {
        const trimmed = lines[scan].trim();
        if (inBlockComment) {
            if (trimmed.includes('*/')) inBlockComment = false;
            scan += 1;
            continue;
        }
        if (trimmed === '' || trimmed.startsWith('//')) {
            scan += 1;
            continue;
        }
        if (trimmed.startsWith('/*')) {
            if (!trimmed.includes('*/')) inBlockComment = true;
            scan += 1;
            continue;
        }
        if (directiveRe.test(lines[scan])) {
            scan += 1;
            insertAt = scan;
            continue;
        }
        break;
    }

    lines.splice(insertAt, 0, statement);
    return `${hasBom ? '\uFEFF' : ''}${lines.join(newline)}`;
}

function addNamedReactImport(content: string, name: string): string {
    const namedReact = /import\s*{([^}]+)}\s*from\s*['"]react['"];?/;
    const match = content.match(namedReact);
    if (!match) return insertImportStatement(content, `import { ${name} } from 'react';`);
    const imports = match[1].split(',').map(value => value.trim()).filter(Boolean);
    if (!imports.some(value => new RegExp(`\\b${escapeRegex(name)}\\b`).test(value))) imports.push(name);
    return content.replace(namedReact, `import { ${imports.join(', ')} } from 'react';`);
}

export function tryFix(content: string, problem: Diagnostic, filePath: string): FixCandidate | null {
    const ext = path.extname(filePath).toLowerCase();
    const missingName = problem.message.match(/Cannot find name '([A-Za-z_$][\w$]*)'/)?.[1];
    if (missingName) {
        const reactImports = new Set([
            'Fragment', 'Suspense', 'createContext', 'forwardRef', 'lazy', 'memo',
            'useCallback', 'useContext', 'useEffect', 'useMemo', 'useReducer',
            'useRef', 'useState',
        ]);
        if (reactImports.has(missingName) && !hasImportedName(content, missingName)) {
            return {
                content: addNamedReactImport(content, missingName),
                description: `Added '${missingName}' to React imports`,
            };
        }

        const nextImports: Record<string, { module: string; named: boolean }> = {
            Image: { module: 'next/image', named: false },
            Link: { module: 'next/link', named: false },
            usePathname: { module: 'next/navigation', named: true },
            useRouter: { module: 'next/navigation', named: true },
            useSearchParams: { module: 'next/navigation', named: true },
        };
        const nextImport = nextImports[missingName];
        if (nextImport && !hasImportedName(content, missingName)) {
            const statement = nextImport.named
                ? `import { ${missingName} } from '${nextImport.module}';`
                : `import ${missingName} from '${nextImport.module}';`;
            return {
                content: insertImportStatement(content, statement),
                description: `Added '${missingName}' import from '${nextImport.module}'`,
            };
        }
    }

    if (problem.message.includes("Cannot find namespace 'JSX'") && !hasImportedName(content, 'JSX')) {
        return {
            content: insertImportStatement(content, "import type { JSX } from 'react';"),
            description: "Imported React's JSX namespace",
        };
    }

    if (problem.message.includes('is declared but') && problem.message.includes('never used')) {
        const variable = problem.message.match(/'([^']+)'/)?.[1];
        if (variable && !variable.startsWith('_') && problem.line >= 1) {
            const newline = content.includes('\r\n') ? '\r\n' : '\n';
            const lines = content.split(/\r?\n/);
            const lineIndex = problem.line - 1;
            if (lineIndex >= 0 && lineIndex < lines.length) {
                const targetLine = lines[lineIndex];
                const declaration = new RegExp(`\\b(const|let|var|function)\\s+${escapeRegex(variable)}\\b`);
                if (declaration.test(targetLine)) {
                    lines[lineIndex] = targetLine.replace(declaration, `$1 _${variable}`);
                    return {
                        content: lines.join(newline),
                        description: `Prefixed unused '${variable}' with '_'`,
                    };
                }
            }
        }
    }

    if (problem.message.includes('@import') && problem.message.includes('precede') && (ext === '.css' || ext === '.scss')) {
        const newline = content.includes('\r\n') ? '\r\n' : '\n';
        const lines = content.split(/\r?\n/);
        const imports = lines.filter(line => line.trimStart().startsWith('@import '));
        if (imports.length > 0) {
            const remaining = lines.filter(line => !line.trimStart().startsWith('@import '));
            const charsetIndex = remaining.findIndex(line => /^\uFEFF?\s*@charset\b/i.test(line));
            const insertAt = charsetIndex >= 0 ? charsetIndex + 1 : 0;
            remaining.splice(insertAt, 0, ...imports);
            return {
                content: remaining.join(newline),
                description: `Moved ${imports.length} @import rule(s) after @charset`,
            };
        }
    }

    return null;
}

function isInsideRoot(root: string, file: string): boolean {
    const relative = path.relative(root, file);
    return relative !== '' && !relative.startsWith(`..${path.sep}`) && relative !== '..' && !path.isAbsolute(relative);
}

function rollback(snapshots: Map<string, string>): void {
    const failures: string[] = [];
    for (const [file, content] of snapshots) {
        try {
            fs.writeFileSync(file, content, 'utf-8');
        } catch (error: unknown) {
            failures.push(`${file}: ${errorMessage(error)}`);
        }
    }
    if (failures.length > 0) throw new Error(`Rollback failed: ${failures.join('; ')}`);
}

function applyAutoFixes(problems: Diagnostic[], directory: string): FixBatch {
    const fixed: AppliedFix[] = [];
    const unfixed: Diagnostic[] = [];
    const snapshots = new Map<string, string>();
    const byFile = new Map<string, Diagnostic[]>();
    const realRoot = fs.realpathSync(directory);

    for (const problem of problems) {
        if (!problem.file || !fs.existsSync(problem.file)) {
            unfixed.push(problem);
            continue;
        }
        const realFile = fs.realpathSync(problem.file);
        if (!isInsideRoot(realRoot, realFile)) {
            unfixed.push(problem);
            continue;
        }
        const list = byFile.get(realFile) ?? [];
        list.push(problem);
        byFile.set(realFile, list);
    }

    try {
        for (const [file, fileProblems] of byFile) {
            const original = fs.readFileSync(file, 'utf-8');
            let content = original;
            const fileFixes: AppliedFix[] = [];
            const orderedProblems = [...fileProblems].sort((left, right) => {
                const leftUnused = left.message.includes('is declared but') && left.message.includes('never used') ? 0 : 1;
                const rightUnused = right.message.includes('is declared but') && right.message.includes('never used') ? 0 : 1;
                return leftUnused - rightUnused;
            });
            for (const problem of orderedProblems) {
                const candidate = tryFix(content, problem, file);
                if (!candidate || candidate.content === content) {
                    unfixed.push(problem);
                    continue;
                }
                content = candidate.content;
                fileFixes.push({ ...problem, file, fix: candidate.description });
            }
            if (content !== original) {
                snapshots.set(file, original);
                fs.writeFileSync(file, content, 'utf-8');
                fixed.push(...fileFixes);
            }
        }
    } catch (error: unknown) {
        rollback(snapshots);
        throw error;
    }
    return { fixed, unfixed, snapshots };
}

function safeRealpath(targetPath: string): string {
    try {
        return fs.realpathSync(targetPath);
    } catch {
        return targetPath;
    }
}

function diagnosticFingerprint(diagnostic: Diagnostic, directory: string): string {
    const relativeFile = diagnostic.file
        ? path.relative(safeRealpath(directory), safeRealpath(diagnostic.file))
        : '<global>';
    const file = process.platform === 'win32' ? relativeFile.toLowerCase() : relativeFile;
    return `${file}|${diagnostic.severity}|${diagnostic.code}|${diagnostic.message.replace(/\s+/g, ' ').trim()}`;
}

function newDiagnostics(before: Diagnostic[], after: Diagnostic[], directory: string): Diagnostic[] {
    const counts = new Map<string, number>();
    for (const diagnostic of before) {
        const key = diagnosticFingerprint(diagnostic, directory);
        counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return after.filter(diagnostic => {
        const key = diagnosticFingerprint(diagnostic, directory);
        const count = counts.get(key) ?? 0;
        if (count === 0) return true;
        counts.set(key, count - 1);
        return false;
    });
}

function createResult(directory: string): ProblemCheckerResult {
    return {
        version: VERSION,
        directory,
        cycles: 0,
        status: 'CLEAN',
        configsChecked: [],
        totalFixed: 0,
        errors: [],
        warnings: [],
        fixes: [],
        unfixed: [],
        changedFiles: [],
        rolledBack: false,
        rollbackReason: null,
        diagnosticsBefore: { errors: 0, warnings: 0 },
        diagnosticsAfter: { errors: 0, warnings: 0 },
    };
}

export async function runProblemChecker(options: ProblemCheckerOptions): Promise<{ exitCode: 0 | 1 | 2; result: ProblemCheckerResult }> {
    const directory = path.resolve(options.directory);
    const realDirectory = safeRealpath(directory);
    const check = options.typeCheck ?? runTypeCheck;
    const log = options.onLog ?? (() => undefined);
    const result = createResult(directory);
    let initial: TypeCheckResult;
    try {
        initial = await check(directory);
    } catch (error: unknown) {
        result.status = 'ERROR';
        result.error = errorMessage(error);
        return { exitCode: 2, result };
    }

    result.configsChecked = initial.configsChecked ?? [];
    result.diagnosticsBefore = { errors: initial.errors.length, warnings: initial.warnings.length };
    result.diagnosticsAfter = { ...result.diagnosticsBefore };
    if (initial.skipped) {
        result.status = 'SKIPPED';
        result.reason = 'not_configured';
        return { exitCode: 0, result };
    }
    if (initial.errors.length === 0 && initial.warnings.length === 0) return { exitCode: 0, result };
    if (!options.fix) {
        result.status = 'BLOCKED';
        result.errors = initial.errors;
        result.warnings = initial.warnings;
        return { exitCode: 1, result };
    }

    let currentErrors = initial.errors;
    let currentWarnings = initial.warnings;
    for (let cycle = 1; cycle <= MAX_CYCLES; cycle++) {
        result.cycles = cycle;
        const before = [...currentErrors, ...currentWarnings];
        let batch: FixBatch;
        try {
            batch = applyAutoFixes(before, directory);
        } catch (error: unknown) {
            result.status = 'ERROR';
            result.error = errorMessage(error);
            result.errors = currentErrors;
            result.warnings = currentWarnings;
            return { exitCode: 2, result };
        }

        if (batch.fixed.length === 0) {
            result.unfixed = batch.unfixed;
            break;
        }

        let recheck: TypeCheckResult;
        try {
            recheck = await check(directory);
        } catch (error: unknown) {
            try {
                rollback(batch.snapshots);
            } catch (rollbackError: unknown) {
                result.status = 'ERROR';
                result.error = `${errorMessage(error)}; ${errorMessage(rollbackError)}`;
                result.rollbackReason = 'rollback-failed';
                return { exitCode: 2, result };
            }
            result.status = 'ERROR';
            result.rolledBack = true;
            result.rollbackReason = 'typecheck-error';
            result.error = errorMessage(error);
            result.errors = currentErrors;
            result.warnings = currentWarnings;
            return { exitCode: 2, result };
        }

        const after = [...recheck.errors, ...recheck.warnings];
        const regressions = newDiagnostics(before, after, directory);
        if (regressions.length > 0 || after.length >= before.length) {
            try {
                rollback(batch.snapshots);
            } catch (error: unknown) {
                result.status = 'ERROR';
                result.error = errorMessage(error);
                result.rollbackReason = 'rollback-failed';
                return { exitCode: 2, result };
            }
            result.status = 'BLOCKED';
            result.rolledBack = true;
            result.rollbackReason = regressions.length > 0 ? 'new-diagnostics' : 'no-progress';
            result.unfixed = regressions.length > 0 ? regressions : before;
            result.errors = currentErrors;
            result.warnings = currentWarnings;
            return { exitCode: 1, result };
        }

        result.fixes.push(...batch.fixed);
        result.totalFixed += batch.fixed.length;
        result.changedFiles.push(...batch.snapshots.keys());
        currentErrors = recheck.errors;
        currentWarnings = recheck.warnings;
        result.diagnosticsAfter = { errors: currentErrors.length, warnings: currentWarnings.length };
        log(`Cycle ${cycle}: accepted ${batch.fixed.length} fix(es)`);
        if (after.length === 0) {
            result.changedFiles = [...new Set(result.changedFiles.map(file => path.relative(realDirectory, safeRealpath(file))))];
            return { exitCode: 0, result };
        }
    }

    result.status = 'BLOCKED';
    result.errors = currentErrors;
    result.warnings = currentWarnings;
    result.diagnosticsAfter = { errors: currentErrors.length, warnings: currentWarnings.length };
    result.changedFiles = [...new Set(result.changedFiles.map(file => path.relative(realDirectory, safeRealpath(file))))];
    return { exitCode: 1, result };
}

function helpText(): string {
    return [
        `Problem Checker v${VERSION}`,
        '',
        'Usage:',
        '  npm run problem-check -- [directory] [--root <dir>] [--fix] [--json] [--format text|json]',
        '  node --import tsx .agent/skills/problem-checker/scripts/check_problems.ts [directory] [--root <dir>] [--fix] [--format text|json]',
        '',
        'Exit codes: 0 clean/skipped, 1 diagnostics remain, 2 checker or usage error',
    ].join('\n');
}

function requestedJson(argv: string[]): boolean {
    return argv.includes('--json')
        || argv.includes('--format=json')
        || argv.some((arg, index) => arg === '--format' && argv[index + 1] === 'json');
}

function emitUsageError(argv: string[], message: string): 2 {
    if (requestedJson(argv)) {
        const result = createResult(process.cwd());
        result.status = 'ERROR';
        result.error = message;
        console.log(JSON.stringify(result, null, 2));
    } else {
        console.error(`ERROR: ${message}`);
        console.error(helpText());
    }
    return 2;
}

export async function main(argv = process.argv.slice(2)): Promise<0 | 1 | 2> {
    let values: { root?: string; fix: boolean; json: boolean; format: string; help: boolean };
    let positionals: string[];
    try {
        ({ values, positionals } = parseArgs({
            args: argv,
            allowPositionals: true,
            options: {
                root: { type: 'string' },
                fix: { type: 'boolean', default: false },
                json: { type: 'boolean', default: false },
                format: { type: 'string', default: 'text' },
                help: { type: 'boolean', short: 'h', default: false },
            },
        }) as { values: typeof values; positionals: string[] });
    } catch (error: unknown) {
        return emitUsageError(argv, errorMessage(error));
    }

    if (values.help) {
        console.log(helpText());
        return 0;
    }

    if (values.format !== 'text' && values.format !== 'json') {
        return emitUsageError(argv, `Invalid --format value: ${values.format}`);
    }

    if (positionals.length > 1 || (values.root && positionals.length > 0)) {
        return emitUsageError(argv, 'Specify at most one target directory via positional argument or --root');
    }

    const json = values.json || values.format === 'json';
    const rawTarget = values.root ?? positionals[0] ?? process.cwd();
    const directory = path.resolve(rawTarget);

    let dirStat: fs.Stats;
    try {
        dirStat = fs.statSync(directory);
    } catch {
        return emitUsageError(argv, `Target directory does not exist: ${directory}`);
    }
    if (!dirStat.isDirectory()) {
        return emitUsageError(argv, `Target path is not a directory: ${directory}`);
    }

    const execution = await runProblemChecker({
        directory,
        fix: values.fix,
        onLog: json ? undefined : message => console.log(message),
    });

    if (json) {
        console.log(JSON.stringify(execution.result, null, 2));
    } else if (execution.result.status === 'CLEAN') {
        console.log(`No TypeScript diagnostics found. Fixed: ${execution.result.totalFixed}`);
    } else if (execution.result.status === 'SKIPPED') {
        console.log('SKIPPED (not_configured): No tsconfig.json found; TypeScript check skipped.');
    } else if (execution.result.status === 'BLOCKED') {
        console.error(
            `BLOCKED: ${execution.result.errors.length} error(s), ${execution.result.warnings.length} warning(s) remain`,
        );
        if (execution.result.rolledBack) {
            console.error(`Changes rolled back: ${execution.result.rollbackReason}`);
        }
        const diagnostics = [...execution.result.errors, ...execution.result.warnings];
        for (const diag of diagnostics.slice(0, MAX_TEXT_DIAGNOSTICS)) {
            const location = diag.file
                ? `${path.relative(directory, diag.file)}:${diag.line}:${diag.column}`
                : '<global>';
            console.error(`  ${location} ${diag.code}: ${diag.message}`);
        }
        if (diagnostics.length > MAX_TEXT_DIAGNOSTICS) {
            console.error(
                `  ... and ${diagnostics.length - MAX_TEXT_DIAGNOSTICS} more diagnostic(s); run with --format json for full report`,
            );
        }
    } else {
        const detail = execution.result.error ?? `${execution.result.errors.length} error(s) remain`;
        console.error(`${execution.result.status}: ${detail}`);
        if (execution.result.rolledBack) console.error(`Changes rolled back: ${execution.result.rollbackReason}`);
    }
    return execution.exitCode;
}

function normalizeEntrypointPath(targetPath: string): string {
    let canonical: string;
    try {
        canonical = fs.realpathSync(targetPath);
    } catch {
        canonical = path.resolve(targetPath);
    }
    return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

const isMain = Boolean(process.argv[1])
    && normalizeEntrypointPath(process.argv[1]!) === normalizeEntrypointPath(fileURLToPath(import.meta.url));
if (isMain) {
    main().then(
        code => { process.exitCode = code; },
        (error: unknown) => {
            console.error(`ERROR: ${errorMessage(error)}`);
            process.exitCode = 2;
        },
    );
}
