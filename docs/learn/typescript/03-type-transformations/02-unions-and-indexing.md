---
description: Master TypeScript unions and indexed access types — discriminated unions, Extract, Exclude, Obj[keyof Obj], Arr[number], and deriving value unions from as const objects and arrays.
---

# 3.2 Unions & Indexing

> **Core Idea**: Unions represent **sets of possible types**, and indexed access (`T[K]`) lets you **slice into objects, arrays, tuples, and unions** to pull out exactly the subset of types you need.

---

## 1. Union Terminology

Being precise with vocabulary makes TypeScript error messages and handbook docs click immediately:

- **Union type**: `A | B | C` — a value can be **one of** these members.
- **Discriminated union**: A union of object types that share a common literal property (the **discriminator**, e.g. `type`, `status`, or `kind`) so TypeScript can narrow reliably.
- **Union member**: Each individual branch of a union.

```ts
type PlaywrightEvent =
  | { type: 'click'; selector: string; x: number; y: number }
  | { type: 'fill'; selector: string; value: string }
  | { type: 'navigate'; url: string }
  | { type: 'assert'; passed: boolean; message?: string };
```

Here `type` is the **discriminator**, and each object is a **union member**.

---

## 2. Filtering Unions with `Extract<T, U>` and `Exclude<T, U>`

Built-in utility types let you filter union members declaratively without re-writing them:

### `Extract<Union, Match>` — Keep Matching Members

`Extract<T, U>` keeps every member of `T` that is assignable to `U`.

```ts
// Keep only events that target a DOM selector
type SelectorEvent = Extract<PlaywrightEvent, { selector: string }>;
//   ^? { type: 'click'; selector: string; x: number; y: number }
//    | { type: 'fill'; selector: string; value: string }

// Keep only the 'click' event by matching its discriminator
type ClickEvent = Extract<PlaywrightEvent, { type: 'click' }>;
//   ^? { type: 'click'; selector: string; x: number; y: number }
```

### `Exclude<Union, Match>` — Remove Matching Members

`Exclude<T, U>` removes every member of `T` that is assignable to `U`.

```ts
// Everything except assertion events
type ActionEvent = Exclude<PlaywrightEvent, { type: 'assert' }>;
//   ^? { type: 'click'; ... } | { type: 'fill'; ... } | { type: 'navigate'; ... }

// Remove multiple members at once using a union in the second argument
type NonDomEvent = Exclude<PlaywrightEvent, { type: 'click' | 'fill' }>;
//   ^? { type: 'navigate'; url: string } | { type: 'assert'; passed: boolean; message?: string }
```

> **Tip**: `Extract` and `Exclude` operate on **unions**, whereas `Pick` and `Omit` operate on **object properties**. Don't mix them up!

---

## 3. Indexed Access Types (`T[K]`)

Just like you look up a property on a JavaScript object with `obj['key']`, you can look up a property's **type** on a TypeScript type with `Type['key']`.

```ts
interface TestRunSummary {
  runId: string;
  stats: {
    passed: number;
    failed: number;
    flaky: number;
  };
  environment: 'ci' | 'local';
}

type RunStats = TestRunSummary['stats'];
//   ^? { passed: number; failed: number; flaky: number }

type FlakyCount = TestRunSummary['stats']['flaky'];
//   ^? number
```

### Indexing with a Union of Keys

If you pass a **union of keys** inside `[...]`, TypeScript returns a **union of the corresponding property types**:

```ts
type RunMeta = TestRunSummary['runId' | 'environment'];
//   ^? string | 'ci' | 'local' (simplifies to `string`)
```

### Extracting the Discriminator Union

Indexing a discriminated union directly by its discriminator key extracts all possible discriminator values:

```ts
type EventType = PlaywrightEvent['type'];
//   ^? 'click' | 'fill' | 'navigate' | 'assert'
```

---

## 4. Deriving Value Unions from `as const` Objects (`Obj[keyof Obj]`)

Without `as const`, TypeScript widens object property values to general primitives (`string`, `number`). With `as const`, every property becomes a `readonly` literal type.

Combining `typeof`, `keyof`, and indexed access gives you a **union of all values** in an object:

```ts
const TEST_STATUS = {
  PASSED: 'passed',
  FAILED: 'failed',
  SKIPPED: 'skipped',
  TIMED_OUT: 'timedOut',
} as const;

type TestStatusMap = typeof TEST_STATUS;

// Union of keys: 'PASSED' | 'FAILED' | 'SKIPPED' | 'TIMED_OUT'
type TestStatusKey = keyof TestStatusMap;

// Union of values: 'passed' | 'failed' | 'skipped' | 'timedOut'
type TestStatus = TestStatusMap[keyof TestStatusMap];
```

You can also index a subset of keys:

```ts
type FailureStatus = TestStatusMap['FAILED' | 'TIMED_OUT'];
//   ^? 'failed' | 'timedOut'
```

**Why prefer `as const` objects over `enum`?**
- Zero extra runtime IIFE code emitted.
- Works seamlessly with plain string literals (you can pass `'passed'` directly without importing an enum).
- Easy to slice with `Exclude` or indexed access.

---

## 5. Deriving Element Unions from `as const` Arrays (`Arr[number]`)

Arrays and tuples are indexed by `number`. Using `[number]` on a `readonly` tuple created with `as const` extracts the exact union of its elements:

```ts
const SUPPORTED_BROWSERS = ['chromium', 'firefox', 'webkit'] as const;

type BrowserName = (typeof SUPPORTED_BROWSERS)[number];
//   ^? 'chromium' | 'firefox' | 'webkit'
```

You can also index specific tuple positions:

```ts
type PrimaryBrowser = (typeof SUPPORTED_BROWSERS)[0];
//   ^? 'chromium'

type NonWebkitBrowser = (typeof SUPPORTED_BROWSERS)[0 | 1];
//   ^? 'chromium' | 'firefox'
```

### Real-World SDET Pattern: Data-Driven Test Matrix

```ts
const VIEWPORTS = [
  { name: 'mobile', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

type ViewportConfig = (typeof VIEWPORTS)[number];
type ViewportName = ViewportConfig['name'];
//   ^? 'mobile' | 'tablet' | 'desktop'
```

Every time you add a new viewport object to `VIEWPORTS`, both `ViewportConfig` and `ViewportName` update automatically.

---

## Hands-on Exercise

Given the discriminated union `ApiResult` and the `as const` config values below, derive each type using `Extract`, `Exclude`, and indexed access — without hardcoding any string literals.

```ts
import { expectTypeOf } from 'vitest';

type ApiResult =
  | { status: 'success'; statusCode: 200; data: { id: string } }
  | { status: 'created'; statusCode: 201; data: { id: string } }
  | { status: 'client_error'; statusCode: 400 | 404; error: string }
  | { status: 'server_error'; statusCode: 500 | 503; error: string; retryAfter?: number };

const HTTP_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;

const RETRYABLE_CODES = {
  RATE_LIMITED: 429,
  BAD_GATEWAY: 502,
  UNAVAILABLE: 503,
} as const;

// TODO: Derive these types
type ErrorResult = unknown;
type SuccessStatus = unknown;
type HttpMethod = unknown;
type MutatingMethod = unknown;
type RetryableStatusCode = unknown;

// Type-level assertions
expectTypeOf<ErrorResult>().toEqualTypeOf<
  | { status: 'client_error'; statusCode: 400 | 404; error: string }
  | { status: 'server_error'; statusCode: 500 | 503; error: string; retryAfter?: number }
>();
expectTypeOf<SuccessStatus>().toEqualTypeOf<'success' | 'created'>();
expectTypeOf<HttpMethod>().toEqualTypeOf<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>();
expectTypeOf<MutatingMethod>().toEqualTypeOf<'POST' | 'PUT' | 'PATCH' | 'DELETE'>();
expectTypeOf<RetryableStatusCode>().toEqualTypeOf<429 | 502 | 503>();
```

::: details Solution
```ts
type ErrorResult = Extract<ApiResult, { error: string }>;
type SuccessStatus = Extract<ApiResult, { data: unknown }>['status'];
type HttpMethod = (typeof HTTP_METHODS)[number];
type MutatingMethod = Exclude<HttpMethod, 'GET'>;
type RetryableStatusCode = (typeof RETRYABLE_CODES)[keyof typeof RETRYABLE_CODES];
```

**Why it works**:
- `Extract<ApiResult, { error: string }>` matches both error branches because both declare `error: string`.
- `Extract<ApiResult, { data: unknown }>['status']` narrows to the two success branches and then indexes `'status'` to get `'success' | 'created'`.
- `(typeof HTTP_METHODS)[number]` turns the `as const` tuple into a string literal union; `Exclude<HttpMethod, 'GET'>` removes `'GET'`.
- `(typeof RETRYABLE_CODES)[keyof typeof RETRYABLE_CODES]` pulls out the union of numeric literal values `429 | 502 | 503`.
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Indexed Access Types](https://www.typescriptlang.org/docs/handbook/2/indexed-access-types.html)
- [TypeScript Handbook — Utility Types (`Extract`, `Exclude`)](https://www.typescriptlang.org/docs/handbook/utility-types.html#extracttype-union)
- [TypeScript Handbook — Literal Types & `as const`](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html#literal-inference)

---

**Previous**: [← 3.1 Inference Basics](./01-inference-basics) · **Next**: [3.3 Template Literal Types →](./03-template-literals) · **Practice**: [Section 3 Tests & Q&A](./tests-and-qa#3-2-unions-indexing)
