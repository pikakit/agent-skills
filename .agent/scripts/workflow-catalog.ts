import type { SkillRoute, WorkflowSpec } from './utils/workflow-contract.ts';

const required = (id: string, phases: string[], capabilities: string[], entrypoint?: string): SkillRoute => ({
  id, phases, capabilities, ...(entrypoint ? { entrypoint } : {}),
});

const conditional = (
  id: string,
  phases: string[],
  capabilities: string[],
  when: string[],
  entrypoint?: string,
): SkillRoute => ({ id, phases, capabilities, when, ...(entrypoint ? { entrypoint } : {}) });

const checker = (phases = ['verify']): SkillRoute => conditional(
  'problem-checker', phases, ['diagnostic classification'], ['language=typescript'], 'check',
);

const learning = (): SkillRoute => conditional(
  'knowledge-compiler', ['complete'], ['evidence capture', 'secret prefilter'],
  ['verified_lesson=true'], 'secret-scan',
);

interface Definition extends Omit<WorkflowSpec, 'metadata'> {
  id: string;
  description: string;
  chain?: string;
  risk: 'critical' | 'high' | 'standard';
  triggers: string[];
  negative: string[];
  required: SkillRoute[];
  conditional?: SkillRoute[];
  sideEffects: string[];
  network?: 'deny_by_default' | 'allow_declared';
  timeout?: number;
  gates?: string[];
  captureLearning?: boolean;
}

function define(input: Definition): WorkflowSpec {
  return {
    title: input.title,
    purpose: input.purpose,
    phases: input.phases,
    completion: input.completion,
    metadata: {
      id: input.id,
      schema_version: '2.0.0',
      version: '4.0.0',
      description: input.description,
      ...(input.chain ? { chain: input.chain } : {}),
      risk_tier: input.risk,
      triggers: input.triggers,
      negative_triggers: input.negative,
      platforms: ['windows', 'linux', 'macos'],
      network_policy: input.network ?? 'deny_by_default',
      timeout_minutes: input.timeout ?? 30,
      side_effects: input.sideEffects,
      skills: {
        required: input.required,
        conditional: [...(input.conditional ?? []), ...(input.captureLearning === false ? [] : [learning()])],
      },
      gates: input.gates ?? ['scope', 'verification', 'completion'],
      last_reviewed: '2026-09-28',
    },
  };
}

export const WORKFLOW_CATALOG: WorkflowSpec[] = [
  define({
    id: 'api', title: '/api - API Development', chain: 'api-development', risk: 'high',
    description: 'Design, implement, secure, and verify an API through explicit contract, data, and test gates.',
    triggers: ['build an API', 'design a REST service', 'implement a GraphQL backend'],
    negative: ['review an existing codebase only', 'deploy an existing release'], sideEffects: ['read', 'write', 'process'],
    required: [required('api-architect', ['design'], ['contract design']), required('data-modeler', ['design'], ['data-modeling']), required('test-architect', ['verify'], ['map risks to test layers']), required('security-scanner', ['secure'], ['risk-triage'])],
    conditional: [conditional('nodejs-pro', ['implement'], ['service-architecture'], ['runtime=node']), conditional('python-pro', ['implement'], ['service-architecture'], ['runtime=python']), conditional('auth-patterns', ['secure'], ['authentication-design'], ['auth=true']), checker()],
    purpose: 'Produce an evidence-backed API contract and implementation without assuming a framework, ORM, authentication model, or coverage target.',
    phases: [{ name: 'scope', objective: 'Confirm consumers, compatibility, data ownership, and acceptance evidence.', skills: [] }, { name: 'design', objective: 'Define the API contract and data model before implementation.', skills: ['api-architect', 'data-modeler'] }, { name: 'implement', objective: 'Load only the runtime skill matching the detected project.', skills: [] }, { name: 'secure', objective: 'Review authorization, input boundaries, secrets, and abuse controls.', skills: ['security-scanner'] }, { name: 'verify', objective: 'Run project-provided checks and risk-mapped tests.', skills: ['test-architect'] }, { name: 'complete', objective: 'Report evidence and capture only verified reusable knowledge.', skills: [] }],
    completion: ['Contract and implementation agree.', 'Required security and test gates pass.', 'Skipped optional tooling is reported as not_configured.'],
  }),
  define({
    id: 'autopilot', title: '/autopilot - Multi-Workstream Orchestration', chain: 'build-web-app', risk: 'high',
    description: 'Coordinate multiple independent workstreams with explicit routing, ownership, integration, and verification.',
    triggers: ['run a multi-agent implementation', 'coordinate several workstreams', 'execute a complex plan autonomously'],
    negative: ['make one small edit', 'provide analysis without implementation'], sideEffects: ['read', 'write', 'process'], timeout: 120,
    required: [required('lifecycle-orchestrator', ['plan', 'execute', 'integrate'], ['phase orchestration']), required('smart-router', ['route'], ['skill selection']), required('project-planner', ['plan'], ['dependency mapping']), required('execution-reporter', ['execute', 'complete'], ['progress reporting'])],
    conditional: [conditional('studio', ['design'], ['design recommendation'], ['has_ui=true'], 'search'), checker()],
    purpose: 'Orchestrate parallelizable work while keeping skill selection, file ownership, integration order, and final evidence explicit.',
    phases: [{ name: 'route', objective: 'Resolve domain skills from the project and request context.', skills: ['smart-router'] }, { name: 'plan', objective: 'Split work by ownership and dependency boundaries.', skills: ['lifecycle-orchestrator', 'project-planner'] }, { name: 'design', objective: 'Generate design guidance only for user-facing interfaces.', skills: [] }, { name: 'execute', objective: 'Run independent workstreams with bounded scope and status reporting.', skills: ['execution-reporter'] }, { name: 'integrate', objective: 'Merge results in dependency order and resolve conflicts deliberately.', skills: ['lifecycle-orchestrator'] }, { name: 'verify', objective: 'Run repository gates after integration.', skills: [] }, { name: 'complete', objective: 'Report every selected, skipped, failed, or unresolved route.', skills: ['execution-reporter'] }],
    completion: ['Every workstream has an owner and evidence.', 'Integration checks pass.', 'No unresolved required route remains.'],
  }),
  define({
    id: 'build', title: '/build - Application Build', chain: 'build-web-app', risk: 'high',
    description: 'Plan and implement an application by routing only the frontend, backend, data, and design skills that apply.',
    triggers: ['build an application', 'implement this product plan', 'create a full-stack feature'],
    negative: ['review code without changing it', 'deploy an existing build'], sideEffects: ['read', 'write', 'process'], timeout: 90,
    required: [required('lifecycle-orchestrator', ['plan', 'implement'], ['phase orchestration']), required('project-planner', ['plan'], ['task decomposition']), required('smart-router', ['route'], ['skill selection']), required('code-craft', ['implement'], ['scope implementation changes']), required('test-architect', ['verify'], ['map risks to test layers'])],
    conditional: [conditional('studio', ['design'], ['design recommendation'], ['has_ui=true'], 'search'), conditional('design-system', ['design'], ['define accessible tokens'], ['has_ui=true']), conditional('react-pro', ['implement'], ['design component boundaries'], ['framework=react']), conditional('nextjs-pro', ['implement'], ['select rendering and caching boundaries'], ['framework=nextjs']), conditional('tailwind-kit', ['implement'], ['compose maintainable utilities'], ['styling=tailwind']), conditional('api-architect', ['implement'], ['contract design'], ['has_api=true']), conditional('data-modeler', ['implement'], ['data-modeling'], ['has_database=true']), conditional('nodejs-pro', ['implement'], ['service-architecture'], ['runtime=node']), conditional('python-pro', ['implement'], ['service-architecture'], ['runtime=python']), checker()],
    purpose: 'Build from an approved scope while avoiding nonexistent scaffold skills, framework assumptions, and silent validation gaps.',
    phases: [{ name: 'route', objective: 'Detect the actual stack and select only compatible domain skills.', skills: ['smart-router'] }, { name: 'plan', objective: 'Define boundaries, dependencies, ownership, and acceptance tests.', skills: ['lifecycle-orchestrator', 'project-planner'] }, { name: 'design', objective: 'Create evidence-backed design guidance when a UI exists.', skills: [] }, { name: 'implement', objective: 'Apply minimal changes using selected stack skills.', skills: ['code-craft'] }, { name: 'verify', objective: 'Run applicable project checks and preview readiness checks.', skills: ['test-architect'] }, { name: 'complete', objective: 'Report results, skips, and remaining risk.', skills: [] }],
    completion: ['Requested behavior is implemented.', 'Applicable checks pass.', 'Preview readiness is claimed only when observed.'],
  }),
  define({
    id: 'chronicle', title: '/chronicle - Documentation', risk: 'standard',
    description: 'Generate or update project documentation from repository evidence and validate links, claims, and examples.',
    triggers: ['write project documentation', 'generate a README', 'record an architecture decision'],
    negative: ['write marketing copy only', 'change application behavior'], sideEffects: ['read', 'write', 'process'],
    required: [required('doc-templates', ['author'], ['README structure'])],
    conditional: [conditional('knowledge-linter', ['verify'], ['link integrity review'], ['artifact=knowledge'], 'lint'), conditional('copywriting', ['author'], ['claim review'], ['audience=public']), conditional('api-architect', ['author'], ['contract design'], ['document=api']), conditional('system-design', ['author'], ['architecture decision records'], ['document=adr']), checker(['verify'])],
    purpose: 'Write documentation that is traceable to source and executable examples, without inventing APIs, metrics, or guarantees.',
    phases: [{ name: 'scope', objective: 'Identify audience, document type, source evidence, and ownership.', skills: [] }, { name: 'author', objective: 'Apply the matching template and domain contract.', skills: ['doc-templates'] }, { name: 'verify', objective: 'Run applicable project checks; use knowledge-linter only for artifacts inside .agent/knowledge.', skills: [] }, { name: 'complete', objective: 'List generated files and unresolved evidence gaps.', skills: [] }],
    completion: ['Every material claim has repository evidence.', 'Links and examples validate.', 'Generated files are listed explicitly.'],
  }),
  define({
    id: 'cook', title: '/cook - Focused Implementation', chain: 'build-web-app', risk: 'high',
    description: 'Implement a bounded coding task using existing project patterns and the smallest applicable specialist skill set.',
    triggers: ['implement this small task', 'make this targeted code change', 'apply this approved plan step'],
    negative: ['design an entire system', 'perform review without edits'], sideEffects: ['read', 'write', 'process'],
    required: [required('code-craft', ['implement'], ['scope implementation changes']), required('smart-router', ['route'], ['skill selection'])],
    conditional: [conditional('test-architect', ['verify'], ['set test exit gates'], ['tests=true']), checker()],
    purpose: 'Deliver a focused change without expanding scope or loading unrelated domain guidance.',
    phases: [{ name: 'scope', objective: 'Confirm exact files, behavior, constraints, and acceptance evidence.', skills: [] }, { name: 'route', objective: 'Select the smallest domain skill set that matches the task.', skills: ['smart-router'] }, { name: 'implement', objective: 'Make the minimal coherent change.', skills: ['code-craft'] }, { name: 'verify', objective: 'Run the narrowest sufficient checks.', skills: [] }, { name: 'complete', objective: 'Report changed behavior and residual risk.', skills: [] }],
    completion: ['The requested behavior is complete.', 'No unrelated refactor is included.', 'Applicable validation passes.'],
  }),
  define({
    id: 'diagnose', title: '/diagnose - Root Cause Analysis', chain: 'debug-complex', risk: 'standard',
    description: 'Diagnose a failure with ranked hypotheses, reproducible evidence, and a verified root cause before proposing changes.',
    triggers: ['diagnose this failure', 'find the root cause', 'explain why this bug occurs'],
    negative: ['apply a known fix immediately', 'review the whole repository'], sideEffects: ['read', 'process'],
    required: [required('debug-pro', ['hypothesize', 'investigate', 'verify'], ['form falsifiable hypotheses'])],
    conditional: [conditional('observability', ['investigate'], ['signal verification'], ['scope=production']), conditional('code-review', ['investigate'], ['identify actionable defects'], ['scope=code']), conditional('test-architect', ['verify'], ['define deterministic fixtures'], ['tests=true']), checker()],
    purpose: 'Separate symptom, hypothesis, evidence, root cause, and prevention so operational errors are never mislabeled as clean results.',
    phases: [{ name: 'reproduce', objective: 'Capture the smallest deterministic reproduction and environment.', skills: [] }, { name: 'hypothesize', objective: 'Rank falsifiable causes and define disconfirming evidence.', skills: ['debug-pro'] }, { name: 'investigate', objective: 'Collect evidence without changing unrelated state.', skills: ['debug-pro'] }, { name: 'verify', objective: 'Confirm the root cause and a prevention test.', skills: ['debug-pro'] }, { name: 'complete', objective: 'Report evidence and distinguish facts from inference.', skills: [] }],
    completion: ['The failure is reproducible or explicitly marked intermittent.', 'Root cause has confirming evidence.', 'No fix is claimed without a verification path.'],
  }),
  define({
    id: 'fix', title: '/fix - Targeted Remediation', chain: 'debug-complex', risk: 'high',
    description: 'Apply a minimal fix to a reproduced defect and prove the patch does not introduce a known regression.',
    triggers: ['fix this reproduced bug', 'repair this failing test', 'resolve this compiler error'],
    negative: ['investigate an unknown symptom only', 'redesign the whole system'], sideEffects: ['read', 'write', 'process'],
    required: [required('debug-pro', ['confirm', 'verify'], ['trace failures to origin']), required('code-craft', ['patch'], ['scope implementation changes']), required('test-architect', ['verify'], ['set test exit gates'])],
    conditional: [checker()],
    purpose: 'Patch a confirmed root cause with a bounded diff, regression evidence, and no repository-wide rollback.',
    phases: [{ name: 'confirm', objective: 'Confirm reproduction, root cause, and expected behavior.', skills: ['debug-pro'] }, { name: 'patch', objective: 'Change only files required by the fix.', skills: ['code-craft'] }, { name: 'verify', objective: 'Run the regression test and relevant surrounding checks.', skills: ['debug-pro', 'test-architect'] }, { name: 'complete', objective: 'Report the fix, evidence, and any remaining exposure.', skills: [] }],
    completion: ['The original reproduction now passes.', 'No new diagnostic fingerprint appears.', 'Rollback uses owned-file snapshots only.'],
  }),
  define({
    id: 'game', title: '/game - Game Development', risk: 'high',
    description: 'Design and implement a game by routing platform, dimension, multiplayer, art, audio, and performance guidance explicitly.',
    triggers: ['build a game', 'implement a game mechanic', 'create a multiplayer game prototype'],
    negative: ['build a standard web application', 'generate a standalone image only'], sideEffects: ['read', 'write', 'process'], timeout: 90,
    required: [required('game-development', ['design', 'implement', 'verify'], ['game architecture routing']), required('test-architect', ['verify'], ['map risks to test layers'])],
    conditional: [conditional('game-development/game-design', ['design'], ['core loop definition'], ['game_design=true']), conditional('game-development/2d-games', ['implement'], ['fixed-step 2D physics'], ['dimension=2d']), conditional('game-development/3d-games', ['implement'], ['PBR material setup'], ['dimension=3d']), conditional('game-development/mobile-games', ['implement'], ['thermal throttling prevention'], ['platform=mobile']), conditional('game-development/web-games', ['implement'], ['WebGL/WebGPU pipeline setup'], ['platform=web']), conditional('game-development/pc-games', ['implement'], ['multi-platform input mapping'], ['platform=pc']), conditional('game-development/vr-ar', ['implement'], ['comfort vignette implementation'], ['platform=vr']), conditional('game-development/multiplayer', ['implement'], ['authoritative game loop'], ['multiplayer=true']), conditional('game-development/game-art', ['assets'], ['art style guides'], ['assets=art']), conditional('game-development/game-audio', ['assets'], ['audio channel prioritization'], ['assets=audio']), conditional('perf-optimizer', ['verify'], ['establish performance baselines'], ['performance=true']), checker()],
    purpose: 'Keep the game loop and platform constraints primary while loading subsystem guidance only when the feature requires it.',
    phases: [{ name: 'scope', objective: 'Define platform, dimension, core loop, performance budget, and test surface.', skills: [] }, { name: 'design', objective: 'Specify mechanics and architecture before asset production.', skills: ['game-development'] }, { name: 'implement', objective: 'Load the exact platform and subsystem skills selected by context.', skills: ['game-development'] }, { name: 'assets', objective: 'Create art or audio pipelines only when requested.', skills: [] }, { name: 'verify', objective: 'Test deterministic gameplay and measured budgets.', skills: ['test-architect'] }, { name: 'complete', objective: 'Report playable behavior, measurements, and unsupported platforms.', skills: [] }],
    completion: ['The core loop is playable and deterministic where required.', 'Selected platform constraints are verified.', 'Performance claims include measurements.'],
  }),
  define({
    id: 'inspect', title: '/inspect - Code Review', chain: 'security-audit', risk: 'standard',
    description: 'Review code for actionable correctness, security, maintainability, and test risks without mutating the workspace.',
    triggers: ['review this code', 'inspect this pull request', 'audit this implementation'],
    negative: ['apply fixes automatically', 'deploy the reviewed code'], sideEffects: ['read', 'process'],
    required: [required('code-review', ['review'], ['identify actionable defects']), required('security-scanner', ['security'], ['source-review'])],
    conditional: [conditional('test-architect', ['coverage'], ['map risks to test layers'], ['tests=true']), conditional('knowledge-graph', ['impact'], ['impact analysis'], ['scope=cross-module']), checker(['verify'])],
    purpose: 'Produce findings-first review evidence without destructive cleanup, invented pass claims, or unrelated edits.',
    phases: [{ name: 'scope', objective: 'Identify review base, changed files, invariants, and risk level.', skills: [] }, { name: 'review', objective: 'Find reproducible correctness and maintainability defects.', skills: ['code-review'] }, { name: 'security', objective: 'Review trust boundaries and vulnerable data flows.', skills: ['security-scanner'] }, { name: 'coverage', objective: 'Assess missing tests when test context exists.', skills: [] }, { name: 'impact', objective: 'Trace cross-module effects only for broad changes.', skills: [] }, { name: 'verify', objective: 'Run read-only checks needed to substantiate findings.', skills: [] }, { name: 'complete', objective: 'Return severity-ordered findings and residual risk.', skills: [] }],
    completion: ['Every finding names concrete evidence.', 'No workspace cleanup or source mutation occurs.', 'No-issue reports state remaining test gaps.'],
  }),
  define({
    id: 'knowledge', title: '/knowledge - Knowledge Maintenance', chain: 'knowledge-management', risk: 'high',
    description: 'Capture, compile, query, and lint project knowledge while preserving evidence, provenance, and secret boundaries.',
    triggers: ['capture a verified lesson', 'compile project knowledge', 'check knowledge health'],
    negative: ['record an unverified hypothesis', 'write general documentation only'], sideEffects: ['read', 'write', 'process'], captureLearning: false,
    required: [required('knowledge-compiler', ['ingest', 'promote', 'compile', 'query'], ['evidence capture', 'gated promotion', 'deterministic compilation', 'contextual retrieval'], 'knowledge')],
    conditional: [conditional('knowledge-linter', ['lint'], ['staleness detection'], ['operation=lint'], 'lint'), conditional('skill-generator', ['generate'], ['skill package design'], ['operation=generate-skill'])],
    purpose: 'Store only verified, redacted, traceable knowledge and keep index or lint failures visible.',
    phases: [{ name: 'scope', objective: 'Select ingest, promote, compile, query, context, lint, status, or skill-generation mode.', skills: [] }, { name: 'ingest', objective: 'Capture schema-valid immutable evidence and signals; writes require explicit apply.', skills: ['knowledge-compiler'] }, { name: 'promote', objective: 'Promote only verified signals through the target-kind evidence gate.', skills: ['knowledge-compiler'] }, { name: 'compile', objective: 'Build deterministic catalog, graph, and lexical artifacts from Markdown sources.', skills: ['knowledge-compiler'] }, { name: 'query', objective: 'Query validated IDE context or build a byte-bounded context pack without changing state.', skills: ['knowledge-compiler'] }, { name: 'lint', objective: 'Check schema, freshness, links, contradictions, evidence, and generated-artifact drift.', skills: [] }, { name: 'generate', objective: 'Create a skill only from stable reusable knowledge.', skills: [] }, { name: 'complete', objective: 'Report exact artifacts, exclusions, and unresolved conflicts.', skills: [] }],
    completion: ['Every durable statement has evidence.', 'Secret scanning precedes writes.', 'Indexes, links, schemas, and generated artifacts remain valid.'],
  }),
  define({
    id: 'launch', title: '/launch - Production Release', chain: 'deploy-production', risk: 'critical',
    description: 'Release a verified artifact through an explicitly selected provider with recorded health evidence and rollback identity.',
    triggers: ['deploy this release', 'promote this build to production', 'run the production release workflow'],
    negative: ['start a local preview', 'design a deployment pipeline only'], sideEffects: ['read', 'process', 'network', 'deploy'], network: 'allow_declared', timeout: 60,
    gates: ['scope', 'preflight', 'security', 'readiness', 'verification', 'completion'],
    required: [required('cicd-pipeline', ['preflight', 'deploy', 'rollback'], ['release-gating']), required('git-workflow', ['preflight'], ['branch-management']), required('security-scanner', ['security'], ['risk-triage']), required('server-ops', ['readiness', 'rollback'], ['service lifecycle planning'])],
    conditional: [conditional('vercel-deploy', ['deploy', 'rollback'], ['production-promotion'], ['provider=vercel']), conditional('gitops', ['deploy', 'rollback'], ['environment-promotion'], ['provider=gitops']), checker(['preflight'])],
    purpose: 'Fail closed unless the target, artifact, provider capability, health contract, and rollback deployment ID are known.',
    phases: [{ name: 'scope', objective: 'Resolve environment, provider, immutable artifact, owner, and maintenance constraints.', skills: [] }, { name: 'preflight', objective: 'Require a clean release input and all project release gates.', skills: ['cicd-pipeline', 'git-workflow'] }, { name: 'security', objective: 'Run applicable security and secret checks.', skills: ['security-scanner'] }, { name: 'deploy', objective: 'Use only an installed provider adapter and record deployment identity.', skills: ['cicd-pipeline'] }, { name: 'readiness', objective: 'Probe declared health endpoints, not assumed paths.', skills: ['server-ops'] }, { name: 'rollback', objective: 'Rollback only the recorded deployment when readiness fails.', skills: ['cicd-pipeline', 'server-ops'] }, { name: 'complete', objective: 'Report provider evidence without claiming generic zero downtime.', skills: [] }],
    completion: ['Artifact and deployment IDs are recorded.', 'Declared health checks pass.', 'Rollback capability was verified before deployment.'],
  }),
  define({
    id: 'mobile', title: '/mobile - Mobile Development', risk: 'high',
    description: 'Design, implement, test, and prepare a mobile application without assuming framework, platform, or store tooling.',
    triggers: ['build a mobile app', 'implement an iOS feature', 'implement an Android feature'],
    negative: ['make a responsive website only', 'design a mobile mockup only'], sideEffects: ['read', 'write', 'process'], timeout: 90,
    required: [required('mobile-developer', ['architecture', 'implement'], ['choose a mobile implementation path']), required('mobile-design', ['design'], ['select platform interaction patterns']), required('security-scanner', ['secure'], ['risk-triage']), required('test-architect', ['verify'], ['map risks to test layers'])],
    conditional: [conditional('cicd-pipeline', ['release'], ['pipeline-design'], ['release=true']), conditional('perf-optimizer', ['verify'], ['establish performance baselines'], ['performance=true']), checker()],
    purpose: 'Route native and cross-platform decisions from repository evidence and require measured quality gates instead of generic targets.',
    phases: [{ name: 'scope', objective: 'Choose supported platforms, framework, offline behavior, and release constraints.', skills: [] }, { name: 'design', objective: 'Specify navigation, accessibility, responsive layout, and platform conventions.', skills: ['mobile-design'] }, { name: 'architecture', objective: 'Define lifecycle, storage, networking, and platform boundaries.', skills: ['mobile-developer'] }, { name: 'implement', objective: 'Use installed project tooling; never scaffold over the current directory.', skills: ['mobile-developer'] }, { name: 'secure', objective: 'Review storage, WebView, transport, deep-link, and permission boundaries.', skills: ['security-scanner'] }, { name: 'verify', objective: 'Run platform-relevant tests and measured performance checks.', skills: ['test-architect'] }, { name: 'release', objective: 'Prepare signing and store steps only when configured.', skills: [] }, { name: 'complete', objective: 'Report tested platforms and unconfigured release tooling.', skills: [] }],
    completion: ['Supported platforms are explicit.', 'Security and platform tests pass.', 'Store readiness is not claimed without configured signing.'],
  }),
  define({
    id: 'monitor', title: '/monitor - Observability', risk: 'high',
    description: 'Design and verify telemetry, dashboards, sampling, and alerts from project service-level objectives and data policy.',
    triggers: ['add observability', 'instrument this service', 'configure production monitoring'],
    negative: ['profile a local performance bug only', 'deploy an unrelated application'], sideEffects: ['read', 'write', 'process', 'network'], network: 'allow_declared',
    required: [required('observability', ['design', 'instrument', 'verify'], ['telemetry architecture']), required('server-ops', ['operate'], ['capacity planning'])],
    conditional: [conditional('cicd-pipeline', ['rollout'], ['pipeline-design'], ['rollout=true']), conditional('security-scanner', ['design'], ['risk-triage'], ['sensitive_data=true']), checker()],
    purpose: 'Base telemetry volume, sampling, retention, and alerts on explicit SLOs instead of universal thresholds.',
    phases: [{ name: 'scope', objective: 'Identify services, SLOs, privacy constraints, providers, and cost limits.', skills: [] }, { name: 'design', objective: 'Define logs, metrics, traces, correlation, sampling, and retention.', skills: ['observability'] }, { name: 'instrument', objective: 'Add bounded instrumentation without sensitive-data leakage.', skills: ['observability'] }, { name: 'operate', objective: 'Create dashboards and alerts derived from project SLOs.', skills: ['server-ops'] }, { name: 'rollout', objective: 'Roll out incrementally when pipeline support exists.', skills: [] }, { name: 'verify', objective: 'Generate a test signal and verify end-to-end arrival.', skills: ['observability'] }, { name: 'complete', objective: 'Report observed signals, cost risks, and missing providers.', skills: [] }],
    completion: ['A test signal reaches the intended backend.', 'Alerts derive from documented objectives.', 'Sensitive fields are excluded or redacted.'],
  }),
  define({
    id: 'optimize', title: '/optimize - Performance', risk: 'high',
    description: 'Measure, improve, and remeasure a performance bottleneck against a project-owned baseline and regression budget.',
    triggers: ['optimize this application', 'investigate slow performance', 'reduce measured latency'],
    negative: ['guess performance changes without measurements', 'configure production monitoring only'], sideEffects: ['read', 'write', 'process'],
    required: [required('perf-optimizer', ['baseline', 'profile', 'verify'], ['establish performance baselines'])],
    conditional: [conditional('chrome-devtools', ['profile'], ['capture browser evidence'], ['surface=frontend']), conditional('data-modeler', ['improve'], ['query-analysis'], ['surface=database']), conditional('observability', ['profile'], ['signal verification'], ['surface=production']), conditional('server-ops', ['improve'], ['capacity planning'], ['surface=infrastructure']), checker()],
    purpose: 'Accept only measured improvements and reject generic percentage claims, cache assumptions, or unbounded load tests.',
    phases: [{ name: 'scope', objective: 'Select one metric, workload, environment, and regression budget.', skills: [] }, { name: 'baseline', objective: 'Capture repeatable measurements before editing.', skills: ['perf-optimizer'] }, { name: 'profile', objective: 'Identify the dominant bottleneck with the matching evidence skill.', skills: ['perf-optimizer'] }, { name: 'improve', objective: 'Apply one bounded change and preserve a rollback path.', skills: [] }, { name: 'verify', objective: 'Rerun the same workload and compare distributions.', skills: ['perf-optimizer'] }, { name: 'complete', objective: 'Report raw measurements, trade-offs, and residual bottlenecks.', skills: [] }],
    completion: ['Before and after measurements use the same workload.', 'The target metric improves without violating guardrails.', 'Unsupported gains are not claimed.'],
  }),
  define({
    id: 'plan', title: '/plan - Project Plan', risk: 'standard',
    description: 'Convert requirements into an architecture decision, dependency-aware work breakdown, risks, and acceptance gates.',
    triggers: ['create an implementation plan', 'plan this project', 'break this feature into tasks'],
    negative: ['start implementing immediately', 'review completed code'], sideEffects: ['read', 'write'],
    required: [required('idea-storm', ['discover'], ['requirement elicitation']), required('project-planner', ['decompose'], ['task decomposition']), required('system-design', ['architect'], ['trade-off analysis'])],
    conditional: [conditional('smart-router', ['route'], ['skill selection'], ['multi_domain=true'])],
    purpose: 'Produce a decision-complete plan without writing product code or assigning unavailable agent identities.',
    phases: [{ name: 'discover', objective: 'Clarify outcomes, constraints, exclusions, and acceptance criteria.', skills: ['idea-storm'] }, { name: 'architect', objective: 'Compare viable designs and record trade-offs.', skills: ['system-design'] }, { name: 'route', objective: 'Select domain skills only for multi-domain work.', skills: [] }, { name: 'decompose', objective: 'Create ordered tasks with ownership boundaries and validation.', skills: ['project-planner'] }, { name: 'complete', objective: 'Publish assumptions, risks, rollout, rollback, and open decisions.', skills: [] }],
    completion: ['Every task has an observable acceptance condition.', 'Dependencies and ownership are explicit.', 'No implementation is performed.'],
  }),
  define({
    id: 'stage', title: '/stage - Local Preview', risk: 'high',
    description: 'Start, inspect, and stop project-owned local services with persisted process identity and readiness verification.',
    triggers: ['start the local preview', 'run the development services', 'check the preview status'],
    negative: ['deploy to production', 'kill unrelated local processes'], sideEffects: ['read', 'process'],
    required: [required('server-ops', ['detect', 'start', 'stop'], ['service lifecycle planning']), required('shell-script', ['start', 'stop'], ['safe command composition'])],
    conditional: [conditional('cicd-pipeline', ['detect'], ['pipeline-design'], ['docker=true']), checker(['verify'])],
    purpose: 'Manage only processes started by the workflow and use stored PID, port, URL, cwd, and command for status and stop.',
    phases: [{ name: 'detect', objective: 'Resolve declared services, local commands, dependencies, and ports.', skills: ['server-ops'] }, { name: 'start', objective: 'Start with shell-free arguments and persist atomic process state.', skills: ['server-ops', 'shell-script'] }, { name: 'verify', objective: 'Wait for declared readiness and fail on early exit or timeout.', skills: [] }, { name: 'status', objective: 'Inspect the persisted port and process identity.', skills: [] }, { name: 'stop', objective: 'Terminate only the recorded process tree and verify death.', skills: ['server-ops', 'shell-script'] }, { name: 'complete', objective: 'Report exact URLs and state location.', skills: [] }],
    completion: ['Readiness succeeds on the stored port.', 'Status reflects persisted process identity.', 'Stop never targets unrelated processes.'],
  }),
  define({
    id: 'studio', title: '/studio - Design Intelligence', risk: 'high',
    description: 'Generate design recommendations from validated Studio data and apply design-system guidance without claiming visual verification.',
    triggers: ['generate a design system', 'search the Studio design data', 'recommend a palette and typography'],
    negative: ['implement UI components directly', 'review backend architecture'], sideEffects: ['read', 'write', 'process'],
    required: [required('studio', ['recommend'], ['design recommendation'], 'search'), required('design-system', ['specify', 'verify'], ['define accessible tokens'])],
    conditional: [conditional('tailwind-kit', ['specify'], ['configure Tailwind v4'], ['styling=tailwind']), conditional('react-pro', ['handoff'], ['design component boundaries'], ['framework=react']), conditional('nextjs-pro', ['handoff'], ['select rendering and caching boundaries'], ['framework=nextjs']), conditional('ai-artist', ['assets'], ['structure image prompts'], ['assets=image'])],
    purpose: 'Use strict Studio datasets for recommendations and keep implementation, accessibility testing, and asset generation as explicit downstream work.',
    phases: [{ name: 'scope', objective: 'Capture product, users, page type, stack, constraints, and desired output.', skills: [] }, { name: 'recommend', objective: 'Run the declared Studio search entrypoint and preserve structured errors.', skills: ['studio'] }, { name: 'specify', objective: 'Turn results into accessible tokens and component governance.', skills: ['design-system'] }, { name: 'assets', objective: 'Generate image prompts only when image assets are requested.', skills: [] }, { name: 'verify', objective: 'Check internal consistency without claiming rendered accessibility.', skills: ['design-system'] }, { name: 'handoff', objective: 'Provide stack-specific implementation guidance when selected.', skills: [] }, { name: 'complete', objective: 'Report sources, output files, and unverified visual properties.', skills: [] }],
    completion: ['Studio data loads successfully.', 'Recommendations and implementation guidance remain distinct.', 'Contrast or rendering claims require separate evidence.'],
  }),
  define({
    id: 'think', title: '/think - Decision Analysis', risk: 'standard',
    description: 'Frame a consequential decision, compare viable alternatives, and recommend an option with explicit trade-offs.',
    triggers: ['compare architecture options', 'help decide between approaches', 'analyze this technical decision'],
    negative: ['implement the selected option', 'fix a reproduced bug'], sideEffects: ['read', 'write'],
    required: [required('idea-storm', ['frame', 'options'], ['option comparison']), required('system-design', ['evaluate'], ['trade-off analysis'])],
    conditional: [conditional('project-planner', ['handoff'], ['task decomposition'], ['create_plan=true'])],
    purpose: 'Separate facts, assumptions, criteria, alternatives, and recommendation before implementation begins.',
    phases: [{ name: 'frame', objective: 'Define decision, constraints, reversibility, and evidence quality.', skills: ['idea-storm'] }, { name: 'options', objective: 'Generate at least three genuinely distinct viable options.', skills: ['idea-storm'] }, { name: 'evaluate', objective: 'Compare trade-offs with project-derived criteria and sensitivity.', skills: ['system-design'] }, { name: 'handoff', objective: 'Create an implementation handoff only when requested.', skills: [] }, { name: 'complete', objective: 'State recommendation, confidence, assumptions, and revisit triggers.', skills: [] }],
    completion: ['Alternatives are materially distinct.', 'Weights and evidence are visible.', 'No code is changed.'],
  }),
  define({
    id: 'validate', title: '/validate - Test Validation', risk: 'high',
    description: 'Select and run project-configured tests, then report failures, skips, and evidence without downloading missing tools.',
    triggers: ['run validation', 'execute the test suite', 'verify this implementation'],
    negative: ['review code without execution', 'deploy to production'], sideEffects: ['read', 'process'], timeout: 60,
    required: [required('test-architect', ['plan', 'analyze'], ['map risks to test layers'])],
    conditional: [conditional('e2e-automation', ['execute'], ['design resilient browser tests'], ['test=e2e']), conditional('chrome-devtools', ['analyze'], ['capture browser evidence'], ['test=visual']), conditional('security-scanner', ['execute'], ['dependency-audit'], ['test=security']), checker(['execute'])],
    purpose: 'Run only installed, project-declared validation tools and distinguish failed checks from missing optional capabilities.',
    phases: [{ name: 'scope', objective: 'Discover project scripts, changed risk, and requested test layers.', skills: [] }, { name: 'plan', objective: 'Map risks to the smallest sufficient test set.', skills: ['test-architect'] }, { name: 'execute', objective: 'Run configured commands independently with bounded timeouts.', skills: [] }, { name: 'analyze', objective: 'Classify failures, flakes, skips, and coverage evidence.', skills: ['test-architect'] }, { name: 'complete', objective: 'Return a fail-closed verdict and exact commands run.', skills: [] }],
    completion: ['Every required configured check executes.', 'Missing optional tools are not_configured.', 'No package is downloaded during validation.'],
  }),
].sort((left, right) => left.metadata.id.localeCompare(right.metadata.id));

export const WORKFLOW_IDS = WORKFLOW_CATALOG.map(workflow => workflow.metadata.id);
