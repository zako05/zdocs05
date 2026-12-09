---
description: "Section 1 of TypeScript for SDETs: Foundations, Error Debugging & Pro Essentials — study checklist, topic guides, Q&A drills, and Section 1 Capstone Project."
---

# Section 1: Foundations, Error Debugging & Pro Essentials

Welcome to **Section 1** of the TypeScript for SDETs study track. This section takes you from understanding how TypeScript fits into modern test runners (Playwright, Vitest, `tsx`) all the way to reading cryptic compiler errors bottom-up, designing strict `tsconfig.json` files, and mastering the everyday type system features that prevent brittle test suites.

Every topic guide below is **completely self-contained** — you do not need any paid courses or videos to master this material. Work through each guide, complete its hands-on exercise, test your recall in [Section 1: Topic Tests & Q&A](./tests-and-qa), and finish with the **Section 1 Capstone Project**.

---

## Study Checklist

- [ ] **1.1** [Setup & TypeScript in the Build Process](./01-setup-and-build) — TS vs JS, `tsc --noEmit`, Vite/esbuild/SWC/Playwright transpilation, CI/CD gate, `tsx` scripts
- [ ] **1.2** [Essential Types & Notations](./02-essential-types) — primitives, functions, optional/default/rest params, objects, arrays, tuples, `any`, function types, event listeners, `Set`/`Map`, `JSON.parse`, async `Promise<T>`
- [ ] **1.3** [IDE Superpowers](./03-ide-superpowers) — TypeScript Language Server, hover introspection, JSDoc, Go to Definition, Rename Symbol, Organize Imports, Quick Fixes, Total TypeScript extension, restarting TS Server
- [ ] **1.4** [Unions, Literals & Narrowing](./04-unions-and-narrowing) — `null`/`undefined`, literal assignability, `typeof`, truthiness, `Boolean` filter & `Map.get()` gotchas, `in`, `instanceof`, throwing, `unknown` in `catch`, `never` exhaustiveness, discriminated unions, `switch (true)`, type guards
- [ ] **1.5** [Objects & Utility Types](./05-objects-and-utilities) — `interface extends` vs `&`, property conflicts, dynamic keys (`Record`, index signatures), `Partial`, `Required`, `Pick`, `Omit` quirks, distributive `Omit`/`Pick` over unions
- [ ] **1.6** [Mutability & `as const`](./06-mutability-and-as-const) — `readonly`, `Readonly<T>`, `ReadonlyArray<T>`, `Object.freeze` vs `as const`, deep readonly, `@total-typescript/ts-reset`
- [ ] **1.7** [Classes & TypeScript-Only Features](./07-classes-and-ts-features) — constructors, getters/setters, access modifiers, `extends`, `override`, `implements`, parameter properties, enums vs `as const`, `const enum`, `namespace`, `erasableSyntaxOnly`
- [ ] **1.8** [Deriving Types from Values](./08-deriving-types) — `keyof`, type-level `typeof`, deriving from classes/enums, `ReturnType`, `Parameters`, `Awaited`, indexed access on `as const` objects & arrays
- [ ] **1.9** [Annotations, Assertions & `satisfies`](./09-annotations-and-satisfies) — required vs unnecessary annotations, `as`, `!`, `@ts-ignore` vs `@ts-expect-error` vs `@ts-nocheck`, `satisfies`, `satisfies` + `as const`
- [ ] **1.10** [Solving the 10 Most Common TypeScript Errors](./10-solving-ts-errors) — reading errors bottom-up and solving all 10 classic TS errors in SDET codebases
- [ ] **1.11** [The Weird Parts, Modules & `tsconfig.json`](./11-weird-parts-and-tsconfig) — excess property checks (fresh vs stale), `Object.keys()`, `{}` vs `Record<PropertyKey, never>`, evolving `any`, modules vs scripts, `.d.ts`, production `tsconfig.json`, `isolatedModules`, `moduleResolution`, Project References
- [ ] **Check**: [Section 1: Topic Tests & Q&A](./tests-and-qa) — 2–3 targeted Q&A and coding drills for every topic (1.1–1.11)
- [ ] **Capstone**: Complete the **Strictly-Typed Playwright Test Config & Typed API Error Handler** below

---

## Section 1 Capstone Project

### Strictly-Typed Playwright Test Config & Typed API Error Handler

Put everything from Topics 1.1 through 1.11 together by building a small, zero-`any`, strictly-typed foundation module that you could drop into any real Playwright + API testing repository.

#### Requirements

1. **Strict `tsconfig.json`**:
   - Configure `"strict": true`, `"noUncheckedIndexedAccess": true`, `"noImplicitOverride": true`, `"isolatedModules": true`, `"moduleDetection": "force"`, and `"noEmit": true`.
   - Add an npm script `"typecheck": "tsc --noEmit"` and verify it passes with zero errors.

2. **Environment Configuration (`src/config/environments.ts`)**:
   - Define an `ENVIRONMENTS` constant object for `local`, `staging`, and `prod` containing `baseURL`, `apiURL`, `retries`, and `timeoutMs`.
   - Use `as const satisfies Record<string, EnvironmentConfig>` so you preserve literal values while still validating the shape of every environment entry.
   - Derive `type EnvironmentName = keyof typeof ENVIRONMENTS` — never duplicate the union manually.
   - Export a function `getEnvironmentConfig(env: string | undefined): EnvironmentConfig` that narrows and validates the input (defaulting to `'local'` if `undefined`, or throwing a descriptive error if an unknown environment name is passed).

3. **Typed API Result & Error Handler (`src/api/client.ts`)**:
   - Model the outcome of an HTTP request as a **discriminated union** `ApiResult<T>`:
     - `{ ok: true; status: number; data: T; durationMs: number }`
     - `{ ok: false; kind: 'http'; status: number; body: string }`
     - `{ ok: false; kind: 'network'; message: string; cause: unknown }`
     - `{ ok: false; kind: 'parse'; rawBody: string; message: string }`
   - Implement `safeFetchJson<T>(url: string, parse: (raw: unknown) => T): Promise<ApiResult<T>>`:
     - Catch network failures using `catch (error: unknown)` and narrow `error instanceof Error` safely.
     - Parse JSON into `unknown` (never implicit `any`) and delegate to `parse`.
   - Implement `formatApiError(result: Extract<ApiResult<unknown>, { ok: false }>): string` using a `switch (result.kind)` statement with a `never` exhaustiveness check so adding a new error kind causes a compile-time error until handled.

4. **Typed Page Object Base Class (`src/pages/BasePage.ts`)**:
   - Create an abstract `BasePage` class using `readonly` fields, `protected` helper methods, and a `public` `goto()` method.
   - Create a `LoginPage extends BasePage` subclass using `override` on `goto()`.

5. **Compile-Time Negative Type Tests (`tests/type-tests.ts`)**:
   - Write at least 4 `@ts-expect-error` assertions proving that invalid usage is rejected at compile time:
     - Passing an invalid environment key to a function expecting `EnvironmentName`.
     - Mutating a property on `ENVIRONMENTS.staging`.
     - Accessing `result.data` on an `ApiResult<User>` before narrowing on `result.ok`.
     - Omitting a required field from an `EnvironmentConfig`.

#### Verification Checklist

- [ ] `npx tsc --noEmit` exits with code `0`.
- [ ] Zero occurrences of `any`, `@ts-ignore`, or unsafe `as` casts in `src/`.
- [ ] Every `@ts-expect-error` in `tests/type-tests.ts` is actively suppressing a real type error (TypeScript fails if a `@ts-expect-error` is unused).
- [ ] Unit tests in Vitest verify `getEnvironmentConfig`, `safeFetchJson` (success, HTTP 500, network error, invalid JSON), and `formatApiError`.

---

::: tip Next Step
Start with [1.1 Setup & TypeScript in the Build Process](./01-setup-and-build), or jump back to the [TypeScript Study Plan Overview](/learn/typescript/).
:::
