---
description: Master the art of type argument placement in TypeScript — choosing the right generic level, typed Object.keys, generic function wrappers, const type parameters for literal inference, inferring array members, and reading library signatures.
---

# 4.3 The Art of Type Arguments

Writing *working* generics is easy. Writing **ergonomic** generics — where callers rarely have to pass explicit type arguments and autocomplete feels magical — is an art. The secret lies in **where** you place `<T>` and **what shape** you ask TypeScript to infer.

---

## 1. Generics at Different Levels (Inferring Deep vs. Shallow)

Where you put `T` in your parameter type determines **what** TypeScript infers!

Compare these two versions of a function that extracts `config.env` from a test setup object:

```ts
// Version A: T is the ENTIRE object
function getEnvA<T extends { env: string }>(config: T) {
  return config.env;
}

// Version B: T is ONLY the `env` property
function getEnvB<T extends string>(config: { env: T }) {
  return config.env;
}

const envA = getEnvA({ env: 'staging', timeout: 5000 });
//    ^? string   <-- Widened! Because `env` is a mutable property on the inferred object `T`

const envB = getEnvB({ env: 'staging', timeout: 5000 }); // Note: excess property check on `timeout` if literal!
```

Now look at what happens when you pass a nested object with `env` to `getEnvB`:

```ts
function getEnvLiteral<TEnv extends string>(config: { env: TEnv }): TEnv {
  return config.env;
}

const env = getEnvLiteral({ env: 'staging' });
//    ^? "staging"  <-- Literal type preserved WITHOUT `as const`!
```

> [!TIP]
> **Rule of Thumb**: Place your generic type parameter at the **lowest (most specific) level** you actually need to capture.
> - If you need the whole object back, put `<T>` on the object.
> - If you only need the literal value of one property, put `<T>` directly on that property!

---

## 2. Typed `Object.keys` (and Why Built-in `Object.keys` Returns `string[]`)

In TypeScript's standard library, `Object.keys(obj)` intentionally returns `string[]` — **not** `(keyof T)[]`. Why? Because TypeScript uses **structural typing**: an object typed as `{ a: number }` is allowed at runtime to have extra properties (`{ a: number; b: string }`).

However, in test utilities (like iterating over a known, sealed fixture map or header dictionary), you often want a typed helper:

```ts
// Version 1: Generic over the object T
function typedObjectKeys<T extends object>(obj: T): Array<keyof T> {
  return Object.keys(obj) as Array<keyof T>;
}

// Version 2: Generic over the keys K (even cleaner inference for string keys!)
function typedKeys<K extends string>(obj: Record<K, unknown>): K[] {
  return Object.keys(obj) as K[];
}

const endpoints = {
  users: '/api/users',
  orders: '/api/orders',
  health: '/api/health',
};

const keys1 = typedObjectKeys(endpoints);
//    ^? ("users" | "orders" | "health")[]

const keys2 = typedKeys(endpoints);
//    ^? ("users" | "orders" | "health")[]
```

Notice how **Version 2** (`<K extends string>(obj: Record<K, unknown>): K[]`) applies the "generics at the lowest level" principle: instead of capturing the whole object and computing `keyof T`, it asks TypeScript to infer the key union `K` directly!

---

## 3. Generic Function Wrappers

In test automation, you frequently wrap functions to add **timing, logging, retries, or Playwright `test.step` tracing** without altering the wrapped function's signature.

To preserve both the **parameters** and the **return type** of any wrapped function, constrain `T` to `(...args: any[]) => any`:

```ts
function withTiming<TArgs extends unknown[], TReturn>(
  label: string,
  fn: (...args: TArgs) => TReturn
): (...args: TArgs) => TReturn {
  return (...args: TArgs): TReturn => {
    const start = performance.now();
    try {
      return fn(...args);
    } finally {
      const ms = (performance.now() - start).toFixed(1);
      console.log(`[TIMING] ${label}: ${ms}ms`);
    }
  };
}

// Usage:
const createOrder = (userId: string, amount: number) => ({
  orderId: `ord_${userId}`,
  amount,
});

const timedCreateOrder = withTiming('createOrder', createOrder);
//    ^? (userId: string, amount: number) => { orderId: string; amount: number }

const order = timedCreateOrder('u_42', 199); // Full autocomplete & type checking!
```

> [!NOTE]
> Alternatively, you can write `<T extends (...args: any[]) => any>(fn: T): T`, which also preserves overloads and `this` parameters, though you'll need a cast inside the wrapper body (`return ((...args: Parameters<T>) => ...) as T`). Using `<TArgs extends unknown[], TReturn>` avoids casts completely for standard functions.

---

## 4. Literal Inference & `const` Type Parameters (`<const T>`)

Before TypeScript 5.0, passing an array or object literal to a generic function widened its values to `string` / `number` unless the **caller** remembered to add `as const`:

```ts
function defineRoutes<T extends readonly string[]>(routes: T): T {
  return routes;
}

// Without `const` type parameter:
const routes = defineRoutes(['/login', '/dashboard', '/settings']);
//    ^? string[]   <-- Lost the exact route literals!
```

Since **TypeScript 5.0**, you can prefix a type parameter with `const` (`<const T>`). This tells TypeScript to infer the **deepest possible literal and `readonly` type** automatically — as if the caller had written `as const`:

```ts
function defineRoutes<const T extends readonly string[]>(routes: T): T {
  return routes;
}

const routes = defineRoutes(['/login', '/dashboard', '/settings']);
//    ^? readonly ["/login", "/dashboard", "/settings"]  <-- Exact tuple of literals!
```

### Real-World SDET Example: Typed Test Suite / Role Matrix

```ts
function createRoleMatrix<
  const TRoles extends Record<string, readonly string[]>
>(matrix: TRoles) {
  return {
    matrix,
    hasPermission<
      TRole extends keyof TRoles,
      TPerm extends TRoles[TRole][number]
    >(role: TRole, permission: TPerm): boolean {
      return matrix[role].includes(permission);
    },
  };
}

const rbac = createRoleMatrix({
  admin: ['users:read', 'users:write', 'billing:manage'],
  viewer: ['users:read'],
});

rbac.hasPermission('admin', 'billing:manage'); // ✅ Exact autocomplete!
// @ts-expect-error — 'billing:manage' is not a valid permission for 'viewer'
rbac.hasPermission('viewer', 'billing:manage');
```

> [!IMPORTANT]
> When using `<const T>` with arrays or tuples, always constrain with `readonly` (e.g., `extends readonly string[]`, **not** `extends string[]`). Because `<const T>` infers `readonly` tuples, a mutable `string[]` constraint would reject the inferred `readonly` tuple and fall back to widening!

---

## 5. Inferring Array Members Directly

Compare these two signatures for a helper that returns a random test item from a list:

```ts
// Option A: Generic on the whole array
function pickRandomA<T extends readonly unknown[]>(items: T): T[number] {
  return items[Math.floor(Math.random() * items.length)];
}

// Option B: Generic on the element type (cleaner!)
function pickRandomB<T>(items: readonly T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)];
}

const status = pickRandomB(['OPEN', 'PENDING', 'CLOSED'] as const);
//    ^? "OPEN" | "PENDING" | "CLOSED" | undefined
```

And if you want literal inference on array elements **without** requiring the caller to write `as const`, combine `<const T>` with `readonly T[]`:

```ts
function pickRandomLiteral<const T>(items: readonly T[]): T | undefined {
  return items[Math.floor(Math.random() * items.length)];
}

const env = pickRandomLiteral(['dev', 'staging', 'prod']);
//    ^? "dev" | "staging" | "prod" | undefined
```

---

## 6. Reading Real Library Generic Signatures (TanStack Query & Playwright)

Once you understand type argument placement and defaults, intimidating library signatures become completely readable. Look at a simplified version of TanStack Query's `useQuery`:

```ts
function useQuery<
  TQueryFnData = unknown, // 1. What `queryFn` returns (inferred from queryFn!)
  TError = Error,         // 2. Error type (defaults to Error)
  TData = TQueryFnData    // 3. Final data type after optional `select` transform
>(options: {
  queryKey: readonly unknown[];
  queryFn: () => Promise<TQueryFnData>;
  select?: (data: TQueryFnData) => TData;
}): {
  data: TData | undefined;
  error: TError | null;
  isLoading: boolean;
}
```

How to read this in 5 seconds:
1. `TQueryFnData` is inferred directly from `options.queryFn`'s return type.
2. `TError` defaults to `Error` so callers don't have to specify it.
3. `TData` defaults to `TQueryFnData`, **unless** the caller passes `select: (data) => ...`, in which case `TData` is inferred from `select`'s return type!

Playwright's `test.extend<TestFixtures, WorkerFixtures>()` uses the exact same pattern: explicit type arguments define the fixture contract, and every test callback `({ page, apiClient }) => ...` inherits those types automatically.

---

## Hands-on Exercise

### Task: Build a `defineTestSuite` Helper Using `<const T>` & a Generic `retryAsync` Wrapper

1. Write `defineTestSuite` using `<const T>` so callers can pass a list of tag literals (e.g., `['@smoke', '@api', '@regression']`) without `as const`, and receive an object with:
   - `tags`: the exact `readonly` tuple of tags
   - `hasTag(tag: T[number]): boolean` — only accepts one of the defined tags (rejects typos at compile time).
2. Write a generic async function wrapper `withRetries`:
   ```ts
   withRetries<TArgs extends unknown[], TReturn>(
     fn: (...args: TArgs) => Promise<TReturn>,
     maxAttempts?: number
   ): (...args: TArgs) => Promise<TReturn>
   ```
   It must preserve the exact parameter tuple and resolved return type of `fn`, retrying up to `maxAttempts` (default `3`) if `fn` throws.

::: details Solution
```ts
// 1. defineTestSuite with <const T>
function defineTestSuite<const TTags extends readonly string[]>(config: {
  name: string;
  tags: TTags;
}) {
  return {
    name: config.name,
    tags: config.tags,
    hasTag(tag: TTags[number]): boolean {
      return config.tags.includes(tag);
    },
  };
}

const checkoutSuite = defineTestSuite({
  name: 'Checkout',
  tags: ['@smoke', '@payments', '@e2e'],
});

checkoutSuite.hasTag('@smoke'); // ✅ OK
// @ts-expect-error — '@unknown' is not in the inferred tag union
checkoutSuite.hasTag('@unknown');

// 2. Generic async function wrapper
function withRetries<TArgs extends unknown[], TReturn>(
  fn: (...args: TArgs) => Promise<TReturn>,
  maxAttempts = 3
): (...args: TArgs) => Promise<TReturn> {
  return async (...args: TArgs): Promise<TReturn> => {
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn(...args);
      } catch (err) {
        lastError = err;
      }
    }
    throw lastError;
  };
}

const fetchUser = async (id: string, includeRoles: boolean) => ({
  id,
  roles: includeRoles ? ['admin'] : [],
});

const reliableFetchUser = withRetries(fetchUser, 3);
// Signature inferred as: (id: string, includeRoles: boolean) => Promise<{ id: string; roles: string[] }>
const user = await reliableFetchUser('u_1', true);
```
:::

---

## Sources & Further Reading

- [TypeScript 5.0 Release Notes: `const` Type Parameters](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-0.html#const-type-parameters) — official specification and examples of `<const T>`.
- [TypeScript Handbook: Guidelines for Writing Good Generic Functions](https://www.typescriptlang.org/docs/handbook/2/functions.html#guidelines-for-writing-good-generic-functions) — push type parameters down, use fewer type parameters, and ensure parameters appear twice.

---

[← 4.2 Passing Type Arguments](./02-passing-type-arguments) · [Practice Q&A (4.3)](./tests-and-qa#4-3-the-art-of-type-arguments) · [Next: 4.4 Advanced Generics →](./04-advanced-generics)
