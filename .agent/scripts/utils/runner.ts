#!/usr/bin/env node
/** Executes validation scripts with bounded runtime and captured output. */

import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';
import { accessSync, constants, existsSync, readFileSync, statSync } from 'node:fs';
import { access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

const moduleRequire = createRequire(import.meta.url);

interface RuntimeManifestCacheEntry {
    mtimeMs: number;
    entries: Record<string, string>;
}

const manifestCache = new Map<string, RuntimeManifestCacheEntry>();

export interface RunScriptOptions {
    timeout?: number;
    cwd?: string;
    env?: NodeJS.ProcessEnv;
}

export interface ScriptResult {
    code: number;
    signal: NodeJS.Signals | null;
    stdout: string;
    stderr: string;
    passed: boolean;
}

export interface NativeLinterSpec {
    readonly name: string;
    readonly category: string;
    readonly manifests: readonly string[];
    readonly binary: string;
    readonly args: readonly string[];
    readonly fallbackFlutterDart?: boolean;
    readonly unavailableStderrPattern?: RegExp;
}

export const NATIVE_LINTERS: readonly NativeLinterSpec[] = [
    {
        name: 'Python Linter (ruff)',
        category: 'Native Linters',
        manifests: ['pyproject.toml', 'requirements.txt'],
        binary: 'ruff',
        args: ['check', '.'],
    },
    {
        name: 'Go Vet',
        category: 'Native Linters',
        manifests: ['go.mod'],
        binary: 'go',
        args: ['vet', './...'],
    },
    {
        name: 'Rust Clippy',
        category: 'Native Linters',
        manifests: ['Cargo.toml'],
        binary: 'cargo',
        args: ['clippy', '--message-format=short'],
        unavailableStderrPattern: /no such command|cargo-clippy.*not installed/i,
    },
    {
        name: 'Flutter / Dart Analyze',
        category: 'Native Linters',
        manifests: ['pubspec.yaml'],
        binary: 'dart',
        args: ['analyze'],
        fallbackFlutterDart: true,
    },
];

export class ScriptTimeoutError extends Error {
    readonly timeout: number;
    readonly stdout: string;
    readonly stderr: string;

    constructor(timeout: number, stdout = '', stderr = '') {
        super(`Timeout: Script exceeded ${timeout}ms`);
        this.name = 'ScriptTimeoutError';
        this.timeout = timeout;
        this.stdout = stdout;
        this.stderr = stderr;
    }
}

function waitForChild(child: ChildProcess, timeout: number): Promise<void> {
    return new Promise(resolvePromise => {
        let settled = false;
        const finish = () => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            resolvePromise();
        };
        const timer = setTimeout(finish, timeout);
        child.once('close', finish);
        child.once('error', finish);
    });
}

async function terminateProcessTree(pid: number): Promise<void> {
    if (process.platform === 'win32') {
        const killer = spawn('taskkill.exe', ['/PID', String(pid), '/T', '/F'], {
            windowsHide: true,
            stdio: 'ignore',
            shell: false
        });
        await waitForChild(killer, 2000);
        return;
    }

    try {
        process.kill(-pid, 'SIGTERM');
    } catch {
        try {
            process.kill(pid, 'SIGTERM');
        } catch {
            return;
        }
    }

    await new Promise<void>(resolvePromise => setTimeout(resolvePromise, 250));
    try {
        process.kill(-pid, 'SIGKILL');
    } catch {
        try {
            process.kill(pid, 'SIGKILL');
        } catch {
            // Process exited after SIGTERM.
        }
    }
}

function resolveTsxSpecifier(): string {
    try {
        return pathToFileURL(moduleRequire.resolve('tsx')).href;
    } catch {
        return 'tsx';
    }
}

function isContainedPath(parentDir: string, targetPath: string): boolean {
    const rel = relative(resolve(parentDir), resolve(targetPath));
    return rel !== '' && rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel);
}

function loadRuntimeManifest(manifestPath: string): Record<string, string> | null {
    let mtimeMs: number;
    try {
        mtimeMs = statSync(manifestPath).mtimeMs;
    } catch {
        manifestCache.delete(manifestPath);
        return null;
    }

    const cached = manifestCache.get(manifestPath);
    if (cached && cached.mtimeMs === mtimeMs) {
        return cached.entries;
    }

    try {
        const parsed = JSON.parse(readFileSync(manifestPath, 'utf8')) as { entries?: unknown };
        if (!parsed || typeof parsed !== 'object' || !parsed.entries || typeof parsed.entries !== 'object') {
            return null;
        }
        const entries: Record<string, string> = {};
        for (const [key, value] of Object.entries(parsed.entries as Record<string, unknown>)) {
            if (typeof value === 'string') entries[key] = value;
        }
        manifestCache.set(manifestPath, { mtimeMs, entries });
        return entries;
    } catch {
        manifestCache.delete(manifestPath);
        return null;
    }
}

export function resolvePrebuiltBundle(fullPath: string): string | null {
    const normalized = resolve(fullPath).replace(/\\/g, '/');
    if (!normalized.endsWith('.ts') && !normalized.endsWith('.mts')) {
        return null;
    }

    const marker = '/.agent/';
    const markerIndex = normalized.lastIndexOf(marker);
    if (markerIndex < 0) {
        return null;
    }

    const rootDir = markerIndex === 0 ? '/' : normalized.slice(0, markerIndex);
    const relScript = normalized.slice(markerIndex + 1);
    const runtimeDir = join(rootDir, '.agent', 'runtime');
    const manifestPath = join(runtimeDir, 'manifest.json');
    const entries = loadRuntimeManifest(manifestPath);
    if (!entries) {
        return null;
    }

    const bundleRel = entries[relScript];
    if (!bundleRel) {
        return null;
    }

    const bundlePath = resolve(rootDir, bundleRel);
    if (!isContainedPath(runtimeDir, bundlePath) || !existsSync(bundlePath)) {
        return null;
    }

    return bundlePath;
}

function resolveCommand(
    scriptPath: string,
    fullPath: string,
    args: string[],
    env: NodeJS.ProcessEnv
): {
    command: string;
    commandArgs: string[];
} {
    const extension = scriptPath.split('.').pop()?.toLowerCase();
    if (extension === 'ts' || extension === 'mts') {
        if (env.PIKAKIT_USE_TSX !== '1') {
            const bundlePath = resolvePrebuiltBundle(fullPath);
            if (bundlePath) {
                return { command: process.execPath, commandArgs: [bundlePath, ...args] };
            }
        }
        return {
            command: process.execPath,
            commandArgs: ['--import', resolveTsxSpecifier(), fullPath, ...args]
        };
    }
    if (extension === 'js' || extension === 'mjs' || extension === 'cjs') {
        return { command: process.execPath, commandArgs: [fullPath, ...args] };
    }
    if (extension === 'py') {
        return { command: process.platform === 'win32' ? 'python.exe' : 'python3', commandArgs: [fullPath, ...args] };
    }
    return { command: fullPath, commandArgs: args };
}

function isRunnableFile(filePath: string): boolean {
    try {
        if (!statSync(filePath).isFile()) return false;
        if (process.platform !== 'win32') {
            accessSync(filePath, constants.X_OK);
        }
        return true;
    } catch {
        return false;
    }
}

function pathEntries(env: NodeJS.ProcessEnv): string[] {
    const rawPath = env.PATH ?? env.Path ?? '';
    return rawPath
        .split(delimiter)
        .map(entry => entry.trim().replace(/^"(.*)"$/, '$1'))
        .filter(Boolean);
}

export function findBinaryOnPath(binary: string, env: NodeJS.ProcessEnv = process.env): string | null {
    const dirs = pathEntries(env);
    const suffixes = process.platform === 'win32'
        ? (/\.(?:exe|com)$/i.test(binary) ? [''] : ['.exe', '.com'])
        : [''];
    for (const dir of dirs) {
        for (const suffix of suffixes) {
            const candidate = join(dir, `${binary}${suffix}`);
            if (isRunnableFile(candidate)) return candidate;
        }
    }
    return null;
}

export function findNativeLinterBinary(
    spec: NativeLinterSpec,
    env: NodeJS.ProcessEnv = process.env
): string | null {
    const direct = findBinaryOnPath(spec.binary, env);
    if (direct) return direct;
    if (!spec.fallbackFlutterDart) return null;

    const flutterCandidates = process.platform === 'win32'
        ? ['flutter.exe', 'flutter.bat', 'flutter']
        : ['flutter'];
    const dartExecutable = process.platform === 'win32' ? 'dart.exe' : 'dart';
    for (const dir of pathEntries(env)) {
        for (const candidateName of flutterCandidates) {
            const flutterPath = join(dir, candidateName);
            if (!existsSync(flutterPath)) continue;
            const bundledDart = join(dirname(flutterPath), 'cache', 'dart-sdk', 'bin', dartExecutable);
            if (isRunnableFile(bundledDart)) return bundledDart;
        }
    }
    return null;
}

export function runCommand(
    command: string,
    args: string[] = [],
    options: RunScriptOptions = {}
): Promise<ScriptResult> {
    const {
        timeout = 300000,
        cwd = process.cwd(),
        env = process.env
    } = options;

    return new Promise<ScriptResult>((resolvePromise, rejectPromise) => {
        const spawnOptions: SpawnOptions = {
            cwd,
            env: { ...env },
            shell: false,
            windowsHide: true,
            detached: process.platform !== 'win32'
        };
        const child = spawn(command, args, spawnOptions);
        let stdout = '';
        let stderr = '';
        let settled = false;
        let timedOut = false;

        const settle = (callback: () => void) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            callback();
        };

        child.stdout?.on('data', data => {
            stdout += String(data);
        });
        child.stderr?.on('data', data => {
            stderr += String(data);
        });

        child.once('error', error => {
            settle(() => rejectPromise(error));
        });
        child.once('close', (code, signal) => {
            if (timedOut) return;
            settle(() => resolvePromise({
                code: code ?? 1,
                signal,
                stdout,
                stderr,
                passed: code === 0
            }));
        });

        const timer = setTimeout(() => {
            timedOut = true;
            const pid = child.pid;
            const termination = pid ? terminateProcessTree(pid) : Promise.resolve();
            void termination.finally(() => {
                settle(() => rejectPromise(new ScriptTimeoutError(timeout, stdout, stderr)));
            });
        }, timeout);
    });
}

export async function runScript(
    scriptPath: string,
    args: string[] = [],
    options: RunScriptOptions = {}
): Promise<ScriptResult> {
    const {
        timeout = 300000,
        cwd = process.cwd(),
        env = process.env
    } = options;
    const fullPath = resolve(cwd, scriptPath);
    const { command, commandArgs } = resolveCommand(scriptPath, fullPath, args, env);
    return runCommand(command, commandArgs, { timeout, cwd, env });
}

export async function scriptExists(scriptPath: string): Promise<boolean> {
    if (resolvePrebuiltBundle(resolve(scriptPath))) {
        return true;
    }
    try {
        await access(scriptPath);
        return true;
    } catch {
        return false;
    }
}
