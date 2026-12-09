---
description: Master Branded Types in TypeScript — structural vs nominal typing, unique symbol brands, reusable Brand<T, B> helpers, validation boundaries, and branded index signatures for SDETs.
---

# 5.1 Branded Types

In TypeScript, two types with the same shape are considered identical. While that flexibility is usually helpful, it creates a notorious class of bugs in test suites and backend code: accidentally swapping two `string` or `number` parameters that represent completely different domain concepts (like `userId` and `orderId`, or a raw string and a validated `AuthToken`).

**Branded Types** let you opt into **nominal typing** whenever you need the compiler to treat two structurally identical primitives as incompatible.

---

## 1. Structural vs. Nominal Typing

TypeScript uses a **structural type system** ("duck typing" at compile time): if two types have the same structure, they are interchangeable.

```ts
type UserId = string;
type OrderId = string;

async function fetchOrderForUser(userId: UserId, orderId: OrderId) {
  return fetch(`/api/users/${userId}/orders/${orderId}`);
}

const userId: UserId = 'usr_123';
const orderId: OrderId = 'ord_999';

// BUG: Arguments are swapped, but TypeScript allows it!
// Both UserId and OrderId are just aliases for `string`.
await fetchOrderForUser(orderId, userId);
```

In a **nominal type system** (like Java or Rust newtypes), two types are only compatible if they share the same declared name/identity. TypeScript doesn't have built-in nominal primitives, so we simulate them by intersecting a primitive with a **compile-time-only brand tag**.

---

## 2. Building Brands with `unique symbol`

To brand a primitive without adding any runtime overhead, we intersect it with an object type keyed by a **`unique symbol`**.

Why `unique symbol` instead of a plain string property like `{ __brand: 'UserId' }`?
1. A `unique symbol` declared with `declare const` **erases completely at runtime** (zero JS emitted).
2. Because it is unexported (or unique), no external code can accidentally collide with the property name or spoof it with a plain object literal.
3. It won't pollute autocomplete with fake `__brand` keys when inspecting variables.

```ts
declare const brand: unique symbol;

export type Brand<T, TBrand extends string> = T & {
  readonly [brand]: TBrand;
};

export type UserId = Brand<string, 'UserId'>;
export type OrderId = Brand<string, 'OrderId'>;
export type AuthToken = Brand<string, 'AuthToken'>;
```

Now look at what happens when we swap arguments:

```ts
async function fetchOrderForUser(userId: UserId, orderId: OrderId) {
  return fetch(`/api/users/${userId}/orders/${orderId}`);
}

declare const userId: UserId;
declare const orderId: OrderId;

// ✅ Compiles cleanly
await fetchOrderForUser(userId, orderId);

// ❌ Compile error:
// Argument of type 'OrderId' is not assignable to parameter of type 'UserId'.
// Type 'OrderId' is not assignable to type '{ readonly [brand]: "UserId"; }'.
await fetchOrderForUser(orderId, userId);

// ❌ Compile error: raw strings cannot sneak in either!
await fetchOrderForUser('usr_123', 'ord_999');
```

At runtime, `userId` is still a plain JavaScript `string`. You can pass it to template literals, `JSON.stringify`, `expect(userId).toContain('usr_')`, or any function expecting a regular `string` (because `UserId` is a **subtype** of `string`).

> **Mental Model**: Branded types are **one-way doors**:
> - `UserId` → `string` ✅ Allowed (every `UserId` is a valid `string`)
> - `string` → `UserId` ❌ Blocked (not every `string` is a valid `UserId`)
> - `UserId` → `OrderId` ❌ Blocked (distinct brands never match)

---

## 3. Validation Boundaries (The Right Way to Create Branded Values)

If raw strings aren't assignable to `UserId`, how do you create a `UserId` in the first place?

**Rule of thumb**: Never scatter `as UserId` casts across your test files. Instead, centralize the cast inside a **validation boundary** — a parser, factory, Zod schema, or assertion function that actually verifies the value at runtime before attaching the brand.

### Pattern A: Dedicated Constructor / Validator Functions

```ts
declare const brand: unique symbol;
export type Brand<T, TBrand extends string> = T & { readonly [brand]: TBrand };

export type Email = Brand<string, 'Email'>;
export type PositiveMs = Brand<number, 'PositiveMs'>;

export function parseEmail(raw: string): Email {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(raw)) {
    throw new Error(`Invalid email address: "${raw}"`);
  }
  return raw as Email;
}

export function ms(value: number): PositiveMs {
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`Timeout must be a positive number, got: ${value}`);
  }
  return value as PositiveMs;
}

// Usage in a Playwright helper:
async function waitForLoginEmail(email: Email, timeout: PositiveMs) {
  // Guaranteed: email looks valid and timeout > 0!
}

await waitForLoginEmail(parseEmail('sdet@example.com'), ms(5_000));
```

### Pattern B: Zod `.brand<T>()` Integration

Zod has first-class support for branded types via `.brand<'Name'>()`. When an API response is parsed through Zod, the returned data is **automatically branded** at the API boundary!

```ts
import { z } from 'zod';

export const UserIdSchema = z.string().startsWith('usr_').brand<'UserId'>();
export const AuthTokenSchema = z.string().min(20).brand<'AuthToken'>();

export type UserId = z.infer<typeof UserIdSchema>;
export type AuthToken = z.infer<typeof AuthTokenSchema>;

export const LoginResponseSchema = z.object({
  userId: UserIdSchema,
  token: AuthTokenSchema,
});

// In a Playwright API setup helper:
async function loginAsTestUser(request: { post: Function }) {
  const res = await request.post('/api/login', { data: { user: 'qa' } });
  // Parses at runtime AND returns { userId: UserId; token: AuthToken }
  return LoginResponseSchema.parse(await res.json());
}
```

### Pattern C: Multi-Layer Brands (Validating Multiple Invariants)

Because brands intersect types, you can stack brands or create a single validated domain type when a value must pass multiple checks (e.g., `Sanitized` + `SqlSafe`, or `Authenticated` + `Admin`).

```ts
declare const validBrand: unique symbol;
declare const adminBrand: unique symbol;

type AuthenticatedToken = string & { readonly [validBrand]: true };
type AdminToken = AuthenticatedToken & { readonly [adminBrand]: true };

function deleteAllTestUsers(token: AdminToken) {
  // Only an AdminToken can call this destructive endpoint!
}
```

---

## 4. Branded Index Signatures & `Record` Keys

One of the most underrated superpowers of branded types is using them as **object / `Record` keys** to prevent lookup bugs in test caches, fixtures, and state stores.

```ts
declare const brand: unique symbol;
type Brand<T, TBrand extends string> = T & { readonly [brand]: TBrand };

type UserId = Brand<string, 'UserId'>;
type SessionId = Brand<string, 'SessionId'>;

interface UserRecord {
  id: UserId;
  email: string;
}

// Index signature keyed strictly by UserId
interface UserCache {
  [id: UserId]: UserRecord | undefined;
}

const cache: UserCache = {};

declare const userId: UserId;
declare const sessionId: SessionId;

cache[userId] = { id: userId, email: 'qa@example.com' }; // ✅

// ❌ Compile error: Type 'SessionId' cannot be used as an index type.
const wrongLookup = cache[sessionId];

// ❌ Compile error: Type 'string' cannot be used as an index type.
const rawLookup = cache['usr_123'];
```

> **Note on `Record<UserId, UserRecord>` vs Index Signatures**:
> `Record<UserId, UserRecord>` works too, and `Map<UserId, UserRecord>` is even cleaner at runtime because `Map` preserves exact key types on `.get(userId)` and `.set(userId, value)` without prototype key collisions.

---

## 5. When to Use (and Not Use) Branded Types

| Good fit for Branded Types | Overkill (stick to plain types) |
| :--- | :--- |
| Entity IDs (`UserId`, `OrderId`, `TenantId`, `ProductId`) | One-off local variables inside a small function |
| Security/auth tokens (`AuthToken`, `CsrfToken`, `ApiKey`) | Display labels, log messages, descriptions |
| Units of measurement (`Milliseconds`, `Seconds`, `Pixels`, `Cents`) | Internal test helper params with distinct types already |
| Validated strings (`Email`, `IsoDate`, `AbsoluteUrl`, `TestId`) | Rapid prototypes before domain boundaries settle |

---

## Hands-on Exercise

You are building an API test helper for an e-commerce platform. Currently, tests keep mixing up `userId`, `orderId`, and `cents` vs `dollars`.

**Task**:
1. Create a reusable `Brand<T, TBrand>` type using a `unique symbol`.
2. Define `UserId`, `OrderId`, and `Cents` branded types.
3. Write validation boundary functions `toUserId(raw: string): UserId` (must start with `usr_`), `toOrderId(raw: string): OrderId` (must start with `ord_`), and `toCents(amount: number): Cents` (must be a non-negative integer).
4. Write a `refundOrder(userId: UserId, orderId: OrderId, amount: Cents)` function and verify with `@ts-expect-error` that swapping `userId` and `orderId` or passing a raw `number` for `amount` fails to compile.

::: details Solution
```ts
declare const brand: unique symbol;

export type Brand<T, TBrand extends string> = T & {
  readonly [brand]: TBrand;
};

export type UserId = Brand<string, 'UserId'>;
export type OrderId = Brand<string, 'OrderId'>;
export type Cents = Brand<number, 'Cents'>;

export function toUserId(raw: string): UserId {
  if (!raw.startsWith('usr_')) {
    throw new Error(`Expected UserId starting with "usr_", got: "${raw}"`);
  }
  return raw as UserId;
}

export function toOrderId(raw: string): OrderId {
  if (!raw.startsWith('ord_')) {
    throw new Error(`Expected OrderId starting with "ord_", got: "${raw}"`);
  }
  return raw as OrderId;
}

export function toCents(amount: number): Cents {
  if (!Number.isInteger(amount) || amount < 0) {
    throw new Error(`Expected non-negative integer cents, got: ${amount}`);
  }
  return amount as Cents;
}

export async function refundOrder(
  userId: UserId,
  orderId: OrderId,
  amount: Cents,
): Promise<{ refunded: boolean }> {
  console.log(`Refunding ${amount} cents for order ${orderId} (user ${userId})`);
  return { refunded: true };
}

// --- Type Verification ---
const uid = toUserId('usr_42');
const oid = toOrderId('ord_100');
const amount = toCents(1999);

// ✅ Valid call
refundOrder(uid, oid, amount);

// @ts-expect-error — swapped UserId and OrderId
refundOrder(oid, uid, amount);

// @ts-expect-error — raw number cannot be passed as Cents
refundOrder(uid, oid, 1999);

// @ts-expect-error — raw string cannot be passed as UserId
refundOrder('usr_42', oid, amount);
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Type Compatibility (Structural Typing)](https://www.typescriptlang.org/docs/handbook/type-compatibility.html)
- [TypeScript Handbook — Symbols (`unique symbol`)](https://www.typescriptlang.org/docs/handbook/symbols.html#unique-symbol)
- [Zod Documentation — Branded Types (`.brand()`)](https://zod.dev/?id=brand)

---

**Practice**: [Section 5 Topic Tests & Q&A](./tests-and-qa#51-branded-types) · **Next**: [5.2 Globals & Declaration Merging](./02-globals-and-declaration-merging)
