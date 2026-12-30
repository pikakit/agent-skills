# PikaKit Skill Index

> Auto-generated from `.agent/skills/**/SKILL.md` via `npm run catalog:generate`. Do not edit manually.
> Total: 58 skill descriptors (55 top-level + 3 nested) across 15 categories.

## Agentic (6)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`agent-browser`](agent-browser/SKILL.md) | knowledge | This skill should be used when the user asks to automate a browser, drive a multi-step web flow, or use stable element references for agent interaction. | automate a browser flow, interact with a page using element references, plan agent browser automation |
| [`ai-engineering`](ai-engineering/SKILL.md) | knowledge | Build LLM and AI agent features with modern SDKs, structured outputs, tool loops, hybrid RAG, evals, and injection defense. | build an LLM or AI agent feature, defend against prompt injection, design structured outputs and tool calling, implement hybrid RAG retrieval, write LLM evals and regression gates |
| [`context-engineering`](context-engineering/SKILL.md) | knowledge | This skill should be used when the user asks to reduce agent context, design memory boundaries, or improve retrieval and handoff quality. | design an agent memory strategy, improve multi-agent handoffs, reduce agent context usage |
| [`google-adk-python`](google-adk-python/SKILL.md) | knowledge | This skill should be used when the user asks to design a Python agent with Google ADK, compose ADK agents, or expose typed ADK tools. | build a Python agent with Google ADK, compose Google ADK agents, create a typed ADK tool |
| [`mcp-builder`](mcp-builder/SKILL.md) | knowledge | This skill should be used when the user asks to design, implement, review, or evaluate a Model Context Protocol server and its tools. | build an MCP server, design MCP tools, evaluate MCP tool usability, review an MCP server |
| [`mcp-management`](mcp-management/SKILL.md) | knowledge | This skill should be used when the user asks to discover configured MCP capabilities, inspect an MCP server, or plan safe MCP tool invocation. | inspect an MCP server, invoke an MCP tool safely, list configured MCP tools, route across MCP servers |

## Architecture (3)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`api-architect`](api-architect/SKILL.md) | hybrid | Choose API styles, define OpenAPI/GraphQL/tRPC contracts, plan versioning, and review API security boundaries. Not for endpoint implementation or DB migrations. | choose an API style, design an API contract, plan API versioning, review an API boundary |
| [`knowledge-graph`](knowledge-graph/SKILL.md) | knowledge | This skill should be used when the user asks to trace symbol usage, map code dependencies, assess refactoring impact, or model repository relationships. | assess refactoring impact, build a code relationship graph, find all usages of a symbol, map repository dependencies |
| [`system-design`](system-design/SKILL.md) | knowledge | This skill should be used when the user asks to design a system, compare architecture options, document an ADR, or plan architectural evolution. | compare architecture options, design a software system, plan system evolution, write an architecture decision record |

## Backend (3)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`cloudflare-workers`](cloudflare-workers/SKILL.md) | hybrid | Build Cloudflare Workers on workerd with isolate safety, SQLite Durable Objects, Hibernatable WebSockets, D1 batches, and KV/R2/Queues. | Cloudflare D1 batch queries, Durable Objects SQLite WebSockets, KV R2 Queues bindings, build Cloudflare Worker API |
| [`nodejs-pro`](nodejs-pro/SKILL.md) | knowledge | This skill should be used when the user asks to "build a Node.js service", "choose a Node framework", "fix event-loop blocking", "design async code", or... | build a Node.js service, choose a Node framework, design async code, fix event-loop blocking, harden a Node API |
| [`python-pro`](python-pro/SKILL.md) | knowledge | This skill should be used when the user asks to "build a Python service", "choose FastAPI or Django", "type a Python project", "design asyncio code", or... | build a Python service, choose FastAPI or Django, design asyncio code, test a Python backend, type a Python project |

## Content (3)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`copywriting`](copywriting/SKILL.md) | knowledge | This skill should be used when the user asks to write conversion copy, revise a landing-page message, create an email campaign, or evaluate a call to action. | create an email campaign, evaluate a call to action, revise a landing-page message, write conversion copy |
| [`doc-templates`](doc-templates/SKILL.md) | knowledge | This skill should be used when the user asks to draft a README, document an API, record an architecture decision, create a changelog, or structure a Mermaid... | create a changelog, document an API, draft a README, record an architecture decision, structure a Mermaid diagram |
| [`seo-optimizer`](seo-optimizer/SKILL.md) | hybrid | Audit technical SEO, improve search snippets, design structured data, and diagnose indexing and crawling issues. Not for runtime profiling or copywriting. | audit technical SEO, design structured data, diagnose indexing and crawling issues, improve search snippets |

## Data (1)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`data-modeler`](data-modeler/SKILL.md) | hybrid | Design database schemas, choose databases, plan migrations, add indexes, and fix N+1 queries. Not for API transport or UI. | add an index, choose a database, design a database schema, fix an N+1 query, plan a migration |

## Delivery (5)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`cicd-pipeline`](cicd-pipeline/SKILL.md) | knowledge | Design CI pipelines, production rollouts, deployment gates, canary or blue-green releases, and rollback plans. | add deployment gates, choose canary or blue-green, define rollback, design a CI pipeline, plan a production rollout |
| [`cloudflare-deploy`](cloudflare-deploy/SKILL.md) | hybrid | Deploy Cloudflare Workers, Pages, and D1 via Wrangler with binding parity, migration gates, and rollback. Not for Vercel or Kubernetes GitOps. | apply D1 migrations, deploy to Cloudflare Pages, deploy to Cloudflare Workers, run wrangler deploy or rollback |
| [`git-workflow`](git-workflow/SKILL.md) | knowledge | This skill should be used when the user asks to "create a commit", "prepare a pull request", "choose a branch strategy", "rebase a branch", or "recover Git... | choose a branch strategy, create a commit, prepare a pull request, rebase a branch, recover Git history |
| [`gitops`](gitops/SKILL.md) | knowledge | This skill should be used when the user asks to "set up GitOps", "configure Argo CD", "configure Flux", "design Kubernetes promotion", or "control... | configure Argo CD, configure Flux, control reconciliation drift, design Kubernetes promotion, set up GitOps |
| [`vercel-deploy`](vercel-deploy/SKILL.md) | knowledge | This skill should be used when the user asks to "deploy to Vercel", "create a Vercel preview", "promote a Vercel deployment", or "debug a Vercel build". | create a Vercel preview, debug a Vercel build, deploy to Vercel, promote a Vercel deployment |

## Design (3)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`ai-artist`](ai-artist/SKILL.md) | knowledge | Image-generation prompt and asset workflow guidance for product, marketing, and technical visuals. | generate image, image prompt, marketing visual, product illustration |
| [`design-system`](design-system/SKILL.md) | hybrid | Accessible design-system architecture for tokens, typography, color, motion, components, and governance. Not for artwork or React state. | color system, component library, design system, design tokens, typography scale |
| [`studio`](studio/SKILL.md) | executable | Search validated design datasets for palette, typography, chart, and stack recommendations. Not for UI code or theory. | design dataset query, studio design search, studio palette recommendation |

## Frontend (3)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`nextjs-pro`](nextjs-pro/SKILL.md) | hybrid | Production Next.js App Router architecture for rendering, data access, caching, routing, and deployment boundaries. Not for plain React or CSS-only work. | App Router, Next.js, Next.js caching, Server Component, route handler |
| [`react-pro`](react-pro/SKILL.md) | knowledge | Production React component, hook, state, accessibility, and rendering guidance. | React component, React hook, React rendering, React state, TSX |
| [`tailwind-kit`](tailwind-kit/SKILL.md) | knowledge | Tailwind CSS implementation guidance for responsive layouts, tokens, variants, and version 4 configuration. | Tailwind CSS, Tailwind v4, responsive Tailwind, utility classes |

## Game (1)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`game-development`](game-development/SKILL.md) | knowledge | Architect games across 2D, 3D, WebGPU, mobile, desktop, XR, and multiplayer with deterministic loops and frame budgets. | architect a game, choose a game platform workflow, coordinate game subsystems, route game-development work |

## Knowledge (2)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`knowledge-compiler`](knowledge-compiler/SKILL.md) | hybrid | Capture verified lessons, promote knowledge, compile indexes. | capture verified lesson, compile knowledge index, promote project knowledge |
| [`knowledge-linter`](knowledge-linter/SKILL.md) | hybrid | This skill should be used when the user asks to audit project knowledge for stale claims, broken links, contradictions, or missing evidence. | audit knowledge evidence, check knowledge links, find stale project knowledge, lint the knowledge base |

## Meta (7)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`code-constitution`](code-constitution/SKILL.md) | knowledge | This skill should be used when the user asks to govern a breaking change, review a critical data boundary, resolve a doctrine conflict, or assess agent... | assess agent authority, govern a breaking change, resolve a doctrine conflict, review a critical data boundary |
| [`execution-reporter`](execution-reporter/SKILL.md) | knowledge | This skill should be used when the user asks to report task progress, summarize agent routing, explain validation status, or produce an auditable execution... | explain validation status, produce an execution report, report task progress, summarize agent routing |
| [`idea-storm`](idea-storm/SKILL.md) | knowledge | This skill should be used when the user asks to clarify an ambiguous product idea, compare architecture options, discover hidden constraints, or frame an... | clarify an ambiguous product idea, compare architecture options, discover hidden constraints, frame an uncertain problem |
| [`lifecycle-orchestrator`](lifecycle-orchestrator/SKILL.md) | knowledge | This skill should be used when the user asks to coordinate a multi-phase implementation, manage checkpoints and rollback, sequence multiple agents, or run... | coordinate a multi-phase implementation, manage checkpoints and rollback, run an end-to-end delivery workflow, sequence multiple agents |
| [`project-planner`](project-planner/SKILL.md) | knowledge | This skill should be used when the user asks to plan a multi-step feature, decompose a refactor, sequence dependent work, or define implementation... | decompose a refactor, define implementation acceptance criteria, plan a multi-step feature, sequence dependent work |
| [`skill-generator`](skill-generator/SKILL.md) | knowledge | This skill should be used when the user asks to generate a reusable skill, convert validated patterns into a skill, scaffold skill resources, or review a... | convert validated patterns into a skill, generate a reusable skill, review a generated skill package, scaffold skill resources |
| [`smart-router`](smart-router/SKILL.md) | knowledge | This skill should be used when the user asks to classify a request, choose a specialist skill, resolve overlapping skill triggers, or design multi-domain... | choose a specialist skill, classify a request, design multi-domain routing, resolve overlapping skill triggers |

## Mobile (2)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`mobile-design`](mobile-design/SKILL.md) | hybrid | Platform-aware iOS and Android UX for navigation, touch targets, accessibility, typography, and mobile layouts. Not for build or release work. | Android design, iOS design, mobile UX, mobile navigation, touch target |
| [`mobile-developer`](mobile-developer/SKILL.md) | knowledge | Production mobile engineering guidance for native iOS, native Android, React Native, and Flutter. | Flutter, Jetpack Compose, React Native, SwiftUI, mobile application |

## Operations (4)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`media-processing`](media-processing/SKILL.md) | knowledge | This skill should be used when the user asks to convert, inspect, resize, transcode, or optimize video, audio, or raster image files. | convert an audio file, inspect media metadata, resize an image, transcode a video |
| [`observability`](observability/SKILL.md) | knowledge | This skill should be used when the user asks to instrument a service, design telemetry, correlate logs and traces, or define service-level alerting. | define service-level alerts, design logs metrics and traces, instrument a service with OpenTelemetry |
| [`server-ops`](server-ops/SKILL.md) | hybrid | Operate Linux/local services, supervise processes, diagnose host resources, and plan capacity. Not for CI or app debugging. | configure process supervision, diagnose server resources, manage local preview lifecycle, operate a Linux service, plan server capacity |
| [`shell-script`](shell-script/SKILL.md) | knowledge | This skill should be used when the user asks to write, review, harden, or troubleshoot a Bash or POSIX shell script on Unix-like systems. | debug a POSIX shell command, harden a shell script, review shell quoting, write a Bash script |

## Quality (12)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`chrome-devtools`](chrome-devtools/SKILL.md) | knowledge | Evidence-driven browser diagnosis with Chrome DevTools for DOM, accessibility, network, performance, and runtime behavior. | Chrome DevTools, accessibility tree, browser performance, inspect webpage, network trace |
| [`code-craft`](code-craft/SKILL.md) | knowledge | Implementation discipline for scoped, maintainable, verified code changes. | implement code, maintainability, production change, refactor code |
| [`code-review`](code-review/SKILL.md) | knowledge | Risk-prioritized code review for correctness, security, maintainability, tests, and regressions. | code review, find regressions, review diff, review pull request |
| [`debug-pro`](debug-pro/SKILL.md) | knowledge | Systematic software debugging through reproduction, evidence, root-cause tracing, and regression verification. | debug failure, flaky test, regression, root cause, unexpected behavior |
| [`debug-pro/defense-in-depth`](debug-pro/defense-in-depth/SKILL.md) | knowledge | Layered validation guidance for preventing invalid state from crossing trust and ownership boundaries. | defense in depth, invalid state, trust boundary, validation layers |
| [`debug-pro/root-cause-tracing`](debug-pro/root-cause-tracing/SKILL.md) | knowledge | Backward tracing workflow for locating the first incorrect state transition that caused a visible failure. | call chain, find polluter, first bad state, trace root cause |
| [`debug-pro/verification-before-completion`](debug-pro/verification-before-completion/SKILL.md) | knowledge | Completion-gate guidance requiring fresh command output and behavior evidence before success claims. | acceptance evidence, final validation, proof before done, verify completion |
| [`e2e-automation`](e2e-automation/SKILL.md) | knowledge | End-to-end browser automation guidance for stable, accessible, observable user-journey tests. | Playwright, browser automation, end-to-end test, flaky E2E, user journey test |
| [`perf-optimizer`](perf-optimizer/SKILL.md) | knowledge | Measurement-first performance engineering for web, Node.js, databases, caching, and resource use. | CPU profiling, Core Web Vitals, bundle size, latency, memory profile, performance optimization, throughput |
| [`problem-checker`](problem-checker/SKILL.md) | executable | Runs bounded TypeScript diagnostics and transactional local auto-fixes. | TypeScript diagnostics, pre-completion error gate, transactional auto-fix |
| [`test-architect`](test-architect/SKILL.md) | knowledge | Risk-based test architecture across unit, integration, contract, system, and end-to-end layers. | contract test, coverage gap, integration test, test architecture, test strategy |
| [`typescript-expert`](typescript-expert/SKILL.md) | hybrid | Strict TypeScript type-system, API, configuration, and migration guidance for type errors, generics, narrowing, or tsconfig. | TypeScript, generic type, tsconfig, type error, type narrowing |

## Security (3)

| ID | Type | Description | Triggers |
|---|---|---|---|
| [`auth-patterns`](auth-patterns/SKILL.md) | knowledge | This skill should be used when the user asks to "implement login", "choose OAuth or sessions", "design authorization", "add MFA", or "support passkeys". | add MFA, choose OAuth or sessions, design authorization, implement login, support passkeys |
| [`offensive-sec`](offensive-sec/SKILL.md) | knowledge | This skill should be used when the user asks to "plan an authorized penetration test", "design a red-team exercise", "map ATT&CK techniques", or "write a... | design a red-team exercise, map ATT&CK techniques, plan an authorized penetration test, write a finding report |
| [`security-scanner`](security-scanner/SKILL.md) | hybrid | Review source security, audit dependencies, threat-model apps, check OWASP risks, and prioritize vulnerabilities. Not for pentests or login flows. | audit dependencies, check OWASP risks, prioritize vulnerabilities, review source security, threat-model an application |
