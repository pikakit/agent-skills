---
title: Zustand and TanStack Query State Management
kind: reference
impact: high
tags: [zustand, react-query, tanstack, state, selectors]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: React Managing State
    url: https://react.dev/learn/managing-state
  - title: TanStack Query React Overview
    url: https://tanstack.com/query/latest/docs/framework/react/overview
---

# Zustand & TanStack Query State Management

## Scope

Apply to separating client UI state (Zustand) from asynchronous server state (TanStack Query) in React 18/19 web apps. Never persist auth tokens, session secrets, or PII in browser `localStorage` via `zustand/middleware` `persist` — keep credentials in `HttpOnly; Secure; SameSite` cookies managed by the backend.

## Guidance

### Zustand for Shared Non-Sensitive UI State (Atomic Selectors)

Persist only harmless client preferences (sidebar collapse state, density, filter presets). Always subscribe with **atomic selectors** (`useStore(s => s.field)`) so unrelated updates do not trigger re-renders:

```tsx
import { create } from 'zustand';
import { persist } from 'zustand/middleware';

interface FilterStore {
  sidebarOpen: boolean;
  query: string;
  status: 'all' | 'active' | 'archived';
  toggleSidebar: () => void;
  setQuery: (query: string) => void;
  setStatus: (status: FilterStore['status']) => void;
  reset: () => void;
}

export const useFilterStore = create<FilterStore>()(
  persist(
    (set) => ({
      sidebarOpen: true,
      query: '',
      status: 'all',
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      setQuery: (query) => set({ query }),
      setStatus: (status) => set({ status }),
      reset: () => set({ query: '', status: 'all' }),
    }),
    {
      name: 'ui-filters-v1',
      // Persist only non-sensitive UI preferences (never auth tokens or PII)
      partialize: (state) => ({ sidebarOpen: state.sidebarOpen }),
    },
  ),
);

// Atomic selectors — re-renders ONLY when the selected slice changes
export function SearchToolbar() {
  const query = useFilterStore((s) => s.query);
  const setQuery = useFilterStore((s) => s.setQuery);

  return (
    <input
      type="search"
      value={query}
      onChange={(e) => setQuery(e.target.value)}
      placeholder="Filter items..."
    />
  );
}
```

### TanStack Query for Server State (`useSuspenseQuery` vs `useQuery`)

Always verify `res.ok` in `fetch` wrappers — `fetch` only rejects on network failures, NOT HTTP 4xx/5xx responses:

```tsx
import {
  useMutation,
  useQuery,
  useQueryClient,
  useSuspenseQuery,
} from '@tanstack/react-query';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${res.statusText}`);
  }
  return res.json() as Promise<T>;
}

// 1. Default inside <ErrorBoundary><Suspense>: guaranteed data, no loading branches
export function UserList() {
  const { data: users } = useSuspenseQuery({
    queryKey: ['users'],
    queryFn: ({ signal }) => fetchJson<User[]>('/api/users', { signal }),
    staleTime: 5 * 60 * 1000,
  });

  const queryClient = useQueryClient();
  const createUser = useMutation({
    mutationFn: (payload: UserCreate) =>
      fetchJson<User>('/api/users', { method: 'POST', body: JSON.stringify(payload) }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users'] }),
  });

  return (
    <div>
      {users.map((u) => <UserCard key={u.id} user={u} />)}
      <button
        type="button"
        disabled={createUser.isPending}
        onClick={() => createUser.mutate({ name: 'New User' })}
      >
        {createUser.isPending ? 'Creating...' : 'Add User'}
      </button>
    </div>
  );
}

// 2. Use useQuery when fetching is conditional (`enabled`) or inline status UI is needed
export function OptionalUserSearch({ query }: { query: string }) {
  const { data, isPending, error } = useQuery({
    queryKey: ['users', 'search', query],
    queryFn: ({ signal }) =>
      fetchJson<User[]>(`/api/users?q=${encodeURIComponent(query)}`, { signal }),
    enabled: query.trim().length >= 2,
  });

  if (isPending) return <p>Searching...</p>;
  if (error) return <p role="alert">{error.message}</p>;
  return <ul>{data.map((u) => <li key={u.id}>{u.name}</li>)}</ul>;
}
```

### Related

| File | When to Read |
|------|-------------|
| [data-fetching.md](data-fetching.md) | Query keys, service layers, and Suspense boundaries |
| [../SKILL.md](../SKILL.md) | State placement hierarchy and LLM red flags |

## Verification

Confirm no auth tokens or secrets are written to `localStorage`, every Zustand consumer uses an atomic selector (or `useShallow`), every `fetch` checks `res.ok`, and `useSuspenseQuery` components are enclosed by both `ErrorBoundary` and `Suspense`.
