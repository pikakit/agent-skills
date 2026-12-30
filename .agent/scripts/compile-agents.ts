#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverRuleFiles, discoverSkillDocuments, normalizeNewlines, parseMarkdown, slug } from './utils/skill-docs.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SKILLS = join(ROOT, '.agent', 'skills');
const COMPACT_LIMIT = 32 * 1024;

interface RuleRecord {
  anchor: string;
  body: string;
  deprecated: boolean;
  file: string;
  impact: string;
  kind: string;
  summary: string;
  title: string;
}

export interface CompiledArtifacts {
  compact: string;
  compactPath: string;
  full: string;
  fullPath: string;
  ruleCount: number;
  skillId: string;
}

const BOILERPLATE_SUMMARY_PATTERNS: readonly RegExp[] = [
  /^Apply (?:this guidance )?only to the declared platforms\b/i,
  /^This reference applies only to the platforms declared\b/i,
  /^(?:Record|Capture) the (?:current behavior|baseline), target environment\b/i,
  /^Confirm the target platform and dependency versions from the repository\.?$/i,
  /^Cross-check version-sensitive details with the cited official source\b/i,
  /^Use when the documented constraints match observed repository\b/i,
  /^Avoid when a simpler option satisfies the same constraints\b/i,
  /^Compare correctness, accessibility, operations, performance\b/i,
  /^Test a representative scenario and the most important failure mode\b/i,
  /^Restore the recorded baseline if a required command errors\b/i,
  /^Complete only with fresh, reproducible evidence\b/i,
];

const SCAFFOLD_HEADINGS = new Set([
  'scope', 'guidance', 'verification', 'preconditions', 'procedure',
  'rollback', 'exit gate', 'decision', 'use when', 'avoid when',
  'trade-offs', 'incorrect', 'correct', 'related',
]);

function stringField(record: Record<string, unknown>, key: string, fallback: string): string {
  return typeof record[key] === 'string' && record[key] ? String(record[key]) : fallback;
}

function cleanLine(line: string): string {
  return line
    .trim()
    .replace(/^>\s*/, '')
    .replace(/^[-*]\s+/, '')
    .replace(/^\d+\.\s+/, '')
    .replace(/^\[[ xX]\]\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*/g, '')
    .replace(/\|/g, '\\|')
    .trim();
}

function isSubstantiveLine(rawLine: string): boolean {
  const trimmed = rawLine.trim();
  if (!trimmed) return false;
  if (
    trimmed.startsWith('#')
    || trimmed.startsWith('```')
    || trimmed.startsWith('---')
    || trimmed.startsWith('|')
    || trimmed.startsWith('<')
    || /^[\u2500-\u257F\s┌┐└┘├┤┬┴┼─│╲╱●]+$/.test(trimmed)
  ) {
    return false;
  }
  const cleaned = cleanLine(trimmed);
  if (cleaned.length < 12) return false;
  return !BOILERPLATE_SUMMARY_PATTERNS.some(pattern => pattern.test(cleaned));
}

function extractSections(body: string): Map<string, string[]> {
  const sections = new Map<string, string[]>();
  let current = '__intro__';
  let inFence = false;
  sections.set(current, []);
  for (const rawLine of body.split('\n')) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const headingMatch = /^##\s+(.+?)\s*$/.exec(trimmed);
    if (headingMatch) {
      current = headingMatch[1].toLowerCase();
      if (!sections.has(current)) sections.set(current, []);
      continue;
    }
    sections.get(current)?.push(rawLine);
  }
  return sections;
}

function firstGuidanceSentence(
  body: string,
  title: string,
  frontmatter: Record<string, unknown> = {},
): string {
  const explicit = stringField(frontmatter, 'summary', '');
  if (explicit) return cleanLine(explicit).slice(0, 200);

  const sections = extractSections(body);
  const preferredOrder = ['decision', 'guidance', 'correct', 'procedure', 'preconditions', 'scope', '__intro__'];
  for (const sectionName of preferredOrder) {
    const lines = sections.get(sectionName);
    if (!lines) continue;
    const candidate = lines.find(isSubstantiveLine);
    if (candidate) return cleanLine(candidate).slice(0, 200);
  }

  for (const lines of sections.values()) {
    const candidate = lines.find(isSubstantiveLine);
    if (candidate) return cleanLine(candidate).slice(0, 200);
  }

  return cleanLine(title).slice(0, 200);
}

function specificFallbackSummary(
  body: string,
  title: string,
  seenSummaries: ReadonlySet<string>,
): string {
  let inFence = false;
  const subheadings: string[] = [];
  for (const rawLine of body.split('\n')) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const headingMatch = /^#{2,3}\s+(.+?)\s*$/.exec(trimmed);
    if (headingMatch) {
      const headingText = cleanLine(headingMatch[1].replace(/^\d+\.\s+/, ''));
      if (headingText && !SCAFFOLD_HEADINGS.has(headingText.toLowerCase()) && !subheadings.includes(headingText)) {
        subheadings.push(headingText);
      }
      continue;
    }
    if (trimmed.startsWith('>')) continue;
    if (!isSubstantiveLine(rawLine)) continue;
    const cleaned = cleanLine(rawLine).slice(0, 200);
    if (cleaned.endsWith(':') && cleaned.length < 40) continue;
    if (!seenSummaries.has(cleaned.toLowerCase())) return cleaned;
  }

  if (subheadings.length > 0) {
    const topicSummary = `Covers: ${subheadings.slice(0, 3).join('; ')}.`.slice(0, 200);
    if (!seenSummaries.has(topicSummary.toLowerCase())) return topicSummary;
  }

  return cleanLine(title).slice(0, 200);
}

function readRules(skillDirectory: string): RuleRecord[] {
  const rulesRoot = join(skillDirectory, 'rules');
  const seenSummaries = new Set<string>();
  return discoverRuleFiles(skillDirectory).map(file => {
    const parsed = parseMarkdown(readFileSync(file, 'utf8'), file);
    const relativeRuleFile = relative(rulesRoot, file).replace(/\\/g, '/');
    const fileStem = basename(file, '.md');
    const title = stringField(parsed.frontmatter, 'title', fileStem);
    const deprecated = parsed.frontmatter.deprecated === true || /\(deprecated\)/i.test(title);
    let summary = firstGuidanceSentence(parsed.body, title, parsed.frontmatter);
    if (seenSummaries.has(summary.toLowerCase())) {
      summary = specificFallbackSummary(parsed.body, title, seenSummaries);
    }
    seenSummaries.add(summary.toLowerCase());
    return {
      anchor: `rule-${slug(fileStem)}`,
      body: parsed.body.trim(),
      deprecated,
      file: relativeRuleFile,
      impact: stringField(parsed.frontmatter, 'impact', 'standard'),
      kind: stringField(parsed.frontmatter, 'kind', 'reference'),
      summary,
      title,
    };
  });
}

function titleCase(value: string): string {
  return value.split(/[-/]/).map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}

function renderRuleTable(heading: string, rules: RuleRecord[]): string[] {
  if (rules.length === 0) return [];
  return [
    `## ${heading}`,
    '',
    '| Impact | Kind | Rule | Requirement |',
    '|---|---|---|---|',
    ...rules.map(rule => `| ${rule.impact} | ${rule.kind} | [${rule.title}](rules/${rule.file}) | ${rule.summary} |`),
    '',
  ];
}

export function compileSkill(skillDirectory: string, skillsDirectory = SKILLS): CompiledArtifacts {
  const descriptorPath = join(skillDirectory, 'SKILL.md');
  const descriptor = parseMarkdown(readFileSync(descriptorPath, 'utf8'), descriptorPath);
  const metadata = typeof descriptor.frontmatter.metadata === 'object' && descriptor.frontmatter.metadata !== null
    ? descriptor.frontmatter.metadata as Record<string, unknown>
    : {};
  const skillId = stringField(metadata, 'id', relative(skillsDirectory, skillDirectory).replace(/\\/g, '/'));
  const name = stringField(descriptor.frontmatter, 'name', skillId);
  const version = stringField(metadata, 'version', '0.0.0');
  const rules = readRules(skillDirectory);
  if (rules.length === 0) throw new Error(`${skillId}: no rule files found`);

  const deprecatedRules = rules.filter(rule => rule.deprecated);
  const mandatoryRules = rules.filter(
    rule => !rule.deprecated && (rule.impact === 'critical' || rule.impact === 'high'),
  );
  const referenceRules = rules.filter(
    rule => !rule.deprecated && rule.impact !== 'critical' && rule.impact !== 'high',
  );

  const compactLines = [
    `# ${titleCase(name)} Agent Rules`,
    '',
    `> Generated from ${rules.length} source rules for ${skillId} v${version}. Do not edit directly.`,
    '',
    ...renderRuleTable('Mandatory Rules', mandatoryRules),
    ...renderRuleTable('Reference & Stack-Specific Rules', referenceRules),
    ...renderRuleTable('Deprecated Rules', deprecatedRules),
    '## Use',
    '',
    'Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.',
    '',
  ];

  const fullLines = [
    `# ${titleCase(name)} Full Agent Rules`,
    '',
    `> Deterministic compilation of ${rules.length} source rules for ${skillId} v${version}. Do not edit directly.`,
    '',
    '## Rule Index',
    '',
    ...rules.map(rule => `- [${rule.title}](#${rule.anchor}) (${rule.impact}, ${rule.kind}, source: \`rules/${rule.file}\`)`),
    '',
    ...rules.flatMap(rule => [
      `<a id="${rule.anchor}"></a>`,
      '',
      `## ${rule.title}`,
      '',
      `**Impact:** ${rule.impact}  `,
      `**Kind:** ${rule.kind}  `,
      `**Source:** \`rules/${rule.file}\``,
      '',
      rule.body,
      '',
    ]),
  ];

  const compact = `${compactLines.join('\n').replace(/[ \t]+$/gm, '').trimEnd()}\n`;
  if (Buffer.byteLength(compact, 'utf8') > COMPACT_LIMIT) throw new Error(`${skillId}: compact AGENTS.md exceeds ${COMPACT_LIMIT} bytes`);
  const full = `${fullLines.join('\n').replace(/[ \t]+$/gm, '').trimEnd()}\n`;
  return {
    compact,
    compactPath: join(skillDirectory, 'AGENTS.md'),
    full,
    fullPath: join(skillDirectory, 'references', 'AGENTS.full.md'),
    ruleCount: rules.length,
    skillId,
  };
}

interface CliOptions { check: boolean; emitFull: boolean; force: boolean; targets: string[] }

function parseArgs(args: string[]): CliOptions {
  const options: CliOptions = { check: false, emitFull: false, force: false, targets: [] };
  for (const argument of args) {
    if (argument === '--check') options.check = true;
    else if (argument === '--emit-full') options.emitFull = true;
    else if (argument === '--force') options.force = true;
    else if (argument.startsWith('--')) throw new Error(`Unknown option: ${argument}`);
    else options.targets.push(argument.replace(/\\/g, '/'));
  }
  return options;
}

function sameContent(path: string, expected: string): boolean {
  return existsSync(path) && normalizeNewlines(readFileSync(path, 'utf8')) === expected;
}

export function runCompiler(args = process.argv.slice(2), skillsDirectory = SKILLS): 0 | 1 | 2 {
  let options: CliOptions;
  try {
    options = parseArgs(args);
  } catch (error: unknown) {
    console.error(error instanceof Error ? error.message : String(error));
    return 2;
  }
  try {
    const allRuleSkills = discoverSkillDocuments(skillsDirectory)
      .filter(skill => discoverRuleFiles(skill.directory).length > 0);
    const targetSet = new Set(options.targets);
    const descriptors = targetSet.size > 0
      ? allRuleSkills.filter(skill => targetSet.has(skill.id))
      : allRuleSkills;
    if (targetSet.size > 0) {
      const foundIds = new Set(descriptors.map(skill => skill.id));
      const missing = options.targets.filter(target => !foundIds.has(target));
      if (missing.length > 0) throw new Error(`Unknown or rule-less skill: ${missing.join(', ')}`);
    }
    if (descriptors.length === 0) throw new Error('No rule-based skills found');
    let stale = 0;
    for (const descriptor of descriptors) {
      const artifact = compileSkill(descriptor.directory, skillsDirectory);
      if (options.check) {
        const compactOk = sameContent(artifact.compactPath, artifact.compact);
        const fullOk = !options.emitFull || sameContent(artifact.fullPath, artifact.full);
        if (!compactOk || !fullOk) {
          stale += 1;
          console.error(`${artifact.skillId}: stale ${[!compactOk && 'AGENTS.md', !fullOk && 'references/AGENTS.full.md'].filter(Boolean).join(' and ')}`);
        }
      } else {
        writeFileSync(artifact.compactPath, artifact.compact, 'utf8');
        if (options.emitFull) {
          mkdirSync(dirname(artifact.fullPath), { recursive: true });
          writeFileSync(artifact.fullPath, artifact.full, 'utf8');
        }
        console.log(`${artifact.skillId}: compiled ${artifact.ruleCount} rules`);
      }
    }
    console.log(`${options.check ? 'Checked' : 'Compiled'} ${descriptors.length} skill artifacts.`);
    return stale === 0 ? 0 : 1;
  } catch (error: unknown) {
    console.error(`Compile error: ${error instanceof Error ? error.message : String(error)}`);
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
if (isMain) process.exitCode = runCompiler();
