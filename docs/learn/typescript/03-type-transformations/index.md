---
description: Section 3 of the TypeScript for SDETs study plan — mastering type-level programming, inference utilities, unions, template literals, type helpers, conditional types, mapped types, and a Type-Safe API Route & Test-ID Registry capstone.
---

# Section 3: Type Transformations

> **Goal**: Master TypeScript's type-level programming language so you can **derive types automatically from existing code**, enforce **compile-time API route and `data-testid` contracts**, and build **zero-maintenance test utilities** that stay in sync whenever application code changes.
>
> **How to study this section**: Every topic page is completely self-contained with SDET-focused examples, type-level mental models, and a hands-on exercise verifiable with Vitest's `expectTypeOf` and `@ts-expect-error`. After completing each topic, test your recall in [Section 3: Topic Tests & Q&A](./tests-and-qa).

---

## Why Type Transformations Matter for SDETs

In a real test automation codebase, manually duplicating interfaces for every API endpoint, Playwright page object, fixture config, or `data-testid` creates **drift**. When a backend developer renames a field or adds a route parameter, manually maintained test types silently go stale.

Type transformations flip that workflow:
- **Derive instead of duplicate**: Extract return types, argument tuples, and union members straight from your existing Playwright helpers, API clients, and `as const` registries.
- **Encode conventions in the type system**: Enforce `data-testid` naming schemes (`checkout:submit-btn`) and REST route parameter shapes (`/users/:userId/orders/:orderId`) at compile time before a single browser launches.
- **Transform shapes declaratively**: Turn flat config objects into discriminated unions for test cases, recursively relax payloads with `DeepPartial<T>` for test data factories, and filter object keys automatically with mapped types.

---

## Topic Checklist

- [ ] **[3.1 Inference Basics](./01-inference-basics)** — `ReturnType`, `Parameters`, `Awaited`, type-level `typeof`, `keyof`, and deriving types from async Playwright/API helpers
- [ ] **[3.2 Unions & Indexing](./02-unions-and-indexing)** — union terminology, `Extract` & `Exclude` on discriminated unions, indexed access (`Obj[keyof Obj]`, `Arr[number]`), and `as const` value unions
- [ ] **[3.3 Template Literal Types](./03-template-literals)** — constrained string patterns, union permutations, splitting strings into tuples, derived keys, intrinsic string helpers (`Uppercase`, `Capitalize`), and SDET `data-testid` / API route patterns
- [ ] **[3.4 Type Helpers](./04-type-helpers)** — `Maybe<T>`, type constraints with `extends`, optional/default type parameters, function constraints, `NonNullable` / `{}`, `NonEmptyArray<T>`, and reusable test response helpers
- [ ] **[3.5 Conditional Types & `infer`](./05-conditional-types-and-infer)** — `T extends U ? X : Y`, nested conditionals, extracting generic args & async return shapes with `infer`, template literal `infer`, and distributivity (`[T] extends [U]`)
- [ ] **[3.6 Mapped Types](./06-mapped-types)** — mapping over unions and objects, key remapping with `as`, conditional property filtering (`as ... ? K : never`), union-to-object and object-to-union transforms
- [ ] **[3.7 Type Transformation Challenges](./07-challenges)** — deep walkthroughs and exercises for Path Parameter Extraction, Object → Discriminated Union, Discriminated Union → Object, and recursive `DeepPartial<T>`
- [ ] **[Section 3: Topic Tests & Q&A](./tests-and-qa)** — targeted recall questions and type-level drills covering topics 3.1–3.7
- [ ] **Section 3 Capstone Project** — build the **Type-Safe API Route & Test-ID Registry** below

---

## Testing Your Type Transformations Locally

All exercises and the capstone in this section can be verified in your `ts-sdet-lab` repo using Vitest's built-in `expectTypeOf` (from `vitest`) and TypeScript's `@ts-expect-error`:

```bash
# Run type-checking (the primary feedback loop for type transformations)
npx tsc --noEmit

# Run Vitest type-level tests alongside runtime tests
npx vitest run --typecheck
```

```ts
import { expectTypeOf } from 'vitest';

type UserId = string;
expectTypeOf<UserId>().toEqualTypeOf<string>();

// Negative test: proves an invalid assignment fails at compile time
// @ts-expect-error - number is not assignable to UserId
const badId: UserId = 123;
```

---

## Section 3 Capstone Project: Type-Safe API Route & Test-ID Registry

Combine every skill from Topics 3.1 through 3.7 to build a single-source-of-truth **API Route Builder + Playwright Test-ID Registry** with zero runtime bloat and 100% compile-time safety.

### Requirements

1. **API Route Registry (`as const`)**
   Define a central route map with parameterized paths:
   ```ts
   export const API_ROUTES = {
     getUser: '/api/v1/users/:userId',
     getUserOrder: '/api/v1/users/:userId/orders/:orderId',
     listProducts: '/api/v1/products',
     deleteSession: '/api/v1/auth/sessions/:sessionId',
   } as const;
   ```

2. **Compile-Time Path Parameter Extractor (`ExtractRouteParams<TPath>`)**
   - Given `'/api/v1/users/:userId/orders/:orderId'`, produce `{ userId: string; orderId: string }`.
   - Given `'/api/v1/products'` (no `:param` segments), produce `Record<string, never>` (or `undefined` / no required params argument).
   - Build a `buildUrl` function whose second argument is **required and strictly typed** when the route has parameters, and **omitted** when it has none:
     ```ts
     buildUrl('getUserOrder', { userId: 'u_1', orderId: 'o_9' }); // OK -> '/api/v1/users/u_1/orders/o_9'
     buildUrl('listProducts');                                    // OK -> '/api/v1/products'

     // @ts-expect-error - missing orderId
     buildUrl('getUserOrder', { userId: 'u_1' });
     // @ts-expect-error - listProducts takes no params
     buildUrl('listProducts', { id: '1' });
     ```

3. **Constrained `data-testid` Registry & Locator Helper**
   - Define a domain/component map `as const`:
     ```ts
     export const TEST_IDS = {
       auth: ['email-input', 'password-input', 'submit-btn'],
       checkout: ['cart-total', 'promo-input', 'pay-now-btn'],
       navbar: ['profile-menu', 'logout-btn'],
     } as const;
     ```
   - Transform `TEST_IDS` into a template-literal union of all valid test IDs:
     `'auth:email-input' | 'auth:password-input' | 'auth:submit-btn' | 'checkout:cart-total' | ...`
   - Create a typed Playwright helper `getByTestId(page, id)` that only accepts valid `TestId` strings and rejects typos at compile time.
   - Create a mapped helper `TestIdSelectors` that converts each `TestId` into its CSS selector string `[data-testid="${Id}"]`.

4. **Test Payload Override Helper (`DeepPartial<T>`)**
   - Implement a recursive `DeepPartial<T>` type helper (preserving arrays and functions cleanly) so test factories like `createOrderFixture(overrides?: DeepPartial<Order>)` accept partial nested overrides without losing autocomplete.

5. **Type-Level Test Suite**
   - Write a `capstone.test-d.ts` file using `expectTypeOf` and `@ts-expect-error` covering:
     - Positive and negative `buildUrl` calls
     - Positive and negative `TestId` assignments
     - Exact inferred output of `ExtractRouteParams` for 0, 1, and 2+ params
     - `DeepPartial<Order>` accepting nested partial objects while still rejecting wrong primitive types

::: details Reference Implementation Outline
```ts
// 1. Extract `:param` segments recursively using template literal `infer`
type ExtractParamNames<TPath extends string> =
  TPath extends `${string}/:${infer Param}/${infer Rest}`
    ? Param | ExtractParamNames<`/${Rest}`>
    : TPath extends `${string}/:${infer Param}`
      ? Param
      : never;

type ExtractRouteParams<TPath extends string> = [ExtractParamNames<TPath>] extends [never]
  ? never
  : { [K in ExtractParamNames<TPath>]: string };

type RouteName = keyof typeof API_ROUTES;
type RoutePath<K extends RouteName> = (typeof API_ROUTES)[K];

// 2. Conditional rest-tuple parameters: 0 args if no params, 1 arg if params exist
export function buildUrl<K extends RouteName>(
  route: K,
  ...args: [ExtractRouteParams<RoutePath<K>>] extends [never]
    ? []
    : [params: ExtractRouteParams<RoutePath<K>>]
): string {
  let url: string = API_ROUTES[route];
  const params = args[0] as Record<string, string> | undefined;
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      url = url.replace(`:${key}`, encodeURIComponent(value));
    }
  }
  return url;
}

// 3. Transform domain -> array map into `domain:element` template literal union
type TestIdMap = typeof TEST_IDS;
export type TestId = {
  [Domain in keyof TestIdMap]: `${Domain}:${TestIdMap[Domain][number]}`;
}[keyof TestIdMap];

export type TestIdSelectors = {
  [Id in TestId]: `[data-testid="${Id}"]`;
};

// 4. Recursive DeepPartial
export type DeepPartial<T> = T extends (...args: any[]) => any
  ? T
  : T extends ReadonlyArray<infer U>
    ? Array<DeepPartial<U>>
    : T extends object
      ? { [K in keyof T]?: DeepPartial<T[K]> }
      : T;
```
:::

---

## Navigation

- **Start Section 3**: [3.1 Inference Basics →](./01-inference-basics)
- **Jump to Drills**: [Section 3: Topic Tests & Q&A](./tests-and-qa)
- **Back to Roadmap**: [TypeScript for SDETs Study Plan](/learn/typescript/)
