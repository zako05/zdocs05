---
description: Sequential Epic React V1 Pro study plan (Modules 1–9) triaged for modern React 19 — learn top-to-bottom from Fundamentals to Full App while skipping outdated V1 APIs.
---

# [Epic React](https://epicreact.dev/learn) — React 19 Study Plan

> **Goal**: Follow the official **Epic React V1 Pro** sequence from **Fundamentals → Hooks → Patterns → Performance → Testing → Full App**, with React 19 triage badges on every module so you know what to code thoroughly vs. skim or skip.
>
> **Companion Note**: Start with [React Fundamentals Refresher](/notes/javascript/react-fundamentals) if you want a quick warm-up before Module 2.

## Priority Legend

- **Tier 1 (Do thoroughly)**: *Advanced React Hooks*, *Advanced React Patterns*, and architecture/profiling in *React Performance*.
- **Tier 2 (Targeted review)**: *Testing React Apps* and architecture/testing sections of *Build an Epic React App*.
- **Tier 3 (Quick review / Skim / Skip)**: *Welcome*, *React Fundamentals*, *React Hooks* (except **Hooks Flow**), and *React Suspense*.

---

## 1. Welcome to Epic React — `Tier 3 · Skip`
> Purely V1 workshop CLI logistics (`Project READMEs`, `Clone and Setup`, `Running Tests`, `Example Runthrough`).

- [ ] *(Skip)* Repo setup logistics — skip once you know how to run the workshop repos

---

## 2. React Fundamentals — `Tier 3 · Quick Review`
> Fast warm-up on core mental models before diving into hooks. *(Skip `Hello World`, `Creating custom components`, and `Styling` — V1 uses deprecated `ReactDOM.render` instead of `createRoot`.)*

- [ ] **Intro to raw React APIs & Using JSX** — 5-minute refresher on how JSX compiles to `_jsx` / `React.createElement` and expressions vs. statements
- [ ] **Forms** — controlled vs. uncontrolled inputs via `event.target` and `FormData` *(React 19 adds `<form action={fn}>` on top of `onSubmit`)*
- [ ] **Rendering Arrays** — why React requires stable `key` props and why array index keys break state

---

## 3. [React Hooks](https://www.epicreact.dev/modules/react-hooks-v1/react-hooks-welcome) — `Tier 3 · Selective Review`
> Focus on the core mental models—especially **Hooks Flow**—and note where React 19 has better data-fetching/storage patterns.

- [ ] **Hooks Flow** — **Must watch.** Exact execution order of lazy initializers, render, cleanup functions, and `useEffect` callbacks
- [ ] **Lifting state & `useState`: tic-tac-toe** — calculating **derived state** during render instead of syncing redundant state in `useEffect`
- [ ] **`useRef` and `useEffect`: DOM interaction** — integrating third-party imperative DOM libraries (e.g., Prism.js)
- [ ] *(Watch for concepts, not pattern)* [**`useEffect`: HTTP requests**](https://www.epicreact.dev/modules/react-hooks-v1/useeffect-http-requests-extra-credit-solution-1) — great for understanding race conditions and cleanup/`AbortController`, but in modern React prefer [TanStack Query](/notes/javascript/tanstack), router loaders, or React 19 `use()`
- [ ] *(Skim)* `useState: greeting` & `useEffect: persistent state` *(modern alternative for browser storage: `useSyncExternalStore`)*
- [ ] *(Skim)* React Hooks outro

---

## 4. [Advanced React Hooks](https://www.epicreact.dev/modules/advanced-react-hooks-v1/advanced-react-hooks-welcome) — `Tier 1 · Do Thoroughly`
- [ ] **`useReducer`: simple Counter** — predictable state machines and multi-field state transitions
- [ ] **`useCallback`: custom hooks** — still relevant when building reusable hooks returning stable function references (even with React 19 Compiler)
- [ ] **`useContext`: simple Counter** — core dependency injection *(React 19: render `<MyContext value={...}>` directly without `.Provider`, and read conditionally with `use(MyContext)`)*
- [ ] **`useLayoutEffect`: auto-growing textarea** — synchronous DOM measurements before browser paint
- [ ] *(Skim)* **`useImperativeHandle`: scroll to top/bottom** — hook is unchanged, though React 19 passes `ref` as a regular prop (no `forwardRef` wrapper needed)
- [ ] *(Skip unless publishing hook libraries)* **`useDebugValue`: `useMedia`**

---

## 5. Advanced React Patterns — `Tier 1 · Highest Value (Do 100%)`
> Every lesson here is timeless component API design—the exact patterns behind Radix UI, Headless UI, and shadcn/ui.

- [ ] **Context Module Functions** — avoid stale closures and unnecessary consumer re-renders for async actions
- [ ] **Compound Components** — implicit state sharing between parent and child components
- [ ] **Flexible Compound Components** — Context-backed compound components that work at arbitrary nesting depths
- [ ] **Prop Collections and Getters** — composable, accessible UI hooks (merging user `onClick` / ARIA props cleanly)
- [ ] **State Reducer** — inversion of control so callers can customize internal state transitions
- [ ] **Control Props** — supporting both controlled and uncontrolled usage without exploding prop APIs

---

## 6. React Performance — `Tier 1 · Architecture & Profiling`
- [ ] **Code Splitting** (`Suspense` position, DevTools Coverage Tool) — `React.lazy` + `Suspense` & bundle coverage auditing
- [ ] **Window large lists** (`react-virtual`) — essential DOM virtualization concept *(modern package: `@tanstack/react-virtual` — see [TanStack Ecosystem](/notes/javascript/tanstack))*
- [ ] **Optimize Context Value** & **Fix "perf death by a thousand cuts"** — splitting state/dispatch contexts and state colocation *(structural optimizations React 19 Compiler still cannot automate)*
- [ ] **Production performance monitoring** — React `<Profiler>` concepts
- [ ] *(Watch with React 19 nuance)* **`useMemo` & `React.memo`** — great for understanding referential equality and why React re-renders, though React 19's **React Compiler** automates memoization where enabled

---

## 7. Testing React Apps — `Tier 2 · Targeted Review`
> Timeless testing philosophy—especially valuable for SDET work.

- [ ] **Avoid Implementation Details** & **Form Testing** — foundational user-centric component testing
- [ ] **Mocking HTTP Requests (MSW)** — network-level mocking architecture *(note: V1 shows MSW v1 `rest.get()`; modern MSW v2 uses `http.get()` — see [MSW Study Plan](/learn/msw))*
- [ ] **Testing with Context & Custom Render Method** — reusable provider wrappers for real test suites
- [ ] **Testing Custom Hooks** — *(note: `renderHook` is now built directly into `@testing-library/react`)*
- [ ] *(Skim/Skip)* `Simple Test with ReactDOM` *(outdated; `react-dom/test-utils` removed in React 19)*, `Simple Test with RTL`, `Mocking Browser APIs and Modules` *(if you already know RTL + Vitest `vi.mock` / `vi.spyOn`)*

---

## 8. React Suspense — `Tier 3 · Mostly Skip (Conceptual Only)`
> V1 taught pre-React 18 experimental Suspense APIs that were later replaced.

- [ ] *(Watch conceptually, no coding)* **Concurrent Mode**, **Render as You Fetch**, & **`useTransition`** *(stable in React 18/19; supports async actions in React 19)*
- [ ] *(Skip)* `Simple Data-Fetching`, `Cache Resources`, `Suspense Image`, `Suspense with Custom Hook`, `SuspenseList` *(`SuspenseList` never shipped; custom caches superseded by `use()` and query/router libraries)*

---

## 9. Build an Epic React App — `Tier 2 · Cherry-Pick`
> Skip older CRA setup, Emotion CSS-in-JS, React Router v5/v6 boilerplate, and experimental V1 Suspense data-fetching.

- [ ] **Architecture**: `Authentication`, `Cache Management`, `Context`, `Compound Components`, `Performance`
- [ ] **Testing Pyramid**: `Unit Testing`, `Testing Hooks and Components`, `Integration Testing`, `E2E Testing` *(uses Cypress in V1, translates directly to Playwright)*

---

## Bonus: Epic React v1 Expert Interviews — `Optional`
- [ ] *(Optional)* Listen casually like a podcast after finishing the core modules

---

## Quick React 19 Migration Cheatsheet (While Doing V1 Exercises)

| Concept | Epic React V1 | Modern React 19 Equivalent |
| :--- | :--- | :--- |
| **Root Mounting** | `ReactDOM.render(<App />, el)` | `createRoot(el).render(<App />)` |
| **Refs** | `React.forwardRef((props, ref) => ...)` | `ref` passed directly as a regular prop |
| **Context Provider** | `<MyContext.Provider value={...}>` | `<MyContext value={...}>` |
| **Reading Context / Promises** | `useContext(Ctx)` / custom Suspense cache | `use(Ctx)` (works conditionally) / `use(promise)` |
| **Forms & Mutations** | `onSubmit` + manual `isLoading`/`error` state | `<form action={fn}>`, `useActionState`, `useFormStatus` |
| **Memoization** | Manual `useMemo`, `useCallback`, `React.memo` | Automated by React Compiler *(manual still valid for escape hatches)* |
| **Testing Hooks** | `@testing-library/react-hooks` | Built into `@testing-library/react` (`renderHook`) |
| **HTTP Mocking** | MSW v1 (`rest.get(...)`) | MSW v2 (`http.get(...)`) |

---

## Resources

- [Epic React](https://epicreact.dev/learn)
- [React 19 Official Release Notes](https://react.dev/blog/2024/12/05/react-19)
- [React Compiler Docs](https://react.dev/learn/react-compiler)
- [React Docs — `use()` Hook](https://react.dev/reference/react/use)
- [React Testing Library — `renderHook`](https://testing-library.com/docs/react-testing-library/api/#renderhook)
- [TanStack Virtual (`@tanstack/react-virtual`)](https://tanstack.com/virtual/latest)
- [ZDocs05 — React Fundamentals Refresher](/notes/javascript/react-fundamentals)
- [ZDocs05 — MSW Study Plan](/learn/msw)
