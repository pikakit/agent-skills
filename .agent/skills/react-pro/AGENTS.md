# React Pro Agent Rules

> Generated from 10 source rules for react-pro v4.0.0. Do not edit directly.

## Mandatory Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| high | reference | [Framework-Agnostic React 18/19 Component Patterns](rules/component-patterns.md) | Build framework-agnostic React 18/19 components with explicit TypeScript props, composition over boolean flags, React Compiler-safe renders, and accessible semantics. |
| high | reference | [Compound Components Pattern](rules/composition-compound.md) | Context-based compound components for flexible, slot-based APIs. |
| high | reference | [Data Fetching with TanStack Query](rules/data-fetching.md) | Use `useSuspenseQuery` - data is guaranteed, no null checks. |
| high | reference | [Error Boundary Pattern](rules/error-boundary.md) | Class-based error boundary that catches render errors and shows fallback UI. |
| high | process | [React Performance Optimization](rules/performance-optimization.md) | Priority-based performance optimization: waterfalls → bundle → re-renders → lists. |
| high | reference | [React 19 and 19.2 Hooks and Component APIs](rules/react19-hooks.md) | `useFormStatus` must be called inside a child component rendered inside the `<form>` — calling it in the same component that renders `<form>` always reports `pending: false`. |
| high | reference | [Zustand and TanStack Query State Management](rules/state-management.md) | Persist only harmless client preferences (sidebar collapse state, density, filter presets). Always subscribe with atomic selectors (`useStore(s => s.field)`) so unrelated updates do not trigger re-ren |

## Reference & Stack-Specific Rules

| Impact | Kind | Rule | Requirement |
|---|---|---|---|
| standard | reference | [Organize by feature, not by type. Features directory structure.](rules/file-organization.md) | Organize by feature, not by type. Features directory structure. |
| standard | reference | [Custom Hooks Patterns](rules/hooks-custom.md) | Reusable hooks for common patterns: debounce, localStorage, and more. |
| standard | process | [React Testing Patterns](rules/testing-patterns.md) | AAA pattern (Arrange-Act-Assert) with React Testing Library and userEvent. |

## Use

Apply every mandatory rule that matches the target scope, and load reference or stack-specific rules only when applicable. Open the linked rule file directly before implementation, review, or release decisions.
