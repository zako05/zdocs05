---
description: Section 5 of TypeScript for SDETs — Advanced TypeScript Patterns covering branded types, globals and declaration merging, type predicates and assertion functions, classes and the builder pattern, external libraries, identity functions and NoInfer, plus challenges and a Playwright capstone.
---

# Section 5: Advanced TypeScript Patterns

> **Focus**: Framework Architecture Patterns — building ergonomic, impossible-to-misuse test frameworks, custom matchers, fluent scenario builders, and runtime-safe wrappers around third-party libraries.
>
> **How to use this section**: Every topic guide below is completely self-contained with SDET-focused examples, hands-on exercises, and authoritative references. Work through 5.1 → 5.7 in order, test your retention with the [Section 5 Topic Tests & Q&A](./tests-and-qa), and then build the **Section 5 Capstone Project** at the bottom of this page.

---

## Study Checklist

- [ ] **5.1** [Branded Types](./01-branded-types) — structural vs nominal typing, `unique symbol` brands, reusable `Brand<T, B>` helper, validation boundaries, branded index signatures
- [ ] **5.2** [Globals & Declaration Merging](./02-globals-and-declaration-merging) — global scope vs modules, `declare global`, extending `Window` & `NodeJS.ProcessEnv`, module augmentation for Playwright/Vitest matchers, ambient `.d.ts` files
- [ ] **5.3** [Type Predicates & Assertion Functions](./03-type-predicates-and-assertions) — `val is T`, filtering arrays cleanly, `asserts val is T`, avoiding TS2775, combining predicates/assertions with generics and brands
- [ ] **5.4** [Classes & The Builder Pattern](./04-classes-and-builder-pattern) — classes as types and values, `this is ...` & `asserts this is ...`, fluent type-safe builders accumulating generic state, chainable middleware & Playwright scenario builders
- [ ] **5.5** [Working with External Libraries](./05-external-libraries) — bundled `.d.ts` vs `@types/*`, reading Playwright/Zod/Express/Lodash definitions, extracting unexported types, Zod + generics wrappers, `declare module` overrides
- [ ] **5.6** [Identity Functions & `NoInfer`](./06-identity-functions-and-noinfer) — identity functions as ergonomic `as const` alternatives, constraining identity functions, `NoInfer<T>` (TS 5.4+), reverse mapped types for self-referencing configs
- [ ] **5.7** [Advanced Patterns Challenges](./07-challenges) — merging dynamic objects with globals, narrowing with an array, Zod-validated request handler, dynamic reducer, fluent scenario runner
- [ ] **Checkpoints** [Section 5: Topic Tests & Q&A](./tests-and-qa) — 2–3 targeted Q&A and coding drills for every topic (5.1–5.7)
- [ ] **Section 5 Capstone** — Build a **Fluent Type-Safe Playwright Test Builder & Custom Matcher Library** (details below)

---

## Why These Patterns Matter for SDETs

In Sections 1–4 you learned how to type data, validate runtime contracts with Zod, transform types, and write generic helpers. **Section 5** is where those skills graduate into **framework design**:

- **Branded Types** stop a test helper from accidentally passing an `OrderId` where a `UserId` is expected, or sending an unvalidated string where a sanitized `AuthToken` is required.
- **Declaration Merging & Module Augmentation** let you add custom Playwright matchers (like `expect(response).toMatchZodSchema(UserSchema)`) or typed `process.env` variables with full IDE autocomplete and zero `as any`.
- **Type Predicates & Assertion Functions** turn runtime test assertions (`assertAuthenticated(session)`) into compile-time narrowing guarantees for every line that follows.
- **The Builder Pattern** lets QA engineers chain `.withUser('admin').withFeatureFlag('checkout-v2').run(async (ctx) => ...)` where `ctx` knows the exact accumulated state at every step.
- **External Library Mastery & `NoInfer<T>`** let you wrap Playwright, Zod, or API clients without fighting inference bugs or duplicating upstream types.

---

## Section 5 Capstone Project: Fluent Type-Safe Playwright Test Builder & Custom Matcher Library

Put every pattern from Section 5 together by building a miniature, production-grade Playwright testing framework layer in your `ts-sdet-lab` repository.

### Architecture & Requirements

1. **Branded Domain Types (`src/brands.ts`)**
   - Define a reusable `Brand<T, TBrand>` utility using a `unique symbol`.
   - Create branded types: `UserId`, `OrderId`, `AuthToken`, and `TestId` (template literal branded or validated `data-testid` string).
   - Provide runtime assertion functions (`assertUserId`, `assertAuthToken`) and type predicates (`isOrderId`) that act as validation boundaries — no raw `string` can enter test helpers without passing through a validator.

2. **Typed Environment & Custom Playwright Matchers (`src/env.d.ts`, `src/matchers.ts`)**
   - Augment `NodeJS.ProcessEnv` so `process.env.TEST_BASE_URL` and `process.env.API_KEY` are strongly typed, backed by a startup assertion function `assertTestEnv()`.
   - Create two custom Playwright `expect.extend` matchers:
     - `toMatchZodSchema(schema)` — validates an `APIResponse` JSON body or plain object against any Zod schema and prints formatted Zod issues on failure.
     - `toHaveTestId(id: TestId)` — asserts a `Locator` has the expected branded `data-testid`.
   - Use **module augmentation** on `@playwright/test` (`Matchers<R>`) so both custom matchers have full TypeScript autocomplete and type checking in every `.spec.ts` file.

3. **Fluent Type-Safe Scenario Builder (`src/scenario-builder.ts`)**
   - Implement a generic `ScenarioBuilder<TContext>` class (tRPC-style) that accumulates typed context across chained calls:
     - `.withApiContext(baseUrl)` → adds `{ apiBaseUrl: string }` to `TContext`
     - `.withAuth(role)` → adds `{ authToken: AuthToken; userId: UserId; role: TRole }` to `TContext`
     - `.withFixture(key, factory)` → dynamically adds `{ [K in Key]: TValue }` to `TContext`
     - `.withAssertion(predicate)` → narrows or validates `TContext` before execution
     - `.run(fn: (ctx: TContext) => Promise<void>)` → executes all setup steps in order, passes the exact accumulated `TContext` to `fn`, and runs cleanup hooks in reverse order.
   - Include a class-level assertion method `assertHasAuth()` using `asserts this is ...` or a state-narrowing helper.

4. **Identity Config Helper with `NoInfer<T>` (`src/define-suite.ts`)**
   - Build a `defineSuiteConfig` identity function using `NoInfer<T>` and reverse mapped types so users declare `environments` (e.g., `dev`, `staging`, `prod`) and `defaultEnvironment` is strictly constrained to one of the declared keys — without widening or breaking inference.

5. **Verification & Negative Type Tests (`tests/capstone.spec.ts`)**
   - Write passing Playwright/Vitest tests exercising the builder, custom matchers, and config helper.
   - Write `@ts-expect-error` negative type tests proving:
     - Passing a `UserId` to a function expecting an `OrderId` fails to compile.
     - Accessing `ctx.authToken` inside `.run(ctx => ...)` *before* calling `.withAuth(...)` fails to compile.
     - Passing an unknown environment name to `defaultEnvironment` in `defineSuiteConfig` fails to compile.
   - Pass `npx tsc --noEmit` with `"strict": true` and `"noUncheckedIndexedAccess": true`.

### Deliverables Checklist
- [ ] `src/brands.ts` — `Brand<T, B>` + validation boundaries
- [ ] `src/env.d.ts` & `src/matchers.ts` — `ProcessEnv` augmentation + custom Playwright `expect` matchers
- [ ] `src/scenario-builder.ts` — fluent generic `ScenarioBuilder<TContext>` with cleanup
- [ ] `src/define-suite.ts` — `NoInfer<T>` + reverse mapped config helper
- [ ] `tests/capstone.spec.ts` — runtime tests + `@ts-expect-error` type tests passing `tsc --noEmit`

---

**Next**: Start with [5.1 Branded Types](./01-branded-types) · Or jump to [Section 5: Topic Tests & Q&A](./tests-and-qa)
