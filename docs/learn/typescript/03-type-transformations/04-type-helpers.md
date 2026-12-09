---
description: Master TypeScript Type Helpers — generic type aliases like Maybe<T>, constraints with extends, default type parameters, function constraints, the {} non-nullish constraint, and NonEmptyArray<T>.
---

# 3.4 Type Helpers

> **Core Idea**: Type helpers are **functions at the type level**. They accept type arguments, validate them with constraints (`extends`), provide sensible defaults (`=`), and return transformed types you can reuse across your entire test framework.

---

## 1. Type Helpers Are Type-Level Functions

Compare a runtime function with a type helper:

```ts
// Runtime function
function wrapInArray(value: unknown) {
  return [value];
}

// Type-level function (Type Helper)
type Maybe<T> = T | null | undefined;

type OptionalToken = Maybe<string>;
//   ^? string | null | undefined
```

Whenever you find yourself repeating a type pattern across multiple test files (like `{ data: T; error: null } | { data: null; error: E }`), extract it into a reusable type helper.

---

## 2. Adding Type Safety with Constraints (`extends`)

Without a constraint, a type parameter accepts *anything* — which can lead to nonsense types or cryptic downstream errors. Use `extends` to constrain what callers are allowed to pass:

```ts
// Only allow string types so the template literal is guaranteed valid
type AddApiPrefix<TRoute extends string> = `/api/v1/${TRoute}`;

type UsersRoute = AddApiPrefix<'users'>; // '/api/v1/users'

// @ts-expect-error - Type 'number' does not satisfy the constraint 'string'.
type BadRoute = AddApiPrefix<123>;
```

### Constraining to Functions

When building helpers that wrap or inspect functions (like custom `ReturnType` or mock helpers), constrain with `(...args: any[]) => any`:

```ts
type AsyncFunction = (...args: any[]) => Promise<any>;

type ResolvedReturn<TFn extends AsyncFunction> = Awaited<ReturnType<TFn>>;

async function getProfile() {
  return { id: 'u_1', name: 'Ada' };
}

type Profile = ResolvedReturn<typeof getProfile>;
//   ^? { id: string; name: string }

// @ts-expect-error - synchronous function does not satisfy AsyncFunction
type Bad = ResolvedReturn<() => number>;
```

> **Why `(...args: any[]) => any` instead of `(...args: unknown[]) => unknown`?**
> Function parameters are *contravariant*. A function `(id: string) => void` is assignable to `(...args: any[]) => any`, but it is **not** assignable to `(...args: unknown[]) => unknown`. Using `any[]` for parameter constraints in type helpers is the standard, officially recommended pattern (TypeScript's own `ReturnType` and `Parameters` use it).

---

## 3. Optional / Default Type Parameters (`=`)

Just like default function arguments, type parameters can have default values. Parameters with defaults must come **after** required parameters.

```ts
type TestApiResponse<TData, TError = string> =
  | { ok: true; status: number; data: TData }
  | { ok: false; status: number; error: TError };

// Uses default TError = string
type UserResponse = TestApiResponse<{ id: string; email: string }>;

// Overrides TError with a structured error payload
type ValidationResponse = TestApiResponse<
  { id: string },
  { field: string; message: string }[]
>;
```

### Combining Constraints + Defaults

You can constrain *and* default the same type parameter (`T extends Constraint = Default`):

```ts
type PaginatedResult<
  TItem,
  TMeta extends Record<string, unknown> = { total: number; page: number }
> = {
  items: TItem[];
  meta: TMeta;
};
```

---

## 4. The `{}` Constraint & `NonNullable<T>`

One of TypeScript's most surprising rules: `{}` does **not** mean "empty object". It means **"any non-nullish value"** — every value except `null` and `undefined` (including `string`, `number`, `boolean`, objects, and functions).

```ts
// Only allows non-nullish values
type MaybeNonNull<T extends {}> = T | null | undefined;

type Ok1 = MaybeNonNull<string>;          // OK
type Ok2 = MaybeNonNull<{ id: number }>;  // OK

// @ts-expect-error - null is not assignable to {}
type Bad1 = MaybeNonNull<null>;
// @ts-expect-error - undefined is not assignable to {}
type Bad2 = MaybeNonNull<undefined>;
```

This is also how TypeScript's built-in `NonNullable<T>` works internally (since TS 4.8):

```ts
type NonNullable<T> = T & {};
```

Intersecting any union with `{}` strips out `null` and `undefined`:
- `(string | null | undefined) & {}` → `string`

**SDET use case**: Guaranteeing a fixture helper never receives `null | undefined` as a required lookup key or asserting a locator's extracted text is non-null.

---

## 5. `NonEmptyArray<T>` — Encoding Runtime Invariants in Types

A normal `T[]` allows an empty array `[]`. In test suites (e.g., passing a list of browser projects, test tags, or batch IDs to delete), an empty list is often a bug.

`NonEmptyArray<T>` uses a **tuple with a rest element** to require at least one element:

```ts
type NonEmptyArray<T> = [T, ...T[]];

function runSmokeTests(tags: NonEmptyArray<string>) {
  // tags[0] is guaranteed to be `string`, even with noUncheckedIndexedAccess!
  const primaryTag: string = tags[0];
  return primaryTag;
}

runSmokeTests(['@smoke']);                 // ✅ OK
runSmokeTests(['@smoke', '@checkout']);    // ✅ OK

// @ts-expect-error - Source has 0 element(s) but target requires 1.
runSmokeTests([]);
```

For immutable arrays (`as const`), define a readonly variant:

```ts
type ReadonlyNonEmptyArray<T> = readonly [T, ...T[]];
```

---

## Hands-on Exercise

Create three reusable SDET type helpers:
1. `CreateTestResult<TData, TError = Error>`: returns `{ success: true; data: TData } | { success: false; error: TError }`.
2. `NonEmptyTuple<T>`: enforces at least one item of type `T`.
3. `EnsureNonNullish<T extends {}>`: accepts only non-nullish types and returns `{ value: T; checkedAt: number }`.

```ts
import { expectTypeOf } from 'vitest';

// TODO: Implement these three type helpers
type CreateTestResult<TData, TError = unknown> = unknown;
type NonEmptyTuple<T> = unknown;
type EnsureNonNullish<T> = unknown;

// Assertions for CreateTestResult
expectTypeOf<CreateTestResult<number>>().toEqualTypeOf<
  { success: true; data: number } | { success: false; error: Error }
>();
expectTypeOf<CreateTestResult<string, { code: number }>>().toEqualTypeOf<
  { success: true; data: string } | { success: false; error: { code: number } }
>();

// Assertions for NonEmptyTuple
const validTags: NonEmptyTuple<'smoke' | 'regression'> = ['smoke'];
// @ts-expect-error - empty array must fail
const emptyTags: NonEmptyTuple<'smoke' | 'regression'> = [];

// Assertions for EnsureNonNullish
expectTypeOf<EnsureNonNullish<string>>().toEqualTypeOf<{
  value: string;
  checkedAt: number;
}>();
// @ts-expect-error - null must fail constraint
type BadNull = EnsureNonNullish<null>;
// @ts-expect-error - undefined must fail constraint
type BadUndefined = EnsureNonNullish<undefined>;
```

::: details Solution
```ts
type CreateTestResult<TData, TError = Error> =
  | { success: true; data: TData }
  | { success: false; error: TError };

type NonEmptyTuple<T> = [T, ...T[]];

type EnsureNonNullish<T extends {}> = {
  value: T;
  checkedAt: number;
};
```

**Why it works**:
- `TError = Error` makes the second type argument optional while defaulting to `Error`.
- `[T, ...T[]]` requires element `0` to be `T` and allows zero or more additional `T` elements.
- `T extends {}` rejects `null` and `undefined` at the call site while allowing all primitives and objects.
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Generics & Type Constraints](https://www.typescriptlang.org/docs/handbook/2/generics.html#generic-constraints)
- [TypeScript Handbook — Utility Types (`NonNullable`)](https://www.typescriptlang.org/docs/handbook/utility-types.html#nonnullabletype)
- [TypeScript 4.8 Release Notes — Improved Intersection Reduction (`{}`)](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-8.html#improved-intersection-reduction-union-compatibility-and-narrowing)

---

**Previous**: [← 3.3 Template Literal Types](./03-template-literals) · **Next**: [3.5 Conditional Types & `infer` →](./05-conditional-types-and-infer) · **Practice**: [Section 3 Tests & Q&A](./tests-and-qa#3-4-type-helpers)
