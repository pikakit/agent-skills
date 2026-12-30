import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import { KnowledgeCompilerError } from './knowledge-types.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');
const SCHEMA_FILES = ['evidence.schema.json', 'knowledge.schema.json'] as const;

interface SchemaValidators {
  validateEvidence: ValidateFunction;
  validateKnowledge: ValidateFunction;
}

const validatorCache = new Map<string, SchemaValidators>();

function hasRequiredSchemas(directory: string): boolean {
  return SCHEMA_FILES.every(file => existsSync(join(directory, file)));
}

function rootStandardsCandidates(root?: string): string[] {
  if (!root) return [];
  const resolved = resolve(root);
  const candidates: string[] = [];
  if (basename(resolved) === 'knowledge' && basename(dirname(resolved)) === '.agent') {
    candidates.push(join(dirname(resolved), 'standards'));
  } else if (basename(resolved) === '.agent') {
    candidates.push(join(resolved, 'standards'));
  } else {
    candidates.push(join(resolved, '.agent', 'standards'));
    if (basename(dirname(resolved)) === '.agent') {
      candidates.push(join(dirname(resolved), 'standards'));
    }
  }
  return candidates;
}

export function resolveStandardsDir(root?: string): string {
  const scriptPath = fileURLToPath(import.meta.url);
  const scriptDir = dirname(scriptPath);
  const candidates: string[] = [
    ...rootStandardsCandidates(root),
    join(process.cwd(), '.agent', 'standards'),
    resolve(scriptDir, '..', 'standards'),
    resolve(scriptDir, '..', '..', 'standards'),
    resolve(scriptDir, '..', '..', '..', 'standards'),
    resolve(scriptDir, '..', '..', '..', '..', '.agent', 'standards'),
  ];

  try {
    const realScriptDir = dirname(realpathSync(scriptPath));
    candidates.push(
      resolve(realScriptDir, '..', 'standards'),
      resolve(realScriptDir, '..', '..', 'standards'),
      resolve(realScriptDir, '..', '..', '..', 'standards'),
      resolve(realScriptDir, '..', '..', '..', '..', '.agent', 'standards'),
    );
  } catch {
    // Ignore realpath failure and rely on the resolved candidates above.
  }

  const seen = new Set<string>();
  const uniqueCandidates: string[] = [];
  for (const candidate of candidates) {
    const normalized = resolve(candidate);
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    uniqueCandidates.push(normalized);
    if (hasRequiredSchemas(normalized)) return normalized;
  }

  throw new KnowledgeCompilerError(
    'ERR_STANDARDS_MISSING',
    `Unable to locate knowledge standards schemas (checked: ${uniqueCandidates.join(', ')})`,
    2,
  );
}

function getValidators(root?: string): SchemaValidators {
  const standardsDir = resolveStandardsDir(root);
  const cached = validatorCache.get(standardsDir);
  if (cached) return cached;

  const ajv = new Ajv2020({ allErrors: true, strict: true });
  addFormats(ajv);
  const compile = (name: string): ValidateFunction => {
    const schema = JSON.parse(readFileSync(join(standardsDir, name), 'utf8')) as object;
    return ajv.compile(schema);
  };
  const validators: SchemaValidators = {
    validateEvidence: compile('evidence.schema.json'),
    validateKnowledge: compile('knowledge.schema.json'),
  };
  validatorCache.set(standardsDir, validators);
  return validators;
}

function formatErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? []).map(error => `${error.instancePath || '/'} ${error.message ?? error.keyword}`).join('; ');
}

function assertValid(validate: ValidateFunction, value: unknown, label: string): void {
  if (!validate(value)) {
    throw new KnowledgeCompilerError('ERR_SCHEMA_INVALID', `${label} does not match its schema: ${formatErrors(validate.errors)}`, 1);
  }
}

export function assertEvidenceRecord(value: unknown, root?: string): void {
  assertValid(getValidators(root).validateEvidence, value, 'Evidence record');
}

export function assertKnowledgeMetadata(value: unknown, root?: string): void {
  assertValid(getValidators(root).validateKnowledge, value, 'Knowledge metadata');
}
