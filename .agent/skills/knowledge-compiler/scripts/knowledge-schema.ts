import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Ajv2020, type ErrorObject, type ValidateFunction } from 'ajv/dist/2020.js';
import type { FormatsPlugin } from 'ajv-formats';
import { KnowledgeCompilerError } from './knowledge-types.ts';

const require = createRequire(import.meta.url);
const addFormats: FormatsPlugin = require('ajv-formats');
const standards = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'standards');
const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);

function validator(name: string): ValidateFunction {
  const schema = JSON.parse(readFileSync(join(standards, name), 'utf8')) as object;
  return ajv.compile(schema);
}

const validateEvidence = validator('evidence.schema.json');
const validateKnowledge = validator('knowledge.schema.json');

function formatErrors(errors: ErrorObject[] | null | undefined): string {
  return (errors ?? []).map(error => `${error.instancePath || '/'} ${error.message ?? error.keyword}`).join('; ');
}

function assertValid(validate: ValidateFunction, value: unknown, label: string): void {
  if (!validate(value)) {
    throw new KnowledgeCompilerError('ERR_SCHEMA_INVALID', `${label} does not match its schema: ${formatErrors(validate.errors)}`, 1);
  }
}

export function assertEvidenceRecord(value: unknown): void {
  assertValid(validateEvidence, value, 'Evidence record');
}

export function assertKnowledgeMetadata(value: unknown): void {
  assertValid(validateKnowledge, value, 'Knowledge metadata');
}
