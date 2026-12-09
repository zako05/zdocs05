---
description: "1.4 Unions, Literals & Narrowing: null/undefined, literal assignability, typeof, truthiness, Boolean filter & Map.get() gotchas, in, instanceof, unknown in catch, never exhaustiveness, discriminated unions, switch (true), and reusable type guards."
---

# 1.4 Unions, Literals & Narrowing

Union types (`A | B`) and **type narrowing** are the heart of writing bug-free TypeScript. In test automation, values are rarely one simple shape: an environment variable might be `string | undefined`, an API response might be a success payload or an error payload, and an exception in a `catch` block is `unknown`. Narrowing is how you prove to TypeScript which exact branch you are in.

---

## 1. Union Types, `null`, `undefined` & Literal Assignability

A **union** means "either this type OR that type":

```ts
type TestStatus = 'passed' | 'failed' | 'skipped' | 'timedOut';
type NullableToken = string | null;
type OptionalRetries = number | undefined;
```

### Literal Assignability
A literal type like `'staging'` is **more specific** than `string`:
- `'staging'` **is assignable** to `string`.
- `string` **is NOT assignable** to `'staging' | 'prod'` (because a general `string` could be `'banana'`).

```ts
type Environment = 'local' | 'staging' | 'prod';

function getBaseUrl(env: Environment): string {
  return `https://${env}.example.com`;
}

const ok = 'staging'; // inferred as literal 'staging' (const)
getBaseUrl(ok);       // OK!

let notOk = 'staging'; // inferred as `string` (let)
// getBaseUrl(notOk);  // Error: Argument of type 'string' is not assignable to 'Environment'
```

---

## 2. Core Narrowing Techniques

### `typeof` Narrowing
Works for JavaScript primitives (`'string'`, `'number'`, `'boolean'`, `'bigint'`, `'symbol'`, `'undefined'`, `'function'`, `'object'`). Watch out for JavaScript's quirk: `typeof null === 'object'`.

```ts
function formatTimeout(timeout: number | string): string {
  if (typeof timeout === 'number') {
    return `${timeout}ms`; // narrowed to `number`
  }
  return timeout.trim(); // narrowed to `string`
}
```

### Truthiness Narrowing
An `if (value)` check eliminates `null`, `undefined`, `''`, `0`, `false`, and `NaN`:

```ts
function getAuthHeader(token: string | undefined): string {
  if (!token) {
    throw new Error('Missing API_TOKEN environment variable');
  }
  // Narrowed to `string` (and non-empty!)
  return `Bearer ${token}`;
}
```

### The `.filter(Boolean)` Gotcha
In TypeScript < 5.5, `[ 'a', undefined, 'b' ].filter(Boolean)` stayed typed as `(string | undefined)[]`!
- In **TypeScript 5.5+**, arrow callbacks like `.filter((x) => Boolean(x))` or `.filter((x) => x !== undefined)` are **automatically inferred as type predicates**, narrowing to `string[]`.
- However, passing `.filter(Boolean)` directly still has `BooleanConstructor`'s signature `<T>(value?: T) => boolean`, so it may **not** narrow unless you write `.filter((x): x is string => Boolean(x))`, `.filter((x) => x !== undefined)`, or use `@total-typescript/ts-reset`.

```ts
const rawUrls: Array<string | undefined> = ['https://a.test', undefined, 'https://b.test'];

// TypeScript 5.5+ automatically infers type predicate here:
const validUrls = rawUrls.filter((url) => url !== undefined); // string[]
```

### The `Map.get()` Narrowing Gotcha
TypeScript does **not** narrow `map.get(key)` after `if (map.has(key))` because it cannot guarantee the `Map` wasn't mutated between calls or that `.has()` and `.get()` are linked:

```ts
const userTokens = new Map<string, string>();

// BAD: token is still `string | undefined`!
if (userTokens.has('admin')) {
  const token = userTokens.get('admin');
  // token.toUpperCase(); // Error: 'token' is possibly 'undefined'
}

// GOOD: store the result of .get() in a variable first, then narrow it
const token = userTokens.get('admin');
if (token !== undefined) {
  console.log(token.toUpperCase()); // Narrowed to `string`!
}
```

### The `in` Operator & `instanceof`
- Use `in` to check for a property on object unions.
- Use `instanceof` to narrow class instances (like `Error`, `Date`, `URL`, or custom `ApiError` classes).

```ts
type ApiSuccess = { data: string[] };
type ApiFailure = { errorMessage: string; statusCode: number };

function handleResponse(res: ApiSuccess | ApiFailure): string {
  if ('errorMessage' in res) {
    return `Failed (${res.statusCode}): ${res.errorMessage}`;
  }
  return `Loaded ${res.data.length} items`;
}
```

---

## 3. Throwing Errors & `unknown` in `catch`

With `strict: true` (specifically `useUnknownInCatchVariables`), `catch (error)` types `error` as `unknown` — **not** `Error` — because in JavaScript literally anything can be thrown (`throw 'oops'`, `throw 404`, `throw null`).

```ts
function extractErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  if (typeof error === 'string') {
    return error;
  }
  return `Unknown error: ${JSON.stringify(error)}`;
}

try {
  await fetch('https://unreachable.local');
} catch (error) {
  console.error(extractErrorMessage(error));
}
```

Throwing inside an `if` branch also narrows everything **after** the `if` block (control-flow narrowing), keeping your happy path flat and readable.

---

## 4. Discriminated Unions & `never` Exhaustiveness

A **discriminated union** (also called a tagged union) is a union of object types that all share a common literal property (the **discriminant**, e.g. `status`, `kind`, or `type`).

This is one of the highest-value patterns for SDETs modeling test outcomes, API responses, or event streams:

```ts
type TestOutcome =
  | { status: 'passed'; durationMs: number }
  | { status: 'failed'; error: string; screenshotPath: string }
  | { status: 'skipped'; reason: string };

function assertNever(value: never): never {
  throw new Error(`Unhandled case: ${JSON.stringify(value)}`);
}

function summarizeOutcome(outcome: TestOutcome): string {
  switch (outcome.status) {
    case 'passed':
      return `PASS in ${outcome.durationMs}ms`;
    case 'failed':
      return `FAIL: ${outcome.error} (${outcome.screenshotPath})`;
    case 'skipped':
      return `SKIP: ${outcome.reason}`;
    default:
      // If someone adds `{ status: 'flaky' }` later, THIS line fails to compile!
      return assertNever(outcome);
  }
}
```

Why `assertNever` is magic: when every branch of `TestOutcome` is handled, `outcome` in `default` narrows to `never` (an impossible state). The moment someone adds a 4th union member, `outcome` is no longer `never`, and `tsc` immediately points you to every `switch` statement that needs updating.

---

## 5. `switch (true)` Pattern

When your conditions are not all checking a single discriminant property (for example, checking HTTP status ranges or multiple predicates), `switch (true)` gives you clean, exhaustive-feeling branching without nested `if`/`else if` pyramids:

```ts
function classifyHttpStatus(status: number): 'success' | 'redirect' | 'client_error' | 'server_error' | 'other' {
  switch (true) {
    case status >= 200 && status < 300:
      return 'success';
    case status >= 300 && status < 400:
      return 'redirect';
    case status >= 400 && status < 500:
      return 'client_error';
    case status >= 500 && status < 600:
      return 'server_error';
    default:
      return 'other';
  }
}
```

---

## 6. Reusable Custom Type Guards (`x is T`)

When you repeat the same narrowing check across multiple test files, extract it into a **type predicate** function whose return type is `param is TargetType`:

```ts
interface ApiErrorBody {
  code: string;
  message: string;
}

export function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return (
    typeof value === 'object' &&
    value !== null &&
    'code' in value &&
    typeof (value as Record<string, unknown>).code === 'string' &&
    'message' in value &&
    typeof (value as Record<string, unknown>).message === 'string'
  );
}

// Usage in an API test:
const body: unknown = await response.json();
if (isApiErrorBody(body)) {
  // Narrowed to ApiErrorBody!
  console.log(body.code, body.message);
}
```

::: warning Be Careful with Type Predicates
TypeScript trusts your `value is TargetType` return annotation — it does **not** verify that your boolean logic actually checks every property of `TargetType`. Always write unit tests for custom type guards (or use Zod in Section 2 for complex API payloads).
:::

---

## Hands-on Exercise

Implement a discriminated union and narrowing helper for a Playwright API test runner:

1. Define `type CheckResult` as a discriminated union with 3 variants:
   - `{ kind: 'ok'; status: number; body: unknown }`
   - `{ kind: 'http_error'; status: number; message: string }`
   - `{ kind: 'timeout'; elapsedMs: number }`
2. Write a reusable type guard `isHttpError(res: CheckResult): res is Extract<CheckResult, { kind: 'http_error' }>` (or return type `{ kind: 'http_error'; status: number; message: string }`).
3. Write `formatCheckResult(res: CheckResult): string` using a `switch (res.kind)` with a `never` exhaustiveness check in `default`.
4. Write a helper `getTokenOrThrow(cache: Map<string, string>, env: string): string` that avoids the `Map.get()` narrowing gotcha.

::: details Solution
```ts
type CheckResult =
  | { kind: 'ok'; status: number; body: unknown }
  | { kind: 'http_error'; status: number; message: string }
  | { kind: 'timeout'; elapsedMs: number };

function isHttpError(
  res: CheckResult,
): res is { kind: 'http_error'; status: number; message: string } {
  return res.kind === 'http_error';
}

function assertNever(x: never): never {
  throw new Error(`Unexpected CheckResult: ${JSON.stringify(x)}`);
}

function formatCheckResult(res: CheckResult): string {
  switch (res.kind) {
    case 'ok':
      return `OK (${res.status})`;
    case 'http_error':
      return `HTTP ${res.status}: ${res.message}`;
    case 'timeout':
      return `Timed out after ${res.elapsedMs}ms`;
    default:
      return assertNever(res);
  }
}

function getTokenOrThrow(cache: Map<string, string>, env: string): string {
  const token = cache.get(env);
  if (token === undefined) {
    throw new Error(`No auth token cached for environment: ${env}`);
  }
  return token;
}
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)
- [TypeScript 5.5 Release Notes: Inferred Type Predicates](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-5.html#inferred-type-predicates)
- [Total TypeScript: Discriminated Unions](https://www.totaltypescript.com/discriminated-unions-are-a-devs-best-friend)

---

[← 1.3 IDE Superpowers](./03-ide-superpowers) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.5 Objects & Utility Types →](./05-objects-and-utilities)
