---
description: Master TypeScript inference basics — ReturnType, Parameters, Awaited, type-level typeof, and keyof — to derive types automatically from Playwright and API test helpers.
---

# 3.1 Inference Basics

> **Core Idea**: Stop manually re-typing what TypeScript already knows. Use type-level operators (`typeof`, `keyof`) and built-in utility types (`ReturnType`, `Parameters`, `Awaited`) to **derive types directly from your functions and values**.

---

## 1. The Value World vs. The Type World

TypeScript code lives in two parallel worlds:
- **Value world** (runtime JavaScript): variables, functions, objects, classes — exists when Node/Playwright runs.
- **Type world** (compile-time TypeScript): `type`, `interface`, generics — erased before execution.

Bridging from the **value world** into the **type world** is the foundation of type transformations. The two bridges are `typeof` and `keyof`.

---

## 2. Type-Level `typeof`

At runtime, JavaScript's `typeof x` returns a string like `"string"` or `"object"`.
Inside a **type position**, TypeScript's `typeof` extracts the full static type of a runtime variable or function.

```ts
const defaultRetryConfig = {
  maxAttempts: 3,
  backoffMs: 500,
  retryOnStatus: [429, 502, 503],
};

// Extracts the exact object type without duplicating the shape
type RetryConfig = typeof defaultRetryConfig;
//   ^? { maxAttempts: number; backoffMs: number; retryOnStatus: number[] }
```

### Passing Functions to Type Utilities Requires `typeof`

A classic beginner mistake is passing a **function value** directly to `ReturnType<fn>` or `Parameters<fn>`. Utility types operate on **types**, not runtime values — so you must bridge with `typeof`:

```ts
function createAuthHeaders(token: string, tenantId: string) {
  return {
    Authorization: `Bearer ${token}`,
    'X-Tenant-Id': tenantId,
  };
}

// ❌ Error: 'createAuthHeaders' refers to a value, but is being used as a type here.
// type Headers = ReturnType<createAuthHeaders>;

// ✅ Bridge value -> type with `typeof`
type AuthHeaders = ReturnType<typeof createAuthHeaders>;
//   ^? { Authorization: string; 'X-Tenant-Id': string }
```

---

## 3. `ReturnType<T>`

`ReturnType<T>` extracts the return type of any function type `T`.

**Why SDETs love it**: When wrapping Playwright fixtures, API client builders, or test data factories, you can change the factory's return shape in one place and every consumer type updates automatically.

```ts
import type { Page } from '@playwright/test';

function createCheckoutPage(page: Page) {
  return {
    totalLabel: page.getByTestId('checkout:cart-total'),
    payButton: page.getByTestId('checkout:pay-now-btn'),
    async submitPayment(promoCode?: string) {
      if (promoCode) {
        await page.getByTestId('checkout:promo-input').fill(promoCode);
      }
      await page.getByTestId('checkout:pay-now-btn').click();
    },
  };
}

// Zero manual interface boilerplate for your Page Object!
type CheckoutPage = ReturnType<typeof createCheckoutPage>;
```

---

## 4. `Parameters<T>`

`Parameters<T>` extracts the parameter list of a function type `T` as a **tuple type**.

```ts
async function seedTestUser(
  email: string,
  role: 'admin' | 'member' | 'viewer',
  options?: { verified?: boolean }
) {
  // POST /internal/test/seed-user
  return { id: 'usr_123', email, role };
}

type SeedUserArgs = Parameters<typeof seedTestUser>;
//   ^? [email: string, role: 'admin' | 'member' | 'viewer', options?: { verified?: boolean }]

// Index into the tuple to grab a single parameter's type
type UserRole = SeedUserArgs[1];
//   ^? 'admin' | 'member' | 'viewer'

type SeedUserOptions = SeedUserArgs[2];
//   ^? { verified?: boolean } | undefined
```

**SDET use case — wrapper/decorator helpers**: When writing a logging or retry wrapper around an existing API helper, `Parameters<typeof fn>` lets you forward arguments with 100% type fidelity:

```ts
async function seedUserWithLog(...args: Parameters<typeof seedTestUser>) {
  console.log('[seedTestUser] called with:', args);
  return seedTestUser(...args);
}
```

---

## 5. `Awaited<T>` — Unwrapping Async Functions

Most Playwright and API helpers are `async`, which means `ReturnType<typeof fn>` gives you `Promise<Something>` instead of `Something`.

`Awaited<T>` recursively unwraps `Promise` (and any `PromiseLike` / thenable) types — matching the exact behavior of `await` at runtime.

```ts
async function fetchOrderSummary(orderId: string) {
  return {
    orderId,
    status: 'paid' as 'pending' | 'paid' | 'refunded',
    totalCents: 4999,
  };
}

type OrderPromise = ReturnType<typeof fetchOrderSummary>;
//   ^? Promise<{ orderId: string; status: 'pending' | 'paid' | 'refunded'; totalCents: number }>

// Combine Awaited + ReturnType to get the resolved payload
type OrderSummary = Awaited<ReturnType<typeof fetchOrderSummary>>;
//   ^? { orderId: string; status: 'pending' | 'paid' | 'refunded'; totalCents: number }
```

`Awaited<T>` also handles nested promises and non-promises gracefully:
- `Awaited<Promise<Promise<string>>>` → `string`
- `Awaited<number>` → `number`
- `Awaited<Promise<User> | null>` → `User | null`

---

## 6. `keyof` and `keyof typeof`

`keyof T` produces a union of all property keys of a **type** `T`.

```ts
interface TestEnvironments {
  local: string;
  staging: string;
  prod: string;
}

type EnvName = keyof TestEnvironments;
//   ^? 'local' | 'staging' | 'prod'
```

When you start from a runtime **object value** (like a config map or status-code lookup), chain `keyof typeof`:

```ts
const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
} as const;

type HttpStatusName = keyof typeof HTTP_STATUS;
//   ^? 'OK' | 'CREATED' | 'BAD_REQUEST' | 'UNAUTHORIZED' | 'NOT_FOUND'
```

### Reading Order Mental Model

Read `keyof typeof obj` **right to left**:
1. `typeof obj` → converts the runtime object into its TypeScript object type.
2. `keyof (...)` → extracts the union of keys from that object type.

---

## Hands-on Exercise

You are maintaining an async Playwright API helper `createTestOrder` and a `BASE_URLS` config object. Without writing any manual interfaces, derive the four requested types so all `expectTypeOf` checks pass.

```ts
import { expectTypeOf } from 'vitest';

const BASE_URLS = {
  local: 'http://localhost:3000',
  staging: 'https://staging.example.com',
  production: 'https://example.com',
} as const;

async function createTestOrder(
  userId: string,
  items: Array<{ sku: string; qty: number }>,
  coupon?: string
) {
  return {
    id: `ord_${userId}`,
    itemCount: items.length,
    discountApplied: Boolean(coupon),
    createdAt: new Date(),
  };
}

// TODO: Replace `unknown` with derived types using typeof, keyof, ReturnType, Parameters, and Awaited
type Environment = unknown;
type CreateOrderArgs = unknown;
type OrderItemsArg = unknown;
type CreatedOrder = unknown;

// Type-level assertions
expectTypeOf<Environment>().toEqualTypeOf<'local' | 'staging' | 'production'>();
expectTypeOf<CreateOrderArgs>().toEqualTypeOf<
  [userId: string, items: Array<{ sku: string; qty: number }>, coupon?: string]
>();
expectTypeOf<OrderItemsArg>().toEqualTypeOf<Array<{ sku: string; qty: number }>>();
expectTypeOf<CreatedOrder>().toEqualTypeOf<{
  id: string;
  itemCount: number;
  discountApplied: boolean;
  createdAt: Date;
}>();
```

::: details Solution
```ts
type Environment = keyof typeof BASE_URLS;
type CreateOrderArgs = Parameters<typeof createTestOrder>;
type OrderItemsArg = Parameters<typeof createTestOrder>[1];
type CreatedOrder = Awaited<ReturnType<typeof createTestOrder>>;
```

**Why it works**:
- `keyof typeof BASE_URLS` extracts the literal key union `'local' | 'staging' | 'production'`.
- `Parameters<typeof createTestOrder>` yields the 3-element parameter tuple; indexing `[1]` pulls out the `items` array type.
- `Awaited<ReturnType<typeof createTestOrder>>` first grabs `Promise<{ ... }>` and then unwraps the `Promise` to the resolved order object.
:::

---

## Sources & Further Reading

- [TypeScript Handbook — `typeof` Type Operator](https://www.typescriptlang.org/docs/handbook/2/typeof-types.html)
- [TypeScript Handbook — `keyof` Type Operator](https://www.typescriptlang.org/docs/handbook/2/keyof-types.html)
- [TypeScript Handbook — Utility Types (`ReturnType`, `Parameters`, `Awaited`)](https://www.typescriptlang.org/docs/handbook/utility-types.html)

---

**Next**: [3.2 Unions & Indexing →](./02-unions-and-indexing) · **Practice**: [Section 3 Tests & Q&A](./tests-and-qa#3-1-inference-basics)
