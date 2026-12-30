---
title: Component Extraction and Typed Variants
summary: Extract repeated Tailwind utility groups into components using cn() (clsx + tailwind-merge) and cva typed variants, keep classes static for scanning, and reserve @apply for static prose.
kind: reference
impact: standard
tags: [tailwind-kit, components, cva]
applies_to: [web]
last_reviewed: "2026-12-30"
sources:
  - title: Tailwind CSS Styling with Utility Classes
    url: https://tailwindcss.com/docs/styling-with-utility-classes
  - title: Tailwind CSS Functions and Directives
    url: https://tailwindcss.com/docs/functions-and-directives
---

# Component Extraction and Typed Variants

## Guidance

### 1. When to Extract

| Signal | Action |
|---|---|
| Same utility combo repeats 3+ times | Extract a shared component |
| Component has size, tone, or state variants | Define typed variants with `cva` |
| Consumers pass `className` overrides | Merge via `cn()` (`clsx` + `tailwind-merge`) |
| Static HTML/Markdown prose without props | Scoped `@apply` only |

### 2. Safe Class Merging (`cn()`)

```typescript
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Last conflicting utility wins deterministically
cn('px-4 py-2', 'px-6'); // -> 'py-2 px-6'
```

### 3. Typed Variants (`cva` + TypeScript)

Keep every class name a complete static string literal so Tailwind's build scanner discovers all variants:

```tsx
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-md font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 disabled:pointer-events-none disabled:opacity-50',
  {
    variants: {
      variant: {
        primary: 'bg-brand text-white hover:bg-brand-hover',
        secondary: 'bg-surface border border-zinc-200 hover:bg-zinc-50 dark:border-zinc-800',
        ghost: 'hover:bg-zinc-100 dark:hover:bg-zinc-800',
        danger: 'bg-red-600 text-white hover:bg-red-700',
      },
      size: {
        sm: 'h-8 px-3 text-sm',
        md: 'h-10 px-4 text-sm',
        lg: 'h-12 px-6 text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  },
);

interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, ...props }: ButtonProps) {
  return <button className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
```

### 4. `@apply` Boundaries and Class Ordering

- Reserve `@apply` strictly for unstyled CMS/Markdown prose wrappers (`.prose-content h2 { @apply ...; }`)—never rebuild BEM stylesheets with `@apply`.
- Keep predictable class order (or enforce with `prettier-plugin-tailwindcss`): layout → sizing → spacing → typography → colors → borders → effects → transitions → states → `dark:` → responsive/container modifiers.

### 5. Anti-Patterns

| Don't | Do |
|---|---|
| Interpolate dynamic classes (`` `bg-${tone}-500` ``) | Map variants with static lookup objects or `cva` |
| Concatenate `className` with template strings | Merge overrides via `cn()` (`tailwind-merge`) |
| Heavy `@apply` for interactive UI widgets | Extract typed framework components |
| Omit `:focus-visible` rings on custom buttons/inputs | Include keyboard-visible focus indicators |
