---
description: "1.5 Objects & Utility Types: interface extends vs &, incompatible property conflicts, dynamic keys with Record & index signatures, Partial, Required, Pick, Omit quirks, and distributive Omit/Pick over unions."
---

# 1.5 Objects & Utility Types

In real SDET codebases, you constantly compose object shapes: extending a base API entity with timestamps, overriding a few fields in a test factory, or omitting auto-generated IDs when constructing a `POST` request body. Mastering object composition and built-in utility types keeps your test data factories DRY and strictly typed.

---

## 1. `interface extends` vs. Type Intersection (`&`)

Both `interface extends` and `&` combine object types, but they behave **very differently** when two shapes define the same property with incompatible types.

### `interface extends` (Fails Early — Usually Safer)
```ts
interface BaseEntity {
  id: string;
  createdAt: string;
}

interface OrderEntity extends BaseEntity {
  totalCents: number;
}

// Incompatible property conflict:
interface BrokenOrder extends BaseEntity {
  // Error: Interface 'BrokenOrder' incorrectly extends interface 'BaseEntity'.
  // Types of property 'id' are incompatible: Type 'number' is not assignable to type 'string'.
  id: number;
}
```

### Type Intersection (`&`) (Silently Produces `never`!)
When you intersect two object types that share a property with conflicting primitive types, TypeScript does **not** error at the type definition — instead, it intersects the property types (`string & number`), which collapses to `never`:

```ts
type BaseEntity = { id: string; createdAt: string };
type BadOverride = { id: number };

type BrokenOrder = BaseEntity & BadOverride;
// No error here! But `BrokenOrder['id']` is `string & number` = `never`!

// Error only appears later when you try to construct an object:
// const order: BrokenOrder = { id: 123, createdAt: '2026-01-01' }; // Type 'number' is not assignable to 'never'
```

**Rule of thumb**:
- Prefer `interface extends` when modeling hierarchical object shapes (better compiler performance + immediate conflict errors).
- Use `type` + `&` when combining unions, primitives, or utility types (since `interface` can only extend statically known object shapes).

---

## 2. Dynamic Keys: `Record<K, V>` & Index Signatures

When an object's keys are not known ahead of time (like HTTP headers, feature flags, or test metrics by suite name), use either an **index signature** or `Record<K, V>`:

```ts
// Index signature
interface HttpHeaders {
  [headerName: string]: string;
}

// Equivalent using Record<K, V>
type HttpHeadersRecord = Record<string, string>;

// Record shines when keys are a finite union!
type EnvName = 'local' | 'staging' | 'prod';
const baseUrls: Record<EnvName, string> = {
  local: 'http://localhost:3000',
  staging: 'https://staging.example.com',
  prod: 'https://example.com',
};
```

::: warning `noUncheckedIndexedAccess` and Dynamic Lookups
With `"noUncheckedIndexedAccess": true` in `tsconfig.json`, reading `headers['x-request-id']` from `Record<string, string>` returns `string | undefined`, forcing you to check it before calling `.toLowerCase()`. On a finite union key like `Record<EnvName, string>`, `baseUrls.staging` is guaranteed to be `string`.
:::

### Combining Known Properties + Dynamic Keys
An index signature requires all known properties to be assignable to the index value type:

```ts
interface FeatureFlags {
  darkMode: boolean;
  [flagName: string]: boolean;
}
```

---

## 3. Essential Built-In Utility Types

Let's use a realistic API test model:

```ts
interface User {
  id: string;
  email: string;
  name: string;
  role: 'admin' | 'member';
  phone?: string;
}
```

### `Partial<T>` — Makes Every Property Optional
Perfect for **test data factories** where callers only override the fields relevant to their test:

```ts
function buildUser(overrides: Partial<User> = {}): User {
  return {
    id: 'usr-1',
    email: 'qa@example.com',
    name: 'QA Tester',
    role: 'member',
    ...overrides,
  };
}

const admin = buildUser({ role: 'admin' }); // Only override what matters!
```

### `Required<T>` — Makes Every Property Required
Removes `?` from all optional properties. Great when asserting that a fully populated fixture has every optional field set:

```ts
type CompleteUser = Required<User>; // `phone` is now `string` (required)
```

### `Pick<T, K>` — Selects a Subset of Properties
`K` **must** be a valid key (or union of keys) of `T` — typos are caught immediately:

```ts
type UserCredentials = Pick<User, 'email' | 'role'>;
// { email: string; role: 'admin' | 'member' }
```

### `Omit<T, K>` — Removes Properties (and Its Famous Quirk!)
Great for `POST` payloads where the server generates `id`:

```ts
type CreateUserPayload = Omit<User, 'id'>;
// { email: string; name: string; role: 'admin' | 'member'; phone?: string }
```

**The `Omit` Quirk**: Look at TypeScript's built-in definition of `Omit`:
`type Omit<T, K extends keyof any> = Pick<T, Exclude<keyof T, K>>;`

Notice `K extends keyof any` (which is `string | number | symbol`), **NOT** `K extends keyof T`! That means `Omit<User, 'emial'>` (with a typo!) **compiles without any error** and silently omits nothing.

If you want strict typo checking, define a tiny helper in your project's `types.ts`:

```ts
export type StrictOmit<T, K extends keyof T> = Omit<T, K>;

// Now typos fail at compile time:
// type Bad = StrictOmit<User, 'emial'>; // Error: Type '"emial"' does not satisfy 'keyof User'
```

---

## 4. Distributive `Omit` / `Pick` Over Unions

Here is a subtle trap that bites almost every developer working with discriminated unions.

Suppose you have a union of API events and want to omit the shared `id` field:

```ts
type WebhookEvent =
  | { id: string; type: 'order.created'; orderId: string; amount: number }
  | { id: string; type: 'user.deleted'; userId: string };

// TRAP: Regular Omit collapses the union to ONLY shared properties!
type BrokenEventInput = Omit<WebhookEvent, 'id'>;
// Result: { type: 'order.created' | 'user.deleted' }
// `orderId`, `amount`, and `userId` are COMPLETELY GONE!
```

Why? Because `keyof WebhookEvent` only returns keys common to *every* member of the union (`'id' | 'type'`).

**The Fix**: Wrap `Omit` (or `Pick`) in a **distributive conditional type** (`T extends unknown ? ... : never`). This tells TypeScript to apply `Omit` to **each union member individually**:

```ts
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

type EventInput = DistributiveOmit<WebhookEvent, 'id'>;
// Result:
// | { type: 'order.created'; orderId: string; amount: number }
// | { type: 'user.deleted'; userId: string }
```

We will explore distributive conditional types deeply in Section 3 (Type Transformations), but keep `DistributiveOmit` in your pocket now whenever you transform discriminated unions!

---

## Hands-on Exercise

You are building an API test fixture helper for an e-commerce service:

```ts
interface Product {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  discountPercent?: number;
}
```

1. Create `CreateProductInput` by omitting `id` from `Product` using a `StrictOmit` helper.
2. Create `ProductSummary` containing only `sku` and `name`.
3. Write a `buildProduct(overrides?: Partial<Product>): Product` factory function with sensible defaults.
4. Define `type EnvTimeouts = Record<'local' | 'ci' | 'staging', number>` and initialize it.
5. Given `type PaymentEvent = { id: string; kind: 'card'; last4: string } | { id: string; kind: 'bank'; iban: string }`, create `PaymentEventDraft` with `id` removed while preserving `last4` and `iban` on their respective branches.

::: details Solution
```ts
interface Product {
  id: string;
  sku: string;
  name: string;
  priceCents: number;
  discountPercent?: number;
}

type StrictOmit<T, K extends keyof T> = Omit<T, K>;

type CreateProductInput = StrictOmit<Product, 'id'>;
type ProductSummary = Pick<Product, 'sku' | 'name'>;

function buildProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-100',
    sku: 'SKU-001',
    name: 'Mechanical Keyboard',
    priceCents: 12900,
    ...overrides,
  };
}

type EnvTimeouts = Record<'local' | 'ci' | 'staging', number>;
const timeouts: EnvTimeouts = {
  local: 5000,
  ci: 30000,
  staging: 15000,
};

type PaymentEvent =
  | { id: string; kind: 'card'; last4: string }
  | { id: string; kind: 'bank'; iban: string };

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type PaymentEventDraft = DistributiveOmit<PaymentEvent, 'id'>;
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Object Types](https://www.typescriptlang.org/docs/handbook/2/objects.html)
- [TypeScript Reference: Utility Types](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- [Total TypeScript: Interfaces vs Types](https://www.totaltypescript.com/type-vs-interface-which-should-you-use)

---

[← 1.4 Unions, Literals & Narrowing](./04-unions-and-narrowing) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.6 Mutability & `as const` →](./06-mutability-and-as-const)
