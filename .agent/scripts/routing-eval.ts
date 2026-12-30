#!/usr/bin/env node

import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverSkillDocuments, normalizeNewlines } from './utils/skill-docs.ts';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const SKILLS = join(ROOT, '.agent', 'skills');
const FIXTURES = join(ROOT, '.agent', 'evals', 'routing.json');
const REALISTIC_FIXTURES = join(ROOT, '.agent', 'evals', 'routing-realistic.json');
const EXPECTED_DESCRIPTORS = 58;
const MIN_REALISTIC_CASES = 45;
const CONTRACT_TOP1_THRESHOLD = 0.95;
const CONTRACT_TOP3_THRESHOLD = 1.0;
const REALISTIC_TOP1_THRESHOLD = 0.80;
const REALISTIC_TOP3_THRESHOLD = 0.90;

export interface RouteDefinition {
  id: string;
  name?: string;
  description?: string;
  category?: string;
  triggers: string[];
  negativeTriggers: string[];
  coordinatesWith: string[];
  capabilities?: string[];
}

export interface RoutingCase {
  id: string;
  positive: string[];
  negative: string[];
  overlap: { prompt: string; expected_top3: string[] };
}

export interface RoutingFixtures {
  schema_version: '1.0.0';
  cases: RoutingCase[];
}

export type RealisticCategory = 'paraphrase' | 'symptom' | 'overlap' | 'negative-trap' | 'vietnamese';

export interface RealisticRoutingCase {
  id: string;
  category: RealisticCategory;
  prompt: string;
  expected_top1?: string[];
  expected_top3?: string[];
  forbidden_top3?: string[];
}

export interface RealisticRoutingSuite {
  schema_version: '1.0.0';
  description: string;
  cases: RealisticRoutingCase[];
}

export interface RoutingMetrics {
  top1: number;
  top3: number;
  negativeViolations: number;
  failures: string[];
}

export interface RealisticRoutingMetrics extends RoutingMetrics {
  caseCount: number;
  top1Hits: number;
  top1Total: number;
  top3Hits: number;
  top3Total: number;
  hygieneViolations: string[];
  byCategory: Record<string, { cases: number; top1Hits: number; top1Total: number; top3Hits: number; top3Total: number; negativeViolations: number }>;
}

const STOP_WORDS = new Set([
  'a', 'an', 'the', 'to', 'for', 'of', 'in', 'on', 'at', 'by', 'with', 'from', 'as', 'is', 'are', 'be', 'been',
  'this', 'that', 'these', 'those', 'it', 'its', 'and', 'or', 'but', 'use', 'using', 'when', 'should', 'must',
  'user', 'asks', 'ask', 'skill', 'request', 'handle', 'our', 'my', 'we', 'you', 'your', 'they', 'their', 'can',
  'how', 'what', 'which', 'where', 'who', 'why', 'do', 'does', 'did', 'will', 'would', 'could', 'need', 'want',
  'help', 'make', 'get', 'more', 'most', 'into', 'about', 'over', 'before', 'after', 'only', 'not', 'no', 'never',
  'dont', 'cannot', 'cant', 'isnt', 'arent', 'wont', 'any', 'all', 'some', 'such', 'than', 'then', 'very', 'just',
  'also', 'still', 'already', 'too', 'per', 'via', 'between', 'across', 'within', 'through', 'under', 'without',
  'guide', 'guidance', 'principles', 'work', 'workflow', 'task', 'project', 'code', 'system',
]);

const GENERIC_ID_TOKENS = new Set(['pro', 'kit', 'dev', 'development', 'game', 'games', 'patterns', 'expert', 'optimizer', 'architect', 'builder', 'management', 'planner', 'orchestrator', 'reporter', 'generator', 'linter', 'compiler', 'scanner', 'templates']);

const NEGATIVE_QUALIFIERS = new Set([
  'only', 'general', 'generic', 'another', 'other', 'routine', 'ordinary', 'unrelated', 'non',
  'without', 'existing', 'conventional', 'manual', 'single', 'simple', 'standard',
  'unowned', 'untrusted', 'unauthenticated', 'unspecified', 'trivial', 'local', 'static',
]);

const NEGATIVE_GENERIC_VERBS = new Set([
  ...STOP_WORDS,
  'new', 'perform', 'run', 'make', 'conduct', 'apply', 'answer', 'from',
  'write', 'build', 'create', 'design', 'plan', 'configure', 'choose', 'add', 'implement',
]);

const NEGATIVE_FILLER_ONLY = new Set([
  ...STOP_WORDS,
  'new', 'perform', 'run', 'make', 'conduct', 'apply', 'answer', 'from',
]);

const VIETNAMESE_GLOSSARY: ReadonlyArray<readonly [RegExp, string]> = [
  [/đăng\s+nhập/giu, 'login authentication sign in'],
  [/xác\s+thực\s+hai\s+lớp/giu, 'mfa authentication'],
  [/xác\s+thực/giu, 'authentication login'],
  [/phân\s+quyền/giu, 'authorization rbac permissions'],
  [/luân\s+chuyển/giu, 'rotation lifecycle'],
  [/cơ\s+sở\s+dữ\s+liệu/giu, 'database schema'],
  [/truy\s+vấn/giu, 'query sql'],
  [/chỉ\s+mục/giu, 'index indexing'],
  [/thiết\s+kế\s+lại\s+bảng/giu, 'database schema table'],
  [/lập\s+kế\s+hoạch/giu, 'plan planning'],
  [/quét\s+mã\s+nguồn/giu, 'review source security scan'],
  [/kiểm\s+tra\s+bảo\s+mật/giu, 'security audit vulnerability'],
  [/thư\s+viện\s+phụ\s+thuộc/giu, 'dependencies dependency audit'],
  [/lỗ\s+hổng/giu, 'vulnerabilities vulnerability owasp'],
  [/bí\s+mật/giu, 'secret detection'],
  [/hiệu\s+năng/giu, 'performance optimization'],
  [/độ\s+trễ/giu, 'latency performance'],
  [/đo\s+đạc/giu, 'measurement baseline'],
  [/bộ\s+nhớ/giu, 'memory profile'],
  [/chỉ\s+số\s+tải\s+trang/giu, 'core web vitals performance'],
  [/tối\s+ưu/giu, 'optimization optimize'],
  [/thành\s+phần\s+chạy\s+phía\s+server/giu, 'server component nextjs'],
  [/cơ\s+chế\s+cache/giu, 'caching revalidation nextjs'],
  [/kiểm\s+thử\s+trình\s+duyệt/giu, 'browser automation end to end test playwright'],
  [/chập\s+chờn/giu, 'flaky e2e'],
  [/dễ\s+truy\s+cập/giu, 'accessible locators'],
  [/luồng\s+kiểm\s+tra\s+người\s+dùng/giu, 'user journey test'],
  [/lịch\s+sử\s+commit/giu, 'git history commit'],
  [/nhánh\s+tính\s+năng/giu, 'branch strategy git'],
  [/tài\s+liệu\s+hướng\s+dẫn\s+kho\s+mã/giu, 'readme documentation'],
  [/tài\s+liệu/giu, 'documentation'],
  [/quyết\s+định\s+kiến\s+trúc/giu, 'architecture decision record adr'],
  [/lịch\s+sử\s+thay\s+đổi/giu, 'changelog'],
  [/sơ\s+đồ/giu, 'diagram'],
  [/ứng\s+dụng\s+di\s+động/giu, 'mobile application ios android'],
  [/thông\s+báo\s+đẩy/giu, 'notifications mobile lifecycle'],
  [/phát\s+hành\s+lên\s+cửa\s+hàng/giu, 'release readiness mobile'],
  [/kiến\s+trúc\s+hệ\s+thống/giu, 'design software system architecture'],
  [/đánh\s+đổi\s+kỹ\s+thuật/giu, 'tradeoff architecture options'],
  [/lộ\s+trình\s+nâng\s+cấp/giu, 'system evolution planning'],
  [/gỡ\s+lỗi/giu, 'debug failure'],
  [/sửa\s+lỗi/giu, 'fix bug repair error patch'],
  [/nguyên\s+nhân\s+gốc/giu, 'root cause diagnose'],
  [/đánh\s+giá\s+mã/giu, 'code review inspect'],
  [/tái\s+cấu\s+trúc/giu, 'refactor'],
  [/kiểm\s+thử/giu, 'test validation suite verify'],
  [/kiểm\s+tra\s+lỗi/giu, 'verify typecheck lint validate'],
  [/triển\s+khai\s+lên\s+production|đẩy\s+lên\s+production|phát\s+hành\s+production/giu, 'deploy release production promote live'],
  [/chạy\s+thử\s+cục\s+bộ|máy\s+chủ\s+cục\s+bộ|xem\s+trước\s+cục\s+bộ/giu, 'local preview localhost development server'],
  [/so\s+sánh\s+ưu\s+nhược\s+điểm|so\s+sánh\s+phương\s+án/giu, 'compare architecture options pros cons decide'],
  [/chia\s+nhỏ\s+công\s+việc|phân\s+rã\s+nhiệm\s+vụ/giu, 'break feature ordered tasks implementation plan'],
  [/xây\s+dựng\s+tính\s+năng/giu, 'build full stack feature application'],
  [/điều\s+phối\s+nhiều\s+luồng|chạy\s+song\s+song\s+nhiều\s+agent/giu, 'coordinate workstreams multi agent orchestrate'],
  [/giám\s+sát|cảnh\s+báo\s+production/giu, 'observability monitoring alerts telemetry'],
  [/bảng\s+màu|kiểu\s+chữ|hệ\s+thống\s+thiết\s+kế/giu, 'design system palette typography tokens'],
  [/tri\s+thức\s+dự\s+án|ghi\s+nhận\s+bài\s+học/giu, 'project knowledge verified lesson compile wiki'],
  [/trò\s+chơi|vòng\s+lặp\s+game/giu, 'game mechanic game loop prototype'],
  [/di\s+trú|chuyển\s+đổi\s+schema|nâng\s+cấp\s+phiên\s+bản\s+lớn/giu, 'migrate database schema upgrade framework major version expand contract cutover parity'],
];

const TECHNICAL_SYNONYMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\b(?:oauth2|oidc|webauthn|totp|pkce|2fa|passkeys?|jwt)\b/gi, 'oauth authentication login mfa passkeys token session'],
  [/\b(?:rbac|abac|acl)\b/gi, 'authorization permissions'],
  [/\b(?:postgres|postgresql|mysql|sqlite|prisma|drizzle|orm|btree|nplus1)\b|\bsql\b(?!\s+injection)/gi, 'database schema query index'],
  [/\b(?:expand[- ]contract|dual[- ](?:read|write)|codemods?|cutover|schema\s+transition|legacy\s+columns?|breaking\s+(?:upgrade|schema))\b/gi, 'migrate migration upgrade expand contract codemod cutover parity'],
  [/\b(?:openapi|swagger|graphql|grpc|rest)\b/gi, 'api contract style versioning'],
  [/\b(?:k8s)\b/gi, 'kubernetes'],
  [/\b(?:argocd|argo\s+cd|fluxcd|flux)\b/gi, 'gitops kubernetes reconciliation drift'],
  [/\b(?:otel|opentelemetry)\b/gi, 'opentelemetry telemetry traces logs metrics observability'],
  [/\b(?:lcp|cls|inp|ttfb|cwv)\b/gi, 'core web vitals performance latency baseline'],
  [/\b(?:a11y|wcag)\b/gi, 'accessibility accessible'],
  [/\b(?:github\s+actions|gitlab\s+ci|canary|blue\s+green)\b/gi, 'ci pipeline rollout deployment gates rollback'],
  [/\b(?:layouttsx|rsc|ssr|revalidation|client\s+islands?|server\s+loaders?)\b/gi, 'nextjs app router server component caching route handler'],
  [/\b(?:@theme|utility\s+first|tailwind)\b/gi, 'tailwind css utility classes responsive v4'],
  [/\b(?:systemd|oom|daemon|ubuntu)\b/gi, 'linux service server process supervision host resources'],
  [/\b(?:ffmpeg|mp4|mov|wav|opus|h264|transcod\w*)\b/gi, 'video audio media transcode convert metadata'],
  [/\b(?:googlebot|sitemap|robots|json\s+ld|canonical|rich\s+snippets?)\b/gi, 'seo indexing crawling structured data snippets'],
  [/\b(?:cta|headline|free\s+to\s+paid|conversions?)\b/gi, 'conversion copy landing page call action email campaign'],
  [/\b(?:adr|mermaid|changelog|readme)\b/gi, 'readme changelog adr mermaid documentation'],
  [/\b(?:xss|sqli|sql\s+injection|cve|sast|owasp|hardcoded\s+secrets?|api\s+keys?)\b/gi, 'owasp vulnerability security source review dependency audit secret detection'],
  [/\b(?:mitre|att&ck|red\s+team|pentest|penetration\s+test)\b/gi, 'penetration test red team attack engagement finding report'],
  [/\b(?:cors|preflight|chrome|devtools)\b/gi, 'chrome devtools browser network dom accessibility inspect'],
  [/\b(?:headless\s+browser|role\s+locators?|playwright|cypress|regression\s+test\s+suite)\b/gi, 'playwright browser automation end to end test locator flaky e2e'],
  [/\b(?:pydantic|pytest|fastapi|django|asyncio)\b/gi, 'python service fastapi django asyncio typed'],
  [/\b(?:discriminated\s+union|strict\s+null|mapped\s+helper|mapped\s+interface|compiler\s+null|tsconfig|tsc)\b/gi, 'typescript generic type narrowing strict compilation'],
  [/\b(?:adk|agent\s+development\s+kit)\b/gi, 'google adk python agent typed tool'],
  [/\b(?:128k|token\s+budget|prompt\s+budget|transcripts?)\b/gi, 'agent context budget memory boundaries handoff'],
  [/\b(?:wiki|internal\s+project\s+wiki)\b/gi, 'knowledge base'],
  [/\b(?:sprite\s+atlas\w*|pixel\s+art|side\s+scroller|orthogonal\s+grid|tilemap\w*)\b/gi, '2d game sprite tilemap 2d physics'],
  [/\b(?:pbr|lod|shadow\s+cascades?|draw\s+call|shader\w*|glsl|hlsl)\b/gi, '3d game 3d rendering shader material'],
  [/\b(?:webgpu|webgl|threejs|pixijs|phaser|babylonjs)\b/gi, 'web game webgpu webgl'],
  [/\b(?:deep\s+links?|push\s+notifications?|swiftui|jetpack\s+compose|react\s+native|flutter)\b/gi, 'mobile application ios android lifecycle release'],
  [/\b(?:touch\s+target\w*|tap\s+zones?|tab\s+navigation|bottom\s+tab)\b/gi, 'mobile ux mobile navigation touch target'],
  [/\b(?:rebase|rebasing|commits?|feature\s+branch)\b/gi, 'rebase commit branch git history'],
  [/\b(?:custom\s+hooks?|stale\s+closure|re\s+renders?|stateful\s+dashboard|stateful\s+jsx)\b/gi, 'react component hook state rendering tsx'],
  [/\b(?:blast\s+radius|transitive\s+dependenc\w*|repository\s+caller\w*)\b/gi, 'symbol usage repository dependencies refactoring impact graph semantic'],
  [/\b(?:doctrine\s+precedence|risk\s+tiering|governance\s+authority|ledger\s+boundary)\b/gi, 'govern breaking change critical data boundary doctrine conflict agent authority'],
  [/\b(?:sign\w*\s+off|acceptance\s+proof|fresh\s+command\s+output)\b/gi, 'verify completion proof before done acceptance evidence final validation'],
  [/\b(?:earliest\s+corrupt|trace\s+backward|upstream\s+reducers?)\b/gi, 'trace root cause call chain first bad state invariant'],
  [/\b(?:boundary\s+checks?|ownership\s+tiers?|bypass|malformed\s+webhook|poisoned)\b/gi, 'defense in depth validation layers invalid state trust boundary'],
  [/\b(?:aspect\s+ratio|hero\s+graphic|visual\s+prompt|illustration)\b/gi, 'generate image image prompt marketing visual product illustration asset variants'],
  [/\b(?:posix|bash|quoting|strict\s+error\s+flags?)\b/gi, 'bash shell script posix quoting unix'],
  [/\b(?:vercel|preview\s+link|preview\s+deployments?)\b/gi, 'vercel deploy preview promotion build'],
  [/\b(?:event\s+loop|concurrent\s+requests?|node\s+http|express|fastify|hono)\b/gi, 'nodejs service framework event loop async'],
  [/\b(?:semantic\s+color|contrast\s+ramps?|ui\s+primitives?|color\s+scales?|typography\s+governance)\b/gi, 'design system design tokens color system typography scale component library'],
  [/\b(?:milestones?|work\s+breakdown|sequenced\s+(?:tasks?|milestones?|steps?))\b/gi, 'plan decompose sequence dependent milestones multi step feature'],
];

const SHORT_TECHNICAL_TOKENS = new Set([
  '2d', '3d', 'ai', 'ar', 'ci', 'cd', 'db', 'go', 'io', 'js', 'pr', 'ts', 'ui', 'ux', 'v4', 'vr', 'xr',
]);

function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function definitions(skillsDirectory = SKILLS): RouteDefinition[] {
  return discoverSkillDocuments(skillsDirectory).map(document => {
    const metadata = document.parsed.frontmatter.metadata as Record<string, unknown> | undefined;
    if (!metadata) throw new Error(`${document.id}: missing metadata`);
    return {
      id: document.id,
      name: typeof document.parsed.frontmatter.name === 'string' ? document.parsed.frontmatter.name : undefined,
      description: typeof document.parsed.frontmatter.description === 'string' ? document.parsed.frontmatter.description : undefined,
      category: typeof metadata.category === 'string' ? metadata.category : undefined,
      triggers: strings(metadata.triggers),
      negativeTriggers: strings(metadata.negative_triggers),
      coordinatesWith: strings(metadata.coordinates_with),
      capabilities: strings(metadata.capabilities),
    };
  });
}

function preNormalizeTech(value: string): string {
  return value
    .replace(/\bmodel\s+context\s+protocol\b/gi, 'mcp')
    .replace(/\bnext\.js\b/gi, 'nextjs')
    .replace(/\bnode\.js\b/gi, 'nodejs')
    .replace(/\bnode\s+(?:http|server|service|api|backend)\b/gi, 'nodejs service')
    .replace(/\bmicroservices?\b/gi, 'service')
    .replace(/\bthree\.js\b/gi, 'threejs')
    .replace(/\bbabylon\.js\b/gi, 'babylonjs')
    .replace(/\bn\+1\b/gi, 'nplus1')
    .replace(/\bci\/cd\b/gi, 'cicd')
    .replace(/\batt&ck\b/gi, 'attack')
    .replace(/\bjson-ld\b/gi, 'jsonld')
    .replace(/\bh\.264\b/gi, 'h264')
    .replace(/\blayout\.tsx\b/gi, 'layouttsx');
}

function includesPhrase(haystack: string, needle: string): boolean {
  if (!haystack || !needle) return false;
  return ` ${haystack} `.includes(` ${needle} `);
}

function normalize(value: string): string {
  return preNormalizeTech(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function stemToken(token: string): string {
  if (token.length <= 3) return token;
  if (token.endsWith('ies') && token.length >= 5) return `${token.slice(0, -3)}y`;
  if (token.endsWith('ations') && token.length >= 8) return token.slice(0, -6);
  if (token.endsWith('ation') && token.length >= 7) return token.slice(0, -5);
  if (token.endsWith('ing') && token.length >= 6) {
    const base = token.slice(0, -3);
    return base.length >= 3 && base[base.length - 1] === base[base.length - 2] ? base.slice(0, -1) : base;
  }
  if (token.endsWith('ed') && token.length >= 5) {
    const base = token.slice(0, -2);
    return base.length >= 3 && base[base.length - 1] === base[base.length - 2] ? base.slice(0, -1) : base;
  }
  if (token.endsWith('es') && token.length >= 5 && /(?:s|x|z|ch|sh)es$/.test(token)) return token.slice(0, -2);
  if (token.endsWith('s') && token.length >= 4 && !/(?:ss|us|is|js|ts|os|cs|as)$/.test(token)) return token.slice(0, -1);
  return token;
}

function tokenize(value: string, includeStopWords = false): string[] {
  const normalized = normalize(value);
  if (!normalized) return [];
  return normalized
    .split(/\s+/)
    .filter(token => (token.length > 1 || SHORT_TECHNICAL_TOKENS.has(token)) && (includeStopWords || !STOP_WORDS.has(token)))
    .map(stemToken);
}

function tokenSet(value: string, includeStopWords = false): Set<string> {
  return new Set(tokenize(value, includeStopWords));
}

function bigrams(tokens: string[]): Set<string> {
  const result = new Set<string>();
  for (let index = 0; index < tokens.length - 1; index += 1) {
    result.add(`${tokens[index]} ${tokens[index + 1]}`);
  }
  return result;
}

function splitDescription(description: string | undefined): { positive: string; negative: string } {
  if (!description) return { positive: '', negative: '' };
  const match = description.match(/\b(?:do not use(?:\s+it)?|not\s+for)\b/i);
  if (!match || match.index === undefined) return { positive: description, negative: '' };
  return {
    positive: description.slice(0, match.index).trim(),
    negative: description.slice(match.index).trim(),
  };
}

function splitNegatedClauses(prompt: string): { positiveText: string; negatedText: string } {
  const preparedPrompt = preNormalizeTech(prompt);
  const clauses = preparedPrompt.split(/(?:[.?!](?=\s|$))|[;]+|\s+—\s+|\s+--\s+/);
  const positiveParts: string[] = [];
  const negatedParts: string[] = [];
  const negPattern = /\b(?:do not|don't|dont|we are not|we aren't|not using|aren't using|no longer|never|no\s+(?=[a-z])|without\s+(?:building|creating|writing|using|running|deploying|configuring|implementing|modifying|editing|needing))\b/i;
  for (const clause of clauses) {
    const trimmed = clause.trim();
    if (!trimmed) continue;
    const negMatch = trimmed.match(negPattern);
    if (negMatch && negMatch.index !== undefined) {
      const before = trimmed.slice(0, negMatch.index).trim();
      const after = trimmed.slice(negMatch.index).trim();
      if (before) positiveParts.push(before);
      if (after) negatedParts.push(after);
    } else {
      positiveParts.push(trimmed);
    }
  }
  return {
    positiveText: positiveParts.join('. '),
    negatedText: negatedParts.join('. '),
  };
}

function expandPrompt(text: string): string {
  const expansions: string[] = [text];
  for (const [pattern, gloss] of VIETNAMESE_GLOSSARY) {
    pattern.lastIndex = 0;
    if (pattern.test(text)) expansions.push(gloss);
  }
  const normalizedForTech = preNormalizeTech(text);
  for (const [pattern, synonyms] of TECHNICAL_SYNONYMS) {
    pattern.lastIndex = 0;
    if (pattern.test(normalizedForTech)) expansions.push(synonyms);
  }
  return expansions.join(' ');
}

interface PreparedRoute {
  route: RouteDefinition;
  normalizedId: string;
  idStems: Set<string>;
  triggers: Array<{ normalized: string; stems: Set<string>; bigrams: Set<string> }>;
  capabilities: Array<{ normalized: string; stems: Set<string>; bigrams: Set<string> }>;
  positiveDescStems: Set<string>;
  positiveDescBigrams: Set<string>;
  negativeDescStems: Set<string>;
  categoryStems: Set<string>;
  negativeTriggers: Array<{
    normalized: string;
    isOnlyQualified: boolean;
    hasQualifier: boolean;
    coreStems: string[];
    foreignStems: string[];
    actionStems: string[];
  }>;
  allPositiveStems: Set<string>;
}

function prepareRoutes(routes: RouteDefinition[]): { prepared: PreparedRoute[]; idf: Map<string, number> } {
  const df = new Map<string, number>();
  const prepared: PreparedRoute[] = routes.map(route => {
    const { positive, negative } = splitDescription(route.description);
    const idTokens = tokenize(`${route.id} ${route.name ?? ''}`).filter(token => !GENERIC_ID_TOKENS.has(token));
    const triggers = route.triggers.map(trigger => {
      const toks = tokenize(trigger);
      return { normalized: normalize(trigger), stems: new Set(toks), bigrams: bigrams(toks) };
    });
    const capabilities = (route.capabilities ?? []).map(capability => {
      const toks = tokenize(capability);
      return { normalized: normalize(capability), stems: new Set(toks), bigrams: bigrams(toks) };
    });
    const posDescToks = tokenize(positive);
    const positiveDescStems = new Set(posDescToks);
    const positiveDescBigrams = bigrams(posDescToks);
    const negativeDescStems = tokenSet(negative);
    const categoryStems = tokenSet(route.category ?? '');
    const allPositiveStems = new Set<string>([
      ...idTokens,
      ...positiveDescStems,
      ...categoryStems,
      ...triggers.flatMap(item => [...item.stems]),
      ...capabilities.flatMap(item => [...item.stems]),
    ]);
    for (const stem of allPositiveStems) {
      df.set(stem, (df.get(stem) ?? 0) + 1);
    }

    const negativeTriggers = route.negativeTriggers.map(trigger => {
      const normalized = normalize(trigger);
      const rawTokens = normalized.split(/\s+/).filter(Boolean);
      const isOnlyQualified = rawTokens.includes('only');
      const hasQualifier = rawTokens.some(token => NEGATIVE_QUALIFIERS.has(token));
      const actionStems = [...new Set(
        rawTokens
          .filter(token =>
            (token.length > 1 || SHORT_TECHNICAL_TOKENS.has(token))
            && !NEGATIVE_FILLER_ONLY.has(token)
            && !NEGATIVE_QUALIFIERS.has(token),
          )
          .map(stemToken),
      )];
      const coreStems = [...new Set(
        rawTokens
          .filter(token =>
            (token.length > 1 || SHORT_TECHNICAL_TOKENS.has(token))
            && !NEGATIVE_GENERIC_VERBS.has(token)
            && !NEGATIVE_QUALIFIERS.has(token),
          )
          .map(stemToken),
      )];
      const foreignStems = coreStems.filter(stem => !allPositiveStems.has(stem));
      return { normalized, isOnlyQualified, hasQualifier, coreStems, foreignStems, actionStems };
    });

    return {
      route,
      normalizedId: normalize(route.id),
      idStems: new Set(idTokens),
      triggers,
      capabilities,
      positiveDescStems,
      positiveDescBigrams,
      negativeDescStems,
      categoryStems,
      negativeTriggers,
      allPositiveStems,
    };
  });

  const totalRoutes = Math.max(routes.length, 1);
  const idf = new Map<string, number>();
  for (const [stem, count] of df.entries()) {
    idf.set(stem, Math.log(1 + (totalRoutes - count + 0.5) / (count + 0.5)));
  }
  return { prepared, idf };
}

function idfWeight(stem: string, idf: Map<string, number>): number {
  return idf.get(stem) ?? 1.5;
}

function weightedOverlap(fieldStems: Set<string>, queryStems: Set<string>, idf: Map<string, number>): { ratio: number; matchedWeight: number; matchCount: number } {
  if (fieldStems.size === 0) return { ratio: 0, matchedWeight: 0, matchCount: 0 };
  let totalWeight = 0;
  let matchedWeight = 0;
  let matchCount = 0;
  for (const stem of fieldStems) {
    const weight = idfWeight(stem, idf);
    totalWeight += weight;
    if (queryStems.has(stem)) {
      matchedWeight += weight;
      matchCount += 1;
    }
  }
  return {
    ratio: totalWeight === 0 ? 0 : matchedWeight / totalWeight,
    matchedWeight,
    matchCount,
  };
}

function countIntersection(a: Set<string>, b: Set<string>): number {
  let hits = 0;
  for (const item of a) {
    if (b.has(item)) hits += 1;
  }
  return hits;
}

export function rankRoutes(prompt: string, routes: RouteDefinition[]): string[] {
  const normalizedFullPrompt = normalize(prompt);
  const { positiveText, negatedText } = splitNegatedClauses(prompt);
  const normalizedPositivePrompt = normalize(positiveText);
  const normalizedNegatedPrompt = normalize(negatedText);

  const rawPositiveStems = tokenSet(positiveText);
  const rawNegatedStems = tokenSet(negatedText);
  const purelyNegatedStems = new Set([...rawNegatedStems].filter(stem => !rawPositiveStems.has(stem)));

  const expandedPositiveText = expandPrompt(positiveText);
  const expandedPositiveTokens = tokenize(expandedPositiveText);
  const expandedPositiveStems = new Set(expandedPositiveTokens);
  const expandedPositiveBigrams = bigrams(expandedPositiveTokens);
  const rawFullHasOnly = /\bonly\b/.test(normalizedFullPrompt);

  const { prepared, idf } = prepareRoutes(routes);

  interface ScoredRoute {
    id: string;
    score: number;
    entry: PreparedRoute;
    hasExactTriggerMatch: boolean;
    hasIdMatch: boolean;
  }

  const scored: ScoredRoute[] = prepared.map((entry): ScoredRoute | null => {
    const { route } = entry;

    // 1. Exact negative-trigger word-boundary phrase exclusion (preserves strict contract semantics)
    const exactNegativeMatch = entry.negativeTriggers.some(neg =>
      neg.normalized.length > 0 && includesPhrase(normalizedFullPrompt, neg.normalized),
    );
    if (exactNegativeMatch) return null;

    // 2. Explicit route exclusion in negated clause (e.g., "do not route it to X", "no React", "not Kubernetes")
    if (normalizedNegatedPrompt) {
      if (includesPhrase(normalizedNegatedPrompt, entry.normalizedId)) {
        return null;
      }
      if (entry.idStems.size > 0 && [...entry.idStems].every(stem => purelyNegatedStems.has(stem))) {
        return null;
      }
    }

    // 3. Score positive fields
    let score = 0;
    let hasExactTriggerMatch = false;

    // Field A: triggers (reward distinct matched stems across triggers so multi-facet queries beat single-facet matches
    // without over-counting a single repeated brand token across triggers)
    const triggerScores: number[] = [];
    const matchedTriggerStems = new Set<string>();
    for (const trigger of entry.triggers) {
      let itemScore = 0;
      if (trigger.normalized.length > 0 && includesPhrase(normalizedPositivePrompt, trigger.normalized)) {
        hasExactTriggerMatch = true;
        itemScore += 100 + trigger.normalized.length;
      }
      const overlap = weightedOverlap(trigger.stems, expandedPositiveStems, idf);
      if (overlap.matchCount > 0) {
        itemScore += 24 * overlap.ratio + 7 * overlap.matchedWeight;
        for (const stem of trigger.stems) {
          if (expandedPositiveStems.has(stem)) matchedTriggerStems.add(stem);
        }
      }
      const bigramHits = countIntersection(trigger.bigrams, expandedPositiveBigrams);
      if (bigramHits > 0) itemScore += 18 * bigramHits;
      if (itemScore > 0) triggerScores.push(itemScore);
    }
    triggerScores.sort((a, b) => b - a);
    if (triggerScores.length > 0) {
      score += triggerScores[0];
      if (triggerScores.length > 1) score += 0.25 * triggerScores[1];
      if (triggerScores.length > 2) score += 0.1 * triggerScores[2];
    }
    if (matchedTriggerStems.size >= 3) {
      let distinctWeight = 0;
      for (const stem of matchedTriggerStems) distinctWeight += idfWeight(stem, idf);
      score += 2.5 * distinctWeight;
    }

    // Field B: capabilities (reward adjacent phrase/bigram matches more than scattered single tokens)
    const capScores: number[] = [];
    for (const capability of entry.capabilities) {
      let itemScore = 0;
      const exactCap = capability.normalized.length > 0 && includesPhrase(normalizedPositivePrompt, capability.normalized);
      if (exactCap) {
        itemScore += 55 + capability.normalized.length * 0.5;
      }
      const overlap = weightedOverlap(capability.stems, expandedPositiveStems, idf);
      const bigramHits = countIntersection(capability.bigrams, expandedPositiveBigrams);
      if (overlap.matchCount > 0) {
        const proximityFactor = exactCap || bigramHits > 0 || capability.stems.size <= 1 ? 1.0 : 0.45;
        itemScore += proximityFactor * (18 * overlap.ratio + 5 * overlap.matchedWeight);
      }
      if (bigramHits > 0) itemScore += 16 * bigramHits;
      if (itemScore > 0) capScores.push(itemScore);
    }
    capScores.sort((a, b) => b - a);
    if (capScores.length > 0) {
      score += capScores[0];
      if (capScores.length > 1) score += 0.25 * capScores[1];
    }

    // Field C: positive description (excluding "Do not use / NOT for" clauses)
    const descOverlap = weightedOverlap(entry.positiveDescStems, expandedPositiveStems, idf);
    if (descOverlap.matchCount > 0) {
      const saturated = descOverlap.matchedWeight / (descOverlap.matchedWeight + 4);
      score += 24 * saturated + 14 * descOverlap.ratio;
    }
    const descBigramHits = countIntersection(entry.positiveDescBigrams, expandedPositiveBigrams);
    if (descBigramHits > 0) score += Math.min(24, 8 * descBigramHits);

    // Field D: route ID / name tokens (against positive prompt stems + strong synonym stems)
    if (includesPhrase(normalizedPositivePrompt, entry.normalizedId)) {
      score += 45;
    }
    const idOverlap = weightedOverlap(entry.idStems, rawPositiveStems, idf);
    if (idOverlap.matchCount > 0) {
      score += 10 * idOverlap.matchedWeight;
    }
    const expandedIdOverlap = weightedOverlap(entry.idStems, expandedPositiveStems, idf);
    if (expandedIdOverlap.matchCount > idOverlap.matchCount) {
      score += 6 * (expandedIdOverlap.matchedWeight - idOverlap.matchedWeight);
    }

    // Field E: category gentle tie-breaker
    const categoryOverlap = weightedOverlap(entry.categoryStems, expandedPositiveStems, idf);
    if (categoryOverlap.matchCount > 0) {
      score += 3 * categoryOverlap.matchedWeight;
    }

    // 4. Semantic negative-trigger gating & penalty (evaluated ONLY on positive intent, never negated clauses!)
    if (!hasExactTriggerMatch) {
      for (const neg of entry.negativeTriggers) {
        if (neg.coreStems.length === 0 && neg.actionStems.length === 0) continue;

        // Type A: Foreign-domain negative trigger (contains high-IDF domain terms outside this route's positive vocabulary)
        // Verb choice does not matter for cross-domain exclusions (e.g., "write a Python service" vs "spin up a Python microservice").
        const hasForeignDomain = neg.foreignStems.length > 0
          && Math.max(...neg.foreignStems.map(stem => idfWeight(stem, idf))) >= 2.2;
        const stemsToCheck = hasForeignDomain && neg.coreStems.length > 0 ? neg.coreStems : neg.actionStems;
        if (stemsToCheck.length === 0) continue;

        const rawHits = stemsToCheck.filter(stem => rawPositiveStems.has(stem));
        const expandedHits = stemsToCheck.filter(stem => expandedPositiveStems.has(stem));
        const allRawMatched = rawHits.length === stemsToCheck.length;
        const allExpandedMatched = expandedHits.length === stemsToCheck.length;

        if (!allRawMatched && !allExpandedMatched) continue;

        const maxHitIdf = Math.max(...expandedHits.map(stem => idfWeight(stem, idf)));

        if (neg.isOnlyQualified) {
          // e.g. "review only", "deploy only to Vercel", "CSS-only styling"
          if (rawFullHasOnly || (allRawMatched && score < 40)) {
            return null;
          }
          if (allRawMatched) score *= 0.35;
          continue;
        }

        if (neg.hasQualifier) {
          // Contextual boundary (e.g. "write general Python code", "write a conventional Playwright test", "call an existing MCP tool")
          if (hasForeignDomain && stemsToCheck.length >= 2) {
            // Foreign domain explicitly excluded (e.g., Playwright test on agent-browser)
            if (score < 75) return null;
            score *= 0.3;
          } else if (stemsToCheck.length >= 2 && allRawMatched && score < 65) {
            return null;
          } else if (stemsToCheck.length >= 2 && score < 55) {
            return null;
          }
          continue;
        }

        // Unqualified cross-domain or action-contrast negative trigger
        if (stemsToCheck.length >= 2 || maxHitIdf >= 2.8) {
          return null;
        }
      }

      // Exclude routes whose primary triggers or high-IDF defining terms are explicitly negated in the prompt
      if (purelyNegatedStems.size > 0) {
        const negatedTriggerHits = entry.triggers.some(trigger => {
          if (trigger.stems.size === 0) return false;
          const purelyCount = [...trigger.stems].filter(stem => purelyNegatedStems.has(stem)).length;
          if (purelyCount === 0) return false;
          const negatedClauseCount = [...trigger.stems].filter(stem => rawNegatedStems.has(stem)).length;
          if (purelyCount === trigger.stems.size) return true;
          // At least one purely-negated contrastive verb/term plus >= 2 trigger stems in the negated clause (e.g. "without building a new server")
          if (negatedClauseCount >= 2) return true;
          return [...trigger.stems].some(stem => purelyNegatedStems.has(stem) && idfWeight(stem, idf) >= 2.9);
        });
        const negatedCapHits = entry.capabilities.some(cap =>
          cap.stems.size > 0 && [...cap.stems].every(stem => purelyNegatedStems.has(stem)),
        );
        if (negatedTriggerHits || negatedCapHits) {
          return null;
        }
      }
    }

    return {
      id: route.id,
      score,
      entry,
      hasExactTriggerMatch,
      hasIdMatch: idOverlap.matchCount > 0 || includesPhrase(normalizedPositivePrompt, entry.normalizedId),
    };
  })
    .filter((result): result is ScoredRoute => result !== null && Number.isFinite(result.score) && result.score > 0)
    .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id));

  if (scored.length === 0) return [];
  const top = scored[0];
  const topDirectExcludedNegs = top.entry.negativeTriggers.filter(neg => !neg.hasQualifier && neg.coreStems.length > 0);
  const minScore = Math.max(8, top.score * 0.22);

  return scored
    .filter((result, index) => {
      if (index === 0) return true;
      if (result.score < minScore) return false;
      // Symmetric negative-boundary suppression: if the dominant top-1 skill has an unqualified
      // negative trigger targeting a sibling skill's exact identity, and that sibling has neither an
      // exact trigger match nor an explicit ID mention in the prompt, suppress weak lexical spillover.
      if (
        top.score >= result.score * 1.8
        && !result.hasExactTriggerMatch
        && !result.hasIdMatch
        && result.entry.idStems.size > 0
        && topDirectExcludedNegs.some(neg =>
          neg.coreStems.every(stem => result.entry.idStems.has(stem)),
        )
      ) {
        return false;
      }
      return true;
    })
    .map(result => result.id);
}

export function buildFixtures(routes: RouteDefinition[]): RoutingFixtures {
  const routeMap = new Map(routes.map(route => [route.id, route]));
  const topLevelMap = new Map(routes.map(route => [route.id.split('/')[0], route]));
  return {
    schema_version: '1.0.0',
    cases: routes.map((route, index) => {
      if (route.triggers.length < 3 || route.negativeTriggers.length < 2) {
        throw new Error(`${route.id}: routing evaluation needs at least 3 triggers and 2 negative triggers`);
      }
      const coordinate = route.coordinatesWith
        .map(id => routeMap.get(id) ?? topLevelMap.get(id))
        .find(candidate => candidate && candidate.id !== route.id)
        ?? routes[(index + 1) % routes.length];
      return {
        id: route.id,
        positive: route.triggers.slice(0, 3).map(trigger => `Use ${route.id} to handle this request: ${trigger}.`),
        negative: route.negativeTriggers.slice(0, 2).map(trigger => `This request is ${trigger}; do not route it to ${route.id}.`),
        overlap: {
          prompt: `Coordinate ${route.triggers[0]} with ${coordinate.triggers[0]}.`,
          expected_top3: [route.id, coordinate.id],
        },
      };
    }),
  };
}

export function evaluateFixtures(fixtures: RoutingFixtures, routes: RouteDefinition[]): RoutingMetrics {
  let positiveTotal = 0;
  let top1Hits = 0;
  let top3Hits = 0;
  let negativeViolations = 0;
  const failures: string[] = [];
  for (const fixture of fixtures.cases) {
    for (const prompt of fixture.positive) {
      const ranked = rankRoutes(prompt, routes);
      positiveTotal += 1;
      if (ranked[0] === fixture.id) top1Hits += 1;
      else failures.push(`[contract] ${fixture.id}: positive top-1 was ${ranked[0] ?? '<none>'}`);
      if (ranked.slice(0, 3).includes(fixture.id)) top3Hits += 1;
      else failures.push(`[contract] ${fixture.id}: missing from positive top-3`);
    }
    for (const prompt of fixture.negative) {
      if (rankRoutes(prompt, routes).slice(0, 3).includes(fixture.id)) {
        negativeViolations += 1;
        failures.push(`[contract] ${fixture.id}: negative-trigger violation`);
      }
    }
    const overlapRanked = rankRoutes(fixture.overlap.prompt, routes).slice(0, 3);
    for (const expected of fixture.overlap.expected_top3) {
      positiveTotal += 1;
      if (overlapRanked.includes(expected)) top3Hits += 1;
      else failures.push(`[contract] ${fixture.id}: overlap missing ${expected} from top-3 (got ${overlapRanked.join(', ')})`);
    }
  }
  return {
    top1: fixtures.cases.length === 0 ? 0 : top1Hits / (fixtures.cases.length * 3),
    top3: positiveTotal === 0 ? 0 : top3Hits / positiveTotal,
    negativeViolations,
    failures,
  };
}

export function loadRealisticSuite(filePath = REALISTIC_FIXTURES): RealisticRoutingSuite {
  if (!existsSync(filePath)) {
    throw new Error(`Realistic routing benchmark missing: ${filePath}`);
  }
  const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as RealisticRoutingSuite;
  if (parsed.schema_version !== '1.0.0' || !Array.isArray(parsed.cases)) {
    throw new Error('Realistic routing benchmark has invalid schema');
  }
  if (parsed.cases.length < MIN_REALISTIC_CASES) {
    throw new Error(`Realistic routing benchmark requires at least ${MIN_REALISTIC_CASES} cases, found ${parsed.cases.length}`);
  }
  return parsed;
}

export function evaluateRealisticSuite(suite: RealisticRoutingSuite, routes: RouteDefinition[]): RealisticRoutingMetrics {
  const routeMap = new Map(routes.map(route => [route.id, route]));
  let top1Hits = 0;
  let top1Total = 0;
  let top3Hits = 0;
  let top3Total = 0;
  let negativeViolations = 0;
  const failures: string[] = [];
  const hygieneViolations: string[] = [];
  const byCategory: RealisticRoutingMetrics['byCategory'] = {};
  const seenIds = new Set<string>();

  for (const item of suite.cases) {
    if (seenIds.has(item.id)) hygieneViolations.push(`Duplicate realistic case id: ${item.id}`);
    seenIds.add(item.id);

    const bucket = byCategory[item.category] ?? {
      cases: 0,
      top1Hits: 0,
      top1Total: 0,
      top3Hits: 0,
      top3Total: 0,
      negativeViolations: 0,
    };
    bucket.cases += 1;
    byCategory[item.category] = bucket;

    const expectedAll = new Set<string>([...(item.expected_top1 ?? []), ...(item.expected_top3 ?? [])]);
    const normalizedPrompt = normalize(item.prompt);

    for (const expectedId of expectedAll) {
      const route = routeMap.get(expectedId);
      if (!route) {
        hygieneViolations.push(`${item.id}: unknown expected route id ${expectedId}`);
        continue;
      }
      const normId = normalize(expectedId);
      if (new RegExp(`\\b${normId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(normalizedPrompt)) {
        hygieneViolations.push(`${item.id}: prompt leaks route.id "${expectedId}"`);
      }
      for (const trigger of route.triggers) {
        const normTrigger = normalize(trigger);
        if (normTrigger.length > 0 && new RegExp(`\\b${normTrigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(normalizedPrompt)) {
          hygieneViolations.push(`${item.id}: prompt copies trigger "${trigger}" verbatim for ${expectedId}`);
        }
      }
    }

    for (const forbiddenId of item.forbidden_top3 ?? []) {
      if (!routeMap.has(forbiddenId)) {
        hygieneViolations.push(`${item.id}: unknown forbidden route id ${forbiddenId}`);
      }
    }

    const ranked = rankRoutes(item.prompt, routes);
    const top3 = ranked.slice(0, 3);

    if (item.expected_top1 && item.expected_top1.length > 0) {
      top1Total += 1;
      bucket.top1Total += 1;
      if (ranked[0] && item.expected_top1.includes(ranked[0])) {
        top1Hits += 1;
        bucket.top1Hits += 1;
      } else {
        failures.push(`[realistic:${item.category}] ${item.id}: expected top-1 in [${item.expected_top1.join(', ')}], got ${ranked[0] ?? '<none>'} (top-3: ${top3.join(', ')})`);
      }
    }

    for (const expected of item.expected_top3 ?? []) {
      top3Total += 1;
      bucket.top3Total += 1;
      if (top3.includes(expected)) {
        top3Hits += 1;
        bucket.top3Hits += 1;
      } else {
        failures.push(`[realistic:${item.category}] ${item.id}: missing ${expected} from top-3 (got ${top3.join(', ') || '<none>'})`);
      }
    }

    for (const forbidden of item.forbidden_top3 ?? []) {
      if (top3.includes(forbidden)) {
        negativeViolations += 1;
        bucket.negativeViolations += 1;
        failures.push(`[realistic:${item.category}] ${item.id}: forbidden route ${forbidden} appeared in top-3 (${top3.join(', ')})`);
      }
    }
  }

  return {
    caseCount: suite.cases.length,
    top1Hits,
    top1Total,
    top3Hits,
    top3Total,
    top1: top1Total === 0 ? 1 : top1Hits / top1Total,
    top3: top3Total === 0 ? 1 : top3Hits / top3Total,
    negativeViolations,
    failures,
    hygieneViolations,
    byCategory,
  };
}

export function main(args = process.argv.slice(2)): 0 | 1 | 2 {
  const update = args.length === 1 && args[0] === '--update';
  if (args.length > (update ? 1 : 0)) {
    console.error('Usage: node --import tsx .agent/scripts/routing-eval.ts [--update]');
    return 2;
  }
  try {
    const routes = definitions();
    if (routes.length !== EXPECTED_DESCRIPTORS) throw new Error(`Expected ${EXPECTED_DESCRIPTORS} descriptors, found ${routes.length}`);
    const generated = buildFixtures(routes);
    const serialized = `${JSON.stringify(generated, null, 2)}\n`;
    if (update) {
      mkdirSync(dirname(FIXTURES), { recursive: true });
      writeFileSync(FIXTURES, serialized, 'utf8');
    } else {
      if (!existsSync(FIXTURES)) throw new Error('Routing fixtures are missing; run with --update');
      if (normalizeNewlines(readFileSync(FIXTURES, 'utf8')) !== serialized) {
        console.error('Routing fixtures are stale; run with --update');
        return 1;
      }
    }

    const contractMetrics = evaluateFixtures(generated, routes);
    const realisticSuite = loadRealisticSuite();
    const realisticMetrics = evaluateRealisticSuite(realisticSuite, routes);

    for (const violation of realisticMetrics.hygieneViolations) console.error(`[hygiene] ${violation}`);
    for (const failure of contractMetrics.failures) console.error(failure);
    for (const failure of realisticMetrics.failures) console.error(failure);

    console.log(
      `Contract coverage (${routes.length} descriptors): `
      + `top-1 ${(contractMetrics.top1 * 100).toFixed(2)}%, `
      + `top-3 ${(contractMetrics.top3 * 100).toFixed(2)}%, `
      + `negative violations ${contractMetrics.negativeViolations}.`,
    );
    console.log(
      `Realistic benchmark (${realisticMetrics.caseCount} cases): `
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
    console.log(`Realistic breakdown: ${breakdown}`);

    const contractPass = contractMetrics.top1 >= CONTRACT_TOP1_THRESHOLD
      && contractMetrics.top3 >= CONTRACT_TOP3_THRESHOLD
      && contractMetrics.negativeViolations === 0;
    const realisticPass = realisticMetrics.hygieneViolations.length === 0
      && realisticMetrics.top1 >= REALISTIC_TOP1_THRESHOLD
      && realisticMetrics.top3 >= REALISTIC_TOP3_THRESHOLD
      && realisticMetrics.negativeViolations === 0;

    return contractPass && realisticPass ? 0 : 1;
  } catch (error: unknown) {
    console.error(`Routing eval error: ${error instanceof Error ? error.message : String(error)}`);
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
