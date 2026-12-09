---
description: Master TypeScript Type Predicates and Assertion Functions — val is T, filtering arrays cleanly, asserts val is T, solving TS2775, and combining predicates and assertions with generics and branded types.
---

# 5.3 Type Predicates & Assertion Functions

In Section 1 you learned built-in narrowing (`typeof`, `in`, `instanceof`, discriminated unions). Those work great inline, but in real test suites you want **reusable narrowing helpers** — like `isApiError(res)`, `assertAuthenticated(session)`, or filtering out `null`/`undefined` from a list of DOM elements.

TypeScript gives you two specialized return-type annotations for building custom control-flow narrowing:
1. **Type Predicates** (`val is T`) — returns a `boolean` and narrows inside `if (...)` / `.filter(...)`.
2. **Assertion Functions** (`asserts val is T` / `asserts condition`) — throws on failure and narrows **every line after the call**.

---

## 1. Type Predicates (`val is T`)

A normal function returning `boolean` does **not** narrow types for its caller:

```ts
interface ApiSuccess { status: 'ok'; data: { id: string } }
interface ApiFailure { status: 'error'; message: string }
type ApiResult = ApiSuccess | ApiFailure;

// ❌ Plain boolean return does NOT narrow in the caller
function isApiSuccess(res: ApiResult): boolean {
  return res.status === 'ok';
}

declare const result: ApiResult;
if (isApiSuccess(result)) {
  // ❌ Property 'data' does not exist on type 'ApiResult'
  console.log(result.data.id);
}
```

Replace `: boolean` with the **type predicate** `: res is ApiSuccess`:

```ts
// ✅ Type predicate tells TypeScript: "if this returns true, res is ApiSuccess"
function isApiSuccess(res: ApiResult): res is ApiSuccess {
  return res.status === 'ok';
}

if (isApiSuccess(result)) {
  // ✅ Narrowed to ApiSuccess!
  console.log(result.data.id);
} else {
  // ✅ Even the `else` branch is narrowed to ApiFailure!
  console.log(result.message);
}
```

> **Caution — TypeScript trusts your predicate**:
> TypeScript only checks that the narrowed type (`ApiSuccess`) is assignable to the parameter type (`ApiResult`) and that the function returns a `boolean`. It does **not** verify that your runtime logic actually proves `res is ApiSuccess`! A buggy predicate (`return true;`) behaves like a hidden `as` cast. Always unit-test your type predicates.

---

## 2. Filtering Arrays Cleanly

One of the most common SDET pain points is filtering `null` or `undefined` out of an array (for example, collecting `data-testid` attributes from Playwright locators):

```ts
const rawIds: Array<string | null> = ['btn-submit', null, 'input-email', null];

// TypeScript 5.5+ automatically infers type predicates for simple inline arrow functions!
const modernIds = rawIds.filter((id) => id !== null);
// ^? string[]  (in TS 5.5+)

// However, passing `Boolean` directly STILL does NOT narrow!
const notNarrowed = rawIds.filter(Boolean);
// ^? (string | null)[]  ❌ Still includes null!
```

For reusable helpers (and pre-5.5 codebases or complex checks), write a generic **type predicate** `isDefined`:

```ts
export function isDefined<T>(value: T | null | undefined): value is T {
  return value !== null && value !== undefined;
}

const cleanIds = rawIds.filter(isDefined);
// ^? string[]  ✅ Clean, reusable, works everywhere!
```

You can also use type predicates with `.find()` to narrow the returned element:

```ts
type TestEvent =
  | { type: 'click'; selector: string }
  | { type: 'network'; url: string; status: number };

const isNetworkEvent = (e: TestEvent): e is Extract<TestEvent, { type: 'network' }> =>
  e.type === 'network';

declare const events: TestEvent[];
const firstNetwork = events.find(isNetworkEvent);
// ^? { type: 'network'; url: string; status: number } | undefined
```

---

## 3. Assertion Functions (`asserts val is T` and `asserts condition`)

In automated tests, you rarely want `if (isValid(x)) { ... } else { throw ... }` repeated 50 times. You want a single line: **verify the condition, throw a clear error if false, and narrow the variable for the rest of the test**.

That's exactly what **Assertion Functions** do.

### Form 1: Narrowing a Value (`asserts val is T`)

```ts
export function assertDefined<T>(
  value: T | null | undefined,
  label = 'value',
): asserts value is T {
  if (value === null || value === undefined) {
    throw new Error(`Expected ${label} to be defined, but got ${String(value)}`);
  }
}

async function testOrderReceipt(orders: Array<{ id: string; total: number }>) {
  const firstOrder = orders[0]; // { id: string; total: number } | undefined (with noUncheckedIndexedAccess)

  assertDefined(firstOrder, 'firstOrder');

  // From this line onward, TypeScript KNOWS firstOrder is { id: string; total: number }!
  console.log(firstOrder.id, firstOrder.total);
}
```

### Form 2: Asserting an Arbitrary Boolean Condition (`asserts condition`)

```ts
export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function handleResponse(res: ApiResult) {
  assert(res.status === 'ok', 'API call must succeed');
  // TypeScript narrows `res` to `ApiSuccess` automatically!
  return res.data.id;
}
```

---

## 4. Avoiding TS2775: The Explicit Type Annotation Gotcha

If you write an assertion function as an **arrow function** assigned to a `const`, TypeScript throws one of its most confusing errors:

```ts
// ❌ TS2775: Assertions require every name in the call target
// to be declared with an explicit type annotation.
const assertIsString = (val: unknown): asserts val is string => {
  if (typeof val !== 'string') {
    throw new Error('Not a string');
  }
};

function test(x: unknown) {
  assertIsString(x); // ❌ TS2775 error occurs right here at the call site!
}
```

**Why does TS2775 happen?**
Control-flow analysis needs to know whether a call is an assertion function *before* it finishes inferring the types of expressions. With a `const` arrow function without an explicit annotation on the variable itself, TypeScript would hit a circularity in its checker.

### Two Clean Fixes for TS2775

1. **Preferred: Use a `function` declaration** (the cleanest and most idiomatic fix):
   ```ts
   function assertIsString(val: unknown): asserts val is string {
     if (typeof val !== 'string') {
       throw new Error('Not a string');
     }
   }
   ```
2. **If you must use an arrow function (or object method): Add an explicit type annotation to the variable**:
   ```ts
   type AssertIsString = (val: unknown) => asserts val is string;

   const assertIsString: AssertIsString = (val) => {
     if (typeof val !== 'string') {
       throw new Error('Not a string');
     }
   };
   ```

---

## 5. Combining Predicates & Assertions with Generics and Branded Types

Type predicates and assertion functions shine brightest when combined with **Section 5.1 Branded Types** and **Section 4 Generics**:

### Branded Validation Boundaries via Assertion Functions

```ts
declare const brand: unique symbol;
type Brand<T, TBrand extends string> = T & { readonly [brand]: TBrand };

type AuthToken = Brand<string, 'AuthToken'>;

// Type predicate for branching logic
export function isAuthToken(value: unknown): value is AuthToken {
  return typeof value === 'string' && value.startsWith('eyJ') && value.length > 20;
}

// Assertion function for test setup / fail-fast validation
export function assertAuthToken(value: unknown): asserts value is AuthToken {
  if (!isAuthToken(value)) {
    throw new Error(`Invalid AuthToken: ${JSON.stringify(value)}`);
  }
}

// Usage in a Playwright test:
function callProtectedEndpoint(token: AuthToken) {
  // ...
}

function runTest(rawHeader: string | undefined) {
  assertAuthToken(rawHeader);
  // rawHeader is now narrowed from `string | undefined` -> `AuthToken`!
  callProtectedEndpoint(rawHeader);
}
```

### Generic Property Existence Guard (`hasProperty`)

```ts
export function hasProperty<T extends object, K extends PropertyKey>(
  obj: T,
  key: K,
): obj is T & Record<K, unknown> {
  return key in obj;
}

function inspectError(err: unknown) {
  if (typeof err === 'object' && err !== null && hasProperty(err, 'statusCode')) {
    // err is narrowed to `object & Record<'statusCode', unknown>`
    console.log('HTTP status:', err.statusCode);
  }
}
```

---

## Hands-on Exercise

You are writing API test utilities for a Playwright suite.

**Task**:
1. Write a generic type predicate `isNonEmptyArray<T>(arr: readonly T[]): arr is readonly [T, ...T[]]` that narrows an array to a non-empty tuple so `arr[0]` is guaranteed to be `T` (not `T | undefined` under `noUncheckedIndexedAccess`).
2. Write an assertion function `assertStatusOk(res: { status: number; body: unknown }): asserts res is { status: 200; body: unknown }` (avoiding TS2775!).
3. Write a branded type `IsoDateString` and an assertion function `assertIsoDate(val: unknown): asserts val is IsoDateString`.

::: details Solution
```ts
// 1. Generic non-empty array type predicate
export function isNonEmptyArray<T>(
  arr: readonly T[],
): arr is readonly [T, ...T[]] {
  return arr.length > 0;
}

const items: string[] = ['first', 'second'];
if (isNonEmptyArray(items)) {
  const first: string = items[0]; // ✅ string, not string | undefined!
  console.log(first);
}

// 2. Assertion function using `function` declaration (avoids TS2775)
export function assertStatusOk(res: {
  status: number;
  body: unknown;
}): asserts res is { status: 200; body: unknown } {
  if (res.status !== 200) {
    throw new Error(`Expected HTTP 200, got ${res.status}`);
  }
}

const response = { status: 200 as number, body: { ok: true } };
assertStatusOk(response);
const status: 200 = response.status; // ✅ Narrowed to literal 200

// 3. Branded type + assertion function
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };
export type IsoDateString = Brand<string, 'IsoDateString'>;

export function assertIsoDate(val: unknown): asserts val is IsoDateString {
  if (
    typeof val !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(val) ||
    Number.isNaN(Date.parse(val))
  ) {
    throw new Error(`Invalid ISO date string: ${JSON.stringify(val)}`);
  }
}

const raw: unknown = '2026-08-15T10:30:00.000Z';
assertIsoDate(raw);
const createdAt: IsoDateString = raw; // ✅ Narrowed to IsoDateString
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Narrowing & Using Type Predicates](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates)
- [TypeScript 3.7 Release Notes — Assertion Functions](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-7.html#assertion-functions)
- [TypeScript 5.5 Release Notes — Inferred Type Predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html#inferred-type-predicates)

---

**Practice**: [Section 5 Topic Tests & Q&A](./tests-and-qa#53-type-predicates-assertion-functions) · **Next**: [5.4 Classes & The Builder Pattern](./04-classes-and-builder-pattern)
