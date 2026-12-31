#!/usr/bin/env node
/** Builds deterministic, zero-dependency ESM runtime bundles under .agent/runtime/. */

import { existsSync, realpathSync } from 'node:fs';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import * as esbuild from 'esbuild';

export const RUNTIME_ENTRYPOINTS: Readonly<Record<string, string>> = {
    'workflow-resolver': '.agent/scripts/workflow-resolver.ts',
    checklist: '.agent/scripts/checklist.ts',
    verify_all: '.agent/scripts/verify_all.ts',
    auto_preview: '.agent/scripts/auto_preview.ts',
    knowledge: '.agent/skills/knowledge-compiler/scripts/knowledge.ts',
    audit_knowledge: '.agent/skills/knowledge-linter/scripts/audit_knowledge.ts',
    'secret-scanner': '.agent/skills/knowledge-compiler/scripts/secret-scanner.ts',
    security_audit: '.agent/skills/security-scanner/scripts/security_audit.ts',
    wrangler_audit: '.agent/skills/cloudflare-deploy/scripts/wrangler_audit.ts',
    nextjs_audit: '.agent/skills/nextjs-pro/scripts/nextjs_audit.ts',
    ts_hygiene_audit: '.agent/skills/typescript-expert/scripts/ts_hygiene_audit.ts',
    api_contract_audit: '.agent/skills/api-architect/scripts/api_contract_audit.ts',
    schema_validator: '.agent/skills/data-modeler/scripts/schema_validator.ts',
    ux_audit: '.agent/skills/design-system/scripts/ux_audit.ts',
    seo_checker: '.agent/skills/seo-optimizer/scripts/seo_checker.ts',
    mobile_audit: '.agent/skills/mobile-design/scripts/mobile_audit.ts',
    check_problems: '.agent/skills/problem-checker/scripts/check_problems.ts',
    studio_search: '.agent/skills/studio/scripts/search.ts',
    studio_validate_data: '.agent/skills/studio/scripts/validate_data.ts',
};

export interface RuntimeManifest {
    schema_version: '1.0.0';
    entry_count: number;
    chunk_count: number;
    total_bytes: number;
    entries: Record<string, string>;
}

export interface RuntimeDriftReport {
    missing: string[];
    extra: string[];
    changed: string[];
}

export interface BuildRuntimeResult {
    status: 'passed' | 'failed';
    mode: 'build' | 'check';
    manifest: RuntimeManifest;
    drift?: RuntimeDriftReport;
}

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const RUNTIME_BANNER =
    "import { createRequire as __pikakitCreateRequire } from 'node:module'; const require = __pikakitCreateRequire(import.meta.url);";

function compareAscii(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
}

function normalizePosix(pathValue: string): string {
    return pathValue.split(sep).join('/');
}

function insertAfterShebang(source: string, injection: string): string {
    if (source.startsWith('#!')) {
        const newlineIndex = source.indexOf('\n');
        if (newlineIndex >= 0) {
            return `${source.slice(0, newlineIndex + 1)}${injection}\n${source.slice(newlineIndex + 1)}`;
        }
    }
    return `${injection}\n${source}`;
}

function createPikakitRuntimePlugin(root: string): esbuild.Plugin {
    const resolvedRoot = resolve(root);
    return {
        name: 'pikakit-runtime-bundle',
        setup(build) {
            build.onLoad({ filter: /\.ts$/ }, async args => {
                const rel = normalizePosix(relative(resolvedRoot, args.path));
                if (!rel.startsWith('.agent/')) {
                    return null;
                }

                const rawContents = await readFile(args.path, 'utf8');
                let contents = rawContents.replace(/\r\n/g, '\n');
                let modified = contents !== rawContents;

                // 1. Statically bundle ajv-formats (avoids runtime node_modules require AND avoids
                //    top-level `const require` colliding with the ESM banner's `const require`).
                const ajvFormatsPattern =
                    /const\s+addFormats(?:\s*:\s*FormatsPlugin)?\s*=\s*require\(\s*['"]ajv-formats['"]\s*\)\s*;/;
                if (ajvFormatsPattern.test(contents)) {
                    contents = contents.replace(
                        /const\s+require\s*=\s*createRequire\(\s*import\.meta\.url\s*\)\s*;/,
                        'const __pikakitModRequire = createRequire(import.meta.url);',
                    );
                    contents = contents.replace(
                        ajvFormatsPattern,
                        'const addFormats: FormatsPlugin = ((__pikakitAjvFormats as unknown as { default?: FormatsPlugin }).default ?? (__pikakitAjvFormats as unknown as FormatsPlugin));',
                    );
                    contents = insertAfterShebang(contents, "import __pikakitAjvFormats from 'ajv-formats';");
                    modified = true;
                }

                // 2. Studio csv-loader DATA_DIR fallback for .agent/runtime/*.mjs and .agent/runtime/chunks/*.mjs
                if (rel === '.agent/skills/studio/scripts/utils/csv-loader.ts') {
                    const dataDirLine = "export const DATA_DIR = join(__dirname, '..', '..', 'data');";
                    if (contents.includes(dataDirLine)) {
                        contents = insertAfterShebang(
                            contents,
                            "import { existsSync as __pikakitExistsSync, realpathSync as __pikakitRealpathSync } from 'node:fs';\nimport { resolve as __pikakitResolve } from 'node:path';",
                        );
                        contents = contents.replace(
                            dataDirLine,
                            [
                                'export const DATA_DIR = (() => {',
                                '    const dirs = [__dirname];',
                                '    try {',
                                '        const realDir = dirname(__pikakitRealpathSync(__filename));',
                                '        if (realDir !== __dirname) dirs.push(realDir);',
                                '    } catch {}',
                                '    const candidates: string[] = [];',
                                '    for (const dir of dirs) {',
                                "        candidates.push(join(dir, '..', '..', 'data'));",
                                "        candidates.push(__pikakitResolve(dir, '..', 'skills', 'studio', 'data'));",
                                "        candidates.push(__pikakitResolve(dir, '..', '..', 'skills', 'studio', 'data'));",
                                '    }',
                                "    candidates.push(__pikakitResolve(process.cwd(), '.agent', 'skills', 'studio', 'data'));",
                                '    for (const candidate of candidates) {',
                                '        if (__pikakitExistsSync(candidate)) return candidate;',
                                '    }',
                                "    return join(__dirname, '..', '..', 'data');",
                                '})();',
                            ].join('\n'),
                        );
                        modified = true;
                    }
                }

                // 3. knowledge.ts DEFAULT_ROOT fallback when bundled into .agent/runtime/
                if (rel === '.agent/skills/knowledge-compiler/scripts/knowledge.ts') {
                    const defaultRootLine =
                        "const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');";
                    if (contents.includes(defaultRootLine)) {
                        contents = insertAfterShebang(contents, "import { basename as __pikakitBasename } from 'node:path';");
                        contents = contents.replace(
                            defaultRootLine,
                            [
                                'const DEFAULT_ROOT = (() => {',
                                '  const dir = dirname(fileURLToPath(import.meta.url));',
                                "  if (__pikakitBasename(dir) === 'chunks' && __pikakitBasename(dirname(dir)) === 'runtime') return resolve(dir, '../../..');",
                                "  if (__pikakitBasename(dir) === 'runtime' && __pikakitBasename(dirname(dir)) === '.agent') return resolve(dir, '../..');",
                                "  return resolve(dir, '..', '..', '..', '..');",
                                '})();',
                            ].join('\n'),
                        );
                        modified = true;
                    }
                }

                // 4. audit_knowledge.ts KIT_REPOSITORY_ROOT fallback when bundled into .agent/runtime/
                if (rel === '.agent/skills/knowledge-linter/scripts/audit_knowledge.ts') {
                    const kitRootLine =
                        "const KIT_REPOSITORY_ROOT = resolve(dirname(canonicalPath(fileURLToPath(import.meta.url))), '../../../../');";
                    if (contents.includes(kitRootLine)) {
                        contents = contents.replace(
                            kitRootLine,
                            [
                                'const KIT_REPOSITORY_ROOT = (() => {',
                                '  const dir = dirname(canonicalPath(fileURLToPath(import.meta.url)));',
                                "  if (basename(dir) === 'chunks' && basename(dirname(dir)) === 'runtime') return resolve(dir, '../../..');",
                                "  if (basename(dir) === 'runtime' && basename(dirname(dir)) === '.agent') return resolve(dir, '../..');",
                                "  return resolve(dir, '../../../../');",
                                '})();',
                            ].join('\n'),
                        );
                        modified = true;
                    }
                }

                // 5. reporter.ts package.json version lookup from .agent/runtime/*.mjs or .agent/runtime/chunks/*.mjs
                if (rel === '.agent/scripts/utils/reporter.ts') {
                    const pkgReadExpr = "readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')";
                    if (contents.includes(pkgReadExpr)) {
                        contents = contents.replace(
                            pkgReadExpr,
                            "(() => { for (const p of ['../../../package.json', '../../package.json']) { try { return readFileSync(new URL(p, import.meta.url), 'utf8'); } catch {} } return '{}'; })()",
                        );
                        modified = true;
                    }
                }

                // 6. secret-scanner.ts may be hoisted into .agent/runtime/chunks/ (shared with knowledge.ts);
                //    resolve isMain against ../secret-scanner.mjs when executing from chunks/.
                if (rel === '.agent/skills/knowledge-compiler/scripts/secret-scanner.ts') {
                    const isMainExpr =
                        'normalizeEntrypointPath(process.argv[1]!) === normalizeEntrypointPath(fileURLToPath(import.meta.url));';
                    if (contents.includes(isMainExpr)) {
                        contents = contents.replace(
                            isMainExpr,
                            "normalizeEntrypointPath(process.argv[1]!) === normalizeEntrypointPath((() => { const d = path.dirname(fileURLToPath(import.meta.url)); return path.basename(d) === 'chunks' ? path.resolve(d, '..', 'secret-scanner.mjs') : fileURLToPath(import.meta.url); })());",
                        );
                        modified = true;
                    }
                }

                if (!modified) {
                    return null;
                }
                return { contents, loader: 'ts', resolveDir: dirname(args.path) };
            });
        },
    };
}

async function collectFiles(baseDir: string, currentDir = baseDir): Promise<Map<string, Buffer>> {
    const files = new Map<string, Buffer>();
    if (!existsSync(currentDir)) return files;
    const entries = await readdir(currentDir, { withFileTypes: true });
    for (const entry of entries.sort((left, right) => compareAscii(left.name, right.name))) {
        const fullPath = join(currentDir, entry.name);
        if (entry.isDirectory()) {
            const nested = await collectFiles(baseDir, fullPath);
            for (const [relPath, content] of nested) {
                files.set(relPath, content);
            }
        } else if (entry.isFile()) {
            const relPath = normalizePosix(relative(baseDir, fullPath));
            files.set(relPath, await readFile(fullPath));
        }
    }
    return files;
}

function buildSortedEntriesMap(): Record<string, string> {
    const pairs = Object.entries(RUNTIME_ENTRYPOINTS)
        .map(([outName, srcRel]) => [srcRel, `.agent/runtime/${outName}.mjs`] as const)
        .sort(([left], [right]) => compareAscii(left, right));
    return Object.fromEntries(pairs);
}

async function generateBundleInDir(root: string, outDir: string): Promise<{
    manifest: RuntimeManifest;
    files: Map<string, Buffer>;
}> {
    await esbuild.build({
        absWorkingDir: root,
        entryPoints: { ...RUNTIME_ENTRYPOINTS },
        outdir: outDir,
        bundle: true,
        splitting: true,
        format: 'esm',
        platform: 'node',
        target: 'node20',
        treeShaking: true,
        minifyWhitespace: true,
        minifySyntax: true,
        chunkNames: 'chunks/[name]-[hash]',
        outExtension: { '.js': '.mjs' },
        banner: { js: RUNTIME_BANNER },
        plugins: [createPikakitRuntimePlugin(root)],
        logLevel: 'silent',
    });

    const builtFiles = await collectFiles(outDir);
    let totalBytes = 0;
    let chunkCount = 0;
    for (const [relPath, buffer] of builtFiles) {
        if (!relPath.endsWith('.mjs')) continue;
        totalBytes += buffer.byteLength;
        if (relPath.startsWith('chunks/')) chunkCount += 1;
    }

    const entries = buildSortedEntriesMap();
    const manifest: RuntimeManifest = {
        schema_version: '1.0.0',
        entry_count: Object.keys(entries).length,
        chunk_count: chunkCount,
        total_bytes: totalBytes,
        entries,
    };
    const manifestBuffer = Buffer.from(`${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
    await writeFile(join(outDir, 'manifest.json'), manifestBuffer);
    builtFiles.set('manifest.json', manifestBuffer);

    return { manifest, files: builtFiles };
}

function compareFileMaps(expected: Map<string, Buffer>, actual: Map<string, Buffer>): RuntimeDriftReport {
    const missing: string[] = [];
    const extra: string[] = [];
    const changed: string[] = [];

    for (const [relPath, expectedBuf] of expected) {
        const actualBuf = actual.get(relPath);
        if (!actualBuf) {
            missing.push(relPath);
        } else if (!expectedBuf.equals(actualBuf)) {
            changed.push(relPath);
        }
    }
    for (const relPath of actual.keys()) {
        if (!expected.has(relPath)) {
            extra.push(relPath);
        }
    }

    missing.sort(compareAscii);
    extra.sort(compareAscii);
    changed.sort(compareAscii);
    return { missing, extra, changed };
}

async function syncDirectory(targetDir: string, expectedFiles: Map<string, Buffer>): Promise<void> {
    await mkdir(targetDir, { recursive: true });
    const existingFiles = await collectFiles(targetDir);

    for (const relPath of existingFiles.keys()) {
        if (!expectedFiles.has(relPath)) {
            await rm(join(targetDir, relPath), { force: true });
        }
    }

    for (const [relPath, buffer] of expectedFiles) {
        const existing = existingFiles.get(relPath);
        if (existing && existing.equals(buffer)) continue;
        const destination = join(targetDir, relPath);
        await mkdir(dirname(destination), { recursive: true });
        await writeFile(destination, buffer);
    }
}

export async function buildRuntime(options: {
    root?: string;
    check?: boolean;
} = {}): Promise<BuildRuntimeResult> {
    const root = resolve(options.root ?? ROOT);
    const check = options.check ?? false;
    const runtimeDir = join(root, '.agent', 'runtime');
    const stagingDir = await mkdtemp(join(tmpdir(), 'pikakit-runtime-'));

    try {
        const { manifest, files: expectedFiles } = await generateBundleInDir(root, stagingDir);
        if (check) {
            const actualFiles = await collectFiles(runtimeDir);
            const drift = compareFileMaps(expectedFiles, actualFiles);
            const upToDate =
                drift.missing.length === 0
                && drift.extra.length === 0
                && drift.changed.length === 0;
            return {
                status: upToDate ? 'passed' : 'failed',
                mode: 'check',
                manifest,
                drift,
            };
        }

        await syncDirectory(runtimeDir, expectedFiles);
        return {
            status: 'passed',
            mode: 'build',
            manifest,
        };
    } finally {
        await rm(stagingDir, { recursive: true, force: true });
    }
}

const USAGE = 'Usage: node --import tsx .agent/scripts/build-runtime.ts [--check] [--root <dir>] [--format text|json] [--json]';

function requestedJson(args: string[]): boolean {
    return args.includes('--json')
        || args.includes('--format=json')
        || args.some((arg, index) => arg === '--format' && args[index + 1] === 'json');
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
    let values: { check: boolean; root?: string; format?: string; json: boolean; help: boolean };
    let positionals: string[];
    try {
        ({ values, positionals } = parseArgs({
            args,
            allowPositionals: false,
            options: {
                check: { type: 'boolean', default: false },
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

    if (
        positionals.length > 0
        || (values.format !== undefined && values.format !== 'text' && values.format !== 'json')
        || (values.root !== undefined && !values.root.trim())
    ) {
        if (requestedJson(args)) {
            console.log(JSON.stringify({ status: 'error', error: 'Invalid arguments' }, null, 2));
        } else {
            console.error(USAGE);
        }
        return 2;
    }

    const format: 'text' | 'json' = values.json || values.format === 'json' ? 'json' : 'text';
    try {
        const result = await buildRuntime({
            root: values.root ? resolve(values.root) : ROOT,
            check: values.check,
        });

        if (format === 'json') {
            console.log(JSON.stringify(result, null, 2));
        } else if (result.mode === 'check') {
            if (result.status === 'passed') {
                console.log(
                    `Runtime bundles up to date: ${result.manifest.entry_count} entries, `
                    + `${result.manifest.chunk_count} chunks, ${result.manifest.total_bytes} bytes.`,
                );
            } else {
                console.error('Runtime bundles are stale. Run `npm run build:runtime` to regenerate.');
                const drift = result.drift;
                if (drift) {
                    if (drift.missing.length > 0) console.error(`  Missing: ${drift.missing.join(', ')}`);
                    if (drift.changed.length > 0) console.error(`  Changed: ${drift.changed.join(', ')}`);
                    if (drift.extra.length > 0) console.error(`  Extra:   ${drift.extra.join(', ')}`);
                }
            }
        } else {
            console.log(
                `Built runtime bundles: ${result.manifest.entry_count} entries, `
                + `${result.manifest.chunk_count} chunks, ${result.manifest.total_bytes} bytes.`,
            );
        }

        return result.status === 'passed' ? 0 : 1;
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (format === 'json') {
            console.log(JSON.stringify({ status: 'error', error: message }, null, 2));
        } else {
            console.error(`Runtime build error: ${message}`);
        }
        return 2;
    }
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
