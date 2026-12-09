---
description: Section 6 of the TypeScript for SDETs study plan — React with TypeScript (Free Tutorial + Pro Workshop concepts), covering fundamentals, advanced props, generic components, advanced hooks, React types internals, advanced patterns, external library wrappers, and a typed React component test harness capstone.
---

# Section 6: React with TypeScript

> **Goal**: Master React + TypeScript from core component and hook typing through advanced library-grade patterns — enabling you to read, review, and test complex React codebases with **React Testing Library (RTL)**, **Vitest**, and **Playwright Component Testing (CT)** without ever reaching for `any`.
>
> **Companion Notes**: [Epic React — React 19 Study Plan](/learn/epic-react) · [React Fundamentals Refresher](/notes/javascript/react-fundamentals) · [TypeScript Study Plan Overview](/learn/typescript/)

---

## Study Checklist

Track your progress through every topic, hands-on exercise, and the Section 6 quiz:

- [ ] **[6.1 React with TypeScript Fundamentals](./01-react-ts-fundamentals)** — All 21 interactive exercises from the free Total TypeScript *React with TypeScript* tutorial: JSX types, component props, `children`, event handlers, `ComponentProps`, `useState`, `useEffect`, `useCallback`, `useMemo`, `useRef`, and `useReducer`
- [ ] **[6.2 Advanced Props](./02-advanced-props)** — Discriminated union props & destructuring, shared required props, boolean discriminators, `Record<PropertyKey, never>`, conditionally required props, mapped components, loose autocomplete (`'sm' | 'md' | (string & {})`), and single source of truth
- [ ] **[6.3 Generics with Components](./03-generics-with-components)** — Generic type helpers, generic components like `<DataTable<T>>`, the TSX `<T,>` syntax gotcha, explicit JSX type arguments, generic hooks (`useMutation`), and generics vs discriminated unions
- [ ] **[6.4 Advanced Hooks](./04-advanced-hooks)** — `as const` tuple returns, strongly typed `createSafeContext<T>()`, discriminated unions in `useState`, discriminated tuples in custom hooks, function overloads in hooks, and curried hooks
- [ ] **[6.5 React Types Deep Dive](./05-react-types-deep-dive)** — The `React` namespace, `JSX.Element` vs `React.ReactElement` vs `React.ReactNode`, `JSX.IntrinsicElements`, `React.ElementType` vs `React.ComponentType`, and global namespace augmentation (adding `data-testid` to all HTML attributes)
- [ ] **[6.6 Advanced React Patterns](./06-advanced-react-patterns)** — Typed `React.lazy`, render props, records of components with uniform props, `forwardRef` with generics *(plus React 19 direct `ref` prop)*, typing HOCs, and polymorphic `as` components with defaults & refs
- [ ] **[6.7 External React Libraries](./07-external-react-libraries)** — Wrapping React Hook Form (`useForm`), React-Select generics, TanStack Query (`useQuery`) overloads & domain wrapper hooks, and typing a React Testing Library `renderWithProviders` harness
- [ ] **[Section 6: Topic Tests & Q&A](./tests-and-qa)** — Targeted Q&A and coding drills covering Topics 6.1 through 6.7 with collapsible answers and solutions
- [ ] **Section 6 Capstone Project** — Build the **Typed React Component & Testing Library Harness** below

---

## Why React + TypeScript Matters for SDETs

Even if you don't build production UI features full-time, modern SDETs constantly interact with React codebases:

1. **Component Testing (RTL & Playwright CT)**: Mounting components in isolation requires passing valid props, mocking typed contexts/providers, and typing custom render helpers.
2. **Reading & Reviewing App Code**: Understanding discriminated union props, generic tables, and custom hooks lets you spot edge cases (impossible states, missing error branches, leaky event handlers) before writing a single test.
3. **Test Harness Architecture**: Designing reusable test utilities (`renderWithProviders`, typed mock factories, global `data-testid` attribute enforcement) uses the exact same TypeScript patterns as component library engineering.

---

## Section 6 Capstone Project: Typed React Component & Testing Library Harness

Combine everything from Topics 6.1–6.7 into a single, strictly typed mini-project inside your `ts-sdet-lab` workspace (using Vite + React 18/19 + TypeScript + Vitest + `@testing-library/react` + `@testing-library/user-event`, and optionally `@playwright/experimental-ct-react`).

### Deliverables

1. **Global `data-testid` Augmentation (`src/types/testing.d.ts`)**
   - Augment `React.HTMLAttributes<T>` via `declare module 'react'` so every intrinsic HTML element accepts an optional `data-testid?: string` prop with full autocomplete and type safety (Topic 6.5).
2. **Generic `<DataTable<T>>` Component (`src/components/DataTable.tsx`)**
   - Generic over row type `T extends { id: string }`.
   - Accepts `rows: T[]`, `columns: Array<{ key: keyof T; header: string; render?: (value: T[keyof T], row: T) => React.ReactNode }>`, and `onRowSelect?: (row: T) => void` (Topic 6.3).
   - Supports an optional `emptyState?: React.ReactNode` prop and spreads native `React.ComponentPropsWithoutRef<'table'>` (Topics 6.1 & 6.5).
3. **Discriminated-Union `<StatusModal>` Component (`src/components/StatusModal.tsx`)**
   - Shared props: `title: string`, `isOpen: boolean`, `onClose: () => void`.
   - Variant A (`variant: 'confirm'`): requires `onConfirm: () => void`, optional `confirmLabel?: string`, forbids `errorCode`.
   - Variant B (`variant: 'error'`): requires `errorCode: number`, `retryLabel: string`, `onRetry: () => void`, forbids `onConfirm`.
   - Variant C (`variant: 'info'`): forbids both `onConfirm` and `errorCode` (Topic 6.2).
4. **Safe Auth & Theme Contexts (`src/context/TestContexts.tsx`)**
   - Built with your own `createSafeContext<T>()` helper (Topic 6.4) so consumers never deal with `undefined` checks.
5. **Typed `renderWithProviders` Harness (`src/test/renderWithProviders.tsx`)**
   - Wraps `@testing-library/react`'s `render` with `QueryClientProvider` (fresh `QueryClient` per test with `retry: false`), `AuthProvider`, and `ThemeProvider` (Topic 6.7).
   - Accepts `ExtendedRenderOptions` allowing per-test overrides (`initialUser`, `theme`, `queryClient`) and returns `{ user: userEvent.setup(), ...render(...) }`.
6. **Full Test Suite + Type Tests (`src/components/*.test.tsx`)**
   - Unit/component tests verifying `<DataTable<TestRun>>` rendering, row selection callback types, and all 3 `<StatusModal>` variants using `renderWithProviders`.
   - Include at least 3 `@ts-expect-error` negative type tests proving invalid prop combinations (e.g., `variant="info"` with `onConfirm`, or `<DataTable>` with a nonexistent column key) fail `tsc --noEmit`.

### Verification Gate

```bash
npx tsc --noEmit && npx vitest run
```

All tests pass with zero `any`, zero `@ts-ignore`, and `"strict": true` enabled in `tsconfig.json`.

---

**Ready to begin?** Start with [6.1 React with TypeScript Fundamentals](./01-react-ts-fundamentals).
