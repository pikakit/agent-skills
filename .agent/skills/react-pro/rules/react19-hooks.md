---
title: React 19 and 19.2 Hooks and Component APIs
kind: reference
impact: high
tags: [react19, react19-2, useActionState, useOptimistic, useFormStatus, activity, useEffectEvent]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: React use API Reference
    url: https://react.dev/reference/react/use
  - title: React useFormStatus Reference
    url: https://react.dev/reference/react-dom/hooks/useFormStatus
  - title: React Activity Reference
    url: https://react.dev/reference/react/Activity
  - title: React useEffectEvent Reference
    url: https://react.dev/reference/react/useEffectEvent
---

# React 19 & 19.2 Patterns

## Scope

Apply only when `package.json` confirms React 19 (`19.0+` for Actions/`use()`/`ref` prop/`<Context>`, `19.2+` for `<Activity>` and `useEffectEvent`). In React 18 repos, retain `forwardRef` and `<Context.Provider>`.

## Guidance

### 1. `useActionState` + `useFormStatus` (Form Actions)

`useFormStatus` must be called inside a **child component** rendered inside the `<form>` — calling it in the same component that renders `<form>` always reports `pending: false`.

```tsx
import { useActionState } from 'react';
import { useFormStatus } from 'react-dom';

type ActionState = { error: string | null; ok?: boolean };

async function createUser(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const name = String(formData.get('name') ?? '').trim();
  const res = await fetch('/api/users', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) return { error: `Request failed (${res.status})` };
  return { error: null, ok: true };
}

function SubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}>
      {pending ? 'Saving...' : label}
    </button>
  );
}

export function CreateUserForm() {
  const [state, formAction] = useActionState(createUser, { error: null });
  return (
    <form action={formAction}>
      <input name="name" required />
      <SubmitButton label="Create User" />
      {state.error && <p role="alert">{state.error}</p>}
    </form>
  );
}
```

### 2. `useOptimistic` (Instant UI Updates)

```tsx
import { useOptimistic } from 'react';

export function TodoList({ todos, onCreate }: { todos: Todo[]; onCreate: (title: string) => Promise<void> }) {
  const [optimisticTodos, addOptimistic] = useOptimistic(
    todos,
    (current, next: Todo) => [...current, next],
  );

  async function handleAdd(formData: FormData) {
    const title = String(formData.get('title') ?? '').trim();
    if (!title) return;
    addOptimistic({ id: `temp-${crypto.randomUUID()}`, title, completed: false });
    await onCreate(title); // Reverts automatically if the action rejects
  }

  return (
    <form action={handleAdd}>
      <input name="title" required />
      <SubmitButton label="Add" />
      <ul>{optimisticTodos.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
    </form>
  );
}
```

### 3. `use()` — Reading Promises and Conditional Context

Unlike hooks, `use()` may be called inside conditionals and loops. Always pass a cached or server-created Promise (never `fetch(...)` directly inside render) and wrap with `<ErrorBoundary>` + `<Suspense>`.

```tsx
import { createContext, use } from 'react';

const ThemeContext = createContext<'light' | 'dark'>('light');

export function ProfileCard({
  userPromise,
  themed,
}: {
  userPromise: Promise<{ name: string }>;
  themed: boolean;
}) {
  const user = use(userPromise); // Suspends until resolved; rejects to nearest ErrorBoundary
  const theme = themed ? use(ThemeContext) : 'light'; // Conditional Context read allowed
  return <article data-theme={theme}>{user.name}</article>;
}
```

### 4. `ref` as a Regular Prop & `<Context>` Direct Provider

```tsx
import { createContext, type Ref } from 'react';

const LocaleContext = createContext('en-US');

// React 19: ref is a normal prop — no forwardRef wrapper required
export function SearchInput({ ref, label }: { ref?: Ref<HTMLInputElement>; label: string }) {
  return <input ref={ref} aria-label={label} type="search" />;
}

// React 19: render <Context value={...}> directly instead of <Context.Provider>
export function AppProviders({ children }: { children: React.ReactNode }) {
  return <LocaleContext value="en-US">{children}</LocaleContext>;
}
```

### 5. React 19.2: `<Activity>` & `useEffectEvent`

- **`<Activity mode="visible" | "hidden">`**: preserves component and DOM state (scroll position, draft inputs) while hidden, unmounts effects during `hidden`, and defers hidden re-renders at low priority.
- **`useEffectEvent`**: extracts non-reactive reads from an Effect so callback/prop updates do not tear down and reconnect subscriptions — without disabling `react-hooks/exhaustive-deps`.

```tsx
import { Activity, useEffect, useEffectEvent } from 'react';

export function TabbedPanel({ activeTab }: { activeTab: 'draft' | 'preview' }) {
  return (
    <>
      <Activity mode={activeTab === 'draft' ? 'visible' : 'hidden'}>
        <DraftEditor />
      </Activity>
      <Activity mode={activeTab === 'preview' ? 'visible' : 'hidden'}>
        <LivePreview />
      </Activity>
    </>
  );
}

export function RoomConnection({ roomId, theme }: { roomId: string; theme: string }) {
  // Always reads the latest theme without reconnecting when theme changes
  const onConnected = useEffectEvent(() => {
    showNotification(`Connected to ${roomId}`, { theme });
  });

  useEffect(() => {
    const conn = connectRoom(roomId);
    conn.on('open', onConnected);
    return () => conn.close();
  }, [roomId]);

  return null;
}
```

## Verification

Check `react` and `react-dom` versions in `package.json` (`>=19.0` / `>=19.2`), run `tsc --noEmit`, confirm `useFormStatus` lives inside a child of `<form>`, confirm `use(promise)` is enclosed in `ErrorBoundary` + `Suspense`, and verify no `exhaustive-deps` suppressions remain where `useEffectEvent` applies.
