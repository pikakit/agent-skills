---
"title": "Data Fetching with TanStack Query"
"kind": "reference"
"impact": "high"
"tags":
  - "data"
  - "fetching"
"applies_to":
  - "web"
"last_reviewed": "2026-12-30"
"sources":
  - "url": "https://tanstack.com/query/latest/docs/framework/react/overview"
    "title": "TanStack Query React Overview"
---

# Data Fetching with TanStack Query

## Guidance

# Data Fetching with TanStack Query

> Use `useSuspenseQuery` - data is guaranteed, no null checks.

---

## Primary Pattern: useSuspenseQuery

```typescript
import { useSuspenseQuery } from '@tanstack/react-query';

// Inside component
const { data } = useSuspenseQuery({
  queryKey: ['posts', { status: 'published' }],
  queryFn: () => postsApi.getPosts({ status: 'published' }),
});

// data is GUARANTEED defined (no null checks needed)
```

---

## Query Key Patterns

```typescript
// Simple key
queryKey: ['posts']

// With parameters
queryKey: ['posts', { status, page }]

// Nested resource
queryKey: ['posts', postId, 'comments']

// User-specific
queryKey: ['user', userId, 'settings']
```

---

## Mutations

```typescript
import { useMutation, useQueryClient } from '@tanstack/react-query';

const queryClient = useQueryClient();

const createPost = useMutation({
  mutationFn: (data: CreatePostData) => postsApi.create(data),
  onSuccess: () => {
    // Invalidate and refetch
    queryClient.invalidateQueries({ queryKey: ['posts'] });
    showSnackbar('Post created!', 'success');
  },
  onError: (error) => {
    showSnackbar(error.message, 'error');
  },
});

// Usage
createPost.mutate({ title: 'New Post', content: '...' });
```

---

## API Service Layer

```typescript
// src/features/posts/api/postsApi.ts
import { apiClient } from '@/lib/apiClient';
import type { Post, CreatePostData } from '../types';

export const postsApi = {
  getAll: async (): Promise<Post[]> => {
    const { data } = await apiClient.get('/posts');
    return data;
  },

  getById: async (id: number): Promise<Post> => {
    const { data } = await apiClient.get(`/posts/${id}`);
    return data;
  },

  create: async (payload: CreatePostData): Promise<Post> => {
    const { data } = await apiClient.post('/posts', payload);
    return data;
  },

  update: async (id: number, payload: Partial<Post>): Promise<Post> => {
    const { data } = await apiClient.patch(`/posts/${id}`, payload);
    return data;
  },

  delete: async (id: number): Promise<void> => {
    await apiClient.delete(`/posts/${id}`);
  },
};
```

---

## Anti-Patterns

| ❌ Don't | ✅ Do |
|---------|-------|
| `useEffect` + `fetch` without cancellation/cache | `useSuspenseQuery` (with Suspense/ErrorBoundary) or `useQuery` (for conditional/inline states) |
| Inline unvalidated `fetch` ignoring `res.ok` | Typed API service layer checking `res.ok` |
| Copying query data into `useState`/Zustand | Read directly from TanStack Query cache |
| Mounting `useSuspenseQuery` without boundaries | Enclose in `ErrorBoundary` + `Suspense` |

---

## Related

| File | When to Read |
|------|-------------|
| [component-patterns.md](component-patterns.md) | Component structure using Suspense boundaries |
| [state-management.md](state-management.md) | Choosing `useSuspenseQuery` vs `useQuery` + Zustand |
| [performance-optimization.md](performance-optimization.md) | Avoiding waterfalls and optimizing renders |
| [file-organization.md](file-organization.md) | Where to place `api/` services |
| [../SKILL.md](../SKILL.md) | Core React Pro state hierarchy |

## Verification

Cross-check version-sensitive details with the cited official source and verify the resulting behavior in the target environment.
