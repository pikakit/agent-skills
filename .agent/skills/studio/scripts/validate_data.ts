#!/usr/bin/env node
import { existsSync, realpathSync, statSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { dirname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { CSV_CONFIG, STACK_COLS, STACK_CONFIG } from './core.ts';
import { DATA_DIR, parseCsvRows } from './utils/csv-loader.ts';
import { StudioError } from './types.ts';

const EXPECTED_ROW_COUNTS: Readonly<Record<string, number>> = {
    'charts.csv': 25,
    'colors.csv': 96,
    'icons.csv': 100,
    'landing.csv': 30,
    'products.csv': 96,
    'prompts.csv': 23,
    'react-performance.csv': 44,
    'stacks/flutter.csv': 51,
    'stacks/html-tailwind.csv': 55,
    'stacks/jetpack-compose.csv': 52,
    'stacks/nextjs.csv': 52,
    'stacks/nuxt-ui.csv': 50,
    'stacks/nuxtjs.csv': 58,
    'stacks/react-native.csv': 51,
    'stacks/react.csv': 53,
    'stacks/shadcn.csv': 60,
    'stacks/svelte.csv': 53,
    'stacks/swiftui.csv': 50,
    'stacks/vue.csv': 49,
    'styles.csv': 58,
    'typography.csv': 57,
    'ui-reasoning.csv': 100,
    'ux-guidelines.csv': 99,
    'web-interface.csv': 30
};

export interface StudioDataValidationReport {
    files: number;
    rows: number;
    sources: Array<{ file: string; rows: number; columns: number }>;
}

function normalizeEntrypointPath(targetPath: string): string {
    let canonical: string;
    try {
        canonical = realpathSync(targetPath);
    } catch {
        canonical = resolve(targetPath);
    }
    return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

class InvalidRootError extends Error {}

async function assertDirectory(targetDir: string): Promise<string> {
    const resolvedDir = resolve(targetDir);
    let info;
    try {
        info = await stat(resolvedDir);
    } catch {
        throw new InvalidRootError(`Target directory does not exist: ${resolvedDir}`);
    }
    if (!info.isDirectory()) {
        throw new InvalidRootError(`Target path is not a directory: ${resolvedDir}`);
    }
    return resolvedDir;
}

async function findCsvFiles(directory: string, visited = new Set<string>()): Promise<string[]> {
    const canonicalDir = normalizeEntrypointPath(directory);
    if (visited.has(canonicalDir)) return [];
    visited.add(canonicalDir);

    const entries = await readdir(directory, { withFileTypes: true });
    const nested = await Promise.all(entries.map(async entry => {
        const entryPath = resolve(directory, entry.name);
        if (entry.isSymbolicLink()) {
            let targetInfo;
            try {
                targetInfo = statSync(entryPath);
            } catch {
                return [];
            }
            if (targetInfo.isDirectory()) return findCsvFiles(entryPath, visited);
            return targetInfo.isFile() && entry.name.endsWith('.csv') ? [entryPath] : [];
        }
        if (entry.isDirectory()) return findCsvFiles(entryPath, visited);
        return entry.isFile() && entry.name.endsWith('.csv') ? [entryPath] : [];
    }));
    return nested.flat().sort();
}

function normalizedRelativePath(baseDir: string, path: string): string {
    return relative(baseDir, path).split(sep).join('/');
}

function resolveDefaultStudioDataDir(): string {
    const dir = dirname(fileURLToPath(import.meta.url));
    const candidates = [
        DATA_DIR,
        resolve(dir, '..', 'skills', 'studio', 'data'),
        resolve(dir, '..', '..', 'skills', 'studio', 'data'),
        resolve(process.cwd(), '.agent', 'skills', 'studio', 'data'),
    ];
    for (const candidate of candidates) {
        if (existsSync(candidate)) return candidate;
    }
    return DATA_DIR;
}

async function resolveStudioDataDir(root?: string): Promise<string> {
    const fallbackDataDir = resolveDefaultStudioDataDir();
    if (!root) return assertDirectory(fallbackDataDir);
    const resolvedRoot = await assertDirectory(root);
    const candidate = resolve(resolvedRoot, '.agent', 'skills', 'studio', 'data');
    try {
        const info = await stat(candidate);
        if (info.isDirectory()) return candidate;
    } catch {
        // Check whether the caller passed the studio data directory itself.
    }
    try {
        const directEntries = await readdir(resolvedRoot, { withFileTypes: true });
        if (directEntries.some(entry => entry.name.endsWith('.csv'))) {
            return resolvedRoot;
        }
    } catch {
        // Fall through to bundled kit data directory for valid consumer roots.
    }
    return assertDirectory(fallbackDataDir);
}

function assertRequiredColumns(
    file: string,
    headers: readonly string[],
    requiredColumns: readonly string[]
): void {
    const headerSet = new Set(headers);
    const missing = requiredColumns.filter(column => !headerSet.has(column));
    if (missing.length > 0) {
        throw new StudioError(
            'ERR_DATABASE_LOAD',
            `Studio database ${file} is missing required columns: ${missing.join(', ')}`,
            true,
            { source: file, missingColumns: missing }
        );
    }
}

export async function validateStudioData(dataDir = resolveDefaultStudioDataDir()): Promise<StudioDataValidationReport> {
    const resolvedDataDir = await assertDirectory(dataDir);
    const paths = await findCsvFiles(resolvedDataDir);
    const expectedFiles = Object.keys(EXPECTED_ROW_COUNTS).sort();
    const actualFiles = paths.map(path => normalizedRelativePath(resolvedDataDir, path));
    if (JSON.stringify(actualFiles) !== JSON.stringify(expectedFiles)) {
        throw new StudioError(
            'ERR_DATABASE_LOAD',
            'Studio CSV inventory does not match the validated manifest',
            true,
            { expectedFiles, actualFiles }
        );
    }

    const sources: StudioDataValidationReport['sources'] = [];
    const headersByFile = new Map<string, string[]>();
    for (const path of paths) {
        const file = normalizedRelativePath(resolvedDataDir, path);
        const content = await readFile(path, 'utf8');
        let records: string[][];
        try {
            records = parseCsvRows(content, { skipEmptyLines: true, trim: true });
        } catch (error: unknown) {
            const cause = error instanceof Error ? error.message : String(error);
            throw new StudioError(
                'ERR_DATABASE_LOAD',
                `Invalid CSV syntax in ${file}`,
                true,
                { source: file, cause }
            );
        }

        if (records.length === 0 || records[0].length === 0) {
            throw new StudioError('ERR_DATABASE_LOAD', `Studio database ${file} is empty`, true, {
                source: file
            });
        }
        const headers = records[0];
        if (new Set(headers).size !== headers.length || headers.some(header => !header)) {
            throw new StudioError('ERR_DATABASE_LOAD', `Studio database ${file} has invalid headers`, true, {
                source: file,
                headers
            });
        }
        const invalidRow = records.slice(1).findIndex(record => record.length !== headers.length);
        if (invalidRow >= 0) {
            throw new StudioError(
                'ERR_DATABASE_LOAD',
                `Studio database ${file} has ${records[invalidRow + 1].length} columns on row ${invalidRow + 2}; expected ${headers.length}`,
                true,
                { source: file, row: invalidRow + 2 }
            );
        }

        const rowCount = records.length - 1;
        if (rowCount !== EXPECTED_ROW_COUNTS[file]) {
            throw new StudioError(
                'ERR_DATABASE_LOAD',
                `Studio database ${file} has ${rowCount} rows; expected ${EXPECTED_ROW_COUNTS[file]}`,
                true,
                { source: file, rowCount, expectedRows: EXPECTED_ROW_COUNTS[file] }
            );
        }
        headersByFile.set(file, headers);
        sources.push({ file, rows: rowCount, columns: headers.length });
    }

    for (const config of Object.values(CSV_CONFIG)) {
        const headers = headersByFile.get(config.file);
        if (!headers) {
            throw new StudioError('ERR_DATABASE_LOAD', `Configured Studio database is missing: ${config.file}`, true);
        }
        assertRequiredColumns(config.file, headers, [...config.search_cols, ...config.output_cols]);
    }
    for (const config of Object.values(STACK_CONFIG)) {
        const headers = headersByFile.get(config.file);
        if (!headers) {
            throw new StudioError('ERR_DATABASE_LOAD', `Configured Studio database is missing: ${config.file}`, true);
        }
        assertRequiredColumns(config.file, headers, [...STACK_COLS.search_cols, ...STACK_COLS.output_cols]);
    }

    return {
        files: sources.length,
        rows: sources.reduce((total, source) => total + source.rows, 0),
        sources
    };
}

const USAGE = 'Usage: node --import tsx .agent/skills/studio/scripts/validate_data.ts [targetDir] [--root <dir>] [--format text|json] [--json]';

function requestedJson(args: string[]): boolean {
    return args.includes('--json')
        || args.includes('--format=json')
        || args.some((arg, index) => arg === '--format' && args[index + 1] === 'json');
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
    let values: { root?: string; format?: string; json: boolean; help: boolean };
    let positionals: string[];
    try {
        ({ values, positionals } = parseArgs({
            args,
            allowPositionals: true,
            options: {
                root: { type: 'string' },
                format: { type: 'string' },
                json: { type: 'boolean', default: false },
                help: { type: 'boolean', short: 'h', default: false },
            },
        }) as { values: typeof values; positionals: string[] });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (requestedJson(args)) {
            console.log(JSON.stringify({ status: 'error', error: message }, null, 2));
        } else {
            console.error(`${message}\n${USAGE}`);
        }
        return 2;
    }

    if (values.help) {
        console.log(USAGE);
        return 0;
    }

    const rawFormat = values.format;
    if (
        positionals.length > 1
        || (values.root !== undefined && positionals.length > 0)
        || (rawFormat !== undefined && rawFormat !== 'text' && rawFormat !== 'json')
        || (values.json && rawFormat === 'text')
        || (values.root !== undefined && !values.root.trim())
    ) {
        const message = `Invalid arguments.\n${USAGE}`;
        if (requestedJson(args)) {
            console.log(JSON.stringify({ status: 'error', reason: 'invalid_arguments', error: 'Invalid arguments', message: 'Invalid arguments' }, null, 2));
        } else {
            console.error(message);
        }
        return 2;
    }

    const format: 'text' | 'json' = values.json || rawFormat === 'json' ? 'json' : 'text';
    const explicitRoot = values.root ?? positionals[0];
    try {
        const dataDir = await resolveStudioDataDir(explicitRoot);
        const report = await validateStudioData(dataDir);
        if (format === 'json') {
            console.log(JSON.stringify({ status: 'passed', ...report }, null, 2));
        } else {
            console.log(`Studio data valid: ${report.files} files, ${report.rows} rows`);
        }
        return 0;
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (error instanceof InvalidRootError) {
            if (format === 'json') {
                console.log(JSON.stringify({ status: 'error', reason: 'invalid_root', error: message, message }, null, 2));
            } else {
                console.error(message);
            }
            return 2;
        }
        if (format === 'json') {
            console.log(JSON.stringify({ status: 'failed', error: message }, null, 2));
        } else {
            console.error(message);
        }
        return 1;
    }
}

const isMain = Boolean(process.argv[1])
    && normalizeEntrypointPath(process.argv[1]!) === normalizeEntrypointPath(fileURLToPath(import.meta.url));

if (isMain) {
    main().then(
        code => { process.exitCode = code; },
        (error: unknown) => {
            const message = error instanceof Error ? error.message : String(error);
            console.error(message);
            process.exitCode = 1;
        }
    );
}
