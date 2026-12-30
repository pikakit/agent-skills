#!/usr/bin/env node
/** Repository secret scanner. Exit codes: 0 clean, 1 violations, 2 scanner error. */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

interface SecretRule {
    id: string;
    type: string;
    pattern: RegExp;
    description: string;
    exclude?: RegExp;
}

export interface SecretViolation {
    id: string;
    type: string;
    description: string;
    line: number;
    file: string;
    snippet: string;
}

export interface ScanError {
    file: string;
    message: string;
}

export interface DirectoryScanResult {
    filesChecked: number;
    violations: SecretViolation[];
    errors: ScanError[];
}

interface TextScanResult {
    found: boolean;
    violations: SecretViolation[];
}

const ZERO_WIDTH_CHARS = /[\u200B\u200C\u200D\u200E\u200F\uFEFF\u00AD]/g;
const IGNORED_DIRECTORIES = new Set([
    '.astro', '.cache', '.git', '.next', '.nuxt', '.output', '.pikakit-cache',
    '.svelte-kit', '.turbo', '.venv', '.vercel', '.wrangler',
    'build', 'coverage', 'dist', 'node_modules', 'out', 'playwright-report',
    'test-results', 'venv',
]);
const TEXT_EXTENSIONS = new Set([
    '.astro', '.bash', '.cfg', '.cjs', '.conf', '.cs', '.css', '.csv', '.cts',
    '.env', '.go', '.gql', '.graphql', '.html', '.ini', '.java', '.js', '.json',
    '.jsonc', '.jsx', '.key', '.kt', '.kts', '.md', '.mdx', '.mjs', '.mts',
    '.pem', '.php', '.ps1', '.py', '.rb', '.rs', '.scss', '.sh', '.sql',
    '.svelte', '.swift', '.tf', '.tfvars', '.toml', '.ts', '.tsx', '.txt',
    '.vue', '.xml', '.yaml', '.yml', '.zsh',
]);
const TEXT_BASENAMES = new Set([
    '.netrc', '.npmrc', '.pypirc', '.yarnrc', 'dockerfile', 'gemfile',
    'id_ed25519', 'id_rsa', 'makefile', 'procfile', 'requirements.txt',
]);

const SECRET_PATTERNS: SecretRule[] = [
    { id: 'SEC-01', type: 'anthropic-key', pattern: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/, description: 'Anthropic API key' },
    { id: 'SEC-02', type: 'openai-key', pattern: /\bsk-(?:proj-)?[A-Za-z0-9][A-Za-z0-9_-]{20,}\b/, description: 'OpenAI API key', exclude: /\bsk-ant-/ },
    { id: 'SEC-03', type: 'github-token', pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{80,})\b/, description: 'GitHub personal access token' },
    { id: 'SEC-04', type: 'aws-access-key', pattern: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, description: 'AWS access key ID' },
    { id: 'SEC-05', type: 'db-uri-credentials', pattern: /\b(?:postgresql|postgres|mysql|mongodb\+srv|mongodb|rediss|redis|amqps|amqp):\/\/[^:\s/@]+:[^@\s]{4,}@\S+/, description: 'Database connection URI with credentials' },
    { id: 'SEC-06', type: 'slack-token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/, description: 'Slack API token' },
    { id: 'SEC-07', type: 'stripe-live-key', pattern: /\bsk_live_[A-Za-z0-9]{24,}\b/, description: 'Stripe live secret key' },
    { id: 'SEC-08', type: 'google-api-key', pattern: /\bAIza[0-9A-Za-z_-]{35}\b/, description: 'Google API key' },
    { id: 'SEC-09', type: 'vault-token', pattern: /(?:\b(?:hvs|hvb)\.[A-Za-z0-9._-]{20,}\b|(?<![A-Za-z0-9_.$])s\.[A-Za-z0-9]{24}(?![A-Za-z0-9_.$]))/, description: 'HashiCorp Vault token' },
    { id: 'SEC-10', type: 'jwt', pattern: /\beyJ[A-Za-z0-9_=-]+\.[A-Za-z0-9_=-]+\.[A-Za-z0-9_.+/=-]*\b/, description: 'JSON Web Token' },
    { id: 'SEC-11', type: 'pem-private-key', pattern: /-----BEGIN (?:(?:RSA |OPENSSH |DSA |EC |ECDSA |ENCRYPTED )?PRIVATE KEY|PGP PRIVATE KEY BLOCK)-----/, description: 'PEM or PGP private key block' },
    { id: 'SEC-12', type: 'bearer-token', pattern: /\bbearer\s+[A-Za-z0-9._~+/\-]{20,}\b/i, description: 'Bearer authentication token' },
];

function globalPattern(pattern: RegExp): RegExp {
    return new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : `${pattern.flags}g`);
}

const EXPLICIT_PLACEHOLDER_LITERAL = /(?:^|[^A-Za-z0-9])(?:YOUR[-_]?(?:API[-_]?)?(?:KEY|TOKEN|SECRET)(?:[-_]?HERE)?|EXAMPLE[-_]?(?:API[-_]?)?(?:KEY|TOKEN|SECRET|PASSWORD|PASS|CREDENTIAL)|PLACEHOLDER[-_]?(?:API[-_]?)?(?:KEY|TOKEN|SECRET)|<REDACTED>|REDACTED[-_]?(?:KEY|TOKEN|SECRET))(?:[^A-Za-z0-9]|$)/i;
const WHOLE_BODY_PLACEHOLDER = /^(?:YOUR[-_]?(?:API[-_]?)?(?:KEY|TOKEN|SECRET)(?:[-_]?HERE)?|EXAMPLE(?:[-_](?:API[-_]?)?(?:KEY|TOKEN|SECRET|VALUE|PLACEHOLDER))?|PLACEHOLDER(?:[-_](?:KEY|TOKEN|SECRET|VALUE))?|<?REDACTED>?|x+|\*+)$/i;

function stripSecretPrefix(match: string): string {
    return match
        .replace(/^bearer\s+/i, '')
        .replace(/^(?:sk-ant-|sk-proj-|sk-|sk_live_|github_pat_|gh[pousr]_|xox[baprs]-|hvs\.|hvb\.|s\.|AIza)/i, '');
}

function isFalsePositive(_line: string, match: string): boolean {
    const body = stripSecretPrefix(match);
    return EXPLICIT_PLACEHOLDER_LITERAL.test(match)
        || WHOLE_BODY_PLACEHOLDER.test(body)
        || /^(?:postgresql|postgres|mysql|mongodb\+srv|mongodb|rediss|redis|amqps|amqp):\/\/(?:test:test|user:pass(?:word)?)@(?:localhost|127\.0\.0\.1|host)(?:[/:?]|$)/i.test(match)
        || /^x+$/i.test(match)
        || /^\*+$/.test(match);
}

function redactSecret(match: string): string {
    if (match.length <= 12) return `${match.slice(0, 4)}***`;
    return `${match.slice(0, 6)}***${match.slice(-4)}`;
}

function redactLine(line: string): string {
    let redacted = line;
    for (const rule of SECRET_PATTERNS) {
        redacted = redacted.replace(globalPattern(rule.pattern), match => (
            isFalsePositive(line, match) ? match : redactSecret(match)
        ));
    }
    return redacted;
}

export function scanForSecrets(content: string, filename = '<input>'): TextScanResult {
    const violations: SecretViolation[] = [];
    const lines = content.replace(ZERO_WIDTH_CHARS, '').split(/\r?\n/);

    for (let index = 0; index < lines.length; index++) {
        const line = lines[index];
        for (const rule of SECRET_PATTERNS) {
            for (const match of line.matchAll(globalPattern(rule.pattern))) {
                const value = match[0];
                if ((rule.exclude?.test(value) ?? false) || isFalsePositive(line, value)) continue;
                violations.push({
                    id: rule.id,
                    type: rule.type,
                    description: rule.description,
                    line: index + 1,
                    file: filename,
                    snippet: redactLine(line.trim()),
                });
            }
        }
    }

    return { found: violations.length > 0, violations };
}

function looksBinary(buffer: Buffer): boolean {
    const sampleLength = Math.min(buffer.length, 8_192);
    for (let index = 0; index < sampleLength; index++) {
        if (buffer[index] === 0) return true;
    }
    return false;
}

function shouldScanFile(filePath: string): boolean {
    const base = path.basename(filePath).toLowerCase();
    return base.startsWith('.env')
        || base === '.dev.vars'
        || base.startsWith('.dev.vars.')
        || TEXT_BASENAMES.has(base)
        || TEXT_EXTENSIONS.has(path.extname(base));
}

function scanFile(filePath: string): { scanned: boolean; violations: SecretViolation[]; error?: ScanError } {
    try {
        const buffer = fs.readFileSync(filePath);
        if (looksBinary(buffer)) return { scanned: false, violations: [] };
        return { scanned: true, violations: scanForSecrets(buffer.toString('utf-8'), filePath).violations };
    } catch (error: unknown) {
        return {
            scanned: false,
            violations: [],
            error: { file: filePath, message: error instanceof Error ? error.message : String(error) },
        };
    }
}

export function scanDirectory(dirPath: string): DirectoryScanResult {
    const result: DirectoryScanResult = { filesChecked: 0, violations: [], errors: [] };

    const walk = (directory: string): void => {
        let entries: fs.Dirent[];
        try {
            entries = fs.readdirSync(directory, { withFileTypes: true });
        } catch (error: unknown) {
            result.errors.push({ file: directory, message: error instanceof Error ? error.message : String(error) });
            return;
        }

        for (const entry of entries) {
            const fullPath = path.join(directory, entry.name);
            if (entry.isSymbolicLink()) continue;
            if (entry.isDirectory()) {
                if (!IGNORED_DIRECTORIES.has(entry.name)) walk(fullPath);
                continue;
            }
            if (!entry.isFile() || !shouldScanFile(fullPath)) continue;
            const fileResult = scanFile(fullPath);
            if (fileResult.scanned) result.filesChecked++;
            result.violations.push(...fileResult.violations);
            if (fileResult.error) result.errors.push(fileResult.error);
        }
    };

    walk(dirPath);
    return result;
}

export function scanPath(targetPath: string): DirectoryScanResult {
    let stats: fs.Stats;
    try {
        stats = fs.statSync(targetPath);
    } catch (error: unknown) {
        return {
            filesChecked: 0,
            violations: [],
            errors: [{ file: targetPath, message: error instanceof Error ? error.message : String(error) }],
        };
    }
    if (stats.isDirectory()) return scanDirectory(targetPath);
    if (!stats.isFile()) {
        return { filesChecked: 0, violations: [], errors: [{ file: targetPath, message: 'Unsupported path type' }] };
    }
    const fileResult = scanFile(targetPath);
    return {
        filesChecked: fileResult.scanned ? 1 : 0,
        violations: fileResult.violations,
        errors: fileResult.error ? [fileResult.error] : [],
    };
}

function printText(targetPath: string, result: DirectoryScanResult): void {
    console.log('Secret Scanner - PikaKit');
    console.log(`Scanning: ${targetPath}`);
    console.log(`Files checked: ${result.filesChecked}`);
    for (const violation of result.violations) {
        console.log(`${violation.id} [${violation.type}] ${violation.file}:${violation.line}`);
        console.log(`  ${violation.description}`);
        console.log(`  ${violation.snippet}`);
    }
    for (const error of result.errors) console.error(`Scanner error: ${error.file}: ${error.message}`);
    if (result.errors.length > 0) console.log(`Status: ERROR (${result.errors.length} unreadable path(s))`);
    else if (result.violations.length > 0) console.log(`Status: FAILED (${result.violations.length} violation(s))`);
    else console.log('Status: CLEAN');
}

interface SecretScannerCliOptions {
    targetPath: string;
    json: boolean;
}

function requestedJson(args: string[]): boolean {
    return args.includes('--json')
        || args.includes('--format=json')
        || args.some((arg, index) => arg === '--format' && args[index + 1] === 'json');
}

function parseSecretScannerArgs(args: string[]): SecretScannerCliOptions {
    let format: 'text' | 'json' = 'text';
    let scanAll = false;
    let rootDir: string | undefined;
    const positional: string[] = [];

    for (let index = 0; index < args.length; index++) {
        const arg = args[index]!;
        if (arg === '--json' || arg === '--format=json') {
            format = 'json';
        } else if (arg === '--format=text') {
            format = 'text';
        } else if (arg === '--format') {
            const value = args[++index];
            if (value !== 'json' && value !== 'text') throw new Error('--format must be text or json');
            format = value;
        } else if (arg.startsWith('--format=')) {
            throw new Error('--format must be text or json');
        } else if (arg === '--all') {
            scanAll = true;
        } else if (arg === '--root') {
            const value = args[++index];
            if (!value || value.startsWith('-')) throw new Error('--root requires a directory path');
            rootDir = value;
        } else if (arg.startsWith('--root=')) {
            const value = arg.slice('--root='.length);
            if (!value) throw new Error('--root requires a directory path');
            rootDir = value;
        } else if (arg.startsWith('-')) {
            throw new Error(`Unknown option: ${arg}`);
        } else {
            positional.push(arg);
        }
    }

    const usage = 'Usage: secret-scanner.ts <path|--all|--root <dir>> [--format json|text] [--json]';
    if (scanAll && positional.length > 0) throw new Error(usage);
    if (!scanAll && !rootDir && positional.length !== 1) throw new Error(usage);
    if (positional.length > 1) throw new Error(usage);

    const targetPath = rootDir
        ? (positional.length === 1 ? path.resolve(rootDir, positional[0]!) : path.resolve(rootDir))
        : (scanAll ? path.resolve(process.cwd()) : path.resolve(positional[0]!));

    return { targetPath, json: format === 'json' };
}

export function runSecretScannerCli(args: string[]): number {
    let options: SecretScannerCliOptions;
    try {
        options = parseSecretScannerArgs(args);
    } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error);
        if (requestedJson(args)) console.log(JSON.stringify({ status: 'ERROR', error: message }));
        else console.error(message);
        return 2;
    }

    const result = scanPath(options.targetPath);
    const status = result.errors.length > 0
        ? 'ERROR'
        : result.violations.length > 0 ? 'FAILED' : 'CLEAN';
    if (options.json) console.log(JSON.stringify({ status, targetPath: options.targetPath, ...result }));
    else printText(options.targetPath, result);
    return status === 'CLEAN' ? 0 : status === 'FAILED' ? 1 : 2;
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
if (isMain) process.exitCode = runSecretScannerCli(process.argv.slice(2));
