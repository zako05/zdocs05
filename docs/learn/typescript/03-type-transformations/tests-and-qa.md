---
description: Section 3 Topic Tests & Q&A — recall questions and short type-level coding drills covering Inference Basics, Unions & Indexing, Template Literals, Type Helpers, Conditional Types, Mapped Types, and Challenges.
---

# Section 3: Topic Tests & Q&A

> **How to use this page**: After reading each topic in Section 3, answer the recall questions and solve the short type-level drills **before** opening the collapsible answers. If you miss one, revisit the linked topic doc before moving on.

---

## 3.1 Inference Basics {#3-1-inference-basics}

> Refresher: [3.1 Inference Basics](./01-inference-basics)

### Q1. Why does `ReturnType<fetchUser>` fail to compile, and how do you fix it?

::: details Answer
`fetchUser` is a **runtime value**, whereas `ReturnType<T>` expects a **type** (specifically a function type). You must bridge from the value world to the type world using type-level `typeof`:
```ts
type FetchUserReturn = ReturnType<typeof fetchUser>;
```
:::

### Q2. What is the difference between `ReturnType<typeof fn>` and `Awaited<ReturnType<typeof fn>>` for an `async` Playwright helper?

::: details Answer
An `async` function always returns a `Promise<T>`.
- `ReturnType<typeof fn>` gives you `Promise<T>`.
- `Awaited<ReturnType<typeof fn>>` unwraps the `Promise` (even nested `Promise<Promise<T>>`) and gives you the resolved payload `T`.
:::

### Drill 3.1 — Extract a Single Parameter Type
Given `function retryRequest(url: string, opts: { retries: number; timeoutMs: number }) {}`, write a one-line type `RetryOpts` that equals `{ retries: number; timeoutMs: number }` without repeating the object type.

::: details Solution
```ts
type RetryOpts = Parameters<typeof retryRequest>[1];
```
:::

---

## 3.2 Unions & Indexing {#3-2-unions-indexing}

> Refresher: [3.2 Unions & Indexing](./02-unions-and-indexing)

### Q1. When should you use `Extract`/`Exclude` versus `Pick`/`Omit`?

::: details Answer
- **`Extract<T, U>` and `Exclude<T, U>`** filter members of a **union** type (e.g., narrowing a discriminated union or string literal union).
- **`Pick<T, K>` and `Omit<T, K>`** select or remove **properties from an object** type.
:::

### Q2. Why is `as const` required when deriving a value union with `Obj[keyof Obj]` or `Arr[number]`?

::: details Answer
Without `as const`, TypeScript widens literal values to general primitives (`string`, `number`). So `['chromium', 'firefox']` has type `string[]`, and `(typeof browsers)[number]` would just be `string`. Adding `as const` preserves the exact literal types (`'chromium' | 'firefox'`).
:::

### Drill 3.2 — Slice a Discriminated Union
Given:
```ts
type SuiteEvent =
  | { kind: 'start'; suite: string }
  | { kind: 'pass'; test: string; durationMs: number }
  | { kind: 'fail'; test: string; error: string };
```
Write types for:
1. `TestOutcomeEvent` — only the `'pass'` and `'fail'` branches.
2. `AllEventKinds` — `'start' | 'pass' | 'fail'`.

::: details Solution
```ts
type TestOutcomeEvent = Exclude<SuiteEvent, { kind: 'start' }>;
// or: Extract<SuiteEvent, { test: string }>;

type AllEventKinds = SuiteEvent['kind'];
```
:::

---

## 3.3 Template Literal Types {#3-3-template-literal-types}

> Refresher: [3.3 Template Literal Types](./03-template-literals)

### Q1. What type does `` `${'dev' | 'prod'}-${'us' | 'eu'}` `` evaluate to?

::: details Answer
TypeScript expands the Cartesian product of the interpolated unions:
```ts
'dev-us' | 'dev-eu' | 'prod-us' | 'prod-eu'
```
:::

### Q2. What are the 4 built-in intrinsic string manipulation types in TypeScript?

::: details Answer
`Uppercase<S>`, `Lowercase<S>`, `Capitalize<S>`, and `Uncapitalize<S>`. All four distribute automatically over string literal unions.
:::

### Drill 3.3 — Filter & Transform Route Strings
Given `type Paths = '/api/users' | '/api/orders' | '/login' | '/logout';`, create:
1. `ApiOnly` — only the paths starting with `'/api/'`.
2. `EventHandlers` — `'onLogin' | 'onLogout'` derived from the non-API paths (hint: strip the leading `/` or use `Capitalize`).

::: details Solution
```ts
type ApiOnly = Extract<Paths, `/api/${string}`>;
// '/api/users' | '/api/orders'

type AuthPath = Exclude<Paths, `/api/${string}`>; // '/login' | '/logout'
type EventHandlers = AuthPath extends `/${infer Name}`
  ? `on${Capitalize<Name>}`
  : never;
// 'onLogin' | 'onLogout'
```
:::

---

## 3.4 Type Helpers {#3-4-type-helpers}

> Refresher: [3.4 Type Helpers](./04-type-helpers)

### Q1. What does the constraint `T extends {}` actually mean in TypeScript?

::: details Answer
`{}` means **"any non-nullish value"** — everything *except* `null` and `undefined` (so `string`, `number`, `boolean`, objects, arrays, and functions all satisfy `{}`). It does **not** mean "an empty object".
:::

### Q2. Why do function constraints in type helpers use `(...args: any[]) => any` instead of `(...args: unknown[]) => unknown`?

::: details Answer
Function parameters are **contravariant**. A concrete function like `(id: string) => number` is assignable to `(...args: any[]) => any`, but it is **not** assignable to `(...args: unknown[]) => unknown` because a caller expecting `unknown` could pass a `number` where `string` is required.
:::

### Drill 3.4 — Build a Constrained Helper with a Default
Write a type helper `ApiResponse<TData extends {}, TStatus extends number = 200>` that returns `{ status: TStatus; data: TData }`. Verify that `ApiResponse<null>` is a compile error and `ApiResponse<{ id: string }>` defaults `status` to `200`.

::: details Solution
```ts
type ApiResponse<TData extends {}, TStatus extends number = 200> = {
  status: TStatus;
  data: TData;
};

type Ok = ApiResponse<{ id: string }>; // { status: 200; data: { id: string } }
// @ts-expect-error - null does not satisfy {}
type Bad = ApiResponse<null>;
```
:::

---

## 3.5 Conditional Types & `infer` {#3-5-conditional-types-infer}

> Refresher: [3.5 Conditional Types & `infer`](./05-conditional-types-and-infer)

### Q1. Why does `type BrokenIsNever<T> = T extends never ? true : false` return `never` instead of `true` when passed `never`?

::: details Answer
Because `T` is a **naked type parameter**, the conditional type distributes over every member of the union `T`. Since `never` is the **empty union** (0 members), the conditional runs 0 times and produces the empty union `never`. Wrapping both sides in a tuple — `[T] extends [never] ? true : false` — disables distribution and returns `true`.
:::

### Q2. Where is the `infer` keyword legally allowed, and where is the inferred type variable in scope?

::: details Answer
`infer` is only valid inside the **`extends` clause** of a conditional type (`T extends ... infer X ... ? TrueBranch : FalseBranch`), and the inferred variable `X` is only in scope inside the **true branch**.
:::

### Drill 3.5 — Parse a Semantic Version String
Write a type `ExtractMajor<T extends string>` that extracts the major version as a **number literal** from strings like `'v2.14.0'` → `2`, or `never` if it doesn't match.

::: details Solution
```ts
type ExtractMajor<T extends string> =
  T extends `v${infer Major extends number}.${number}.${number}`
    ? Major
    : never;

type M = ExtractMajor<'v2.14.0'>; // 2
type Bad = ExtractMajor<'2.14.0'>; // never
```
:::

---

## 3.6 Mapped Types {#3-6-mapped-types}

> Refresher: [3.6 Mapped Types](./06-mapped-types)

### Q1. How do you omit specific properties inside a mapped type without calling `Omit<T, K>`?

::: details Answer
Use key remapping with `as` and return `never` for keys you want to drop:
```ts
type OnlyBooleans<T> = {
  [K in keyof T as T[K] extends boolean ? K : never]: T[K];
};
```
Any key remapped to `never` is automatically excluded from the output object type.
:::

### Q2. How do you turn an object type `{ a: number; b: string }` into a union of `[key, value]` tuples `['a', number] | ['b', string]`?

::: details Answer
Map each property to its tuple `[K, T[K]]`, then immediately index the mapped type with `[keyof T]` to union all property values:
```ts
type Entries<T> = {
  [K in keyof T]: [K, T[K]];
}[keyof T];
```
:::

### Drill 3.6 — Remove `readonly` and Optionality Together
Write a `Concrete<T>` mapped type that removes both `readonly` and `?` from every property of `T`.

::: details Solution
```ts
type Concrete<T> = {
  -readonly [K in keyof T]-?: T[K];
};
```
:::

---

## 3.7 Type Transformation Challenges {#3-7-type-transformation-challenges}

> Refresher: [3.7 Type Transformation Challenges](./07-challenges)

### Q1. In `DeepPartial<T>`, why must you check `T extends (...args: any[]) => any` *before* `T extends object`?

::: details Answer
In TypeScript, functions are assignable to `object`. If `T extends object` runs first, the mapped type `{ [K in keyof T]?: DeepPartial<T[K]> }` strips the function's call signature and turns it into `{}`! Checking for functions first preserves them untouched.
:::

### Q2. In the recursive `ExtractParamNames<TPath>` helper, why do we recurse on `` `/${Rest}` `` instead of plain `Rest`?

::: details Answer
When `'/users/:id/orders/:orderId'` matches `` `${string}/:${infer Param}/${infer Rest}` ``, `Rest` is `'orders/:orderId'` (without a leading `/`). If the route were `'/users/:id/:orderId'`, `Rest` would be `':orderId'` — without the leading `/`, the pattern `` `${string}/:${infer Param}` `` would **fail** to match `:orderId`! Prepending `/` guarantees adjacent params like `/:a/:b` still match cleanly.
:::

### Drill 3.7 — Convert an Object Map into a Discriminated Union
Given:
```ts
type LocatorMap = {
  button: { role: 'button'; name: string };
  textbox: { role: 'textbox'; label: string };
};
```
Produce the discriminated union `{ kind: 'button'; role: 'button'; name: string } | { kind: 'textbox'; role: 'textbox'; label: string }`.

::: details Solution
```ts
type Prettify<T> = { [K in keyof T]: T[K] } & {};

type LocatorUnion = {
  [K in keyof LocatorMap]: Prettify<{ kind: K } & LocatorMap[K]>;
}[keyof LocatorMap];
```
:::

---

## Navigation

- **Back to Section 3 Overview & Capstone**: [Section 3: Type Transformations](./)
- **Next Section**: [Section 4: TypeScript Generics](/learn/typescript/04-generics/)
