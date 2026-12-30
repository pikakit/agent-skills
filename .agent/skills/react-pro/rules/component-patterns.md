---
"title": "Framework-Agnostic React 18/19 Component Patterns"
"kind": "reference"
"impact": "high"
"tags":
  - "component"
  - "patterns"
  - "composition"
  - "react"
"applies_to":
  - "web"
"last_reviewed": "2026-12-30"
"sources":
  - "url": "https://react.dev/reference/react"
    "title": "React Reference Overview"
  - "url": "https://react.dev/learn/passing-props-to-a-component"
    "title": "Passing Props to a Component"
  - "url": "https://react.dev/learn/react-compiler/introduction"
    "title": "React Compiler Introduction"
---

# Framework-Agnostic React 18/19 Component Patterns

## Scope

Apply this guidance to React 18 and React 19 TypeScript components across any styling system (CSS Modules, Tailwind, Radix/Headless UI, or custom primitives). Confirm the repository's React version and React Compiler configuration in `package.json` before choosing version-specific APIs.

## Guidance

Build framework-agnostic React 18/19 components with explicit TypeScript props, composition over boolean flags, React Compiler-safe renders, and accessible semantics.

### 1. Explicit TypeScript Props Without `React.FC`

Declare props directly on plain function components (`function` or `const`) with an explicit `ComponentNameProps` interface or type alias. Avoid `React.FC`, which adds indirection, obscures generic component signatures, and conflicts with standard default-parameter destructuring.

```tsx
import { useId, type ReactNode, type Ref } from 'react';

export interface ActionCardProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  // React 19: accept ref as a regular prop; React 18: wrap with forwardRef instead.
  ref?: Ref<HTMLElement>;
}

export function ActionCard({
  title,
  description,
  actions,
  children,
  ref,
}: ActionCardProps) {
  const titleId = useId();

  return (
    <section ref={ref} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{title}</h2>
        {description ? <p>{description}</p> : null}
        {actions ? <div>{actions}</div> : null}
      </header>
      <div>{children}</div>
    </section>
  );
}
```

### 2. Prefer Named Exports; Reserve Default Exports for Framework Boundaries

- Export reusable UI and feature components as **named exports** (`export function ActionCard`) to preserve refactor safety, consistent import names, and clean tree-shaking.
- Add `export default` **only** when required by a route convention (Next.js `page.tsx`/`layout.tsx`) or `React.lazy(() => import(...))` boundary.
- Match the repository's existing import-alias conventions (`tsconfig.json` `paths`) rather than inventing ad-hoc prefixes.

### 3. Composition Over Prop Explosion

Replace cascading boolean flags (`isCompact`, `hasFooter`, `showIcon`, `footerVariant`) with `children`, explicit slot props (`header`, `actions`, `footer`), or compound components. Keep component APIs narrow, predictable, and open to callers without branching combinatorial layout flags.

```tsx
// Avoid: boolean flag explosion
// <Dialog isCompact hasCloseButton showFooter footerAlign="end" />

// Prefer: explicit slots + children composition
<Dialog title="Archive project" footer={<Button type="submit">Archive</Button>}>
  <p>Archived projects become read-only for all members.</p>
</Dialog>
```

### 4. Pure Renders & React Compiler Compatibility

- Keep render bodies pure: compute derived values inline during render instead of syncing props/state via `useEffect`.
- Never declare nested component functions inside a parent's render body (causes unmount/remount state loss on every render).
- **Do not reflexively wrap every handler or value in `useCallback` / `useMemo` / `React.memo`.** Modern React and React Compiler optimize pure components automatically; reach for manual memoization only when:
  1. Profiling demonstrates a real render bottleneck, **or**
  2. Referential stability is required by a concrete consumer (a memoized child boundary or an effect dependency).
- Never mutate props, state objects, or values read during render—mutating rendered values breaks both strict mode and React Compiler memoization invariants.

### 5. Async & Failure Boundaries

Place `ErrorBoundary` and `Suspense` boundaries around independent async subtrees rather than letting a single slow or failed data dependency take down the entire page. Ensure every async component defines explicit loading, empty, and recoverable error states.

```tsx
<ErrorBoundary fallback={<SectionError onRetry={refetch} />}>
  <Suspense fallback={<SectionSkeleton />}>
    <FeatureSummary id={featureId} />
  </Suspense>
</ErrorBoundary>
```

### 6. Accessible Interactive Semantics First

- Use native interactive HTML elements (`<button type="button">`, `<a href>`, `<label htmlFor>`) before reaching for `div` + ARIA roles.
- Provide an accessible name (`aria-label` or `aria-labelledby`) for icon-only buttons and landmark sections.
- Preserve keyboard operability (`Enter`/`Space`/`Escape`) and visible focus outlines (`:focus-visible`).

### Related

| File | When to Read |
|------|-------------|
| [composition-compound.md](composition-compound.md) | Compound components and shared implicit state |
| [react19-hooks.md](react19-hooks.md) | React 19 `useActionState`, `useOptimistic`, `use()`, `ref` prop |
| [error-boundary.md](error-boundary.md) | ErrorBoundary architecture and fallback recovery |
| [data-fetching.md](data-fetching.md) | Server state, TanStack Query, and Suspense integration |
| [file-organization.md](file-organization.md) | Feature-based directory layout and colocation |
| [../SKILL.md](../SKILL.md) | Core React Pro state hierarchy and red flags |

## Verification

Verify the repository's React and TypeScript versions in `package.json`, run `tsc --noEmit` to confirm prop and ref types, test interactive semantics with keyboard navigation and accessible queries (`getByRole`), and profile before/after with React DevTools Profiler before keeping manual memoization.
