---
description: "Master TypeScript Conditional Types and infer — T extends U ? X : Y, nested conditionals, extracting generic arguments and async return shapes, template literal infer, and distributivity over unions."
---

# 3.5 Conditional Types & `infer`

> **Core Idea**: Conditional types (`T extends U ? X : Y`) are **if/else statements at the type level**, and `infer` lets you **pattern-match and capture a piece of a type** inside the `extends` clause. Together, they unlock almost every advanced utility in TypeScript.

---

## 1. Conditional Types: `T extends U ? X : Y`

Read `T extends U ? X : Y` as:
> "If type `T` is assignable to type `U`, evaluate to `X`; otherwise, evaluate to `Y`."

```ts
type IsString<T> = T extends string ? true : false;

type A = IsString<'hello'>; // true
type B = IsString<42>;      // false
```

### Nested Conditionals (If / Else If / Else)

You can chain conditionals just like ternary expressions in JavaScript:

```ts
type HttpCategory<TStatus extends number> =
  TStatus extends 200 | 201 | 204
    ? 'success'
    : TStatus extends 400 | 401 | 403 | 404
      ? 'client_error'
      : TStatus extends 500 | 502 | 503
        ? 'server_error'
        : 'other';

type Cat1 = HttpCategory<201>; // 'success'
type Cat2 = HttpCategory<404>; // 'client_error'
type Cat3 = HttpCategory<503>; // 'server_error'
type Cat4 = HttpCategory<302>; // 'other'
```

---

## 2. Pattern Matching with `infer`

The `infer` keyword can **only** be used inside the `extends` clause of a conditional type. It declares a brand-new type variable that TypeScript fills in by pattern-matching against `T`, and makes that variable available in the **true branch**.

### Extracting Generic Type Arguments

Suppose your test framework wraps API responses in a generic `ApiEnvelope<TData>`:

```ts
type ApiEnvelope<TData> = {
  requestId: string;
  payload: TData;
};

// Pattern-match ApiEnvelope and capture its inner type into `TData`
type UnwrapEnvelope<T> = T extends ApiEnvelope<infer TData> ? TData : never;

type OrderPayload = UnwrapEnvelope<ApiEnvelope<{ orderId: string; total: number }>>;
//   ^? { orderId: string; total: number }

type NotAnEnvelope = UnwrapEnvelope<string>;
//   ^? never
```

### Extracting Array Element Types

```ts
type ElementOf<T> = T extends ReadonlyArray<infer U> ? U : T;

type User = ElementOf<Array<{ id: string }>>; // { id: string }
type Single = ElementOf<number>;              // number
```

---

## 3. Extracting Function & Async Return Shapes

This is literally how TypeScript's built-in `ReturnType<T>` and `Parameters<T>` are implemented under the hood:

```ts
type MyReturnType<T> = T extends (...args: any[]) => infer R ? R : never;
type MyParameters<T> = T extends (...args: infer P) => any ? P : never;
```

You can go further and match **nested** structures in a single `infer` — for example, extracting the resolved `data` field of an async Playwright API client method:

```ts
async function fetchUserEndpoint(id: string) {
  return {
    status: 200,
    data: { id, email: 'qa@example.com', active: true },
  };
}

type ExtractEndpointData<T> = T extends (
  ...args: any[]
) => Promise<{ data: infer TData }>
  ? TData
  : never;

type UserData = ExtractEndpointData<typeof fetchUserEndpoint>;
//   ^? { id: string; email: string; active: true }
```

---

## 4. Template Literal `infer` (Type-Level String Parsing)

Combining template literal types with `infer` turns TypeScript into a **compile-time string parser**:

```ts
// Split a `domain:element` test ID into its parts
type ParseTestId<T extends string> =
  T extends `${infer Domain}:${infer Element}`
    ? { domain: Domain; element: Element }
    : never;

type Parsed = ParseTestId<'checkout:pay-now-btn'>;
//   ^? { domain: 'checkout'; element: 'pay-now-btn' }
```

### Extracting a Suffix or Version Number

```ts
type ExtractApiVersion<T extends string> =
  T extends `/api/v${infer V extends number}/${string}` ? V : never;

type V1 = ExtractApiVersion<'/api/v1/users'>;  // 1 (literal number!)
type V2 = ExtractApiVersion<'/api/v2/orders'>; // 2
type Bad = ExtractApiVersion<'/health'>;       // never
```

> Notice `infer V extends number` (introduced in TypeScript 4.7): you can constrain an `infer` variable right where you declare it! TypeScript automatically parses the matched numeric substring into a numeric literal type (`1`, `2`).

---

## 5. Distributivity Over Unions (and How to Disable It)

This is one of the most important subtleties in TypeScript.

When a conditional type checks a **naked type parameter** `T` (i.e., `T extends U ? X : Y`, where `T` is not wrapped in anything) and `T` is a **union**, TypeScript **distributes** the conditional over every member of the union individually and unions the results:

```ts
type ToArray<T> = T extends any ? T[] : never;

// Distributes over 'a' | 'b':
// ToArray<'a'> | ToArray<'b'>  =>  'a'[] | 'b'[]
type Distributed = ToArray<'a' | 'b'>;
//   ^? 'a'[] | 'b'[]
```

This is why `Exclude<T, U>` works in one line:

```ts
type MyExclude<T, U> = T extends U ? never : T;
// MyExclude<'a' | 'b' | 'c', 'b'>
// = ('a' extends 'b' ? never : 'a')
// | ('b' extends 'b' ? never : 'b')
// | ('c' extends 'b' ? never : 'c')
// = 'a' | never | 'c'
// = 'a' | 'c'
```

### Disabling Distributivity with `[T] extends [U]`

Sometimes you do **not** want distribution — you want to check the union **as a whole**. Wrap both sides in a 1-element tuple `[T] extends [U]`:

```ts
type ToArrayNonDistributive<T> = [T] extends [any] ? T[] : never;

type Combined = ToArrayNonDistributive<'a' | 'b'>;
//   ^? ('a' | 'b')[]
```

**Classic SDET use case — checking for `never`**:
If you write `T extends never ? true : false` and pass `never`, TypeScript distributes over the *empty union* (`never` has 0 members) and returns `never` instead of `true`!

```ts
// ❌ Broken: returns `never` when T is `never`
type BrokenIsNever<T> = T extends never ? true : false;
type TestBroken = BrokenIsNever<never>; // never (NOT true!)

// ✅ Correct: wrap in tuples to prevent distribution
type IsNever<T> = [T] extends [never] ? true : false;
type TestFixed = IsNever<never>; // true
```

---

## Hands-on Exercise

Implement three conditional type helpers using `infer` and non-distributive checks:
1. `ExtractTestIdDomain<T>`: given `'auth:login-btn'`, returns `'auth'`; if no `:` is present, returns `never`.
2. `UnwrapApiResponse<T>`: given an async function returning `Promise<{ ok: true; body: TBody } | { ok: false; error: string }>`, extracts `TBody`.
3. `IsNever<T>`: returns `true` when `T` is `never`, and `false` otherwise.

```ts
import { expectTypeOf } from 'vitest';

async function getInvoice(id: string): Promise<
  | { ok: true; body: { invoiceId: string; amountCents: number } }
  | { ok: false; error: string }
> {
  return { ok: true, body: { invoiceId: id, amountCents: 1200 } };
}

// TODO: Implement these helpers
type ExtractTestIdDomain<T> = unknown;
type UnwrapApiResponse<T> = unknown;
type IsNever<T> = unknown;

// Type-level assertions
expectTypeOf<ExtractTestIdDomain<'auth:login-btn'>>().toEqualTypeOf<'auth'>();
expectTypeOf<ExtractTestIdDomain<'auth:login-btn' | 'checkout:pay-btn'>>().toEqualTypeOf<
  'auth' | 'checkout'
>();
expectTypeOf<ExtractTestIdDomain<'plain-id'>>().toEqualTypeOf<never>();

expectTypeOf<UnwrapApiResponse<typeof getInvoice>>().toEqualTypeOf<{
  invoiceId: string;
  amountCents: number;
}>();

expectTypeOf<IsNever<never>>().toEqualTypeOf<true>();
expectTypeOf<IsNever<string>>().toEqualTypeOf<false>();
```

::: details Solution
```ts
type ExtractTestIdDomain<T> = T extends `${infer Domain}:${string}`
  ? Domain
  : never;

type UnwrapApiResponse<T> = T extends (...args: any[]) => Promise<infer Res>
  ? Extract<Res, { ok: true }> extends { body: infer TBody }
    ? TBody
    : never
  : never;

type IsNever<T> = [T] extends [never] ? true : false;
```

**Why it works**:
- `ExtractTestIdDomain<T>` distributes naturally over `'auth:login-btn' | 'checkout:pay-btn'` and captures the prefix before `:`.
- `UnwrapApiResponse<T>` first captures the resolved union `Res` from `Promise<infer Res>`, narrows it to the `{ ok: true }` branch with `Extract`, and then extracts `TBody` from `{ body: infer TBody }`.
- `IsNever<T>` wraps both sides in `[...]` so `never` is tested as `[never] extends [never]` instead of distributing over an empty union.
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html)
- [TypeScript Handbook — Inferring Within Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html#inferring-within-conditional-types)
- [TypeScript Handbook — Distributive Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html#distributive-conditional-types)

---

**Previous**: [← 3.4 Type Helpers](./04-type-helpers) · **Next**: [3.6 Mapped Types →](./06-mapped-types) · **Practice**: [Section 3 Tests & Q&A](./tests-and-qa#3-5-conditional-types-infer)
