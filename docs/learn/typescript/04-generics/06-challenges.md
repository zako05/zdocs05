---
description: Deep walkthroughs and hands-on coding challenges for TypeScript Generics — generic pick, safe fetchJson, event-map dynamic argument tuples, overloaded compose, and a typed polling/retry helper for SDETs.
---

# 4.6 Generics Challenges

These five classic challenges tie together everything from [4.1](./01-intro-to-generics) through [4.5](./05-function-overloads). Read the problem statement, try writing the types yourself first in your `ts-sdet-lab` repo, and then walk through the solution and explanation.

---

## Challenge 1: Generic `pick` Utility

### Goal
Write a runtime `pick(obj, keys)` function that mirrors TypeScript's built-in `Pick<T, K>` utility type:
- `obj` can be any object `T`.
- `keys` must be an array of valid keys of `T` (rejecting typos at compile time).
- The return type must be `Pick<T, K>`, preserving the exact property types of the picked keys.

### Walkthrough & Solution

```ts
function pick<T extends object, K extends keyof T>(
  obj: T,
  keys: readonly K[]
): Pick<T, K> {
  const result = {} as Pick<T, K>;
  for (const key of keys) {
    result[key] = obj[key];
  }
  return result;
}

// SDET Usage: extracting a subset of fields for API snapshot assertions
const apiUser = {
  id: 'u_99',
  email: 'sdet@example.com',
  passwordHash: '$2b$10$...',
  createdAt: '2026-12-07T00:00:00Z',
};

const publicFields = pick(apiUser, ['id', 'email']);
//    ^? Pick<typeof apiUser, "id" | "email">
//       i.e. { id: string; email: string }

// @ts-expect-error — 'nonExistent' is not assignable to keyof typeof apiUser
pick(apiUser, ['id', 'nonExistent']);
```

**Why this works**:
- `K extends keyof T` constrains every element of `keys` to be a valid key of `obj`.
- Because `keys` is typed as `readonly K[]`, TypeScript automatically infers `K` as the **union** of literal strings passed in the array (`'id' | 'email'`).

---

## Challenge 2: Safe `fetchJson` Handling Missing Type Arguments

### Goal
A naive `fetchJson<T>(url: string): Promise<T>` has a subtle trap: if a caller forgets to pass `<T>`, TypeScript infers `T` as `unknown` (in modern TS) or `any` (if unconstrained in older setups). Worse, what if you want to **force** the caller to either pass an explicit type argument **or** default cleanly to `unknown` (never `any`), OR infer from a schema?

### Walkthrough & Solution

```ts
// Approach A: Safe default `<T = unknown>` so omitted type args require narrowing
async function fetchJsonSafe<T = unknown>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return (await res.json()) as T;
}

const unknownRes = await fetchJsonSafe('/api/status');
//    ^? unknown (cannot access `.ok` without narrowing!)

const userRes = await fetchJsonSafe<{ id: string }>('/api/users/1');
//    ^? { id: string }

// Approach B: Forcing an explicit type argument using a sentinel default type
type MustProvideTypeArgument = {
  __error: 'You must pass a type argument to fetchJsonStrict<T>(url)';
};

async function fetchJsonStrict<T = MustProvideTypeArgument>(
  url: string
): Promise<T> {
  const res = await fetch(url);
  return (await res.json()) as T;
}

const forgotten = await fetchJsonStrict('/api/users/1');
//    ^? MustProvideTypeArgument — immediately obvious in IDE hover & errors!
```

> [!TIP]
> In production SDET frameworks, **Approach A** (`<T = unknown>`) paired with an overload accepting a Zod/Valibot schema (`fetchJson(url, schema)`) gives you the best of both worlds: compile-time safety AND runtime contract validation.

---

## Challenge 3: Dynamic Argument Tuples Based on Event Maps

### Goal
Build a strongly typed `sendEvent(event, ...payload)` helper for analytics/telemetry or Playwright custom event testing where:
- Some events require a **typed payload** (e.g., `'ORDER_CREATED'` requires `{ orderId: string; total: number }`).
- Other events take **no payload at all** (e.g., `'LOGOUT'`).
- Calling `sendEvent('LOGOUT', { anything: 1 })` or `sendEvent('ORDER_CREATED')` (missing payload) must be a **compile-time error**!

### Walkthrough & Solution

Use a **conditional rest tuple** (`...args: EventMap[K] extends undefined ? [] : [payload: EventMap[K]]`):

```ts
interface TestEventMap {
  LOGIN: { userId: string; method: 'sso' | 'password' };
  ORDER_CREATED: { orderId: string; total: number };
  LOGOUT: undefined;
  SESSION_EXPIRED: undefined;
}

function sendEvent<TKey extends keyof TestEventMap>(
  event: TKey,
  ...args: TestEventMap[TKey] extends undefined
    ? []
    : [payload: TestEventMap[TKey]]
): void {
  const [payload] = args;
  console.log(`[EVENT] ${event}`, payload ?? '(no payload)');
}

// ✅ Valid calls:
sendEvent('LOGOUT');
sendEvent('SESSION_EXPIRED');
sendEvent('LOGIN', { userId: 'u_1', method: 'sso' });
sendEvent('ORDER_CREATED', { orderId: 'ord_9', total: 49.99 });

// ❌ Compile-time errors caught automatically:
// @ts-expect-error — LOGOUT takes 0 extra arguments
sendEvent('LOGOUT', { userId: 'u_1' });

// @ts-expect-error — ORDER_CREATED requires a payload
sendEvent('ORDER_CREATED');

// @ts-expect-error — wrong payload property type
sendEvent('LOGIN', { userId: 'u_1', method: 'magic-link' });
```

**Why this works**:
In TypeScript, spreading an empty tuple `...args: []` means **zero parameters**, while spreading `[payload: P]` means **one required parameter of type `P`**. Linking that conditional tuple to `TKey extends keyof TestEventMap` dynamically reshapes the function's arity based on the first argument!

---

## Challenge 4: Generic `compose` Function with Overloads

### Goal
Write a type-safe `compose(f1, f2, ...)` pipeline helper (left-to-right data transformation) where the output of each function is checked against the input of the next function, and the final returned function has the exact input type of the first function and output type of the last function.

### Walkthrough & Solution

Because TypeScript cannot easily express arbitrary-length chained function types without overloads, libraries like Redux, Ramda, and RxJS (`pipe`) define **generic function overloads** for 1, 2, 3, 4, 5+ stages:

```ts
export function compose<T1, T2>(
  f1: (input: T1) => T2
): (input: T1) => T2;

export function compose<T1, T2, T3>(
  f1: (input: T1) => T2,
  f2: (input: T2) => T3
): (input: T1) => T3;

export function compose<T1, T2, T3, T4>(
  f1: (input: T1) => T2,
  f2: (input: T2) => T3,
  f3: (input: T3) => T4
): (input: T1) => T4;

export function compose<T1, T2, T3, T4, T5>(
  f1: (input: T1) => T2,
  f2: (input: T2) => T3,
  f3: (input: T3) => T4,
  f4: (input: T4) => T5
): (input: T1) => T5;

// Implementation
export function compose(...fns: Array<(input: any) => any>) {
  return (initialInput: any) =>
    fns.reduce((acc, fn) => fn(acc), initialInput);
}

// SDET Usage: building a response-normalizer pipeline
const normalizePrice = compose(
  (raw: string) => raw.trim(),
  (trimmed) => trimmed.replace('$', ''), // inferred as `string`!
  (numericStr) => Number(numericStr),    // inferred as `string` -> `number`!
  (amount) => Math.round(amount * 100)   // inferred as `number` -> `number`!
);

const cents = normalizePrice('  $19.99 ');
//    ^? number (1999)
```

Notice how each stage automatically infers its parameter type from the previous stage's return type — **zero manual annotations needed after the first function**!

---

## Challenge 5: Typed Polling / Retry Helper with Overloaded Type Guard

### Goal
Build a production-grade `pollUntil` utility for Playwright / API tests that:
1. Accepts an async (or sync) `fn` returning `Promise<T> | T`.
2. Accepts a `predicate` that either returns `boolean` OR is a TypeScript **type guard** `(value: T) => value is S`.
3. Accepts optional `{ timeoutMs?: number; intervalMs?: number; label?: string }`.
4. Returns `Promise<S>` when a type guard is provided, and `Promise<T>` otherwise.

### Walkthrough & Solution

```ts
export interface PollOptions {
  timeoutMs?: number;
  intervalMs?: number;
  label?: string;
}

// Overload 1: Type-guard predicate narrows return type to Promise<S>
export function pollUntil<T, S extends T>(
  fn: () => Promise<T> | T,
  predicate: (value: T) => value is S,
  options?: PollOptions
): Promise<S>;

// Overload 2: Boolean predicate returns Promise<T>
export function pollUntil<T>(
  fn: () => Promise<T> | T,
  predicate: (value: T) => boolean,
  options?: PollOptions
): Promise<T>;

// Implementation
export async function pollUntil<T>(
  fn: () => Promise<T> | T,
  predicate: (value: T) => boolean,
  options: PollOptions = {}
): Promise<T> {
  const { timeoutMs = 10_000, intervalMs = 250, label = 'condition' } = options;
  const deadline = Date.now() + timeoutMs;
  let lastValue: T | undefined;
  let lastError: unknown;

  while (Date.now() <= deadline) {
    try {
      lastValue = await fn();
      if (predicate(lastValue)) {
        return lastValue;
      }
      lastError = undefined;
    } catch (err) {
      lastError = err;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }

  const detail = lastError
    ? `Last error: ${String(lastError)}`
    : `Last value: ${JSON.stringify(lastValue)}`;
  throw new Error(`Timed out waiting for ${label} after ${timeoutMs}ms. ${detail}`);
}

// SDET Usage with a Discriminated Union:
type JobResponse =
  | { status: 'QUEUED' }
  | { status: 'RUNNING'; progress: number }
  | { status: 'COMPLETED'; downloadUrl: string };

declare function getJob(id: string): Promise<JobResponse>;

const completedJob = await pollUntil(
  () => getJob('job_42'),
  (job): job is Extract<JobResponse, { status: 'COMPLETED' }> =>
    job.status === 'COMPLETED',
  { timeoutMs: 15_000, label: 'export job completion' }
);

// TypeScript KNOWS `completedJob.downloadUrl` exists without any extra `if` check!
console.log(completedJob.downloadUrl);
```

---

## Hands-on Exercise

### Task: Build a Generic `omit` Helper & Event-Driven `MockBus<TEvents>`

1. Implement a generic `omit<T extends object, K extends keyof T>(obj: T, keys: readonly K[]): Omit<T, K>` function that returns a shallow copy of `obj` without the specified keys.
2. Implement a generic `MockBus<TEvents extends Record<string, unknown>>` class with:
   - `emit<K extends keyof TEvents>(event: K, ...args: TEvents[K] extends undefined ? [] : [payload: TEvents[K]]): void`
   - `on<K extends keyof TEvents>(event: K, handler: (payload: TEvents[K]) => void): void`
   - Verify that emitting an event with a `undefined` payload requires 0 extra arguments, while events with an object payload require the exact payload shape.

::: details Solution
```ts
// 1. Generic omit
function omit<T extends object, K extends keyof T>(
  obj: T,
  keys: readonly K[]
): Omit<T, K> {
  const result = { ...obj };
  for (const key of keys) {
    delete result[key];
  }
  return result as Omit<T, K>;
}

const fullUser = { id: '1', email: 'qa@test.com', secret: 'xyz' };
const safeUser = omit(fullUser, ['secret']);
// safeUser is Omit<typeof fullUser, "secret"> -> { id: string; email: string }

// 2. Generic MockBus with dynamic tuple arguments
class MockBus<TEvents extends Record<string, unknown>> {
  private listeners = new Map<keyof TEvents, Array<(payload: any) => void>>();

  on<K extends keyof TEvents>(
    event: K,
    handler: (payload: TEvents[K]) => void
  ): void {
    const existing = this.listeners.get(event) ?? [];
    existing.push(handler);
    this.listeners.set(event, existing);
  }

  emit<K extends keyof TEvents>(
    event: K,
    ...args: TEvents[K] extends undefined ? [] : [payload: TEvents[K]]
  ): void {
    const payload = args[0];
    for (const handler of this.listeners.get(event) ?? []) {
      handler(payload);
    }
  }
}

type AppEvents = {
  USER_SIGNED_IN: { userId: string };
  CACHE_CLEARED: undefined;
};

const bus = new MockBus<AppEvents>();
bus.on('USER_SIGNED_IN', (p) => console.log(p.userId));
bus.emit('USER_SIGNED_IN', { userId: 'u_1' });
bus.emit('CACHE_CLEARED');

// @ts-expect-error — CACHE_CLEARED takes no payload
bus.emit('CACHE_CLEARED', { extra: true });
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Utility Types (`Pick`, `Omit`, `Extract`)](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- [TypeScript Handbook: Variadic Tuple Types](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-0.html#variadic-tuple-types) — how rest tuples enable dynamic argument lists.
- [TypeScript Handbook: Narrowing — Using Type Predicates](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates)

---

[← 4.5 Function Overloads](./05-function-overloads) · [Take the Section 4 Tests & Q&A →](./tests-and-qa) · [Section 4 Capstone →](./index#section-4-capstone-project)
