import { readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ErrorObject } from 'ajv/dist/2020.js';
import type { ApplicabilityContext } from './types.ts';
import { KnowledgeRetrievalError } from './types.ts';

const schemaPath = fileURLToPath(new URL('../../../../standards/ide-context.schema.json', import.meta.url));
const schema = JSON.parse(readFileSync(schemaPath, 'utf8')) as object;
const validate = new Ajv2020({ allErrors: true, strict: true, allowUnionTypes: true }).compile(schema);

function issue(error: ErrorObject): string {
  return `${error.instancePath || '/'} ${error.message ?? 'is invalid'}`;
}

function assertRelativePath(value: string, label: string): void {
  const normalized = value.replace(/\\/g, '/');
  if (value.includes('\0') || isAbsolute(value) || normalized === '..' || normalized.startsWith('../') || normalized.includes('/../')) {
    throw new KnowledgeRetrievalError('ERR_PATH_OUTSIDE_ROOT', `${label} must stay within the workspace`);
  }
}

export function validateIdeContext(value: unknown): ApplicabilityContext {
  if (!validate(value)) {
    throw new KnowledgeRetrievalError('ERR_INVALID_CONTEXT', `invalid IDE context: ${(validate.errors ?? []).map(issue).join('; ')}`);
  }
  const context = value as ApplicabilityContext;
  if (context.active_file) assertRelativePath(context.active_file, 'active_file');
  for (const [index, diagnostic] of (context.diagnostics ?? []).entries()) {
    if (diagnostic.file) assertRelativePath(diagnostic.file, `diagnostics[${index}].file`);
  }
  return context;
}

export function parseIdeContextJson(value: string): ApplicabilityContext {
  try {
    return validateIdeContext(JSON.parse(value));
  } catch (error: unknown) {
    if (error instanceof KnowledgeRetrievalError) throw error;
    const message = error instanceof Error ? error.message : String(error);
    throw new KnowledgeRetrievalError('ERR_INVALID_CONTEXT', `invalid IDE context JSON: ${message}`);
  }
}

export function ideContextQuery(context: ApplicabilityContext): string {
  const diagnostics = (context.diagnostics ?? []).flatMap(item => [item.code, item.message, item.file, item.symbol]);
  return [
    context.task,
    context.active_file,
    context.symbol,
    context.language,
    context.workflow,
    context.platform,
    context.ide,
    context.runtime,
    ...(context.frameworks ?? []),
    ...diagnostics,
  ].filter(value => value !== undefined && String(value).trim().length > 0).join(' ');
}
