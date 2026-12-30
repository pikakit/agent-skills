#!/usr/bin/env node
/** Development preview lifecycle with atomic state and readiness verification. */

import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, open, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { get as httpGet } from 'node:http';
import { connect } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import {
    deletePidFile,
    isRunning,
    killProcessTree,
    loadPid,
} from './utils/process-manager.ts';

interface PackageJson {
    scripts?: Record<string, string>;
}

export interface PreviewState {
    version: 1;
    pid: number;
    port: number;
    url: string;
    cwd: string;
    command: string[];
    startedAt: string;
    processIdentity: string;
}

export type PreviewStatus =
    | { status: 'stopped' | 'stale'; state: PreviewState | null }
    | { status: 'running' | 'unhealthy'; state: PreviewState };

export interface EndpointProbeResult {
    ready: boolean;
    host: '127.0.0.1' | '::1' | null;
    statusCode: number | null;
    protocol: 'http' | 'tcp' | 'none';
}

export interface PreviewVerifyResult {
    status: 'running' | 'unhealthy' | 'stopped' | 'stale';
    healthy: boolean;
    state: PreviewState | null;
    host: '127.0.0.1' | '::1' | null;
    httpStatus: number | null;
    protocol: 'http' | 'tcp' | 'none';
    logFile: string;
    logTail?: string;
}

interface PreviewPaths {
    cacheDir: string;
    stateFile: string;
    logFile: string;
    legacyPidFile: string;
}

function pathsFor(root: string): PreviewPaths {
    const cacheDir = join(root, '.pikakit-cache');
    return {
        cacheDir,
        stateFile: join(cacheDir, 'preview.json'),
        logFile: join(cacheDir, 'preview.log'),
        legacyPidFile: join(root, '.agent', 'preview.pid'),
    };
}

class PreviewConfigError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PreviewConfigError';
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

function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

function isPreviewState(value: unknown): value is PreviewState {
    if (!value || typeof value !== 'object') return false;
    const state = value as Partial<PreviewState>;
    return state.version === 1
        && Number.isSafeInteger(state.pid)
        && (state.pid ?? 0) > 0
        && Number.isSafeInteger(state.port)
        && (state.port ?? 0) >= 1
        && (state.port ?? 0) <= 65_535
        && typeof state.url === 'string'
        && typeof state.cwd === 'string'
        && Array.isArray(state.command)
        && state.command.every(item => typeof item === 'string')
        && typeof state.startedAt === 'string'
        && typeof state.processIdentity === 'string'
        && state.processIdentity.length > 0;
}

const execFileAsync = promisify(execFile);

async function getProcessIdentity(pid: number): Promise<string | null> {
    if (!isRunning(pid)) return null;
    try {
        if (process.platform === 'win32') {
            const command = `(Get-Process -Id ${pid} -ErrorAction Stop).StartTime.ToUniversalTime().Ticks`;
            const { stdout } = await execFileAsync('powershell.exe', [
                '-NoProfile', '-NonInteractive', '-Command', command,
            ], { windowsHide: true });
            const ticks = stdout.trim();
            return ticks ? `win:${ticks}` : null;
        }
        if (process.platform === 'linux') {
            const stat = await readFile(`/proc/${pid}/stat`, 'utf8');
            const closingParen = stat.lastIndexOf(')');
            const fieldsAfterCommand = stat.slice(closingParen + 2).trim().split(/\s+/);
            const startTicks = fieldsAfterCommand[19];
            return startTicks ? `proc:${startTicks}` : null;
        }
        const { stdout } = await execFileAsync('ps', ['-p', String(pid), '-o', 'lstart='], { windowsHide: true });
        const startedAt = stdout.trim();
        return startedAt ? `ps:${startedAt}` : null;
    } catch {
        return null;
    }
}

async function ownsSavedProcess(state: PreviewState): Promise<boolean> {
    return state.processIdentity === await getProcessIdentity(state.pid);
}

export function validatePort(value: number): number {
    if (!Number.isSafeInteger(value) || value < 1 || value > 65_535) {
        throw new RangeError(`Port must be an integer between 1 and 65535: ${value}`);
    }
    return value;
}

export async function getStartCommand(root: string, port?: number): Promise<string[] | null> {
    const pkgFile = join(root, 'package.json');
    const data = JSON.parse(await readFile(pkgFile, 'utf-8')) as PackageJson;
    const scripts = data.scripts ?? {};
    let npmCommand = ['npm'];
    if (process.platform === 'win32') {
        const configured = process.env.npm_execpath;
        const bundled = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
        const npmCli = configured && configured.endsWith('.js') && existsSync(configured)
            ? configured
            : bundled;
        if (!existsSync(npmCli)) throw new PreviewConfigError('Unable to locate npm-cli.js');
        npmCommand = [process.execPath, npmCli];
    }

    const scriptName = scripts.dev ? 'dev' : scripts.start ? 'start' : null;
    if (!scriptName) return null;
    const scriptBody = scripts[scriptName] ?? '';
    const baseCommand = scriptName === 'dev'
        ? [...npmCommand, 'run', 'dev']
        : [...npmCommand, 'start'];

    const isCompoundScript = /\b(?:concurrently|npm-run-all|npm-run-all2|run-p|run-s)\b|&&|\|\||;/.test(scriptBody);

    if (port !== undefined) {
        const portArg = String(validatePort(port));
        if (!isCompoundScript) {
            if (/\bvite\b/.test(scriptBody)) {
                return [...baseCommand, '--', '--host', '127.0.0.1', '--port', portArg, '--strictPort'];
            }
            if (/\bnext\s+(?:dev|start)\b/.test(scriptBody)) {
                return [...baseCommand, '--', '-H', '127.0.0.1', '-p', portArg];
            }
            if (/\bwrangler\s+dev\b/.test(scriptBody)) {
                return [...baseCommand, '--', '--ip', '127.0.0.1', '--port', portArg];
            }
            if (/\bastro\s+dev\b/.test(scriptBody)) {
                return [...baseCommand, '--', '--host', '127.0.0.1', '--port', portArg];
            }
        }
    }

    return baseCommand;
}

async function writeState(root: string, state: PreviewState): Promise<void> {
    const paths = pathsFor(root);
    await mkdir(paths.cacheDir, { recursive: true });
    const temporary = `${paths.stateFile}.${process.pid}.tmp`;
    await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, 'utf-8');
    await rename(temporary, paths.stateFile);
}

async function deleteState(root: string): Promise<void> {
    try {
        await unlink(pathsFor(root).stateFile);
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
}

export async function readState(root: string): Promise<PreviewState | null> {
    try {
        const parsed: unknown = JSON.parse(await readFile(pathsFor(root).stateFile, 'utf-8'));
        if (!isPreviewState(parsed)) throw new Error('Preview state has an invalid shape');
        return parsed;
    } catch (error: unknown) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
        throw error;
    }
}

async function readLogTail(logFile: string, maxLines = 20): Promise<string> {
    try {
        const content = await readFile(logFile, 'utf-8');
        const lines = content.replace(/\r\n/g, '\n').split('\n');
        while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop();
        return lines.slice(-maxLines).join('\n').trim();
    } catch {
        return '';
    }
}

function probeTcpHost(host: '127.0.0.1' | '::1', port: number, timeoutMs: number): Promise<boolean> {
    return new Promise<boolean>(resolvePromise => {
        const socket = connect({ host, port });
        let settled = false;
        const finish = (open: boolean): void => {
            if (settled) return;
            settled = true;
            socket.destroy();
            resolvePromise(open);
        };
        socket.setTimeout(timeoutMs);
        socket.once('connect', () => finish(true));
        socket.once('timeout', () => finish(false));
        socket.once('error', () => finish(false));
    });
}

async function findOpenHost(port: number, timeoutMs = 400): Promise<'127.0.0.1' | '::1' | null> {
    validatePort(port);
    return new Promise<'127.0.0.1' | '::1' | null>(resolvePromise => {
        const hosts: Array<'127.0.0.1' | '::1'> = ['127.0.0.1', '::1'];
        let pending = hosts.length;
        let settled = false;
        for (const host of hosts) {
            void probeTcpHost(host, port, timeoutMs).then(open => {
                if (settled) return;
                if (open) {
                    settled = true;
                    resolvePromise(host);
                    return;
                }
                pending -= 1;
                if (pending === 0) {
                    settled = true;
                    resolvePromise(null);
                }
            });
        }
    });
}

export async function isPortOpen(port: number, timeoutMs = 400): Promise<boolean> {
    return (await findOpenHost(port, timeoutMs)) !== null;
}

function probeHttpOnHost(
    host: '127.0.0.1' | '::1',
    port: number,
    timeoutMs: number,
): Promise<EndpointProbeResult> {
    return new Promise<EndpointProbeResult>(resolvePromise => {
        let settled = false;
        const finish = (result: EndpointProbeResult): void => {
            if (settled) return;
            settled = true;
            resolvePromise(result);
        };

        const req = httpGet({
            hostname: host,
            port,
            path: '/',
            headers: { Connection: 'close' },
        }, res => {
            const statusCode = res.statusCode ?? null;
            res.resume();
            res.destroy();
            req.destroy();
            finish({
                ready: statusCode !== null && statusCode < 500,
                host,
                statusCode,
                protocol: 'http',
            });
        });

        req.setTimeout(timeoutMs, () => {
            req.destroy();
            finish({ ready: false, host, statusCode: null, protocol: 'none' });
        });

        req.once('error', (error: NodeJS.ErrnoException) => {
            req.destroy();
            const code = error.code ?? '';
            if (code.startsWith('HPE_') || code === 'ECONNRESET') {
                // Non-HTTP TCP listener accepted the connection and either sent non-HTTP bytes or closed it.
                finish({ ready: true, host, statusCode: null, protocol: 'tcp' });
                return;
            }
            finish({ ready: false, host: null, statusCode: null, protocol: 'none' });
        });
    });
}

export async function isEndpointReady(port: number, timeoutMs = 800): Promise<EndpointProbeResult> {
    const host = await findOpenHost(port, Math.min(timeoutMs, 400));
    if (!host) {
        return { ready: false, host: null, statusCode: null, protocol: 'none' };
    }
    return probeHttpOnHost(host, port, timeoutMs);
}

async function formatReadinessFailure(baseMessage: string, logFile: string): Promise<Error> {
    const tail = await readLogTail(logFile, 20);
    return new Error(tail ? `${baseMessage}\n--- preview.log (last 20 lines) ---\n${tail}` : baseMessage);
}

async function waitForReadiness(
    port: number,
    child: ChildProcess,
    timeoutMs: number,
    logFile: string,
): Promise<EndpointProbeResult> {
    let childFailureMessage: string | null = null;
    const onError = (error: Error): void => { childFailureMessage = error.message; };
    const onExit = (code: number | null, signal: NodeJS.Signals | null): void => {
        childFailureMessage = `Preview exited before readiness (code=${code}, signal=${signal ?? 'none'})`;
    };
    child.once('error', onError);
    child.once('exit', onExit);

    try {
        const deadline = Date.now() + timeoutMs;
        while (Date.now() < deadline) {
            if (childFailureMessage) {
                throw await formatReadinessFailure(childFailureMessage, logFile);
            }
            const probe = await isEndpointReady(port);
            if (probe.ready) return probe;
            await new Promise<void>(resolvePromise => setTimeout(resolvePromise, 200));
        }
        if (childFailureMessage) {
            throw await formatReadinessFailure(childFailureMessage, logFile);
        }
        throw await formatReadinessFailure(
            `Preview did not become ready on port ${port} within ${timeoutMs}ms`,
            logFile,
        );
    } finally {
        child.off('error', onError);
        child.off('exit', onExit);
    }
}

async function migrateLegacyState(root: string, port: number): Promise<PreviewState | null> {
    const legacyPidFile = pathsFor(root).legacyPidFile;
    const pid = await loadPid(legacyPidFile);
    if (!pid) {
        await deletePidFile(legacyPidFile);
        return null;
    }
    if (!isRunning(pid)) {
        await deletePidFile(legacyPidFile);
        return null;
    }
    if (!(await isPortOpen(port))) {
        throw new Error(`Legacy preview PID ${pid} is running but port ${port} is not reachable`);
    }
    const processIdentity = await getProcessIdentity(pid);
    if (!processIdentity) throw new Error(`Unable to identify legacy preview PID ${pid}`);

    const state: PreviewState = {
        version: 1,
        pid,
        port,
        url: `http://127.0.0.1:${port}`,
        cwd: root,
        command: ['legacy-preview'],
        startedAt: new Date().toISOString(),
        processIdentity,
    };
    await writeState(root, state);
    await deletePidFile(legacyPidFile);
    return state;
}

async function existingState(root: string, migrationPort: number): Promise<PreviewState | null> {
    return (await readState(root)) ?? migrateLegacyState(root, migrationPort);
}

export async function startServer(
    root = process.cwd(),
    port = 3_000,
    readinessTimeoutMs = 30_000,
): Promise<PreviewState> {
    root = resolve(root);
    validatePort(port);
    const current = await existingState(root, port);
    if (current) {
        if (!isRunning(current.pid)) {
            await deleteState(root);
        } else if (!(await ownsSavedProcess(current))) {
            await deleteState(root);
        } else if ((await isEndpointReady(current.port)).ready) {
            return current;
        } else {
            throw new Error(`Preview PID ${current.pid} is alive but port ${current.port} is unhealthy; stop it before restarting`);
        }
    }
    if (await isPortOpen(port)) {
        throw new Error(`Port ${port} is already in use by another process`);
    }

    let command: string[] | null;
    try {
        command = await getStartCommand(root, port);
    } catch (error: unknown) {
        if (error instanceof PreviewConfigError || error instanceof RangeError) throw error;
        throw new PreviewConfigError(`Cannot read package.json: ${errorMessage(error)}`);
    }
    if (!command) throw new PreviewConfigError("No 'dev' or 'start' script found in package.json");

    const paths = pathsFor(root);
    await mkdir(paths.cacheDir, { recursive: true });
    const logHandle = await open(paths.logFile, 'w');
    let child: ChildProcess;
    try {
        child = spawn(command[0], command.slice(1), {
            // On Windows, DETACHED_PROCESS overrides CREATE_NO_WINDOW,
            // causing npm-cli.js -> cmd.exe grandchildren to allocate a visible Windows Terminal window.
            // Keeping detached disabled on win32 with windowsHide: true attaches a hidden CREATE_NO_WINDOW
            // console inherited by all descendants while child.unref() still lets the CLI exit cleanly.
            detached: process.platform !== 'win32',
            stdio: ['ignore', logHandle.fd, logHandle.fd],
            env: { ...process.env, HOST: '127.0.0.1', PORT: port.toString() },
            cwd: root,
            shell: false,
            windowsHide: true,
        });
    } catch (error: unknown) {
        await logHandle.close();
        throw error;
    }

    try {
        const probe = await waitForReadiness(port, child, readinessTimeoutMs, paths.logFile);
        const childPid = child.pid;
        if (!childPid) throw new Error('Preview process did not provide a PID');
        const processIdentity = await getProcessIdentity(childPid);
        if (!processIdentity) throw new Error(`Unable to identify preview PID ${childPid}`);
        const urlHost = probe.host === '::1' ? '[::1]' : '127.0.0.1';
        const state: PreviewState = {
            version: 1,
            pid: childPid,
            port,
            url: `http://${urlHost}:${port}`,
            cwd: root,
            command,
            startedAt: new Date().toISOString(),
            processIdentity,
        };
        await writeState(root, state);
        child.unref();
        await logHandle.close();
        return state;
    } catch (error: unknown) {
        await logHandle.close();
        if (child.pid && isRunning(child.pid)) await killProcessTree(child.pid);
        await deleteState(root);
        throw error;
    }
}

export async function getStatus(root = process.cwd()): Promise<PreviewStatus> {
    root = resolve(root);
    const state = await existingState(root, 3_000);
    if (!state) return { status: 'stopped', state: null };
    if (!isRunning(state.pid)) {
        await deleteState(root);
        return { status: 'stale', state };
    }
    if (!(await ownsSavedProcess(state))) {
        await deleteState(root);
        return { status: 'stale', state };
    }
    const probe = await isEndpointReady(state.port);
    return {
        status: probe.ready ? 'running' : 'unhealthy',
        state,
    };
}

export async function verifyServer(root = process.cwd()): Promise<PreviewVerifyResult> {
    root = resolve(root);
    const logFile = pathsFor(root).logFile;
    const state = await existingState(root, 3_000);
    if (!state) {
        const logTail = await readLogTail(logFile, 20);
        return {
            status: 'stopped',
            healthy: false,
            state: null,
            host: null,
            httpStatus: null,
            protocol: 'none',
            logFile,
            ...(logTail ? { logTail } : {}),
        };
    }
    if (!isRunning(state.pid) || !(await ownsSavedProcess(state))) {
        await deleteState(root);
        const logTail = await readLogTail(logFile, 20);
        return {
            status: 'stale',
            healthy: false,
            state,
            host: null,
            httpStatus: null,
            protocol: 'none',
            logFile,
            ...(logTail ? { logTail } : {}),
        };
    }

    const probe = await isEndpointReady(state.port);
    if (probe.ready) {
        return {
            status: 'running',
            healthy: true,
            state,
            host: probe.host,
            httpStatus: probe.statusCode,
            protocol: probe.protocol,
            logFile,
        };
    }

    const logTail = await readLogTail(logFile, 20);
    return {
        status: 'unhealthy',
        healthy: false,
        state,
        host: probe.host,
        httpStatus: probe.statusCode,
        protocol: probe.protocol,
        logFile,
        ...(logTail ? { logTail } : {}),
    };
}

export async function stopServer(root = process.cwd()): Promise<PreviewStatus> {
    root = resolve(root);
    const state = await existingState(root, 3_000);
    if (!state) return { status: 'stopped', state: null };
    if (!isRunning(state.pid)) {
        await deleteState(root);
        return { status: 'stale', state };
    }
    if (!(await ownsSavedProcess(state))) {
        await deleteState(root);
        return { status: 'stale', state };
    }

    await killProcessTree(state.pid);
    if (isRunning(state.pid)) throw new Error(`Preview PID ${state.pid} is still running`);
    await deleteState(root);
    return { status: 'stopped', state };
}

const USAGE = 'Usage: node --import tsx .agent/scripts/auto_preview.ts [start|verify|status|stop] [port] [--root <dir>] [--format text|json] [--json]';

function requestedJson(argv: string[]): boolean {
    return argv.includes('--json')
        || argv.includes('--format=json')
        || argv.some((arg, index) => arg === '--format' && argv[index + 1] === 'json');
}

function emitCliError(argv: string[], message: string, code: 1 | 2): 1 | 2 {
    if (requestedJson(argv)) {
        console.log(JSON.stringify({ status: 'error', error: message }, null, 2));
    } else {
        console.error(message);
    }
    return code;
}

export async function main(argv = process.argv.slice(2)): Promise<0 | 1 | 2> {
    let values: { root?: string; format?: string; json: boolean; help: boolean };
    let positionals: string[];
    try {
        ({ values, positionals } = parseArgs({
            args: argv,
            allowPositionals: true,
            options: {
                root: { type: 'string' },
                format: { type: 'string' },
                json: { type: 'boolean', default: false },
                help: { type: 'boolean', short: 'h', default: false },
            },
        }) as { values: typeof values; positionals: string[] });
    } catch (error: unknown) {
        return emitCliError(argv, `${errorMessage(error)}\n${USAGE}`, 2);
    }

    if (values.help) {
        console.log(USAGE);
        return 0;
    }

    if (values.format !== undefined && values.format !== 'text' && values.format !== 'json') {
        return emitCliError(argv, `Invalid --format value: ${values.format}\n${USAGE}`, 2);
    }

    const format: 'text' | 'json' = values.json || values.format === 'json' ? 'json' : 'text';
    const root = resolve(values.root ?? process.cwd());
    const action = positionals[0];

    if (action === 'start') {
        if (positionals.length > 2) {
            return emitCliError(argv, `Unexpected arguments.\n${USAGE}`, 2);
        }
        const rawPort = positionals[1] ?? '3000';
        if (!/^\d+$/.test(rawPort)) {
            return emitCliError(argv, `Invalid port: ${rawPort}\n${USAGE}`, 2);
        }
        let port: number;
        try {
            port = validatePort(Number(rawPort));
        } catch (error: unknown) {
            return emitCliError(argv, `${errorMessage(error)}\n${USAGE}`, 2);
        }
        try {
            const state = await startServer(root, port);
            const logFile = pathsFor(root).logFile;
            if (format === 'json') {
                console.log(JSON.stringify({ action: 'start', status: 'running', state, logFile }, null, 2));
            } else {
                console.log(`Preview running (PID: ${state.pid})`);
                console.log(`Logs: ${logFile}`);
                console.log(`URL: ${state.url}`);
            }
            return 0;
        } catch (error: unknown) {
            const code: 1 | 2 = error instanceof PreviewConfigError || error instanceof RangeError ? 2 : 1;
            return emitCliError(argv, `Error: ${errorMessage(error)}`, code);
        }
    }

    if (action === 'verify') {
        if (positionals.length > 1) {
            return emitCliError(argv, `Unexpected arguments.\n${USAGE}`, 2);
        }
        try {
            const result = await verifyServer(root);
            if (format === 'json') {
                console.log(JSON.stringify({ action: 'verify', ...result }, null, 2));
            } else {
                console.log(`Status: ${result.status} (healthy=${result.healthy})`);
                if (result.state) {
                    console.log(`PID: ${result.state.pid}`);
                    console.log(`URL: ${result.state.url}`);
                }
                if (result.httpStatus !== null) {
                    console.log(`HTTP: ${result.httpStatus}`);
                }
                console.log(`Logs: ${result.logFile}`);
                if (!result.healthy && result.logTail) {
                    console.error(`--- preview.log (last 20 lines) ---\n${result.logTail}`);
                }
            }
            return result.healthy ? 0 : 1;
        } catch (error: unknown) {
            return emitCliError(argv, `Error: ${errorMessage(error)}`, 1);
        }
    }

    if (action === 'stop') {
        if (positionals.length > 1) {
            return emitCliError(argv, `Unexpected arguments.\n${USAGE}`, 2);
        }
        try {
            const result = await stopServer(root);
            const logFile = pathsFor(root).logFile;
            if (format === 'json') {
                console.log(JSON.stringify({ action: 'stop', status: result.status, state: result.state, logFile }, null, 2));
            } else {
                console.log(result.status === 'stopped' && result.state
                    ? `Preview stopped (PID: ${result.state.pid})`
                    : 'No running preview found.');
            }
            return 0;
        } catch (error: unknown) {
            return emitCliError(argv, `Error: ${errorMessage(error)}`, 1);
        }
    }

    if (action === 'status') {
        if (positionals.length > 1) {
            return emitCliError(argv, `Unexpected arguments.\n${USAGE}`, 2);
        }
        try {
            const result = await getStatus(root);
            const logFile = pathsFor(root).logFile;
            if (format === 'json') {
                console.log(JSON.stringify({ action: 'status', status: result.status, state: result.state, logFile }, null, 2));
            } else {
                console.log(`Status: ${result.status}`);
                if (result.state) {
                    console.log(`PID: ${result.state.pid}`);
                    console.log(`URL: ${result.state.url}`);
                    console.log(`Logs: ${logFile}`);
                }
            }
            return result.status === 'unhealthy' ? 1 : 0;
        } catch (error: unknown) {
            return emitCliError(argv, `Error: ${errorMessage(error)}`, 1);
        }
    }

    return emitCliError(argv, USAGE, 2);
}

const isMain = Boolean(
    process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) {
    main().then(
        code => { process.exitCode = code; },
        (error: unknown) => {
            process.exitCode = emitCliError(process.argv.slice(2), `Error: ${errorMessage(error)}`, 2);
        },
    );
}
