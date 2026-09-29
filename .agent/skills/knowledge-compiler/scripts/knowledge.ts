#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  captureKnowledge,
  promoteKnowledge,
} from './knowledge-core.ts';
import { compileKnowledgeArtifacts, knowledgeStatus } from './knowledge-index.ts';
import { resolveKnowledgeRoot } from './knowledge-documents.ts';
import { buildContextPack } from './retrieval/context-pack.ts';
import { ideContextQuery, parseIdeContextJson } from './retrieval/ide-context.ts';
import { buildKnowledgeIndexFromRoot } from './retrieval/indexer.ts';
import { queryKnowledge } from './retrieval/query.ts';
import { KnowledgeRetrievalError } from './retrieval/types.ts';
import {
  type CaptureInput,
  type KnowledgeKind,
  KnowledgeCompilerError,
  type OperationResult,
} from './knowledge-types.ts';

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const PROMOTION_KINDS = new Set<Exclude<KnowledgeKind, 'signal'>>(['decision', 'concept', 'gotcha', 'playbook', 'invariant']);

interface ParsedArgs {
  command: string;
  positional: string[];
  options: Map<string, string | true>;
}

function parseArgs(args: string[]): ParsedArgs {
  const command = args[0] ?? '';
  const positional: string[] = [];
  const options = new Map<string, string | true>();
  const valueOptions = new Set(['--input', '--root', '--format', '--kind', '--query', '--top-k', '--budget']);
  for (let index = 1; index < args.length; index++) {
    const arg = args[index]!;
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const equals = arg.indexOf('=');
    if (equals > 0) {
      options.set(arg.slice(0, equals), arg.slice(equals + 1));
      continue;
    }
    if (valueOptions.has(arg)) {
      const value = args[++index];
      if (!value || value.startsWith('--')) throw new KnowledgeCompilerError('ERR_USAGE', `${arg} requires a value`, 2);
      options.set(arg, value);
    } else options.set(arg, true);
  }
  return { command, positional, options };
}

function optionString(parsed: ParsedArgs, name: string): string | undefined {
  const value = parsed.options.get(name);
  return typeof value === 'string' ? value : undefined;
}

function assertOptions(parsed: ParsedArgs, allowed: string[]): void {
  for (const name of parsed.options.keys()) {
    if (!allowed.includes(name)) throw new KnowledgeCompilerError('ERR_USAGE', `Unknown option: ${name}`, 2);
  }
  if (parsed.options.has('--apply') && parsed.options.has('--dry-run')) {
    throw new KnowledgeCompilerError('ERR_USAGE', '--apply and --dry-run cannot be combined', 2);
  }
}

async function readCaptureInput(path: string): Promise<CaptureInput> {
  try {
    const value: unknown = JSON.parse(await readFile(resolve(path), 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw new Error('input must be a JSON object');
    }
    return value as CaptureInput;
  } catch (error: unknown) {
    throw new KnowledgeCompilerError('ERR_INPUT_READ', `Unable to read capture input: ${error instanceof Error ? error.message : String(error)}`, 2);
  }
}

function integerOption(parsed: ParsedArgs, name: string): number | undefined {
  const raw = optionString(parsed, name);
  if (raw === undefined) return undefined;
  const value = Number(raw);
  if (!Number.isInteger(value)) throw new KnowledgeCompilerError('ERR_USAGE', `${name} requires an integer`, 2);
  return value;
}

async function readIdeContext(path: string) {
  try {
    return parseIdeContextJson(await readFile(resolve(path), 'utf8'));
  } catch (error: unknown) {
    if (error instanceof KnowledgeRetrievalError) throw new KnowledgeCompilerError(error.code, error.message, 2);
    throw new KnowledgeCompilerError('ERR_INPUT_READ', `Unable to read IDE context: ${error instanceof Error ? error.message : String(error)}`, 2);
  }
}

async function dispatch(parsed: ParsedArgs): Promise<OperationResult> {
  const projectRoot = resolve(optionString(parsed, '--root') ?? DEFAULT_ROOT);
  const apply = parsed.options.has('--apply');
  if (parsed.command === 'capture') {
    assertOptions(parsed, ['--input', '--root', '--format', '--json', '--apply', '--dry-run']);
    if (parsed.positional.length > 0) throw new KnowledgeCompilerError('ERR_USAGE', 'capture does not accept positional arguments', 2);
    const inputPath = optionString(parsed, '--input');
    if (!inputPath) throw new KnowledgeCompilerError('ERR_USAGE', 'capture requires --input <event.json>', 2);
    return captureKnowledge(await readCaptureInput(inputPath), { projectRoot, apply });
  }
  if (parsed.command === 'promote') {
    assertOptions(parsed, ['--kind', '--root', '--format', '--json', '--apply', '--dry-run']);
    if (parsed.positional.length !== 1) throw new KnowledgeCompilerError('ERR_USAGE', 'promote requires exactly one signal ID', 2);
    const kind = optionString(parsed, '--kind') as Exclude<KnowledgeKind, 'signal'> | undefined;
    if (!kind || !PROMOTION_KINDS.has(kind)) {
      throw new KnowledgeCompilerError('ERR_USAGE', 'promote requires --kind decision|concept|gotcha|playbook|invariant', 2);
    }
    return promoteKnowledge(parsed.positional[0]!, kind, { projectRoot, apply });
  }
  if (parsed.command === 'compile') {
    assertOptions(parsed, ['--root', '--format', '--json', '--apply', '--dry-run', '--check']);
    if (parsed.positional.length > 0) throw new KnowledgeCompilerError('ERR_USAGE', 'compile does not accept positional arguments', 2);
    if (apply && parsed.options.has('--check')) throw new KnowledgeCompilerError('ERR_USAGE', '--apply and --check cannot be combined', 2);
    return compileKnowledgeArtifacts({ projectRoot, apply, check: parsed.options.has('--check') });
  }
  if (parsed.command === 'status') {
    assertOptions(parsed, ['--root', '--format', '--json']);
    if (parsed.positional.length > 0) throw new KnowledgeCompilerError('ERR_USAGE', 'status does not accept positional arguments', 2);
    return knowledgeStatus(projectRoot);
  }
  if (parsed.command === 'query' || parsed.command === 'context') {
    assertOptions(parsed, ['--input', '--root', '--format', '--json', '--query', '--top-k', '--budget']);
    if (parsed.positional.length > 0) throw new KnowledgeCompilerError('ERR_USAGE', `${parsed.command} does not accept positional arguments`, 2);
    const inputPath = optionString(parsed, '--input');
    if (!inputPath) throw new KnowledgeCompilerError('ERR_USAGE', `${parsed.command} requires --input <ide-context.json>`, 2);
    const context = await readIdeContext(inputPath);
    const query = optionString(parsed, '--query')?.trim() || ideContextQuery(context);
    try {
      const index = await buildKnowledgeIndexFromRoot(resolveKnowledgeRoot(projectRoot));
      const common = { query, context, topK: integerOption(parsed, '--top-k') };
      const result = parsed.command === 'query'
        ? queryKnowledge(index, common)
        : buildContextPack(index, { ...common, byteBudget: integerOption(parsed, '--budget') ?? context.budget_bytes ?? 4096 });
      return { status: 'passed', operation: parsed.command, details: { result } };
    } catch (error: unknown) {
      if (error instanceof KnowledgeRetrievalError) throw new KnowledgeCompilerError(error.code, error.message, 2);
      throw error;
    }
  }
  throw new KnowledgeCompilerError('ERR_USAGE', 'Usage: knowledge.ts <capture|promote|compile|status|query|context> [options]', 2);
}

function textResult(result: OperationResult): string {
  const state = result.status.toUpperCase();
  const mode = result.applied === undefined ? '' : result.applied ? ' (applied)' : ' (dry-run)';
  const lines = [`Knowledge ${result.operation}: ${state}${mode}`];
  if (result.message) lines.push(result.message);
  for (const file of result.files ?? []) lines.push(`- ${file}`);
  if (result.details) lines.push(JSON.stringify(result.details));
  return lines.join('\n');
}

export async function runKnowledgeCli(args: string[]): Promise<number> {
  let json = args.includes('--json') || args.some(arg => arg === '--format=json');
  const formatIndex = args.indexOf('--format');
  if (formatIndex >= 0 && args[formatIndex + 1] === 'json') json = true;
  try {
    const parsed = parseArgs(args);
    const format = optionString(parsed, '--format');
    if (format && !['json', 'text'].includes(format)) throw new KnowledgeCompilerError('ERR_USAGE', '--format must be json or text', 2);
    const result = await dispatch(parsed);
    if (json) console.log(JSON.stringify(result));
    else console.log(textResult(result));
    return result.status === 'passed' ? 0 : result.status === 'failed' ? 1 : 2;
  } catch (error: unknown) {
    const failure = error instanceof KnowledgeCompilerError
      ? error
      : new KnowledgeCompilerError('ERR_INTERNAL', error instanceof Error ? error.message : String(error), 2);
    const result: OperationResult = {
      status: failure.exitCode === 1 ? 'failed' : 'error',
      operation: (['capture', 'promote', 'compile', 'status', 'query', 'context'].includes(args[0] ?? '') ? args[0] : 'status') as OperationResult['operation'],
      code: failure.code,
      message: failure.message,
    };
    if (json) console.log(JSON.stringify(result));
    else console.error(textResult(result));
    return failure.exitCode;
  }
}

const isMain = process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMain) process.exitCode = await runKnowledgeCli(process.argv.slice(2));
