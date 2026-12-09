---
description: Master TypeScript Mapped Types — mapping over unions and objects, key remapping with as, conditional property filtering, union-to-object transforms, and object-to-union transforms.
---

# 3.6 Mapped Types

> **Core Idea**: Mapped types are **`.map()` loops for object types**. They iterate over a union of keys (or any union of types), transform each key and value, and optionally filter keys out with `as ... ? NewKey : never`.

---

## 1. Mapping Over a Union of Keys

The fundamental mapped type syntax is `{ [K in Union]: ValueType }`:

```ts
type Route = '/' | '/login' | '/checkout';

type RouteMatchers = {
  [R in Route]: {
    path: R;
    requiresAuth: boolean;
  };
};
/*
  {
    '/': { path: '/'; requiresAuth: boolean };
    '/login': { path: '/login'; requiresAuth: boolean };
    '/checkout': { path: '/checkout'; requiresAuth: boolean };
  }
*/
```

Notice that inside the value position, `R` refers to the **current key being iterated**.

---

## 2. Mapping Over an Existing Object (`keyof T`)

When you map over `keyof T`, you can inspect `T[K]` for each property and transform its type or modifiers (`readonly`, `?`):

```ts
interface UserPayload {
  id: string;
  email: string;
  isAdmin: boolean;
}

// Wrap every field in a getter function
type UserGetters = {
  [K in keyof UserPayload]: () => UserPayload[K];
};
// ^? { id: () => string; email: () => string; isAdmin: () => boolean }
```

### Adding and Removing Modifiers (`+` / `-`)

Mapped types can add or strip `readonly` and `?` (optionality):

```ts
type MyPartial<T> = { [K in keyof T]?: T[K] };
type MyRequired<T> = { [K in keyof T]-?: T[K] };
type MyReadonly<T> = { readonly [K in keyof T]: T[K] };
type Mutable<T> = { -readonly [K in keyof T]: T[K] };
```

---

## 3. Key Remapping with `as`

Introduced in TypeScript 4.1, the `as` clause inside `[K in keyof T as NewKey]` lets you **rename keys** while keeping their original value types `T[K]` intact:

```ts
interface PageSelectors {
  emailInput: string;
  submitBtn: string;
  errorBanner: string;
}

type LocatorGetters<T> = {
  [K in keyof T as `get${Capitalize<string & K>}`]: () => T[K];
};

type LoginLocators = LocatorGetters<PageSelectors>;
/*
  {
    getEmailInput: () => string;
    getSubmitBtn: () => string;
    getErrorBanner: () => string;
  }
*/
```

> **Why `string & K`?** Because `keyof T` can include `number | symbol` in general, intersecting `string & K` narrows `K` to string keys so `Capitalize<...>` accepts it cleanly.

---

## 4. Conditional Property Filtering (`as ... ? K : never`)

If the `as` clause evaluates to `never`, TypeScript **drops that property** from the resulting object type. This lets you filter an object by **value type** or **key pattern**:

### Filter by Value Type

```ts
interface TestUser {
  id: string;
  email: string;
  age: number;
  createdAt: Date;
  isActive: boolean;
}

type PickByValue<T, TValue> = {
  [K in keyof T as T[K] extends TValue ? K : never]: T[K];
};

type StringFieldsOnly = PickByValue<TestUser, string>;
//   ^? { id: string; email: string }
```

### Filter by Key Pattern

```ts
interface EnvConfig {
  API_URL: string;
  API_TIMEOUT: number;
  UI_BASE_URL: string;
  DEBUG: boolean;
}

type ApiEnvOnly = {
  [K in keyof EnvConfig as K extends `API_${string}` ? K : never]: EnvConfig[K];
};
//   ^? { API_URL: string; API_TIMEOUT: number }
```

---

## 5. Mapping a Discriminated Union to an Object

You are **not** limited to `K in keyof T` — you can iterate over a **union of objects** directly and use `as` to extract each member's key!

```ts
type RouteConfig =
  | { route: '/users'; search: { page: number } }
  | { route: '/orders'; search: { status: 'open' | 'closed' } }
  | { route: '/health'; search: never };

type RouteSearchMap = {
  [R in RouteConfig as R['route']]: R['search'];
};
/*
  {
    '/users': { page: number };
    '/orders': { status: 'open' | 'closed' };
    '/health': never;
  }
*/
```

**Why this pattern is huge**: You start with a discriminated union of endpoints or Playwright events, and in 3 lines you derive a strongly typed lookup table indexed by the discriminator.

---

## 6. Object → Union Transforms (Tuples & Template Literals)

A classic TypeScript trick: **map an object into a temporary object, then immediately index it with `[keyof T]`** to collapse all mapped values into a single union!

### Object → Tuple Union

```ts
interface FeatureFlags {
  darkMode: boolean;
  betaCheckout: boolean;
  maxRetries: number;
}

type FlagEntry = {
  [K in keyof FeatureFlags]: [K, FeatureFlags[K]];
}[keyof FeatureFlags];
// ^? ['darkMode', boolean] | ['betaCheckout', boolean] | ['maxRetries', number]
```

### Object → Template Literal Union

```ts
interface ApiEndpoints {
  users: 'GET' | 'POST';
  orders: 'GET' | 'DELETE';
}

type EndpointCommand = {
  [K in keyof ApiEndpoints]: `${ApiEndpoints[K]} /${K}`;
}[keyof ApiEndpoints];
// ^? 'GET /users' | 'POST /users' | 'GET /orders' | 'DELETE /orders'
```

Look closely at what happened:
1. For `K = 'users'`, the mapped property value is `'GET /users' | 'POST /users'`.
2. For `K = 'orders'`, the mapped property value is `'GET /orders' | 'DELETE /orders'`.
3. Indexing the mapped object with `[keyof ApiEndpoints]` unions every property value together!

---

## Hands-on Exercise

Use mapped types, key remapping (`as`), conditional filtering, and the `[keyof T]` collapse trick to solve all three SDET transforms.

```ts
import { expectTypeOf } from 'vitest';

interface CheckoutForm {
  cardNumber: string;
  cvv: string;
  saveCard: boolean;
  retryCount: number;
}

type TestAction =
  | { type: 'click'; payload: { selector: string } }
  | { type: 'type'; payload: { selector: string; text: string } }
  | { type: 'wait'; payload: { ms: number } };

// 1. Keep only string properties of CheckoutForm and prefix their keys with `fill`
//    e.g. { fillCardNumber: (value: string) => Promise<void>; fillCvv: (value: string) => Promise<void> }
type StringFieldFillers<T> = unknown;

// 2. Transform TestAction discriminated union into an object mapping each `type` to its `payload`
type ActionPayloadMap = unknown;

// 3. Transform CheckoutForm into a union of `${key}:${typeName}` tuples: [K, CheckoutForm[K]]
type FormFieldEntry = unknown;

// Type-level assertions
expectTypeOf<StringFieldFillers<CheckoutForm>>().toEqualTypeOf<{
  fillCardNumber: (value: string) => Promise<void>;
  fillCvv: (value: string) => Promise<void>;
}>();

expectTypeOf<ActionPayloadMap>().toEqualTypeOf<{
  click: { selector: string };
  type: { selector: string; text: string };
  wait: { ms: number };
}>();

expectTypeOf<FormFieldEntry>().toEqualTypeOf<
  | ['cardNumber', string]
  | ['cvv', string]
  | ['saveCard', boolean]
  | ['retryCount', number]
>();
```

::: details Solution
```ts
type StringFieldFillers<T> = {
  [K in keyof T as T[K] extends string
    ? `fill${Capitalize<string & K>}`
    : never]: (value: T[K]) => Promise<void>;
};

type ActionPayloadMap = {
  [A in TestAction as A['type']]: A['payload'];
};

type FormFieldEntry = {
  [K in keyof CheckoutForm]: [K, CheckoutForm[K]];
}[keyof CheckoutForm];
```

**Why it works**:
- `StringFieldFillers<T>` checks `T[K] extends string`: if true, it remaps `K` to `` `fill${Capitalize<string & K>}` ``; if false, `never` drops the key (`saveCard` and `retryCount` disappear).
- `ActionPayloadMap` iterates over each union member `A` of `TestAction`, sets the key via `as A['type']`, and sets the value to `A['payload']`.
- `FormFieldEntry` maps each key `K` to `[K, CheckoutForm[K]]` and indexes by `[keyof CheckoutForm]` to collect all tuples into a union.
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Mapped Types](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html)
- [TypeScript Handbook — Key Remapping via `as`](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html#key-remapping-via-as)
- [TypeScript Handbook — Mapping Modifiers](https://www.typescriptlang.org/docs/handbook/2/mapped-types.html#mapping-modifiers)

---

**Previous**: [← 3.5 Conditional Types & `infer`](./05-conditional-types-and-infer) · **Next**: [3.7 Type Transformation Challenges →](./07-challenges) · **Practice**: [Section 3 Tests & Q&A](./tests-and-qa#3-6-mapped-types)
