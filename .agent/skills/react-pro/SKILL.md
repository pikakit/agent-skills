---
name: react-pro
description: "Production React component, hook, state, accessibility, and rendering guidance. Use for React or TSX component architecture. Do not use for Next.js routing, native mobile UI, or CSS-only styling."
metadata:
  id: react-pro
  schema_version: "2.0.0"
  type: knowledge
  category: frontend
  risk_tier: high
  version: "4.0.0"
  author: pikakit
  triggers: ["React component","React hook","TSX","React state","React rendering"]
  negative_triggers: ["Next.js route","native mobile UI","CSS-only styling"]
  coordinates_with: [nextjs-pro, typescript-expert, design-system, test-architect]
  capabilities: ["design component boundaries","review hook and state usage","diagnose rendering behavior"]
  platforms: [web]
  last_reviewed: "2026-12-30"
  review_interval_days: 180
---

# React Pro

Architect predictable React components with disciplined state placement, pure render paths, semantic accessibility, and version-verified APIs.

## Core Mental Model

### 1. Check React Version First (18 vs 19)
Inspect `package.json` before writing hooks or component signatures:
- **React 19 / 19.2**: `useActionState`, `useFormStatus`, `useOptimistic`, `use()`, `ref` as a regular prop, `<Context value={...}>` direct provider, and React 19.2 `<Activity>` + `useEffectEvent`.
- **React 18**: Keep `forwardRef`, `<Context.Provider>`, and explicit mutation state — never emit React 19 hooks in a React 18 repo.

### 2. State Placement Hierarchy
Keep state at the lowest owning layer:
1. **Server / Async State** → TanStack Query (`useQuery`/`useSuspenseQuery` + invalidation). Never copy server responses into `useState` or global stores.
2. **URL State** → Router search params for shareable filters, pagination, tabs, and modal state.
3. **Local UI State** → `useState`/`useReducer` colocated in the owning component.
4. **Shared Client State** → Context for low-frequency values (theme, locale, auth) or Zustand with atomic selectors for cross-tree client state.

### 3. Composition & Effect Purity
- Prefer `children`, slots, and compound components over boolean prop explosion (`isCompact`, `hasHeader`).
- Compute derived values directly during render — never mirror props/state via `useEffect`.
- Reserve `useEffect` strictly for external system sync (subscriptions, timers, DOM APIs) with cleanup; put user-triggered side effects in event handlers.
- Never cargo-cult `React.memo`, `useMemo`, or `useCallback` without measured render cost or a concrete referential-identity requirement (memoized child or effect dependency).

## Workflow

1. Detect React version, TypeScript config, query layer, styling stack, and test runner from `package.json`.
2. Partition state along the hierarchy above, place `ErrorBoundary`/`Suspense` around async subtrees, and organize by feature.
3. Implement typed, pure components with accessible semantics and keyboard support.
4. Verify with typecheck, behavior-focused tests, and Profiler evidence for any render optimization claim.

## LLM Red Flags

- Fetching in `useEffect` + `useState` without race cancellation/deduplication when TanStack Query is installed.
- Syncing derived state inside `useEffect(() => setFiltered(...), [items])` instead of computing inline in render.
- Cargo-culting `useMemo`/`useCallback` everywhere, or calling `useStore()` without a selector on Zustand.
- Using array index as `key` on mutable lists, or declaring nested components inside a parent's render body.
- Mounting `useSuspenseQuery` without an enclosing `ErrorBoundary` and `Suspense` fallback.

## Resource Map (10 Rules)

Load only the rules matching the active task; compact manifest in [AGENTS.md](AGENTS.md).

| Area | Rules |
|---|---|
| **Components & Layout** | [component-patterns](rules/component-patterns.md), [compound](rules/composition-compound.md), [file-org](rules/file-organization.md), [error-boundary](rules/error-boundary.md) |
| **Hooks & React 19** | [hooks-custom](rules/hooks-custom.md), [react19-hooks](rules/react19-hooks.md) |
| **State & Data** | [state-management](rules/state-management.md), [data-fetching](rules/data-fetching.md) |
| **Performance & Testing** | [performance-optimization](rules/performance-optimization.md), [testing-patterns](rules/testing-patterns.md) |

## Boundaries

- Route App Router, RSC boundaries, caching, and Route Handlers to `nextjs-pro`; route Tailwind utilities to `tailwind-kit`; route visual tokens to `design-system`; route React Native code to `mobile-developer`.
