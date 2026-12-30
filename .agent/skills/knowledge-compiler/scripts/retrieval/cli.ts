#!/usr/bin/env node

import { realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildContextPack } from './context-pack.ts';
import { ideContextQuery, parseIdeContextJson } from './ide-context.ts';
import { generatedKnowledgeArtifacts } from './indexer.ts';
import { loadKnowledgeIndex } from './loader.ts';
import { queryKnowledge } from './query.ts';
import { KnowledgeRetrievalError } from './types.ts';

interface CliOptions {
  command: 'compile' | 'query' | 'context';
  root: string;
  input?: string;
  query?: string;
  topK?: number;
  budget?: number;
}

export type StdinReader = () => Promise<string>;

async function readProcessStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}

async function readInputText(inputPath: string, stdinReader: StdinReader): Promise<string> {
  if (inputPath === '-') {
    const content = (await stdinReader()).replace(/^\uFEFF/, '');
    if (content.trim() === '') throw new KnowledgeRetrievalError('ERR_INVALID_CONTEXT', 'stdin input is empty');
    return content;
  }
  return (await readFile(resolve(inputPath), 'utf8')).replace(/^\uFEFF/, '');
}

function parseInteger(value: string | undefined, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', `${flag} requires an integer`);
  return parsed;
}

function requireOptionValue(value: string | undefined, flag: string): string {
  if (value === undefined || value.startsWith('--')) {
    throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', `${flag} requires a value`);
  }
  return value;
}

function parseArgs(argv: string[]): CliOptions {
  const [command, root, ...rest] = argv;
  if (command !== 'compile' && command !== 'query' && command !== 'context') {
    throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', 'usage: retrieval <compile|query|context> <knowledge-root> [options]');
  }
  if (!root || root.startsWith('-')) throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', 'knowledge root is required');
  const options: CliOptions = { command, root: resolve(root) };
  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index]!;
    if (argument === '--json' || argument === '--format=json') continue;
    if (argument === '--format') {
      const value = rest[++index];
      if (value !== 'json') throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', '--format must be json');
      continue;
    }
    if (argument === '--input') options.input = requireOptionValue(rest[++index], '--input');
    else if (argument.startsWith('--input=')) options.input = requireOptionValue(argument.slice('--input='.length) || undefined, '--input');
    else if (argument === '--query') options.query = requireOptionValue(rest[++index], '--query');
    else if (argument.startsWith('--query=')) options.query = requireOptionValue(argument.slice('--query='.length) || undefined, '--query');
    else if (argument === '--top-k') options.topK = parseInteger(rest[++index], '--top-k');
    else if (argument.startsWith('--top-k=')) options.topK = parseInteger(argument.slice('--top-k='.length), '--top-k');
    else if (argument === '--budget') options.budget = parseInteger(rest[++index], '--budget');
    else if (argument.startsWith('--budget=')) options.budget = parseInteger(argument.slice('--budget='.length), '--budget');
    else throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', `unknown argument: ${argument}`);
  }
  if ((command === 'query' || command === 'context') && !options.input) {
    throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', '--input <ide-context.json|-> is required');
  }
  return options;
}

async function execute(options: CliOptions, stdinReader: StdinReader): Promise<unknown> {
  const index = options.command === 'compile'
    ? await loadKnowledgeIndex(options.root, { useCache: false })
    : await loadKnowledgeIndex(options.root);
  if (options.command === 'compile') return generatedKnowledgeArtifacts(index);
  const context = parseIdeContextJson(await readInputText(options.input as string, stdinReader));
  const query = options.query?.trim() || ideContextQuery(context);
  if (options.command === 'query') return queryKnowledge(index, { query, context, topK: options.topK });
  return buildContextPack(index, {
    query,
    context,
    topK: options.topK,
    byteBudget: options.budget ?? context.budget_bytes ?? 4096,
  });
}

export async function runRetrievalCli(
  argv = process.argv.slice(2),
  stdinReader: StdinReader = readProcessStdin,
): Promise<0 | 2> {
  try {
    const result = await execute(parseArgs(argv), stdinReader);
    process.stdout.write(`${JSON.stringify({ status: 'passed', result }, null, 2)}\n`);
    return 0;
  } catch (error: unknown) {
    const known = error instanceof KnowledgeRetrievalError;
    const message = error instanceof Error ? error.message : String(error);
    process.stdout.write(`${JSON.stringify({ status: 'error', code: known ? error.code : 'ERR_KNOWLEDGE_LOAD', message })}\n`);
    return 2;
  }
}

function safeRealpath(target: string): string {
  let canonical: string;
  try {
    canonical = realpathSync(target);
  } catch {
    canonical = resolve(target);
  }
  return process.platform === 'win32' ? canonical.toLowerCase() : canonical;
}

const isMain = Boolean(process.argv[1])
  && safeRealpath(process.argv[1]!) === safeRealpath(fileURLToPath(import.meta.url));
if (isMain) void runRetrievalCli().then(code => { process.exitCode = code; });
