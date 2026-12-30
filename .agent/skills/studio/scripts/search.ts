#!/usr/bin/env node
/**
 * Studio Search CLI
 *
 * CLI entry point for Studio search and design system generation.
 * BM25-powered search across 24 CSV databases with design system output.
 *
 * @version 4.0.1
 * @contract studio v2.0.0
 * @see rules/engineering-spec.md
 */

import { existsSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
    search,
    searchStack,
    CSV_CONFIG,
    AVAILABLE_STACKS,
    isSearchDomain,
    isStackName
} from './core.ts';
import { generateDesignSystemResult } from './design_system.ts';
import { DATA_DIR } from './utils/csv-loader.ts';
import { StudioError, toStudioError, type SearchResult, type StackSearchResult } from './types.ts';

export function resolveStudioDataDir(): string {
    const dir = dirname(fileURLToPath(import.meta.url));
    const candidates = [
        DATA_DIR,
        resolve(dir, '..', 'skills', 'studio', 'data'),
        resolve(dir, '..', '..', 'skills', 'studio', 'data'),
        resolve(process.cwd(), '.agent', 'skills', 'studio', 'data')
    ];
    for (const candidate of candidates) {
        if (existsSync(candidate)) return candidate;
    }
    return DATA_DIR;
}

class CliUsageError extends StudioError {
    constructor(
        code: 'ERR_EMPTY_QUERY' | 'ERR_INVALID_ARGUMENT' | 'ERR_UNKNOWN_CATEGORY',
        message: string,
        details?: Record<string, unknown>
    ) {
        super(code, message, true, details);
        this.name = 'CliUsageError';
    }
}

function requestedJson(argv: string[]): boolean {
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--json' || arg === '--format=json' || arg === '-f=json') return true;
        if ((arg === '--format' || arg === '-f') && argv[i + 1] === 'json') return true;
    }
    return false;
}

const USAGE = [
    'Usage:',
    '  npm run studio -- "<query>" [--domain <domain>] [--stack <stack>] [--max-results <n>] [--format ascii|markdown|json] [--json] [--root <dir>]',
    '  npm run studio -- "<query>" --design-system [--project-name <name>] [--format ascii|markdown|json] [--json] [--persist] [--page <page>] [--output-dir <dir>] [--root <dir>]',
    '  node --import tsx .agent/skills/studio/scripts/search.ts "<query>" [options]',
].join('\n');

/**
 * Format search results for terminal output
 */
function formatOutput(result: SearchResult | StackSearchResult): string {
    const output = [];
    if ('stack' in result) {
        output.push('## Studio Stack Guidelines');
        output.push(`**Stack:** ${result.stack} | **Query:** ${result.query}`);
    } else {
        output.push('## Studio Search Results');
        output.push(`**Domain:** ${result.domain} | **Query:** ${result.query}`);
    }
    output.push(`**Source:** ${result.file} | **Found:** ${result.count} results\n`);

    result.results.forEach((row, i) => {
        output.push(`### Result ${i + 1}`);
        for (const [key, value] of Object.entries(row)) {
            let valueStr = String(value);
            if (valueStr.length > 300) {
                valueStr = valueStr.slice(0, 300) + '...';
            }
            output.push(`- **${key}:** ${valueStr}`);
        }
        output.push('');
    });

    return output.join('\n');
}

/**
 * Main CLI function
 */
export async function main(argv = process.argv.slice(2)): Promise<0 | 1 | 2> {
    const options = {
        domain: {
            type: 'string',
            short: 'd'
        },
        stack: {
            type: 'string',
            short: 's'
        },
        'max-results': {
            type: 'string',
            short: 'n'
        },
        json: {
            type: 'boolean'
        },
        'design-system': {
            type: 'boolean'
            // No short option (parseArgs requires single char only)
        },
        'project-name': {
            type: 'string',
            short: 'p'
        },
        format: {
            type: 'string',
            short: 'f'
        },
        persist: {
            type: 'boolean'
        },
        page: {
            type: 'string'
        },
        'output-dir': {
            type: 'string',
            short: 'o'
        },
        root: {
            type: 'string'
        },
        help: {
            type: 'boolean',
            short: 'h'
        }
    } as const;

    const jsonRequested = requestedJson(argv);
    let args: ReturnType<typeof parseArgs<{ options: typeof options; allowPositionals: true }>>;
    try {
        args = parseArgs({ args: argv, options, allowPositionals: true });
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        const usageError = new CliUsageError('ERR_INVALID_ARGUMENT', message);
        const payload = JSON.stringify(usageError.toJSON());
        if (jsonRequested) console.log(payload);
        else console.error(payload);
        return 2;
    }

    if (args.values.help) {
        console.log(USAGE);
        return 0;
    }

    let jsonOutput = jsonRequested;
    try {
        if (args.positionals.length > 1) {
            throw new CliUsageError(
                'ERR_INVALID_ARGUMENT',
                'Expected a single query argument; wrap multi-word queries in quotes'
            );
        }

        const query = args.positionals[0];
        if (!query || !query.trim()) {
            throw new CliUsageError('ERR_EMPTY_QUERY', 'Query is required');
        }

        const domain = args.values.domain;
        const stack = args.values.stack;
        const rawMaxResults = args.values['max-results'];
        let maxResults = 3;
        if (rawMaxResults !== undefined) {
            if (!/^\d+$/.test(rawMaxResults) || Number(rawMaxResults) <= 0) {
                throw new CliUsageError('ERR_INVALID_ARGUMENT', 'max-results must be a positive integer', {
                    maxResults: rawMaxResults
                });
            }
            maxResults = Number(rawMaxResults);
        }

        const designSystem = args.values['design-system'] || false;
        const projectName = args.values['project-name'] || null;
        const rawFormat = args.values.format;
        if (
            rawFormat !== undefined
            && rawFormat !== 'ascii'
            && rawFormat !== 'markdown'
            && rawFormat !== 'json'
        ) {
            throw new CliUsageError('ERR_INVALID_ARGUMENT', 'Format must be ascii, markdown, or json', {
                format: rawFormat
            });
        }
        jsonOutput = Boolean(args.values.json) || rawFormat === 'json';
        const format: 'ascii' | 'markdown' = rawFormat === 'markdown' ? 'markdown' : 'ascii';
        const persist = args.values.persist || false;
        const page = args.values.page || null;
        const rawRoot = args.values.root;
        if (rawRoot !== undefined && !rawRoot.trim()) {
            throw new CliUsageError('ERR_INVALID_ARGUMENT', 'root must be a non-empty directory path', {
                root: rawRoot
            });
        }
        const rootDir = rawRoot ? resolve(rawRoot) : null;
        const rawOutputDir = args.values['output-dir'] || null;
        const outputDir = rawOutputDir
            ? (rootDir ? resolve(rootDir, rawOutputDir) : rawOutputDir)
            : rootDir;

        // Design system takes priority
        if (designSystem) {
            const output = await generateDesignSystemResult(
                query,
                projectName,
                format,
                persist,
                page,
                outputDir
            );

            if (jsonOutput) {
                console.log(JSON.stringify({
                    ...output.designSystem,
                    ...(output.persisted ? { persisted: output.persisted } : {})
                }, null, 2));
                return 0;
            }

            console.log(output.formatted);

            // Print persistence confirmation using actual persisted paths
            if (persist && output.persisted) {
                const targetDir = output.persisted.design_system_dir;
                console.log('\n' + '='.repeat(60));
                console.log(`✅ Design system persisted to ${targetDir}`);
                for (const createdFile of output.persisted.created_files) {
                    const label = createdFile.endsWith('MASTER.md')
                        ? 'Global Source of Truth'
                        : 'Page Overrides';
                    console.log(`   📄 ${createdFile} (${label})`);
                }
                console.log('');
                console.log(`📖 Usage: When building a page, check ${join(targetDir, 'pages', '[page].md')} first.`);
                console.log(`   If exists, its rules override MASTER.md. Otherwise, use MASTER.md.`);
                console.log('='.repeat(60));
            }
            return 0;
        }

        // Stack search
        if (stack) {
            if (!isStackName(stack)) {
                throw new CliUsageError(
                    'ERR_UNKNOWN_CATEGORY',
                    `Unknown stack: ${stack}. Available: ${AVAILABLE_STACKS.join(', ')}`
                );
            }

            const result = await searchStack(query, stack, maxResults);
            if (jsonOutput) {
                console.log(JSON.stringify(result, null, 2));
            } else {
                console.log(formatOutput(result));
            }
            return 0;
        }

        // Domain search
        if (domain && !isSearchDomain(domain)) {
            throw new CliUsageError(
                'ERR_UNKNOWN_CATEGORY',
                `Unknown domain: ${domain}. Available: ${Object.keys(CSV_CONFIG).join(', ')}`
            );
        }

        const result = await search(query, domain, maxResults);
        if (jsonOutput) {
            console.log(JSON.stringify(result, null, 2));
        } else {
            console.log(formatOutput(result));
        }
        return 0;
    } catch (error: unknown) {
        const studioError = toStudioError(error);
        const payload = JSON.stringify(studioError.toJSON());
        if (jsonOutput) {
            console.log(payload);
        } else {
            console.error(payload);
        }
        return error instanceof CliUsageError || studioError.code === 'ERR_UNKNOWN_CATEGORY' ? 2 : 1;
    }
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

const isMain = Boolean(process.argv[1])
    && normalizeEntrypointPath(process.argv[1]!) === normalizeEntrypointPath(fileURLToPath(import.meta.url));
if (isMain) {
    main().then(
        code => { process.exitCode = code; },
        (error: unknown) => {
            const studioError = toStudioError(error);
            const payload = JSON.stringify(studioError.toJSON());
            if (requestedJson(process.argv.slice(2))) console.log(payload);
            else console.error(payload);
            process.exitCode = 1;
        }
    );
}
