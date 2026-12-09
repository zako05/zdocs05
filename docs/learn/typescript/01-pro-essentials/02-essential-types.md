---
description: "1.2 Essential Types & Notations: primitives, functions, optional/default/rest parameters, objects, arrays, tuples, any, function types, Set/Map, JSON.parse, and async Promise<T>."
---

# 1.2 Essential Types & Notations

This topic covers the core type annotations you will write every single day in Playwright, Vitest, and API test suites. The goal is not just memorizing syntax, but knowing **where TypeScript infers types automatically** and **where you must annotate them**.

---

## 1. Primitive Types & Type Inference

JavaScript's core primitives map directly to TypeScript types: `string`, `number`, `boolean`, `bigint`, `symbol`, `null`, and `undefined`.

When you initialize a variable, TypeScript **infers** its type automatically — you rarely need to annotate local variables:

```ts
// Inferred automatically:
let retryCount = 3;         // number
const baseUrl = 'https://staging.app.dev'; // literal 'https://staging.app.dev' (const!)
let isHeadless = true;      // boolean

// Only annotate when declaring without an initial value:
let authToken: string;
authToken = 'Bearer xyz';
```

Notice the difference between `let` and `const`:
- `let env = 'staging'` is inferred as `string` (it could be reassigned later).
- `const env = 'staging'` is inferred as the literal type `'staging'` (it can never be reassigned).

---

## 2. Functions: Parameters, Return Types, Optional, Default & Rest

TypeScript **cannot** infer function parameter types from usage alone (unless the function is passed as a callback to an already-typed function). Therefore, **always annotate function parameters**.

```ts
function buildUserUrl(baseUrl: string, userId: number): string {
  return `${baseUrl}/api/users/${userId}`;
}
```

### Optional Parameters (`?`)
Add `?` after the parameter name. Inside the function, its type becomes `T | undefined`. Optional parameters must come *after* required parameters.

```ts
function logStep(stepName: string, screenshotPath?: string): void {
  if (screenshotPath) {
    console.log(`[STEP] ${stepName} (screenshot: ${screenshotPath})`);
  } else {
    console.log(`[STEP] ${stepName}`);
  }
}
```

### Default Parameters (`=`)
When you provide a default value, TypeScript infers the parameter type from the default value **and** makes it optional for callers:

```ts
// timeoutMs is inferred as number and optional for callers
function waitForApi(endpoint: string, timeoutMs = 5000): string {
  return `Waiting up to ${timeoutMs}ms for ${endpoint}`;
}

waitForApi('/health');        // valid
waitForApi('/health', 10000); // valid
```

### Rest Parameters (`...`)
Rest parameters are always typed as an array:

```ts
function joinTags(...tags: string[]): string {
  return tags.map((t) => `@${t}`).join(' ');
}

joinTags('smoke', 'checkout', 'p0'); // "@smoke @checkout @p0"
```

---

## 3. Object Types & Type Aliases

You can annotate object shapes inline, or extract them with `type` (or `interface`):

```ts
type TestUser = {
  id: number;
  email: string;
  role: 'admin' | 'customer';
  phone?: string; // optional property: string | undefined
};

function createTestUser(user: TestUser): TestUser {
  return { ...user };
}
```

---

## 4. Arrays and Tuples

### Arrays
Two equivalent syntaxes exist: `T[]` and `Array<T>`. Both mean the exact same thing. Most teams prefer `T[]` for simple types and `Array<...>` for complex unions.

```ts
const statusCodes: number[] = [200, 201, 204];
const responses: Array<{ status: number; ok: boolean }> = [];
```

### Tuples & Optional Tuple Members
A **tuple** is a fixed-length array where **each index has a specific type**. Tuples are great for test data tables, coordinates, or `[status, body]` return pairs:

```ts
// Fixed 2-element tuple: [username, expectedError]
type InvalidLoginCase = [email: string, password: string, expectedError?: string];

const invalidCases: InvalidLoginCase[] = [
  ['bad-email', 'secret123', 'Invalid email format'],
  ['user@test.com', ''], // optional 3rd element omitted
];
```

Named tuple elements (`email: string`) don't change the runtime representation — they just give you helpful labels in IDE hover tooltips.

---

## 5. The `any` Type (and Why to Avoid It)

`any` disables TypeScript's type checking completely for a value. It is contagious: anything you access on an `any` value also becomes `any`.

```ts
// BAD: disables all safety
function parsePayload(data: any) {
  return data.user.profile.nonExistentMethod(); // No TS error — crashes at runtime!
}
```

Use `unknown` instead of `any` whenever a value's shape is genuinely unknown (such as API responses or `catch` blocks). We'll cover narrowing `unknown` in [1.4 Unions, Literals & Narrowing](./04-unions-and-narrowing).

---

## 6. Function Types & Event Listeners

When passing callbacks (like retry hooks, custom matchers, or Playwright event listeners), type the function signature with `(args) => ReturnType`:

```ts
type RetryCallback = (attempt: number, error: Error) => void;

function runWithRetry(action: () => void, onRetry: RetryCallback): void {
  // ...
}
```

### Typing Event Listeners
When attaching listeners to DOM or Playwright events, TypeScript infers the event parameter automatically if you pass an inline callback:

```ts
import type { Page, Response } from '@playwright/test';

function trackApiFailures(page: Page, onFailure: (url: string, status: number) => void): void {
  // Inline callback: `response` is automatically inferred as Playwright's `Response`
  page.on('response', (response) => {
    if (response.status() >= 500) {
      onFailure(response.url(), response.status());
    }
  });
}
```

If you extract the listener into a standalone function, annotate the parameter explicitly (e.g., `(response: Response) => void`).

---

## 7. `Set<T>` and `Map<K, V>`

Built-in collections accept **type arguments** inside angle brackets:

```ts
// Track unique failed test IDs
const failedTestIds = new Set<string>();
failedTestIds.add('TC-101');
// failedTestIds.add(101); // Error: Argument of type 'number' is not assignable to 'string'

// Cache auth tokens per environment
const tokenCache = new Map<string, { token: string; expiresAt: number }>();
tokenCache.set('staging', { token: 'abc', expiresAt: Date.now() + 60_000 });

// Note: Map.get() ALWAYS returns `Value | undefined`
const stagingAuth = tokenCache.get('staging'); // { token: string; expiresAt: number } | undefined
```

---

## 8. The `JSON.parse` Trap

In TypeScript's standard library, `JSON.parse(text: string): any` returns `any`. That means any typo after `JSON.parse` silently compiles!

```ts
// RISKY: parsed is `any`
const parsed = JSON.parse('{"id": 1}');
parsed.whatever.you.want(); // Compiles, crashes at runtime!

// BETTER (compile-time annotation — only if you trust the source):
interface HealthResponse {
  status: 'ok' | 'degraded';
  uptime: number;
}
const health: HealthResponse = JSON.parse('{"status": "ok", "uptime": 42}');

// BEST (for untrusted API/file data): type as `unknown` and validate at runtime (e.g., with Zod)
const raw: unknown = JSON.parse('{"status": "ok", "uptime": 42}');
```

In [1.6 Mutability & `as const`](./06-mutability-and-as-const), you'll also see how `@total-typescript/ts-reset` changes `JSON.parse` globally to return `unknown`.

---

## 9. Async Functions & `Promise<T>`

An `async` function **always** returns a `Promise<T>`. You cannot type an `async` function as returning `User` — it must be `Promise<User>`:

```ts
interface Order {
  id: string;
  totalCents: number;
}

// Explicit return type: Promise<Order>
async function fetchOrder(orderId: string): Promise<Order> {
  const res = await fetch(`https://api.example.com/orders/${orderId}`);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  return (await res.json()) as Order;
}
```

If an `async` function returns nothing, its return type is `Promise<void>`.

---

## Hands-on Exercise

Write a strictly-typed helper file `test-registry.ts` with **zero `any` types** that implements:

1. A `TestCase` type with `id: string`, `title: string`, `tags: string[]`, and optional `retries?: number`.
2. A tuple type `TestRunResult` representing `[testId: string, passed: boolean, durationMs?: number]`.
3. A `TestRegistry` helper object or functions backed by a `Map<string, TestCase>` and a `Set<string>` of executed test IDs:
   - `registerTest(testCase: TestCase): void`
   - `recordResult(result: TestRunResult): void`
   - `runAsyncCheck(name: string, check: () => Promise<boolean>, timeoutMs = 5000): Promise<TestRunResult>`

::: details Solution
```ts
type TestCase = {
  id: string;
  title: string;
  tags: string[];
  retries?: number;
};

type TestRunResult = [testId: string, passed: boolean, durationMs?: number];

const registry = new Map<string, TestCase>();
const executedIds = new Set<string>();

function registerTest(testCase: TestCase): void {
  registry.set(testCase.id, testCase);
}

function recordResult(result: TestRunResult): void {
  const [testId] = result;
  executedIds.add(testId);
}

async function runAsyncCheck(
  testId: string,
  check: () => Promise<boolean>,
  timeoutMs = 5000,
): Promise<TestRunResult> {
  const start = Date.now();
  const timeoutPromise = new Promise<boolean>((_, reject) => {
    setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms`)), timeoutMs);
  });

  const passed = await Promise.race([check(), timeoutPromise]);
  const durationMs = Date.now() - start;
  const result: TestRunResult = [testId, passed, durationMs];
  recordResult(result);
  return result;
}
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Everyday Types](https://www.typescriptlang.org/docs/handbook/2/everyday-types.html)
- [TypeScript Handbook: More on Functions](https://www.typescriptlang.org/docs/handbook/2/functions.html)
- [Total TypeScript: Beginner's TypeScript Tutorial](https://www.totaltypescript.com/tutorials/beginners-typescript)
- [MDN: `Map` and `Set`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Map)

---

[← 1.1 Setup & Build](./01-setup-and-build) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.3 IDE Superpowers →](./03-ide-superpowers)
