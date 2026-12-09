---
description: Master TypeScript Template Literal Types — constrained string patterns, union permutations, splitting strings into tuples, intrinsic string manipulation types, and SDET data-testid / API route patterns.
---

# 3.3 Template Literal Types

> **Core Idea**: Template literal types bring JavaScript's `` `${a}-${b}` `` string interpolation into the **type system**, letting you enforce string formats, generate union permutations, and parse structured strings like URLs and `data-testid` attributes at compile time.

---

## 1. Constrained String Patterns

Instead of accepting any arbitrary `string`, template literal types enforce a **structural pattern**:

```ts
type ApiPath = `/api/v${number}/${string}`;

const validUsers: ApiPath = '/api/v1/users';
const validOrders: ApiPath = '/api/v2/orders/123';

// @ts-expect-error - missing leading /api/v<number>/
const invalidPath: ApiPath = '/users/123';
```

This is immediately useful for SDET helpers that accept URLs, CSS selectors, or environment prefixes:

```ts
type HttpsUrl = `https://${string}`;
type DataTestIdSelector = `[data-testid="${string}"]`;

function assertSecureRedirect(url: HttpsUrl) {
  // Guaranteed at compile time to start with https://
}
```

---

## 2. Filtering Union Strings with `Extract<T, U>` + Template Literals

Combining `Extract<T, U>` with a template literal pattern lets you filter string unions by prefix, suffix, or substring:

```ts
type Route =
  | '/users'
  | '/users/:id'
  | '/orders'
  | '/orders/:orderId'
  | '/health';

// Keep only routes containing a dynamic `:param` segment
type DynamicRoute = Extract<Route, `${string}:${string}`>;
//   ^? '/users/:id' | '/orders/:orderId'

// Keep only static routes
type StaticRoute = Exclude<Route, `${string}:${string}`>;
//   ^? '/users' | '/orders' | '/health'
```

---

## 3. Union Permutations (Cartesian Products)

When you interpolate **unions** inside a template literal type, TypeScript automatically expands every combination (a Cartesian product):

```ts
type Browser = 'chromium' | 'firefox' | 'webkit';
type Viewport = 'mobile' | 'desktop';

type TestProjectName = `${Browser}-${Viewport}`;
//   ^? 'chromium-mobile' | 'chromium-desktop'
//    | 'firefox-mobile'  | 'firefox-desktop'
//    | 'webkit-mobile'   | 'webkit-desktop'
```

### SDET Pattern: Enforced `data-testid` Naming Convention

```ts
type PageDomain = 'auth' | 'checkout' | 'profile';
type ControlType = 'input' | 'btn' | 'banner';

type StandardTestId = `${PageDomain}:${string}-${ControlType}`;

const ok1: StandardTestId = 'auth:email-input';
const ok2: StandardTestId = 'checkout:pay-now-btn';

// @ts-expect-error - 'submit' does not end with -input, -btn, or -banner
const bad: StandardTestId = 'auth:submit';
```

> **Caution**: Avoid combining 4+ large unions in one template literal. TypeScript caps union expansions (around 100,000 members) and will raise `Expression produces a union type that is too complex to represent`.

---

## 4. Intrinsic String Manipulation Types

TypeScript ships four built-in compiler intrinsics for transforming casing at the type level:

| Utility | Input | Output |
| :--- | :--- | :--- |
| `Uppercase<S>` | `'get'` | `'GET'` |
| `Lowercase<S>` | `'POST'` | `'post'` |
| `Capitalize<S>` | `'click'` | `'Click'` |
| `Uncapitalize<S>` | `'SubmitBtn'` | `'submitBtn'` |

They distribute automatically over unions:

```ts
type EventName = 'click' | 'hover' | 'focus';
type HandlerName = `on${Capitalize<EventName>}`;
//   ^? 'onClick' | 'onHover' | 'onFocus'

type EnvKey = 'api_url' | 'auth_token';
type EnvVar = `E2E_${Uppercase<EnvKey>}`;
//   ^? 'E2E_API_URL' | 'E2E_AUTH_TOKEN'
```

---

## 5. Derived Object Keys with Template Literals

You can feed a template-literal union directly into `Record<K, V>` to build strictly typed dictionaries:

```ts
type MetricName = 'lcp' | 'cls' | 'ttfb';
type MetricThresholdKey = `${MetricName}MaxMs`;

type PerformanceBudget = Record<MetricThresholdKey, number>;
//   ^? { lcpMaxMs: number; clsMaxMs: number; ttfbMaxMs: number }
```

*(In [3.6 Mapped Types](./06-mapped-types), you'll learn how to preserve individual value types while renaming keys with `as`.)*

---

## 6. Splitting Strings into Tuples

Template literals paired with conditional types and `infer` (covered deeply in [3.5 Conditional Types & `infer`](./05-conditional-types-and-infer)) can recursively split a string literal into a tuple — just like JavaScript's `str.split(sep)`:

```ts
type Split<S extends string, Sep extends string> =
  S extends `${infer Head}${Sep}${infer Tail}`
    ? [Head, ...Split<Tail, Sep>]
    : [S];

type Segments = Split<'users/42/orders/99', '/'>;
//   ^? ['users', '42', 'orders', '99']

type TestIdParts = Split<'checkout:promo-input', ':'>;
//   ^? ['checkout', 'promo-input']
```

**How it works step by step**:
1. TypeScript checks if `S` matches `` `${infer Head}${Sep}${infer Tail}` ``.
2. On `'users/42/orders/99'` with `'/'`, `Head` is `'users'` and `Tail` is `'42/orders/99'`.
3. It recurses on `Tail` and spreads the resulting tuple with `...Split<Tail, Sep>`.
4. When no `Sep` remains (`'99'`), the false branch returns `['99']`, terminating the recursion.

---

## Hands-on Exercise

Build a type-safe Playwright route & event registry using template literal types, `Extract`, `Uppercase`, `Capitalize`, and `Record`.

```ts
import { expectTypeOf } from 'vitest';

type HttpVerb = 'get' | 'post' | 'delete';
type Resource = 'users' | 'orders';

type AllRoutes =
  | '/api/users'
  | '/api/users/:id'
  | '/api/orders'
  | '/api/orders/:id'
  | '/healthz';

// 1. Build union of uppercase HTTP verbs + path, e.g. 'GET /api/users' | 'POST /api/users' | ...
type EndpointSignature = unknown;

// 2. Extract only routes under '/api/' that contain a ':id' parameter
type ParameterizedApiRoute = unknown;

// 3. Build an object type whose keys are `onBeforeGet`, `onBeforePost`, `onBeforeDelete`
//    and whose values are `() => void`
type RequestHooks = unknown;

// Type-level assertions
expectTypeOf<EndpointSignature>().toEqualTypeOf<
  | 'GET /api/users'
  | 'GET /api/orders'
  | 'POST /api/users'
  | 'POST /api/orders'
  | 'DELETE /api/users'
  | 'DELETE /api/orders'
>();

expectTypeOf<ParameterizedApiRoute>().toEqualTypeOf<
  '/api/users/:id' | '/api/orders/:id'
>();

expectTypeOf<RequestHooks>().toEqualTypeOf<{
  onBeforeGet: () => void;
  onBeforePost: () => void;
  onBeforeDelete: () => void;
}>();
```

::: details Solution
```ts
type EndpointSignature = `${Uppercase<HttpVerb>} /api/${Resource}`;

type ParameterizedApiRoute = Extract<AllRoutes, `/api/${string}:id`>;

type RequestHooks = Record<`onBefore${Capitalize<HttpVerb>}`, () => void>;
```

**Why it works**:
- `Uppercase<HttpVerb>` produces `'GET' | 'POST' | 'DELETE'`, and interpolating `${Resource}` creates all 6 permutations.
- `Extract<AllRoutes, \`/api/${string}:id\`>` filters out `/healthz` and the non-parameterized `/api/users` and `/api/orders` routes.
- `` `onBefore${Capitalize<HttpVerb>}` `` produces `'onBeforeGet' | 'onBeforePost' | 'onBeforeDelete'`, which `Record<..., () => void>` turns into the hook object type.
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Template Literal Types](https://www.typescriptlang.org/docs/handbook/2/template-literal-types.html)
- [TypeScript Handbook — Intrinsic String Manipulation Types](https://www.typescriptlang.org/docs/handbook/2/template-literal-types.html#intrinsic-string-manipulation-types)

---

**Previous**: [← 3.2 Unions & Indexing](./02-unions-and-indexing) · **Next**: [3.4 Type Helpers →](./04-type-helpers) · **Practice**: [Section 3 Tests & Q&A](./tests-and-qa#3-3-template-literal-types)
