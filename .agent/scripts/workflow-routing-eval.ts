#!/usr/bin/env node
/** Evaluates workflow trigger routing across all 20 workflows (contract + realistic EN/VI benchmark). */

import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WORKFLOW_CATALOG } from './workflow-catalog.ts';
import {
  buildFixtures,
  evaluateFixtures,
  evaluateRealisticSuite,
  type RealisticRoutingSuite,
  type RouteDefinition,
} from './routing-eval.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const REALISTIC_PATH = join(ROOT, '.agent', 'evals', 'workflow-routing-realistic.json');
const EXPECTED_WORKFLOWS = 20;
const CONTRACT_TOP1_THRESHOLD = 0.95;
const CONTRACT_TOP3_THRESHOLD = 1.0;
const REALISTIC_TOP1_THRESHOLD = 0.85;
const REALISTIC_TOP3_THRESHOLD = 0.95;

export function workflowDefinitions(): RouteDefinition[] {
  return WORKFLOW_CATALOG.map(spec => ({
    id: spec.metadata.id,
    name: spec.title,
    description: spec.metadata.description,
    category: spec.metadata.tier ?? 'domain',
    triggers: spec.metadata.triggers,
    negativeTriggers: spec.metadata.negative_triggers,
    coordinatesWith: [],
    capabilities: [
      ...spec.metadata.skills.required.flatMap(route => route.capabilities),
      ...spec.phases.map(phase => phase.name),
    ],
  }));
}

export function loadWorkflowRealisticSuite(path = REALISTIC_PATH): RealisticRoutingSuite {
  if (!existsSync(path)) throw new Error(`Workflow realistic routing suite is missing: ${path}`);
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Partial<RealisticRoutingSuite>;
  if (parsed.schema_version !== '1.0.0' || !Array.isArray(parsed.cases) || parsed.cases.length < 40) {
    throw new Error('Workflow realistic routing suite must declare schema_version 1.0.0 and at least 40 cases');
  }
  return parsed as RealisticRoutingSuite;
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  if (args.length > 0) {
    console.error('Usage: node --import tsx .agent/scripts/workflow-routing-eval.ts');
    return 2;
  }
  try {
    const routes = workflowDefinitions();
    if (routes.length !== EXPECTED_WORKFLOWS) {
      throw new Error(`Expected ${EXPECTED_WORKFLOWS} workflows, found ${routes.length}`);
    }
    const contractFixtures = buildFixtures(routes);
    const contractMetrics = evaluateFixtures(contractFixtures, routes);
    const realisticSuite = loadWorkflowRealisticSuite();
    const realisticMetrics = evaluateRealisticSuite(realisticSuite, routes);

    for (const violation of realisticMetrics.hygieneViolations) console.error(`[hygiene] ${violation}`);
    for (const failure of contractMetrics.failures) console.error(failure);
    for (const failure of realisticMetrics.failures) console.error(failure);

    console.log(
      `Workflow contract coverage (${routes.length} workflows): `
      + `top-1 ${(contractMetrics.top1 * 100).toFixed(2)}%, `
      + `top-3 ${(contractMetrics.top3 * 100).toFixed(2)}%, `
      + `negative violations ${contractMetrics.negativeViolations}.`,
    );
    console.log(
      `Workflow realistic benchmark (${realisticMetrics.caseCount} cases): `
      + `top-1 ${(realisticMetrics.top1 * 100).toFixed(2)}% (${realisticMetrics.top1Hits}/${realisticMetrics.top1Total}), `
      + `top-3 ${(realisticMetrics.top3 * 100).toFixed(2)}% (${realisticMetrics.top3Hits}/${realisticMetrics.top3Total}), `
      + `negative violations ${realisticMetrics.negativeViolations}, `
      + `hygiene issues ${realisticMetrics.hygieneViolations.length}.`,
    );
    const breakdown = Object.entries(realisticMetrics.byCategory)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cat, stats]) => {
        const t1 = stats.top1Total > 0 ? `${stats.top1Hits}/${stats.top1Total}` : 'n/a';
        const t3 = stats.top3Total > 0 ? `${stats.top3Hits}/${stats.top3Total}` : 'n/a';
        return `${cat}(n=${stats.cases}, t1=${t1}, t3=${t3}, neg=${stats.negativeViolations})`;
      })
      .join(' | ');
    console.log(`Workflow realistic breakdown: ${breakdown}`);

    const contractPass = contractMetrics.top1 >= CONTRACT_TOP1_THRESHOLD
      && contractMetrics.top3 >= CONTRACT_TOP3_THRESHOLD
      && contractMetrics.negativeViolations === 0;
    const realisticPass = realisticMetrics.hygieneViolations.length === 0
      && realisticMetrics.top1 >= REALISTIC_TOP1_THRESHOLD
      && realisticMetrics.top3 >= REALISTIC_TOP3_THRESHOLD
      && realisticMetrics.negativeViolations === 0;

    return contractPass && realisticPass ? 0 : 1;
  } catch (error: unknown) {
    console.error(`Workflow routing eval error: ${error instanceof Error ? error.message : String(error)}`);
    return 2;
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

const isMain = Boolean(
  process.argv[1] && normalizeModulePath(process.argv[1]) === normalizeModulePath(fileURLToPath(import.meta.url)),
);
if (isMain) process.exitCode = main();
