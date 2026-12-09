---
description: Section 5 Topic Tests & Q&A for Advanced TypeScript Patterns — targeted conceptual questions and short coding drills with collapsible answers for topics 5.1 through 5.7.
---

# Section 5: Topic Tests & Q&A

Test your mastery of every topic in **Section 5: Advanced TypeScript Patterns**. Try answering each question or writing each drill before expanding the collapsible answer.

---

## 5.1 Branded Types {#51-branded-types}

### Q1: Why use `declare const brand: unique symbol` instead of `{ __brand: TBrand }`?
::: details Answer
1. **Zero runtime footprint**: `declare const brand: unique symbol` is purely compile-time and emits no JavaScript.
2. **Unforgeable**: Because the `unique symbol` is unexported, external code cannot accidentally collide with the key or forge a matching plain object literal `{ __brand: 'UserId' }`.
3. **Clean IntelliSense**: It doesn't clutter autocomplete suggestions on primitives with a fake `__brand` property.
:::

### Q2: Why can a `UserId` (`Brand<string, 'UserId'>`) be passed to `console.log(str: string)`, but a `string` cannot be passed to `getUser(id: UserId)`?
::: details Answer
Because `Brand<string, 'UserId'>` is an **intersection** (`string & { readonly [brand]: 'UserId' }`), which makes `UserId` a **subtype** of `string`. Subtypes are always assignable to their supertype (`UserId` → `string`), but a supertype is never assignable to a subtype (`string` → `UserId`) without passing through a validation boundary.
:::

### Drill 5.1: Branded Timeout Helper
Write a branded `Seconds` type and a `toSeconds(n: number): Seconds` validator that rejects `NaN`, `Infinity`, and negative numbers, plus a `wait(duration: Seconds)` function.

::: details Solution
```ts
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

export type Seconds = Brand<number, 'Seconds'>;

export function toSeconds(n: number): Seconds {
  if (!Number.isFinite(n) || n < 0) {
    throw new Error(`Expected non-negative finite seconds, got: ${n}`);
  }
  return n as Seconds;
}

export function wait(duration: Seconds): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, duration * 1000));
}
```
:::

---

## 5.2 Globals & Declaration Merging {#52-globals-declaration-merging}

### Q1: You put `declare global { interface Window { __QA__: boolean } }` in `src/globals.d.ts` and get TS2669. Why, and how do you fix it?
::: details Answer
`TS2669` happens because `declare global` is only allowed inside a **module** (a file with at least one top-level `import` or `export`). Without an `import`/`export`, TypeScript treats the file as a global script where `declare global` is redundant/invalid.
**Fix**: Add `export {};` at the top or bottom of `src/globals.d.ts` (or remove the `declare global` wrapper if you intentionally want a pure script file).
:::

### Q2: Can you use declaration merging to add a new property to an existing `type` alias?
::: details Answer
**No.** TypeScript only merges `interface` and `namespace` declarations (plus certain class/enum/function combinations). Declaring two `type` aliases with the same name produces a `Duplicate identifier` error. That's why library extension points (`Window`, `NodeJS.ProcessEnv`, Playwright's `Matchers<R>`, Vitest's `Assertion<T>`) are always defined as `interface`s.
:::

### Drill 5.2: Augment Playwright's `Matchers<R>`
Write the TypeScript module augmentation to add a custom matcher `toHaveStatus(code: number): R` to `@playwright/test`.

::: details Solution
```ts
import '@playwright/test';

declare module '@playwright/test' {
  interface Matchers<R> {
    toHaveStatus(code: number): R;
  }
}
```
:::

---

## 5.3 Type Predicates & Assertion Functions {#53-type-predicates-assertion-functions}

### Q1: What is the difference between a Type Predicate (`val is T`) and an Assertion Function (`asserts val is T`)?
::: details Answer
- **Type Predicate (`val is T`)**: Returns a `boolean`. Narrows `val` inside conditional branches (`if (isT(x)) { ... }`) and array methods (`.filter(isT)` / `.find(isT)`). Never throws.
- **Assertion Function (`asserts val is T`)**: Returns `void` (or throws an `Error`). Narrows `val` for **all subsequent lines in the same scope** after the call, without needing an `if` block.
:::

### Q2: Why does `const assertUser = (u: unknown): asserts u is User => { ... }` trigger TS2775 at the call site, and what are the two fixes?
::: details Answer
Control-flow analysis needs to know whether a call target is an assertion function *before* inferring expression types. An unannotated `const` arrow function causes a circularity, raising `TS2775: Assertions require every name in the call target to be declared with an explicit type annotation`.
**Two fixes**:
1. Use a `function` declaration: `function assertUser(u: unknown): asserts u is User { ... }` (preferred).
2. Add an explicit type annotation to the `const`: `const assertUser: (u: unknown) => asserts u is User = (u) => { ... }`.
:::

### Drill 5.3: Filter `null` and `undefined`
Write a generic `isPresent<T>` type predicate and use it to narrow `Array<string | null | undefined>` to `string[]`.

::: details Solution
```ts
function isPresent<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

const raw: Array<string | null | undefined> = ['a', null, 'b', undefined];
const clean: string[] = raw.filter(isPresent);
```
:::

---

## 5.4 Classes & The Builder Pattern {#54-classes-the-builder-pattern}

### Q1: When you pass a Page Object class `LoginPage` as a function argument (`createPage(LoginPage)`), why is `(Ctor: LoginPage)` wrong?
::: details Answer
In type position, `LoginPage` refers to an **instance** of the class (`new LoginPage()`), not the constructor function itself. To accept the class constructor as an argument, type the parameter as `typeof LoginPage` or a construct signature `new (...args: any[]) => T`.
:::

### Q2: Why must fluent builder methods return a **new** instance (or cast return type) with an updated generic parameter instead of returning `this`?
::: details Answer
Because TypeScript's type of an existing variable does not mutate when you call a method on it (except via `asserts this is ...` narrowing). Returning a new `Builder<TState & TAdded>` allows each chained call to produce an expression with a progressively enriched type parameter — and also keeps builders immutable and safely reusable as base templates!
:::

### Drill 5.4: Class-Level `asserts this is`
Add an `assertConnected()` method to the class below so `send()` can safely use `this.socket` without `!` or `as`.

```ts
class WsTestClient {
  socket?: { send(msg: string): void };
  // Add assertConnected() here
  sendMessage(msg: string) {
    this.assertConnected();
    this.socket.send(msg);
  }
}
```

::: details Solution
```ts
class WsTestClient {
  socket?: { send(msg: string): void };

  assertConnected(): asserts this is this & { socket: { send(msg: string): void } } {
    if (!this.socket) {
      throw new Error('WebSocket is not connected');
    }
  }

  sendMessage(msg: string) {
    this.assertConnected();
    this.socket.send(msg); // ✅ `this.socket` is guaranteed defined
  }
}
```
:::

---

## 5.5 Working with External Libraries {#55-working-with-external-libraries}

### Q1: A third-party library exports `fetchData(url, options)` but does NOT export the `options` interface. How do you type a wrapper's `options` parameter without copy-pasting?
::: details Answer
Use `Parameters<typeof fetchData>[1]` (wrapped in `NonNullable<...>` if the parameter is optional):
```ts
type FetchDataOptions = NonNullable<Parameters<typeof fetchData>[1]>;
```
This keeps your wrapper automatically synchronized whenever the library updates.
:::

### Q2: What is the caveat when using `Parameters<typeof fn>` or `ReturnType<typeof fn>` on an **overloaded** library function?
::: details Answer
TypeScript's `Parameters<T>` and `ReturnType<T>` conditional types only resolve against the **last overload signature** of an overloaded function — not the union of all overloads. Always inspect the `.d.ts` file to check whether a function is overloaded before relying on `Parameters<T>`.
:::

### Drill 5.5: Ambient Declaration for an Untyped Library
Write a `.d.ts` declaration for an untyped npm package `'test-data-seed'` that exports a single async function `seedTenant(name: string): Promise<{ tenantId: string }>`.

::: details Solution
```ts
// src/types/test-data-seed.d.ts
declare module 'test-data-seed' {
  export function seedTenant(name: string): Promise<{ tenantId: string }>;
}
```
:::

---

## 5.6 Identity Functions & `NoInfer` {#56-identity-functions-noinfer}

### Q1: What problem does `NoInfer<T>` (introduced in TS 5.4) solve?
::: details Answer
When a type parameter `T` appears in multiple argument positions (e.g., `availableEnvs: readonly T[]` and `defaultEnv: T`), TypeScript infers `T` from **all** of them and widens `T` into a union — silently allowing typos in `defaultEnv`. Wrapping `defaultEnv: NoInfer<T>` blocks TypeScript from inferring `T` from that argument, forcing it to be checked strictly against the `T` inferred from `availableEnvs`.
:::

### Q2: How does a Reverse Mapped Type infer keys into callbacks?
::: details Answer
When a generic parameter `TKey extends string` is used as the key union of a homomorphic mapped type `{ [K in TKey]: (key: K) => void }`, TypeScript infers `TKey` from the object literal's property names and distributes each specific literal key `K` back into that property's value/callback type.
:::

### Drill 5.6: Constrained `defineSelectors` Identity Function
Write a `defineSelectors` identity function that requires every value to start with `data-testid=` while preserving exact literal keys and values (without requiring `as const` at the call site).

::: details Solution
```ts
export function defineSelectors<
  const T extends Record<string, `data-testid=${string}`>,
>(selectors: T): T {
  return selectors;
}

const selectors = defineSelectors({
  submitBtn: 'data-testid=submit-btn',
  emailInput: 'data-testid=email-input',
});
// selectors.submitBtn has type `'data-testid=submit-btn'` ✅
```
:::

---

## 5.7 Advanced Patterns Challenges {#57-advanced-patterns-challenges}

### Q1: Why must you use `var` (not `const` or `let`) inside `declare global { ... }` if you want a global variable to be accessible on `globalThis`?
::: details Answer
In JavaScript and TypeScript, only `var` declarations (and `function` declarations) in the global scope attach properties to the global object (`globalThis` / `window`). `declare const` and `declare let` create global lexical bindings that are accessible as bare identifiers, but are **not** properties of `globalThis`.
:::

### Q2: Why does `const list = ['a', 'b'] as const; list.includes(someString)` fail to compile, and how do you solve it cleanly?
::: details Answer
Because `ReadonlyArray<T>.includes` is typed as `(searchElement: T, fromIndex?: number): boolean` — it expects `'a' | 'b'`, not `string`. Solve it cleanly with a reusable generic type predicate:
```ts
function isOneOf<const T>(arr: readonly T[], val: unknown): val is T {
  return (arr as readonly unknown[]).includes(val);
}
```
This both accepts `string`/`unknown` safely and narrows `val` to `T` inside the `if` branch.
:::

---

**Back to**: [Section 5 Overview & Capstone Project](./)
