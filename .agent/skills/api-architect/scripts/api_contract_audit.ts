#!/usr/bin/env node
/**
 * API Contract Audit Script - api-architect skill
 * Offline-safe OpenAPI 3.0/3.1 contract validator: structural completeness, internal $ref
 * resolution, optional --base <gitRef> breaking-change diffing, error response coverage,
 * mutation security declarations, and collection pagination hygiene.
 */

import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { readdir, readFile, stat } from 'node:fs/promises';
import { basename, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse as parseYaml } from 'yaml';

export interface ApiContractIssue {
  file: string;
  line: number;
  rule: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface ApiContractAuditResult {
  status: 'passed' | 'failed' | 'skipped';
  reason?: string;
  baseRef?: string;
  totalFiles: number;
  errors: ApiContractIssue[];
  warnings: ApiContractIssue[];
}

export interface ApiContractAuditOptions {
  baseRef?: string;
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.git',
  '.cache',
  'dist',
  'build',
  'out',
  'coverage',
  '.next',
  '.nuxt',
  '.output',
  '.turbo',
  '.vercel',
  '.wrangler',
  '.svelte-kit',
  '.astro',
  '.agent',
  '.agents',
  '.claude',
  '.cursor',
  '.gemini',
  '.codex',
  '.pikakit-cache',
  'playwright-report',
  'test-results',
  '__tests__',
  '__mocks__',
  '__fixtures__',
  'fixtures',
  'vendor',
  'third_party',
]);

const OPENAPI_FILE_RE = /^(?:(?:openapi|swagger)\.(?:json|ya?ml)|.+\.openapi\.(?:json|ya?ml))$/i;
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'] as const;
const MUTATION_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const PAGINATION_PARAMS = new Set([
  'limit',
  'cursor',
  'page',
  'pagesize',
  'page_size',
  'per_page',
  'perpage',
  'offset',
  'after',
  'before',
  'next_token',
  'pagetoken',
  'page_token',
]);
const SINGLETON_SEGMENTS = new Set([
  'health',
  'healthz',
  'ready',
  'readyz',
  'live',
  'livez',
  'status',
  'version',
  'metrics',
  'ping',
  'me',
  'profile',
  'session',
  'config',
  'settings',
  'openapi',
  'swagger',
  'schema',
]);
const MAX_TEXT_WARNINGS = 25;

function toRelPath(root: string, absPath: string): string {
  const rel = relative(root, absPath).replace(/\\/g, '/');
  return rel || basename(absPath);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function lineNumberAt(content: string, offset: number): number {
  let line = 1;
  const limit = Math.min(offset, content.length);
  for (let i = 0; i < limit; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

function findTextLine(content: string, needle: string): number {
  const idx = content.indexOf(needle);
  return idx >= 0 ? lineNumberAt(content, idx) : 1;
}

function parseSpecContent(filePath: string, content: string): unknown {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.json') {
    return JSON.parse(content);
  }
  return parseYaml(content);
}

function resolveJsonPointer(doc: unknown, ref: string): { found: boolean; value?: unknown } {
  if (!ref.startsWith('#/')) return { found: true };
  const tokens = ref
    .slice(2)
    .split('/')
    .map(segment => {
      const unescaped = segment.replace(/~1/g, '/').replace(/~0/g, '~');
      try {
        return decodeURIComponent(unescaped);
      } catch {
        return unescaped;
      }
    });

  let current: unknown = doc;
  for (const token of tokens) {
    if (Array.isArray(current)) {
      const index = Number(token);
      if (!Number.isInteger(index) || index < 0 || index >= current.length) {
        return { found: false };
      }
      current = current[index];
    } else if (isPlainObject(current) && Object.prototype.hasOwnProperty.call(current, token)) {
      current = current[token];
    } else {
      return { found: false };
    }
  }

  return { found: true, value: current };
}

function derefObject(doc: unknown, node: unknown, depth = 0): unknown {
  if (depth > 16 || !isPlainObject(node)) return node;
  if (typeof node.$ref === 'string' && node.$ref.startsWith('#/')) {
    const resolved = resolveJsonPointer(doc, node.$ref);
    if (resolved.found) {
      return derefObject(doc, resolved.value, depth + 1);
    }
  }
  return node;
}

function collectInternalRefs(node: unknown, refs: string[]): void {
  if (Array.isArray(node)) {
    for (const item of node) collectInternalRefs(item, refs);
    return;
  }
  if (!isPlainObject(node)) return;
  if (typeof node.$ref === 'string' && node.$ref.startsWith('#/')) {
    refs.push(node.$ref);
  }
  for (const value of Object.values(node)) {
    collectInternalRefs(value, refs);
  }
}

interface NormalizedParam {
  name: string;
  in: string;
  required: boolean;
}

function collectOperationParameters(
  doc: Record<string, unknown>,
  pathItem: Record<string, unknown>,
  operation: Record<string, unknown>,
): Map<string, NormalizedParam> {
  const params = new Map<string, NormalizedParam>();
  const addList = (list: unknown): void => {
    if (!Array.isArray(list)) return;
    for (const raw of list) {
      const resolved = derefObject(doc, raw);
      if (!isPlainObject(resolved)) continue;
      const name = typeof resolved.name === 'string' ? resolved.name : '';
      const location = typeof resolved.in === 'string' ? resolved.in : '';
      if (!name || !location) continue;
      const required = resolved.required === true || location === 'path';
      params.set(`${location}:${name}`, { name, in: location, required });
    }
  };
  addList(pathItem.parameters);
  addList(operation.parameters);
  return params;
}

function extractRequestBodyInfo(
  doc: Record<string, unknown>,
  operation: Record<string, unknown>,
): { required: boolean; requiredPropsByMedia: Map<string, Set<string>> } {
  const requiredPropsByMedia = new Map<string, Set<string>>();
  const rawBody = derefObject(doc, operation.requestBody);
  if (!isPlainObject(rawBody)) {
    return { required: false, requiredPropsByMedia };
  }

  const required = rawBody.required === true;
  if (isPlainObject(rawBody.content)) {
    for (const [mediaType, mediaObj] of Object.entries(rawBody.content)) {
      if (!isPlainObject(mediaObj)) continue;
      const schema = derefObject(doc, mediaObj.schema);
      const reqSet = new Set<string>();
      if (isPlainObject(schema) && Array.isArray(schema.required)) {
        for (const prop of schema.required) {
          if (typeof prop === 'string') reqSet.add(prop);
        }
      }
      requiredPropsByMedia.set(mediaType, reqSet);
    }
  }

  return { required, requiredPropsByMedia };
}

export function compareOpenApiSpecs(
  baseDoc: Record<string, unknown>,
  currentDoc: Record<string, unknown>,
  file: string,
  currentContent: string,
  baseRef: string,
): ApiContractIssue[] {
  const issues: ApiContractIssue[] = [];
  const basePaths = isPlainObject(baseDoc.paths) ? baseDoc.paths : {};
  const currentPaths = isPlainObject(currentDoc.paths) ? currentDoc.paths : {};

  for (const [pathKey, basePathRaw] of Object.entries(basePaths)) {
    if (!isPlainObject(basePathRaw)) continue;
    const currentPathRaw = currentPaths[pathKey];
    if (!isPlainObject(currentPathRaw)) {
      issues.push({
        file,
        line: findTextLine(currentContent, 'paths'),
        rule: 'api-breaking-removed-path',
        message: `Breaking API change vs "${baseRef}": removed path "${pathKey}"`,
        severity: 'error',
      });
      continue;
    }

    for (const method of HTTP_METHODS) {
      const baseOp = basePathRaw[method];
      if (!isPlainObject(baseOp)) continue;
      const currentOp = currentPathRaw[method];
      if (!isPlainObject(currentOp)) {
        issues.push({
          file,
          line: findTextLine(currentContent, pathKey),
          rule: 'api-breaking-removed-method',
          message: `Breaking API change vs "${baseRef}": removed method "${method.toUpperCase()} ${pathKey}"`,
          severity: 'error',
        });
        continue;
      }

      // Newly required parameters
      const baseParams = collectOperationParameters(baseDoc, basePathRaw, baseOp);
      const currentParams = collectOperationParameters(currentDoc, currentPathRaw, currentOp);
      for (const [paramKey, curParam] of currentParams.entries()) {
        if (!curParam.required) continue;
        const prevParam = baseParams.get(paramKey);
        if (!prevParam || !prevParam.required) {
          issues.push({
            file,
            line: findTextLine(currentContent, curParam.name),
            rule: 'api-breaking-new-required-param',
            message: `Breaking API change vs "${baseRef}": newly required parameter "${curParam.name}" (in ${curParam.in}) on ${method.toUpperCase()} ${pathKey}`,
            severity: 'error',
          });
        }
      }

      // Newly required requestBody or newly required requestBody schema properties
      const baseBody = extractRequestBodyInfo(baseDoc, baseOp);
      const curBody = extractRequestBodyInfo(currentDoc, currentOp);
      if (curBody.required && !baseBody.required) {
        issues.push({
          file,
          line: findTextLine(currentContent, pathKey),
          rule: 'api-breaking-required-request-body',
          message: `Breaking API change vs "${baseRef}": requestBody became required on ${method.toUpperCase()} ${pathKey}`,
          severity: 'error',
        });
      }

      for (const [mediaType, curReqProps] of curBody.requiredPropsByMedia.entries()) {
        const baseReqProps = baseBody.requiredPropsByMedia.get(mediaType);
        if (!baseReqProps) continue;
        for (const prop of curReqProps) {
          if (!baseReqProps.has(prop)) {
            issues.push({
              file,
              line: findTextLine(currentContent, prop),
              rule: 'api-breaking-new-required-body-prop',
              message: `Breaking API change vs "${baseRef}": newly required requestBody property "${prop}" (${mediaType}) on ${method.toUpperCase()} ${pathKey}`,
              severity: 'error',
            });
          }
        }
      }
    }
  }

  return issues;
}

function isCollectionRoute(pathKey: string): boolean {
  const segments = pathKey.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  const last = segments[segments.length - 1];
  if (/^\{[^}]+\}$/.test(last)) return false;
  if (SINGLETON_SEGMENTS.has(last.toLowerCase())) return false;
  return true;
}

function auditSingleOpenApiDoc(
  rel: string,
  content: string,
  parsed: unknown,
  errors: ApiContractIssue[],
  warnings: ApiContractIssue[],
): Record<string, unknown> | null {
  if (!isPlainObject(parsed)) {
    errors.push({
      file: rel,
      line: 1,
      rule: 'openapi-invalid-root',
      message: 'OpenAPI document root must be a JSON/YAML object',
      severity: 'error',
    });
    return null;
  }

  const openapiVer = parsed.openapi;
  if (typeof openapiVer !== 'string' || !/^3\.\d+(?:\.\d+)?/.test(openapiVer.trim())) {
    errors.push({
      file: rel,
      line: findTextLine(content, 'openapi'),
      rule: 'openapi-version',
      message: `Missing or unsupported "openapi" version (${typeof openapiVer === 'string' ? `"${openapiVer}"` : 'missing'}); expected OpenAPI 3.0.x or 3.1.x`,
      severity: 'error',
    });
  }

  const info = parsed.info;
  if (!isPlainObject(info) || typeof info.title !== 'string' || info.title.trim().length === 0) {
    errors.push({
      file: rel,
      line: findTextLine(content, 'info'),
      rule: 'openapi-missing-title',
      message: 'OpenAPI specification is missing required "info.title"',
      severity: 'error',
    });
  }
  if (!isPlainObject(info) || typeof info.version !== 'string' || info.version.trim().length === 0) {
    errors.push({
      file: rel,
      line: findTextLine(content, 'info'),
      rule: 'openapi-missing-version',
      message: 'OpenAPI specification is missing required "info.version"',
      severity: 'error',
    });
  }

  if (!isPlainObject(parsed.paths)) {
    errors.push({
      file: rel,
      line: 1,
      rule: 'openapi-missing-paths',
      message: 'OpenAPI specification is missing required "paths" object',
      severity: 'error',
    });
  }

  // Validate all internal $ref pointers
  const refs: string[] = [];
  collectInternalRefs(parsed, refs);
  const reportedRefs = new Set<string>();
  for (const ref of refs) {
    if (reportedRefs.has(ref)) continue;
    const resolved = resolveJsonPointer(parsed, ref);
    if (!resolved.found) {
      reportedRefs.add(ref);
      errors.push({
        file: rel,
        line: findTextLine(content, ref),
        rule: 'openapi-broken-ref',
        message: `Broken internal $ref "${ref}" does not resolve in document`,
        severity: 'error',
      });
    }
  }

  // Operation-level best-practice warnings
  const hasTopLevelSecurity = Array.isArray(parsed.security) && parsed.security.length > 0;
  if (isPlainObject(parsed.paths)) {
    for (const [pathKey, rawPathItem] of Object.entries(parsed.paths)) {
      if (!isPlainObject(rawPathItem)) continue;
      const pathLine = findTextLine(content, pathKey);

      for (const method of HTTP_METHODS) {
        const op = rawPathItem[method];
        if (!isPlainObject(op)) continue;

        // 1. Missing 4xx/5xx or default error response
        const responses = isPlainObject(op.responses) ? op.responses : {};
        const responseCodes = Object.keys(responses);
        const hasErrorResponse = responseCodes.some(code =>
          code.toLowerCase() === 'default' || /^[45](?:\d\d|xx)$/i.test(code)
        );
        if (!hasErrorResponse) {
          warnings.push({
            file: rel,
            line: pathLine,
            rule: 'openapi-missing-error-response',
            message: `${method.toUpperCase()} ${pathKey} is missing a 4xx/5xx or default error response`,
            severity: 'warning',
          });
        }

        // 2. Mutation operation without security
        if (MUTATION_METHODS.has(method)) {
          const hasOpSecurity = Array.isArray(op.security) && op.security.length > 0;
          if (!hasOpSecurity && !hasTopLevelSecurity) {
            warnings.push({
              file: rel,
              line: pathLine,
              rule: 'openapi-mutation-missing-security',
              message: `Mutation ${method.toUpperCase()} ${pathKey} has neither operation-level nor top-level security declared`,
              severity: 'warning',
            });
          }
        }

        // 3. GET collection route without pagination query parameter
        if (method === 'get' && isCollectionRoute(pathKey)) {
          const params = collectOperationParameters(parsed, rawPathItem, op);
          const hasPagination = [...params.values()].some(param =>
            param.in === 'query' && PAGINATION_PARAMS.has(param.name.toLowerCase())
          );
          if (!hasPagination) {
            warnings.push({
              file: rel,
              line: pathLine,
              rule: 'openapi-collection-missing-pagination',
              message: `Collection route GET ${pathKey} is missing a pagination query parameter (limit, cursor, page, pageSize, or per_page)`,
              severity: 'warning',
            });
          }
        }
      }
    }
  }

  return parsed;
}

function verifyGitBaseRef(root: string, baseRef: string): { ok: boolean; error?: string } {
  const check = spawnSync('git', ['rev-parse', '--verify', '--quiet', `${baseRef}^{commit}`], {
    cwd: root,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
  });
  if (check.error) {
    return { ok: false, error: `Failed to execute git: ${check.error.message}` };
  }
  if (check.status !== 0) {
    return { ok: false, error: `Base git ref "${baseRef}" could not be resolved in ${root}` };
  }
  return { ok: true };
}

function readGitFileAtRef(root: string, baseRef: string, relPath: string): string | null {
  for (const spec of [`${baseRef}:./${relPath}`, `${baseRef}:${relPath}`]) {
    const res = spawnSync('git', ['show', spec], {
      cwd: root,
      encoding: 'utf8',
      shell: false,
      windowsHide: true,
    });
    if (!res.error && res.status === 0) return res.stdout;
  }
  return null;
}

async function assertTargetDirectory(root: string): Promise<void> {
  let info;
  try {
    info = await stat(root);
  } catch {
    throw new Error(`Target directory does not exist: ${root}`);
  }
  if (!info.isDirectory()) {
    throw new Error(`Target path is not a directory: ${root}`);
  }
}

async function discoverOpenApiFiles(dir: string): Promise<string[]> {
  const files: string[] = [];
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return files;
  }

  for (const entry of entries) {
    if (entry.isSymbolicLink()) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        files.push(...await discoverOpenApiFiles(full));
      }
    } else if (entry.isFile() && OPENAPI_FILE_RE.test(entry.name)) {
      files.push(full);
    }
  }

  return files.sort();
}

export async function auditApiContracts(
  targetDir: string,
  options: ApiContractAuditOptions = {},
): Promise<ApiContractAuditResult> {
  const root = resolve(targetDir);
  await assertTargetDirectory(root);
  const specFiles = await discoverOpenApiFiles(root);

  if (specFiles.length === 0) {
    return {
      status: 'skipped',
      reason: 'not_configured',
      baseRef: options.baseRef,
      totalFiles: 0,
      errors: [],
      warnings: [],
    };
  }

  if (options.baseRef) {
    const check = verifyGitBaseRef(root, options.baseRef);
    if (!check.ok) {
      throw new Error(check.error ?? `Invalid --base ref: ${options.baseRef}`);
    }
  }

  const errors: ApiContractIssue[] = [];
  const warnings: ApiContractIssue[] = [];

  for (const specFile of specFiles) {
    const rel = toRelPath(root, specFile);
    let content: string;
    try {
      content = await readFile(specFile, 'utf8');
    } catch (readErr) {
      errors.push({
        file: rel,
        line: 1,
        rule: 'openapi-read-error',
        message: `Failed to read OpenAPI file: ${readErr instanceof Error ? readErr.message : String(readErr)}`,
        severity: 'error',
      });
      continue;
    }

    let parsed: unknown;
    try {
      parsed = parseSpecContent(specFile, content);
    } catch (parseErr) {
      errors.push({
        file: rel,
        line: 1,
        rule: 'openapi-parse-error',
        message: `Invalid OpenAPI JSON/YAML: ${parseErr instanceof Error ? parseErr.message : String(parseErr)}`,
        severity: 'error',
      });
      continue;
    }

    const validDoc = auditSingleOpenApiDoc(rel, content, parsed, errors, warnings);

    if (validDoc && options.baseRef) {
      const baseContent = readGitFileAtRef(root, options.baseRef, rel);
      if (baseContent !== null) {
        try {
          const baseParsed = parseSpecContent(specFile, baseContent);
          if (isPlainObject(baseParsed)) {
            errors.push(...compareOpenApiSpecs(baseParsed, validDoc, rel, content, options.baseRef));
          }
        } catch {
          // Ignore unparseable historical base spec
        }
      }
    }
  }

  return {
    status: errors.length > 0 ? 'failed' : 'passed',
    baseRef: options.baseRef,
    totalFiles: specFiles.length,
    errors,
    warnings,
  };
}

interface CliArgs {
  format: 'text' | 'json';
  root?: string;
  baseRef?: string;
}

function wantsJsonOutput(args: string[]): boolean {
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--json' || args[i] === '--format=json') return true;
    if (args[i] === '--format' && args[i + 1] === 'json') return true;
  }
  return false;
}

function parseCliArgs(args: string[]): CliArgs {
  let format: 'text' | 'json' | undefined;
  let root: string | undefined;
  let baseRef: string | undefined;
  const positionals: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--json') {
      if (format === 'text') throw new Error('Conflicting flags: --format text and --json');
      format = 'json';
    } else if (arg === '--format') {
      const value = args[++i];
      if (value !== 'text' && value !== 'json') {
        throw new Error(`Invalid --format value "${value ?? ''}"; expected text or json`);
      }
      if (format && format !== value) throw new Error('Conflicting format options');
      format = value;
    } else if (arg.startsWith('--format=')) {
      const value = arg.slice('--format='.length);
      if (value !== 'text' && value !== 'json') {
        throw new Error(`Invalid --format value "${value}"; expected text or json`);
      }
      if (format && format !== value) throw new Error('Conflicting format options');
      format = value;
    } else if (arg === '--root') {
      const value = args[++i];
      if (!value || value.startsWith('-')) throw new Error('--root requires a directory path');
      if (root !== undefined) throw new Error('--root specified multiple times');
      root = value;
    } else if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length);
      if (!value) throw new Error('--root requires a directory path');
      if (root !== undefined) throw new Error('--root specified multiple times');
      root = value;
    } else if (arg === '--base') {
      const value = args[++i];
      if (!value || value.startsWith('-')) throw new Error('--base requires a valid git ref');
      if (baseRef !== undefined) throw new Error('--base specified multiple times');
      baseRef = value;
    } else if (arg.startsWith('--base=')) {
      const value = arg.slice('--base='.length);
      if (!value || value.startsWith('-')) throw new Error('--base requires a valid git ref');
      if (baseRef !== undefined) throw new Error('--base specified multiple times');
      baseRef = value;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else {
      positionals.push(arg);
    }
  }

  if (positionals.length > 1 || (root !== undefined && positionals.length > 0)) {
    throw new Error('Specify at most one target directory via positional argument or --root');
  }

  return {
    format: format ?? 'text',
    root: root ?? positionals[0],
    baseRef,
  };
}

function printWarningsText(warnings: ApiContractIssue[], log: (line: string) => void): void {
  for (const warn of warnings.slice(0, MAX_TEXT_WARNINGS)) {
    log(`WARN [api] ${warn.file}:${warn.line} ${warn.message}`);
  }
  if (warnings.length > MAX_TEXT_WARNINGS) {
    log(`... and ${warnings.length - MAX_TEXT_WARNINGS} more warning(s); run with --format json for full report`);
  }
}

export async function main(args = process.argv.slice(2)): Promise<0 | 1 | 2> {
  const jsonRequested = wantsJsonOutput(args);
  let parsed: CliArgs;
  try {
    parsed = parseCliArgs(args);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (jsonRequested) {
      console.log(JSON.stringify({ status: 'error', reason: 'invalid_arguments', message }, null, 2));
    } else {
      console.error(`API contract audit error: ${message}`);
    }
    return 2;
  }

  const targetDir = parsed.root ? resolve(parsed.root) : process.cwd();

  try {
    const result = await auditApiContracts(targetDir, { baseRef: parsed.baseRef });

    if (result.status === 'skipped') {
      const message = 'No OpenAPI specification files detected.';
      if (parsed.format === 'json') {
        console.log(JSON.stringify({ ...result, message }, null, 2));
      } else {
        console.log(`SKIPPED (not_configured): ${message}`);
      }
      return 0;
    }

    if (result.status === 'failed') {
      if (parsed.format === 'json') {
        console.log(JSON.stringify(result, null, 2));
      } else {
        console.error(
          `API contract audit failed with ${result.errors.length} error(s) (${result.warnings.length} warning(s)):`
        );
        for (const err of result.errors) {
          console.error(`ERROR [api] ${err.file}:${err.line} ${err.message}`);
        }
        if (result.warnings.length > 0) {
          printWarningsText(result.warnings, line => console.error(line));
        }
      }
      return 1;
    }

    if (parsed.format === 'json') {
      console.log(JSON.stringify(result, null, 2));
    } else {
      console.log(
        `API contract audit passed (${result.totalFiles} spec file(s) checked, 0 errors, ${result.warnings.length} warning(s)).`
      );
      if (result.warnings.length > 0) {
        printWarningsText(result.warnings, line => console.log(line));
      }
    }
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (parsed.format === 'json') {
      console.log(JSON.stringify({ status: 'error', reason: 'runtime_error', message }, null, 2));
    } else {
      console.error(`API contract audit error: ${message}`);
    }
    return 2;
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
  main().then(code => {
    process.exitCode = code;
  }).catch(error => {
    console.error(`API contract audit error: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
}
