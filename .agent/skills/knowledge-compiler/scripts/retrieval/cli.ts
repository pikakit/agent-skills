#!/usr/bin/env node

import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { buildContextPack } from './context-pack.ts';
import { ideContextQuery, parseIdeContextJson } from './ide-context.ts';
import { buildKnowledgeIndexFromRoot, generatedKnowledgeArtifacts } from './indexer.ts';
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

function parseInteger(value: string | undefined, flag: string): number {
  const parsed = Number(value);
  if (!Number.isInteger(parsed)) throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', `${flag} requires an integer`);
  return parsed;
}

function parseArgs(argv: string[]): CliOptions {
  const [command, root, ...rest] = argv;
  if (command !== 'compile' && command !== 'query' && command !== 'context') {
    throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', 'usage: retrieval <compile|query|context> <knowledge-root> [options]');
  }
  if (!root || root.startsWith('-')) throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', 'knowledge root is required');
  const options: CliOptions = { command, root: resolve(root) };
  for (let index = 0; index < rest.length; index += 1) {
    const argument = rest[index];
    if (argument === '--format=json') continue;
    if (argument === '--format' && rest[++index] === 'json') continue;
    if (argument === '--input') options.input = rest[++index];
    else if (argument === '--query') options.query = rest[++index];
    else if (argument === '--top-k') options.topK = parseInteger(rest[++index], '--top-k');
    else if (argument === '--budget') options.budget = parseInteger(rest[++index], '--budget');
    else throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', `unknown argument: ${argument}`);
  }
  if ((command === 'query' || command === 'context') && !options.input) {
    throw new KnowledgeRetrievalError('ERR_INVALID_ARGUMENT', '--input <ide-context.json> is required');
  }
  return options;
}

async function execute(options: CliOptions): Promise<unknown> {
  const index = await buildKnowledgeIndexFromRoot(options.root);
  if (options.command === 'compile') return generatedKnowledgeArtifacts(index);
  const context = parseIdeContextJson(await readFile(resolve(options.input as string), 'utf8'));
  const query = options.query?.trim() || ideContextQuery(context);
  if (options.command === 'query') return queryKnowledge(index, { query, context, topK: options.topK });
  return buildContextPack(index, {
    query,
    context,
    topK: options.topK,
    byteBudget: options.budget ?? context.budget_bytes ?? 4096,
  });
}

async function main(): Promise<void> {
  try {
    const result = await execute(parseArgs(process.argv.slice(2)));
    process.stdout.write(`${JSON.stringify({ status: 'passed', result }, null, 2)}\n`);
  } catch (error: unknown) {
    const known = error instanceof KnowledgeRetrievalError;
    const message = error instanceof Error ? error.message : String(error);
    process.stdout.write(`${JSON.stringify({ status: 'error', code: known ? error.code : 'ERR_KNOWLEDGE_LOAD', message })}\n`);
    process.exitCode = 2;
  }
}

void main();
