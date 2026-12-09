---
description: Master explicit type arguments in TypeScript — passing type parameters to functions and collections, default type parameters, strongly typing Array.prototype.reduce, and eliminating any from test helpers.
---

# 4.2 Passing Type Arguments

In [4.1 Intro to Generics](./01-intro-to-generics), TypeScript **inferred** `<T>` from the runtime arguments you passed. But sometimes there is *no* runtime value for TypeScript to infer from — such as an empty `Set`, an empty `Map`, a `fetch` call, or an initial empty object `{}` in `Array.prototype.reduce`. That's when you **explicitly pass type arguments**.

---

## 1. When TypeScript Can't Infer `T` (Explicit Type Arguments)

Consider built-in JavaScript collections like `Set` and `Map`:

```ts
// ❌ Without a type argument, TypeScript defaults to Set<unknown>
const seenOrderIds = new Set();
seenOrderIds.add('ord_1');
seenOrderIds.add(123); // Allowed! No type safety.

// ✅ Passing an explicit type argument locks the Set to strings
const typedOrderIds = new Set<string>();
typedOrderIds.add('ord_1');
// @ts-expect-error — number is not assignable to string
typedOrderIds.add(123);
```

The same applies to your own functions when `T` only appears in the **return type** (or inside a nested container that starts empty):

```ts
// `T` does not appear in any parameter, so the caller supplies it explicitly
function createEmptyState<T>() {
  let value: T | undefined;
  return {
    get: (): T | undefined => value,
    set: (next: T): void => {
      value = next;
    },
  };
}

interface AuthSession {
  token: string;
  userId: string;
}

const sessionBox = createEmptyState<AuthSession>();
sessionBox.set({ token: 'jwt_123', userId: 'u_1' });
const current = sessionBox.get();
//    ^? AuthSession | undefined
```

> [!WARNING]
> **Be careful with `fetchJson<T>()`**: Passing a type argument to a network helper like `fetchJson<User>('/api/user')` only tells the **compiler** to trust that the response is a `User`. It does **not** validate the response at runtime. In SDET contract tests, combine explicit generics with a runtime validator like Zod (see [Section 2: Runtime Validation](/learn/typescript/02-runtime-validation-zod/)) or default `T` safely to `unknown`.

---

## 2. Default Type Parameters (`<T = unknown>`)

Just like JavaScript function parameters can have default values (`fn(timeout = 5000)`), generic type parameters can have **default types** (`<T = unknown>`):

```ts
interface ApiEnvelope<TData = unknown, TMeta = Record<string, never>> {
  status: number;
  data: TData;
  meta: TMeta;
}

// 1. No type arguments -> uses both defaults
type RawEnvelope = ApiEnvelope;
//   ^? ApiEnvelope<unknown, Record<string, never>>

// 2. One type argument -> overrides TData, keeps default TMeta
type UserEnvelope = ApiEnvelope<{ id: string; email: string }>;

// 3. Both type arguments -> overrides both
type PaginatedUsers = ApiEnvelope<
  Array<{ id: string; email: string }>,
  { page: number; total: number }
>;
```

### Default Type Parameters on Functions

Default type parameters also prevent `T` from silently becoming `unknown` or `any` unexpectedly — or intentionally force callers to narrow when they omit the type argument:

```ts
async function requestJson<TResponse = unknown>(
  url: string,
  init?: RequestInit
): Promise<TResponse> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} for ${url}`);
  }
  return res.json() as Promise<TResponse>;
}

// Caller passes explicit type:
const user = await requestJson<{ id: string; email: string }>('/api/users/1');
//    ^? { id: string; email: string }

// Caller omits type argument -> safely defaults to `unknown` instead of `any`!
const raw = await requestJson('/api/health');
//    ^? unknown
```

You can combine **constraints** (`extends`) and **defaults** (`=`) on the same type parameter. The constraint always comes **first**:

```ts
function createTestConfig<TEnv extends string = 'staging'>(env?: TEnv) {
  return {
    env: (env ?? 'staging') as TEnv,
    retries: 2,
  };
}
```

---

## 3. Inferring Types from Type Arguments

TypeScript can infer a type parameter even when it is nested inside another generic type (like a `Set<T>`, `Promise<T>`, `Array<T>`, or custom container):

```ts
class ComponentWrapper<TProps> {
  constructor(public readonly props: TProps) {}
}

// TypeScript "unwraps" ComponentWrapper<TProps> to infer TProps!
function cloneWrapper<TProps>(
  wrapper: ComponentWrapper<TProps>
): ComponentWrapper<TProps> {
  return new ComponentWrapper({ ...wrapper.props });
}

const original = new ComponentWrapper({ testId: 'submit-btn', disabled: false });
const cloned = cloneWrapper(original);
//    ^? ComponentWrapper<{ testId: string; disabled: boolean }>
```

And when you pass a type argument to a class constructor or helper function, TypeScript uses it to **contextually type** the arguments you pass in:

```ts
interface RetryOptions<TResult> {
  action: () => Promise<TResult>;
  validate: (result: TResult) => boolean;
}

function createRetryTask<TResult>(options: RetryOptions<TResult>) {
  return options;
}

// Both work!
// A) Inferred from `action`:
const taskA = createRetryTask({
  action: async () => ({ status: 'READY' as const, count: 3 }),
  validate: (res) => res.status === 'READY' && res.count > 0, // `res` inferred automatically!
});

// B) Driven by explicit type argument:
interface JobStatus {
  state: 'queued' | 'done';
}
const taskB = createRetryTask<JobStatus>({
  action: async () => ({ state: 'done' }), // checked against JobStatus!
  validate: (res) => res.state === 'done',
});
```

---

## 4. Strongly Typing `Array.prototype.reduce`

One of the most common places SDETs hit TypeScript errors is calling `.reduce()` with an empty object `{}` or empty array `[]` as the initial accumulator.

```ts
interface TestResult {
  name: string;
  durationMs: number;
  passed: boolean;
}

const results: TestResult[] = [
  { name: 'login', durationMs: 420, passed: true },
  { name: 'checkout', durationMs: 910, passed: false },
];

// ❌ Problem: TypeScript infers accumulator `acc` as `{}` (empty object)!
// const byNameBad = results.reduce((acc, item) => {
//   acc[item.name] = item; // Error: Element implicitly has an 'any' type because expression of type 'string' can't be used to index type '{}'
//   return acc;
// }, {});
```

There are **two clean ways** to fix this:

### Option A: Pass the Type Argument Directly to `.reduce<T>()` (Recommended)

`Array.prototype.reduce` is itself a generic method: `reduce<U>(callbackfn, initialValue: U): U`.

```ts
// ✅ Pass the accumulator type directly to `.reduce<...>`
const byName = results.reduce<Record<string, TestResult>>((acc, item) => {
  acc[item.name] = item;
  return acc;
}, {});
// byName is typed as Record<string, TestResult>
```

### Option B: Annotate the Initial Value (Avoid `as` when unnecessary)

```ts
// ✅ Also works cleanly without type assertion
const initial: Record<string, TestResult> = {};
const byNameAlt = results.reduce((acc, item) => {
  acc[item.name] = item;
  return acc;
}, initial);
```

> [!TIP]
> Prefer `.reduce<Record<string, TestResult>>((acc, item) => ..., {})` over `{} as Record<string, TestResult>`. Passing the type argument to `.reduce<U>` lets TypeScript **verify** that your initial value actually matches `U`, whereas `as` silences compiler checks.

---

## 5. Replacing `any` with Generics

Whenever you see `any` in a shared test helper, ask: *"Does the output type depend on the input type, or is the caller expected to know the type?"*

### Before (Unsafe `any`)

```ts
// ❌ Loses all type safety
function parseJsonSafely(raw: string, fallback: any): any {
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

const config = parseJsonSafely('{ bad json', { retries: 3 });
config.retires; // Typo! No error because `config` is `any`.
```

### After (Generic `<T>`)

```ts
// ✅ Preserves the exact shape of `fallback` (or explicit type argument)
function parseJsonSafely<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const config = parseJsonSafely('{ bad json', { retries: 3 });
//    ^? { retries: number }
// @ts-expect-error — typo caught at compile time!
config.retires;
```

---

## Hands-on Exercise

### Task: Strongly Typed `groupBy` & `TypedEventCache`

1. Refactor the following `any`-riddled `groupBy` helper to use generics with **zero `any`**, using `.reduce<Record<string, T[]>>`:
   ```ts
   // Refactor this!
   function groupBy(items: any[], getKey: (item: any) => string): Record<string, any[]> {
     return items.reduce((acc, item) => {
       const key = getKey(item);
       acc[key] ??= [];
       acc[key].push(item);
       return acc;
     }, {});
   }
   ```
2. Write a generic class `TypedCache<TValue = unknown>` backed by a `Map<string, { value: TValue; expiresAt: number }>` with:
   - `set(key: string, value: TValue, ttlMs: number): void`
   - `get(key: string): TValue | undefined` (returns `undefined` if missing or expired)
   - Verify that `new TypedCache()` defaults to `TypedCache<unknown>`, while `new TypedCache<string>()` only accepts strings.

::: details Solution
```ts
// 1. Strongly typed groupBy with generic reduce
function groupBy<T>(
  items: readonly T[],
  getKey: (item: T) => string
): Record<string, T[]> {
  return items.reduce<Record<string, T[]>>((acc, item) => {
    const key = getKey(item);
    const bucket = acc[key] ?? [];
    bucket.push(item);
    acc[key] = bucket;
    return acc;
  }, {});
}

const specs = [
  { file: 'auth.spec.ts', status: 'passed' as const },
  { file: 'cart.spec.ts', status: 'failed' as const },
  { file: 'profile.spec.ts', status: 'passed' as const },
];

const grouped = groupBy(specs, (s) => s.status);
// grouped is Record<string, { file: string; status: 'passed' | 'failed' }[]>

// 2. TypedCache with default type parameter
class TypedCache<TValue = unknown> {
  private readonly entries = new Map<
    string,
    { value: TValue; expiresAt: number }
  >();

  set(key: string, value: TValue, ttlMs: number): void {
    this.entries.set(key, {
      value,
      expiresAt: Date.now() + ttlMs,
    });
  }

  get(key: string): TValue | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (Date.now() > entry.expiresAt) {
      this.entries.delete(key);
      return undefined;
    }
    return entry.value;
  }
}

const rawCache = new TypedCache(); // TypedCache<unknown>
const tokenCache = new TypedCache<string>();
tokenCache.set('admin', 'jwt_abc', 60_000);
// @ts-expect-error — number not assignable to string
tokenCache.set('admin', 12345, 60_000);
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Generics — Generic Parameter Defaults](https://www.typescriptlang.org/docs/handbook/2/generics.html#generic-parameter-defaults)
- [TypeScript Handbook: More on Functions — Specifying Type Arguments](https://www.typescriptlang.org/docs/handbook/2/functions.html#specifying-type-arguments)
- [MDN: `Array.prototype.reduce()`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/reduce)

---

[← 4.1 Intro to Generics](./01-intro-to-generics) · [Practice Q&A (4.2)](./tests-and-qa#4-2-passing-type-arguments) · [Next: 4.3 The Art of Type Arguments →](./03-art-of-type-arguments)
