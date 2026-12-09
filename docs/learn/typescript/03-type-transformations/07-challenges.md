---
description: Master the 4 classic TypeScript Type Transformation challenges — URL Path Parameter Extraction, Object to Discriminated Union, Discriminated Union to Object, and recursive DeepPartial<T>.
---

# 3.7 Type Transformation Challenges

> **Core Idea**: Real-world type transformations rarely use just one feature. They **compose** template literals, conditional types, `infer`, recursion, and mapped types together. Below are the 4 canonical challenges from *Type Transformations*, walked through step by step with SDET-ready patterns.

---

## Challenge 1: Path Parameter Extractor (`'/users/:id/orders/:orderId'`)

### The Goal
Given a REST or frontend route template string, extract all `:param` segments into an object type with `string` values:

```ts
// '/users/:id/orders/:orderId'  ->  { id: string; orderId: string }
// '/products/:slug'             ->  { slug: string }
// '/health'                     ->  never (or Record<string, never>)
```

### Step-by-Step Mental Model

1. **Extract the union of parameter names first** using a recursive conditional type with template literal `infer`:
   - Match `` `${string}/:${infer Param}/${infer Rest}` `` → capture `Param` and recurse on `` `/${Rest}` `` (re-adding the leading `/` so the next `/:param` still matches!).
   - Otherwise, match a trailing parameter `` `${string}/:${infer Param}` `` → capture `Param`.
   - Otherwise, return `never`.
2. **Convert the union of parameter names into an object** using a mapped type `{ [K in ParamNames]: string }`.
3. **Handle routes with no parameters** using a non-distributive `[Names] extends [never]` check.

### Solution & Trace

```ts
type ExtractParamNames<TPath extends string> =
  TPath extends `${string}/:${infer Param}/${infer Rest}`
    ? Param | ExtractParamNames<`/${Rest}`>
    : TPath extends `${string}/:${infer Param}`
      ? Param
      : never;

type ExtractPathParams<TPath extends string> =
  [ExtractParamNames<TPath>] extends [never]
    ? Record<string, never>
    : { [K in ExtractParamNames<TPath>]: string };

type OrderParams = ExtractPathParams<'/users/:id/orders/:orderId'>;
//   ^? { id: string; orderId: string }

type HealthParams = ExtractPathParams<'/health'>;
//   ^? Record<string, never>
```

**Trace on `'/users/:id/orders/:orderId'`**:
1. Matches `${string}/:${infer Param}/${infer Rest}` with `Param = 'id'`, `Rest = 'orders/:orderId'`.
2. Recurses on `'/orders/:orderId'`.
3. First branch fails (no trailing `/`), second branch matches `${string}/:${infer Param}` with `Param = 'orderId'`.
4. Union result: `'id' | 'orderId'`.
5. Mapped type produces `{ id: string; orderId: string }`.

---

## Challenge 2: Object → Discriminated Union

### The Goal
You often define an API event map or Playwright test-case registry as a clean **object** (easy to maintain, no duplicate keys), then need a **discriminated union** for a `switch (event.type)` handler:

```ts
interface ApiEventMap {
  userCreated: { userId: string; email: string };
  orderPaid: { orderId: string; amountCents: number };
  sessionExpired: { sessionId: string };
}

// Target output:
// | { type: 'userCreated'; userId: string; email: string }
// | { type: 'orderPaid'; orderId: string; amountCents: number }
// | { type: 'sessionExpired'; sessionId: string }
```

### Step-by-Step Mental Model

1. Map over `K in keyof T`.
2. For each key `K`, build `{ type: K } & T[K]` (optionally wrapped in a `Prettify<...>` helper so IDE hovers flatten the intersection into a single clean object).
3. Index the mapped object with `[keyof T]` to collapse all values into a union.

### Solution

```ts
type Prettify<T> = { [K in keyof T]: T[K] } & {};

type ObjectToDiscriminatedUnion<T extends Record<string, object>> = {
  [K in keyof T]: Prettify<{ type: K } & T[K]>;
}[keyof T];

type ApiEvent = ObjectToDiscriminatedUnion<ApiEventMap>;
/*
  | { type: 'userCreated'; userId: string; email: string }
  | { type: 'orderPaid'; orderId: string; amountCents: number }
  | { type: 'sessionExpired'; sessionId: string }
*/
```

---

## Challenge 3: Discriminated Union → Object

### The Goal
The exact inverse of Challenge 2! Given a discriminated union of test events or page routes, convert it into an object keyed by the discriminator (with the discriminator property omitted from each value, or kept intact depending on need):

```ts
type WebhookEvent =
  | { event: 'payment.succeeded'; amount: number; currency: string }
  | { event: 'payment.failed'; reason: string }
  | { event: 'refund.issued'; refundId: string };

// Target output:
// {
//   'payment.succeeded': { amount: number; currency: string };
//   'payment.failed': { reason: string };
//   'refund.issued': { refundId: string };
// }
```

### Solution

```ts
type DiscriminatedUnionToObject<
  TUnion extends Record<TKey, PropertyKey>,
  TKey extends keyof TUnion
> = {
  [Member in TUnion as Member[TKey]]: Prettify<Omit<Member, TKey>>;
};

type WebhookHandlers = DiscriminatedUnionToObject<WebhookEvent, 'event'>;
/*
  {
    'payment.succeeded': { amount: number; currency: string };
    'payment.failed': { reason: string };
    'refund.issued': { refundId: string };
  }
*/
```

**Why it works**:
- `Member in TUnion` iterates over each union member.
- `as Member[TKey]` extracts the literal discriminator (`'payment.succeeded'`, etc.) as the object key.
- `Omit<Member, TKey>` removes the redundant discriminator property from the value object.

---

## Challenge 4: Recursive `DeepPartial<T>`

### The Goal
TypeScript's built-in `Partial<T>` is **shallow** — nested objects remain strictly required. For SDET test data factories (`createOrderFixture(overrides?: DeepPartial<Order>)`), you need every nested object property to become optional recursively, **without breaking functions, primitives, or arrays**.

### Common Pitfalls
1. **Functions are `object` in TypeScript** (`(() => void) extends object` is `true`!). If you don't check for functions first, `{ [K in keyof Fn]?: ... }` turns a function into `{}`!
2. **Arrays are `object` too**. If you map over an array without handling `Array<infer U>` explicitly, or if you want array items to also be `DeepPartial<U>`, handle `ReadonlyArray<infer U>` / `Array<infer U>` explicitly.
3. **Built-in objects like `Date` or `RegExp`** shouldn't be mapped over either — leave them as-is.

### Solution

```ts
type DeepPartial<T> = T extends (...args: any[]) => any
  ? T
  : T extends Date | RegExp
    ? T
    : T extends ReadonlyArray<infer U>
      ? Array<DeepPartial<U>>
      : T extends object
        ? { [K in keyof T]?: DeepPartial<T[K]> }
        : T;
```

### SDET Usage Example

```ts
interface OrderFixture {
  id: string;
  customer: {
    name: string;
    address: {
      city: string;
      zip: string;
    };
  };
  items: Array<{ sku: string; qty: number }>;
  onCancel: () => void;
}

// Only override the deeply nested zip code and one item's qty!
const partialOverride: DeepPartial<OrderFixture> = {
  customer: {
    address: { zip: '94107' },
  },
  items: [{ qty: 2 }],
};
```

---

## Hands-on Exercise

Put all four patterns together in a single verification suite. Implement `ExtractQueryParams<T>`, `RoutesToUnion<T>`, and `DeepReadonly<T>` (the readonly twin of `DeepPartial<T>`).

```ts
import { expectTypeOf } from 'vitest';

// 1. Extract query parameter names after `?` separated by `&` into { [key]: string }
//    Example: '/search?q=ts&page=1' -> { q: string; page: string }
type ExtractQueryParams<TUrl extends string> = unknown;

// 2. Convert a map of endpoint names -> response payloads into a discriminated union
//    with discriminator `endpoint`
interface EndpointPayloads {
  getUser: { id: string; name: string };
  listOrders: { orders: string[] };
}
type EndpointUnion = unknown;

// 3. Recursively mark all object properties and arrays as readonly (preserving functions)
type DeepReadonly<T> = unknown;

// Type-level assertions
expectTypeOf<ExtractQueryParams<'/search?q=ts&page=1'>>().toEqualTypeOf<{
  q: string;
  page: string;
}>();

expectTypeOf<EndpointUnion>().toEqualTypeOf<
  | { endpoint: 'getUser'; id: string; name: string }
  | { endpoint: 'listOrders'; orders: string[] }
>();

type FrozenConfig = DeepReadonly<{
  env: string;
  retry: { count: number; codes: number[] };
  onError: () => void;
}>;

expectTypeOf<FrozenConfig>().toEqualTypeOf<{
  readonly env: string;
  readonly retry: { readonly count: number; readonly codes: readonly number[] };
  readonly onError: () => void;
}>();
```

::: details Solution
```ts
type ParseQueryKeys<TQuery extends string> =
  TQuery extends `${infer Key}=${string}&${infer Rest}`
    ? Key | ParseQueryKeys<Rest>
    : TQuery extends `${infer Key}=${string}`
      ? Key
      : never;

type ExtractQueryParams<TUrl extends string> =
  TUrl extends `${string}?${infer Query}`
    ? { [K in ParseQueryKeys<Query>]: string }
    : Record<string, never>;

type Prettify<T> = { [K in keyof T]: T[K] } & {};

type EndpointUnion = {
  [K in keyof EndpointPayloads]: Prettify<{ endpoint: K } & EndpointPayloads[K]>;
}[keyof EndpointPayloads];

type DeepReadonly<T> = T extends (...args: any[]) => any
  ? T
  : T extends ReadonlyArray<infer U>
    ? ReadonlyArray<DeepReadonly<U>>
    : T extends object
      ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
      : T;
```

**Why it works**:
- `ExtractQueryParams` splits on `?` to isolate the query string, then `ParseQueryKeys` recursively peels off `Key=Value&Rest` pairs and maps the resulting key union to `{ [K]: string }`.
- `EndpointUnion` maps each key `K` to `{ endpoint: K } & EndpointPayloads[K]` (flattened with `Prettify`) and collapses with `[keyof EndpointPayloads]`.
- `DeepReadonly` short-circuits on functions, converts arrays to `ReadonlyArray<DeepReadonly<U>>`, and recursively applies `readonly` to every object property.
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Template Literal Types](https://www.typescriptlang.org/docs/handbook/2/template-literal-types.html)
- [TypeScript Handbook — Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html)
- [TypeScript Handbook — Mapped Types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html)
- [TypeScript Handbook — Utility Types](https://www.typescriptlang.org/docs/handbook/utility-types.html)

---

**Previous**: [← 3.6 Mapped Types](./06-mapped-types) · **Next**: [Section 3 Tests & Q&A →](./tests-and-qa) · **Capstone**: [Section 3 Overview & Capstone](./)
