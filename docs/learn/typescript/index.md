---
description: Comprehensive 6-section TypeScript study plan for SDETs with self-contained topic documents, hands-on exercises, free authoritative sources, separate Topic Tests & Q&A pages, and section capstone projects.
---

# TypeScript for SDETs — Comprehensive Study Plan

> **Goal**: Level up from writing basic typed Playwright/Vitest scripts to designing **rock-solid, strictly typed test frameworks, API contract validators, generic test helpers, and component test harnesses** — structured around the curriculum of all 4 **Total TypeScript Free Tutorials** and all 5 **Total TypeScript Pro Workshops**, with **100% self-contained study documents** so you never need paid workshop access to master every topic.
>
> **How this track is organized in ZDocs05**:
> Expand any section dropdown in the left sidebar to access:
> - **Section Overview & Capstone Project** (`index.md`)
> - **Dedicated Study Document per Topic** — full explanations, SDET code examples, hands-on exercises with solutions, and links to free authoritative sources (TypeScript Handbook, MDN, Zod, React, Playwright)
> - **Separate Topic Tests & Q&A** (`tests-and-qa.md`) — review questions and coding drills for every topic in the section

---

## 0. Prerequisites & Environment Setup

Before starting Section 1, verify these foundations so you don't get bogged down by tooling or JS fundamentals:

- [ ] **Modern JavaScript (ES2022+)** — `async`/`await`, `Promise.all`/`allSettled`, destructuring, spread/rest, `Map`/`Set`, ES Modules (`import`/`export`), and classes *(refresher: [HackerRank JS Intermediate](/learn/hackerrank))*
- [ ] **Node.js (v22+ LTS) & Package Manager (`pnpm` / `npm`)** — running scripts, `package.json`, and `tsx` for instant TS script execution
- [ ] **IDE Setup (VS Code / Neovim + `ts_ls`)** — inline type hovers, Go to Definition, Rename Symbol, and [Total TypeScript VS Code Extension](https://marketplace.visualstudio.com/items?itemName=mattpocock.ts-error-translator) for human-readable error translation
- [ ] **Compiler Basics** — understand why Playwright/Vitest/Vite strip types without checking them, and how to run [`tsc --noEmit`](/notes/typescript/tsc-cli) as a CI gate
- [ ] **Strict `tsconfig.json` Baseline** — enable `"strict": true` and `"noUncheckedIndexedAccess": true` in your practice repo
- [ ] **Practice Workspace** — create a local `ts-sdet-lab` repo with `typescript`, `vitest`, `zod`, and `@playwright/test` so you can run all topic exercises and section capstones with `npx tsc --noEmit && npx vitest run`

---

## Roadmap Overview

| Section | Focus | Topics | Overview & Capstone | Topic Tests & Q&A |
| :--- | :--- | :---: | :--- | :--- |
| **Section 1** | Foundations, Debugging & Pro Essentials | 11 | [1. Foundations & Pro Essentials](/learn/typescript/01-pro-essentials/) | [Section 1 Q&A](/learn/typescript/01-pro-essentials/tests-and-qa) |
| **Section 2** | Runtime Validation & API Contracts (Zod) | 5 | [2. Runtime Validation (Zod)](/learn/typescript/02-runtime-validation-zod/) | [Section 2 Q&A](/learn/typescript/02-runtime-validation-zod/tests-and-qa) |
| **Section 3** | Type-Level Programming | 7 | [3. Type Transformations](/learn/typescript/03-type-transformations/) | [Section 3 Q&A](/learn/typescript/03-type-transformations/tests-and-qa) |
| **Section 4** | Reusable Test Abstractions | 6 | [4. TypeScript Generics](/learn/typescript/04-generics/) | [Section 4 Q&A](/learn/typescript/04-generics/tests-and-qa) |
| **Section 5** | Framework Architecture Patterns | 7 | [5. Advanced TS Patterns](/learn/typescript/05-advanced-patterns/) | [Section 5 Q&A](/learn/typescript/05-advanced-patterns/tests-and-qa) |
| **Section 6** | Frontend & Component Testing Fluency | 7 | [6. React with TypeScript](/learn/typescript/06-react-with-typescript/) | [Section 6 Q&A](/learn/typescript/06-react-with-typescript/tests-and-qa) |

---

## Section 1: Foundations, Error Debugging & Pro Essentials

> **Section Hub & Capstone**: [1. Foundations & Pro Essentials](/learn/typescript/01-pro-essentials/) · **Tests**: [Topic Tests & Q&A](/learn/typescript/01-pro-essentials/tests-and-qa)
> **Free Tutorials**: [Beginner's TypeScript](https://www.totaltypescript.com/tutorials/beginners-typescript) · [Solving TS Errors](https://www.totaltypescript.com/tutorials/solving-typescript-errors)
> **Companion Notes**: [`tsc --noEmit`](/notes/typescript/tsc-cli) · [Class Fields vs Parameter Properties](/notes/playwright/page-object-constructors)

- [ ] [1.1 Setup & Build Process](/learn/typescript/01-pro-essentials/01-setup-and-build) — TS vs JS, `tsc --noEmit`, Vite/esbuild/Playwright transpilation, CI/CD, `tsx`
- [ ] [1.2 Essential Types & Notations](/learn/typescript/01-pro-essentials/02-essential-types) — primitives, objects, optional/default/rest params, tuples, `Set`/`Map`, `any`, `Promise<T>`, `JSON.parse`
- [ ] [1.3 IDE Superpowers](/learn/typescript/01-pro-essentials/03-ide-superpowers) — type introspection, JSDoc hovers, Go to Definition, Rename, Quick Fixes, restarting TS Server
- [ ] [1.4 Unions, Literals & Narrowing](/learn/typescript/01-pro-essentials/04-unions-and-narrowing) — `typeof`, `in`, truthiness, `unknown`, `never`, discriminated unions, `switch (true)`, reusable type guards
- [ ] [1.5 Objects & Utility Types](/learn/typescript/01-pro-essentials/05-objects-and-utilities) — `interface extends` vs `&`, dynamic keys (`Record`), `Pick`, `Omit` quirks, distributive `Omit`/`Pick`
- [ ] [1.6 Mutability & `as const`](/learn/typescript/01-pro-essentials/06-mutability-and-as-const) — `readonly`, `Readonly<T>`, `ReadonlyArray`, `Object.freeze` vs `as const`, `ts-reset`
- [ ] [1.7 Classes & TS-Only Features](/learn/typescript/01-pro-essentials/07-classes-and-ts-features) — constructors, `public`/`private`, getters/setters, `implements`, parameter properties, enums vs `as const`
- [ ] [1.8 Deriving Types from Values](/learn/typescript/01-pro-essentials/08-deriving-types) — `keyof`, `typeof`, `ReturnType`, `Awaited`, indexed access on `as const` objects & arrays
- [ ] [1.9 Annotations, Assertions & `satisfies`](/learn/typescript/01-pro-essentials/09-annotations-and-satisfies) — `as`, `!`, `@ts-expect-error`, `satisfies` vs annotations vs `as`
- [ ] [1.10 Solving the 10 Most Common TS Errors](/learn/typescript/01-pro-essentials/10-solving-ts-errors) — reading errors bottom-up & fixing all 10 classic TS errors
- [ ] [1.11 The Weird Parts, Modules & `tsconfig.json`](/learn/typescript/01-pro-essentials/11-weird-parts-and-tsconfig) — excess property checks, fresh vs stale objects, `{}`, modules vs scripts, `.d.ts`, `tsconfig`
- [ ] [Section 1 Topic Tests & Q&A](/learn/typescript/01-pro-essentials/tests-and-qa)
- [ ] **Section 1 Capstone**: [Strictly-Typed Playwright Test Config & Typed API Error Handler](/learn/typescript/01-pro-essentials/#section-1-capstone-project-strictly-typed-playwright-test-config--typed-api-error-handler)

---

## Section 2: Runtime Validation & API Contract Testing (Zod)

> **Section Hub & Capstone**: [2. Runtime Validation (Zod)](/learn/typescript/02-runtime-validation-zod/) · **Tests**: [Topic Tests & Q&A](/learn/typescript/02-runtime-validation-zod/tests-and-qa)
> **Free Tutorial**: [Zod Tutorial (10 Exercises)](https://www.totaltypescript.com/tutorials/zod)
> **Companion Notes**: [Zod & Valibot](/notes/typescript/zod-and-valibot) · [MSW Study Plan](/learn/msw)

- [ ] [2.1 Runtime Type Checking & Object Schemas](/learn/typescript/02-runtime-validation-zod/01-runtime-checking-and-objects) — bridging compile-time/runtime gap for `response.json()`, `.parse()` vs `.safeParse()`
- [ ] [2.2 Arrays, `z.infer`, Optional & Default Values](/learn/typescript/02-runtime-validation-zod/02-arrays-infer-optional-defaults) — `z.array()`, `z.infer`, `z.input` vs `z.output`, `.optional()`, `.nullable()`, `.default()`
- [ ] [2.3 Enums, Discriminated Unions & Strict Mode](/learn/typescript/02-runtime-validation-zod/03-enums-discriminated-unions-strict) — `z.enum`, `z.literal`, `z.discriminatedUnion`, `.strict()` for catching leaked fields
- [ ] [2.4 Complex & Composed Schemas](/learn/typescript/02-runtime-validation-zod/04-complex-and-composed-schemas) — nested objects, `.extend()`, `.pick()`, `.omit()`, generic paginated schema factories
- [ ] [2.5 Transformations & Custom Refinements](/learn/typescript/02-runtime-validation-zod/05-transformations-and-refinements) — `.transform()`, `z.coerce`, `.pipe()`, `.refine()`, `.superRefine()`
- [ ] [Section 2 Topic Tests & Q&A](/learn/typescript/02-runtime-validation-zod/tests-and-qa)
- [ ] **Section 2 Capstone**: [Playwright + Zod API & WebSocket Contract Testing Suite](/learn/typescript/02-runtime-validation-zod/)

---

## Section 3: Type Transformations

> **Section Hub & Capstone**: [3. Type Transformations](/learn/typescript/03-type-transformations/) · **Tests**: [Topic Tests & Q&A](/learn/typescript/03-type-transformations/tests-and-qa)

- [ ] [3.1 Inference Basics](/learn/typescript/03-type-transformations/01-inference-basics) — `ReturnType`, `Parameters`, `Awaited`, `typeof`, `keyof`
- [ ] [3.2 Unions & Indexing](/learn/typescript/03-type-transformations/02-unions-and-indexing) — `Extract`, `Exclude`, discriminated union extraction, indexed access (`Obj[keyof Obj]`, `Arr[number]`)
- [ ] [3.3 Template Literal Types](/learn/typescript/03-type-transformations/03-template-literals) — string patterns, union permutations, splitting strings, `Uppercase`/`Capitalize`, `data-testid` & route types
- [ ] [3.4 Type Helpers](/learn/typescript/03-type-transformations/04-type-helpers) — `Maybe<T>`, `extends` constraints, default type params, `NonNullable`, `NonEmptyArray<T>`
- [ ] [3.5 Conditional Types & `infer`](/learn/typescript/03-type-transformations/05-conditional-types-and-infer) — `T extends U ? X : Y`, `infer`, template literal parsing, distributivity & `[T] extends [U]`
- [ ] [3.6 Mapped Types](/learn/typescript/03-type-transformations/06-mapped-types) — mapping over unions/objects, key remapping (`as`), filtering keys conditionally, union-to-object transforms
- [ ] [3.7 Type Transformation Challenges](/learn/typescript/03-type-transformations/07-challenges) — path param extractor, object-to-discriminated-union, `DeepPartial<T>`
- [ ] [Section 3 Topic Tests & Q&A](/learn/typescript/03-type-transformations/tests-and-qa)
- [ ] **Section 3 Capstone**: [Type-Safe API Route & Test-ID Registry](/learn/typescript/03-type-transformations/)

---

## Section 4: TypeScript Generics

> **Section Hub & Capstone**: [4. TypeScript Generics](/learn/typescript/04-generics/) · **Tests**: [Topic Tests & Q&A](/learn/typescript/04-generics/tests-and-qa)

- [ ] [4.1 Intro to Generics](/learn/typescript/04-generics/01-intro-to-generics) — generic functions, `extends` constraints, independent type params, generic classes & mappers
- [ ] [4.2 Passing Type Arguments](/learn/typescript/04-generics/02-passing-type-arguments) — explicit type args, default type params, strongly typing `reduce`, replacing `any`
- [ ] [4.3 The Art of Type Arguments](/learn/typescript/04-generics/03-art-of-type-arguments) — generics at different levels, typed `Object.keys`, `const` type parameters, array member inference
- [ ] [4.4 Advanced Generics](/learn/typescript/04-generics/04-advanced-generics) — generics + conditionals, currying, spotting useless/missing generics, solving the Partial Inference Problem
- [ ] [4.5 Function Overloads](/learn/typescript/04-generics/05-function-overloads) — overloads vs conditionals vs unions, generic overloads, overload resolution order, subtype errors
- [ ] [4.6 Generics Challenges](/learn/typescript/04-generics/06-challenges) — generic `pick`, safe `fetchJson`, dynamic event arguments, overloaded `compose`, typed `pollUntil`
- [ ] [Section 4 Topic Tests & Q&A](/learn/typescript/04-generics/tests-and-qa)
- [ ] **Section 4 Capstone**: [Generic Typed HTTP Client, Retry/Polling Helper & Test Data Factory](/learn/typescript/04-generics/)

---

## Section 5: Advanced TypeScript Patterns

> **Section Hub & Capstone**: [5. Advanced TS Patterns](/learn/typescript/05-advanced-patterns/) · **Tests**: [Topic Tests & Q&A](/learn/typescript/05-advanced-patterns/tests-and-qa)

- [ ] [5.1 Branded Types](/learn/typescript/05-advanced-patterns/01-branded-types) — nominal typing for entity IDs (`UserId` vs `OrderId`), validation boundaries, branded index signatures
- [ ] [5.2 Globals & Declaration Merging](/learn/typescript/05-advanced-patterns/02-globals-and-declaration-merging) — `declare global`, extending `Window` / `ProcessEnv` / custom Playwright & Vitest matchers
- [ ] [5.3 Type Predicates & Assertion Functions](/learn/typescript/05-advanced-patterns/03-type-predicates-and-assertions) — `val is T`, `asserts val is T`, solving TS2775, combining brands with predicates/assertions
- [ ] [5.4 Classes & The Builder Pattern](/learn/typescript/05-advanced-patterns/04-classes-and-builder-pattern) — classes as types & values, `this is ...` methods, fluent tRPC-style generic builders
- [ ] [5.5 Working with External Libraries](/learn/typescript/05-advanced-patterns/05-external-libraries) — navigating `.d.ts`, extracting unexported types, Zod + generics wrappers, `declare module`
- [ ] [5.6 Identity Functions & `NoInfer`](/learn/typescript/05-advanced-patterns/06-identity-functions-and-noinfer) — `as const` alternatives, constraining identity functions, `NoInfer<T>`, reverse mapped types
- [ ] [5.7 Advanced Patterns Challenges](/learn/typescript/05-advanced-patterns/07-challenges) — dynamic globals, array narrowing, Zod request handler, dynamic reducer, fluent scenario runner
- [ ] [Section 5 Topic Tests & Q&A](/learn/typescript/05-advanced-patterns/tests-and-qa)
- [ ] **Section 5 Capstone**: [Fluent Type-Safe Playwright Test Builder & Custom Matcher Library](/learn/typescript/05-advanced-patterns/)

---

## Section 6: React with TypeScript (Free + Pro Workshop)

> **Section Hub & Capstone**: [6. React with TypeScript](/learn/typescript/06-react-with-typescript/) · **Tests**: [Topic Tests & Q&A](/learn/typescript/06-react-with-typescript/tests-and-qa)
> **Free Tutorial**: [React with TypeScript (21 Exercises)](https://www.totaltypescript.com/tutorials/react-with-typescript)
> **Companion Notes**: [Epic React — React 19 Study Plan](/learn/epic-react) · [React Fundamentals Refresher](/notes/javascript/react-fundamentals)

- [ ] [6.1 React + TS Fundamentals (21 Exercises)](/learn/typescript/06-react-with-typescript/01-react-ts-fundamentals) — JSX, props, `children`, event handlers, `ComponentProps`, `useState`, `useEffect`, `useCallback`, `useMemo`, `useRef`, `useReducer`
- [ ] [6.2 Advanced Props](/learn/typescript/06-react-with-typescript/02-advanced-props) — discriminated union props, shared required props, boolean discriminators, loose autocomplete
- [ ] [6.3 Generics with Components](/learn/typescript/06-react-with-typescript/03-generics-with-components) — generic type helpers, `<DataTable<T>>`, `<T,>` TSX syntax, generic hooks, generics vs unions
- [ ] [6.4 Advanced Hooks](/learn/typescript/06-react-with-typescript/04-advanced-hooks) — `as const` tuples, `createSafeContext<T>()`, discriminated unions in `useState`, overloaded & curried hooks
- [ ] [6.5 React Types Deep Dive](/learn/typescript/06-react-with-typescript/05-react-types-deep-dive) — `React` namespace, `JSX.Element` vs `ReactElement` vs `ReactNode`, `JSX.IntrinsicElements`, global `data-testid`
- [ ] [6.6 Advanced React Patterns](/learn/typescript/06-react-with-typescript/06-advanced-react-patterns) — typed `React.lazy`, render props, `forwardRef` *(+ React 19 direct `ref`)*, HOCs, polymorphic `as` prop
- [ ] [6.7 External React Libraries](/learn/typescript/06-react-with-typescript/07-external-react-libraries) — React Hook Form, `react-select`, TanStack Query (`useQuery`), custom RTL `renderWithProviders`
- [ ] [Section 6 Topic Tests & Q&A](/learn/typescript/06-react-with-typescript/tests-and-qa)
- [ ] **Section 6 Capstone**: [Typed React Component & Testing Library Harness](/learn/typescript/06-react-with-typescript/)

---

## Official Companion Repositories (Free)

Clone these free Total TypeScript repos to practice interactively with `npm run exercise`:
- [total-typescript/beginners-typescript-tutorial](https://github.com/total-typescript/beginners-typescript-tutorial)
- [total-typescript/solving-typescript-errors](https://github.com/total-typescript/solving-typescript-errors)
- [total-typescript/zod-tutorial](https://github.com/total-typescript/zod-tutorial)
- [total-typescript/react-typescript-tutorial](https://github.com/total-typescript/react-typescript-tutorial)
