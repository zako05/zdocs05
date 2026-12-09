---
description: Master advanced TypeScript generics — combining generics with conditional types, fixing errors inside generic function bodies, generic currying, spotting useless vs missing generics, inheritable generics, and solving the Partial Inference Problem.
---

# 4.4 Advanced Generics

Once you're comfortable with basic generics and type inference, you'll run into the real-world edge cases that separate intermediate TypeScript users from framework authors: **conditional return types**, **stubborn errors inside generic function bodies**, **useless generics**, and the infamous **Partial Inference Problem**.

---

## 1. Combining Generics with Conditional Types

You can use a conditional type (`T extends U ? X : Y`) as the **return type** of a generic function so the output type changes dynamically based on the input type:

```ts
type OppositeEnv<T extends 'staging' | 'prod'> = T extends 'staging'
  ? 'prod'
  : 'staging';

function getFallbackEnv<T extends 'staging' | 'prod'>(
  env: T
): OppositeEnv<T> {
  return (env === 'staging' ? 'prod' : 'staging') as OppositeEnv<T>;
}

const a = getFallbackEnv('staging'); // "prod"
const b = getFallbackEnv('prod');    // "staging"
```

### Real-World SDET Example: Unwrapping Arrays or Single Entities

```ts
type NormalizedResult<T> = T extends readonly (infer U)[] ? U[] : T[];

function ensureArray<T>(input: T): NormalizedResult<T> {
  return (Array.isArray(input) ? input : [input]) as NormalizedResult<T>;
}

const one = ensureArray({ id: 'u_1' });       // { id: string }[]
const many = ensureArray([{ id: 'u_1' }]);    // { id: string }[] (NOT nested arrays!)
```

---

## 2. Fixing Errors Inside Generic Function Bodies

Look closely at `getFallbackEnv` and `ensureArray` above — why did both need an `as` assertion inside the function body?

Because **TypeScript does not narrow a generic type parameter `T` inside a function body when resolving a conditional return type**.

```ts
function parseFlag<T extends 'on' | 'off'>(
  flag: T
): T extends 'on' ? true : false {
  if (flag === 'on') {
    // ❌ Error: Type 'boolean' is not assignable to type 'T extends "on" ? true : false'.
    // Inside the function, `T` is still an unresolved generic type parameter!
    return true;
  }
  return false;
}
```

### Why Does This Happen?
Inside the function body, TypeScript cannot guarantee that `T` isn't the union `'on' | 'off'` (or a subtype). It refuses to evaluate `T extends 'on' ? true : false` until the function is **called** with a concrete argument.

### The 2 Clean Ways to Handle It

1. **Controlled internal assertion (`as`)**: Safe when the runtime check is tiny and obvious, keeping the public signature 100% strict for all callers.
   ```ts
   function parseFlag<T extends 'on' | 'off'>(
     flag: T
   ): T extends 'on' ? true : false {
     return (flag === 'on') as T extends 'on' ? true : false;
   }
   ```
2. **Function overloads** (covered in [4.5 Function Overloads](./05-function-overloads)): When you have distinct input/output pairs, overloads avoid conditional types in the implementation body entirely.

---

## 3. Generic Interfaces with Functions (Two Different Scopes!)

Compare where `<T>` is placed in these two interfaces — they mean **completely different things**:

```ts
// Scope A: Generic on the INTERFACE — `T` is fixed when you declare the variable
interface EntitySerializer<T> {
  serialize: (item: T) => string;
  deserialize: (raw: string) => T;
}

const userSerializer: EntitySerializer<{ id: string }> = {
  serialize: (u) => JSON.stringify(u),
  deserialize: (raw) => JSON.parse(raw),
};

// Scope B: Generic on the FUNCTION — `T` is chosen fresh on EVERY call!
interface UniversalParser {
  parse: <T>(raw: string) => T;
}

const jsonParser: UniversalParser = {
  parse: (raw) => JSON.parse(raw),
};

const user = jsonParser.parse<{ id: string }>('{"id":"1"}');
const order = jsonParser.parse<{ total: number }>('{"total":50}');
```

> [!TIP]
> **Mental Model**:
> - `<T>` on the **interface/type** = "Every instance of this object is specialized for one `T`."
> - `<T>` on the **method/function** = "A single instance can be called with a different `T` each time."

---

## 4. Spotting Useless Generics vs. Missing Generics

A classic TypeScript anti-pattern is adding `<T>` when it doesn't actually connect two places in the signature.

### Rule of Thumb: A Type Parameter Should Usually Appear **At Least Twice**

```ts
// ❌ Useless generic: T only appears ONCE (in the parameter), never in the return type or another parameter!
function logStatusBad<T extends { status: number }>(res: T): void {
  console.log(res.status);
}

// ✅ Much simpler — just use the constraint directly!
function logStatusGood(res: { status: number }): void {
  console.log(res.status);
}
```

### When a Generic IS Missing

Conversely, if two parameters or a parameter and the return type **must stay linked**, a missing generic loses safety:

```ts
// ❌ Missing generic: `key` is just `string`, and return type is `unknown`
function pluckBad(obj: Record<string, unknown>, key: string): unknown {
  return obj[key];
}

// ✅ Generic links `obj` (T) and `key` (K extends keyof T) to the return type `T[K]`!
function pluck<T extends object, K extends keyof T>(obj: T, key: K): T[K] {
  return obj[key];
}

const timeout = pluck({ baseUrl: 'https://qa.local', timeout: 5000 }, 'timeout');
//    ^? number (and typos like 'timeot' are compile errors!)
```

---

## 5. Generic Currying & Solving the Partial Inference Problem

TypeScript has a famous limitation called the **Partial Inference Problem**:
> **In a single function call, you must either pass ALL type arguments explicitly, or let TypeScript infer ALL of them (except those with defaults). You cannot pass just one and ask TypeScript to infer the second.**

### The Problem

Suppose you want a helper `makeSelector` where the caller specifies a `TData` entity type explicitly, and TypeScript infers the exact `TKey` from the second argument:

```ts
// ❌ Broken ergonomics:
function selectField<TData, TKey extends keyof TData>(
  data: TData,
  key: TKey
): TData[TKey] {
  return data[key];
}

// If you try to pass ONLY TData when `data` isn't passed yet:
function createGetter<TData, TKey extends keyof TData>(key: TKey) {
  return (data: TData): TData[TKey] => data[key];
}

// ❌ Error: Expected 2 type arguments, but got 1!
// const getEmail = createGetter<User>('email');
```

### The Solution: Generic Currying (Split into Two Function Calls)

Split the type parameters across **two curried functions**:
1. The **outer** function takes the explicit type parameter `<TData>()`.
2. The **inner** function takes the inferred type parameter `<TKey extends keyof TData>(key: TKey)`.

```ts
interface User {
  id: string;
  email: string;
  role: 'admin' | 'member';
}

// ✅ Generic Currying solves Partial Inference!
function createGetter<TData>() {
  return <TKey extends keyof TData>(key: TKey) =>
    (data: TData): TData[TKey] =>
      data[key];
}

const getUserField = createGetter<User>(); // Step 1: lock in User
const getRole = getUserField('role');      // Step 2: 'role' is autocompleted & inferred as TKey!

const role = getRole({ id: '1', email: 'a@b.com', role: 'admin' });
//    ^? "admin" | "member"
```

### Real-World SDET Use Case: Curried Test Data Factory

```ts
function createFactory<TEntity extends Record<string, unknown>>() {
  return (defaults: () => TEntity) => {
    return (overrides: Partial<TEntity> = {}): TEntity => ({
      ...defaults(),
      ...overrides,
    });
  };
}

interface Order {
  id: string;
  total: number;
  status: 'PENDING' | 'PAID';
}

const buildOrder = createFactory<Order>()(() => ({
  id: 'ord_1',
  total: 100,
  status: 'PENDING',
}));

const paidOrder = buildOrder({ status: 'PAID' }); // Type: Order
```

---

## 6. Inheritable Generics (The tRPC / Fluent Builder Pattern)

Frameworks like **tRPC**, **Zod**, and **Playwright** chain methods where each step *inherits* and *extends* the generic type parameters of the previous step:

```ts
class TestScenario<TContext extends Record<string, unknown> = {}> {
  constructor(private readonly steps: Array<(ctx: any) => Promise<any>> = []) {}

  // Each `.step()` returns a NEW TestScenario with an expanded TContext!
  step<TAdded extends Record<string, unknown>>(
    fn: (ctx: TContext) => Promise<TAdded> | TAdded
  ): TestScenario<TContext & TAdded> {
    return new TestScenario<TContext & TAdded>([...this.steps, fn]);
  }

  async run(): Promise<TContext> {
    let ctx: Record<string, unknown> = {};
    for (const step of this.steps) {
      const added = await step(ctx);
      ctx = { ...ctx, ...added };
    }
    return ctx as TContext;
  }
}

// Every step automatically knows ALL properties added by previous steps!
const checkoutFlow = new TestScenario()
  .step(() => ({ userId: 'u_42' }))
  .step((ctx) => ({ orderId: `ord_${ctx.userId}`, total: 59.99 }))
  .step((ctx) => ({ receipt: `${ctx.orderId}:$${ctx.total}` }));

const finalContext = await checkoutFlow.run();
//    ^? { userId: string } & { orderId: string; total: number } & { receipt: string }
```

*(We'll explore this Builder Pattern even further in Section 5.4!)*

---

## Hands-on Exercise

### Task: Curried API Endpoint Tester & Conditional `UnwrapResponse`

1. Write a curried generic helper `createFieldValidator<TEntity>()` that returns a function accepting:
   - `key: TKey` (constrained to `keyof TEntity`)
   - `predicate: (value: TEntity[TKey]) => boolean`
   - Returning `(entity: TEntity) => boolean`.
   Verify that calling `createFieldValidator<User>()('age', (val) => val >= 18)` infers `val` as `number` automatically and rejects invalid keys with `@ts-expect-error`.
2. Write a generic function `unwrapOrThrow<T, TStrict extends boolean>(value: T | null | undefined, strict: TStrict): TStrict extends true ? T : T | undefined`:
   - If `strict` is `true` and `value == null`, throw an `Error('Expected value to be defined')`.
   - Otherwise return `value`.
   - Verify that `unwrapOrThrow(maybeUser, true)` returns `User` and `unwrapOrThrow(maybeUser, false)` returns `User | undefined`.

::: details Solution
```ts
// 1. Curried field validator solving Partial Inference
function createFieldValidator<TEntity>() {
  return <TKey extends keyof TEntity>(
    key: TKey,
    predicate: (value: TEntity[TKey]) => boolean
  ) => {
    return (entity: TEntity): boolean => predicate(entity[key]);
  };
}

interface User {
  id: string;
  age: number;
  role: 'admin' | 'viewer';
}

const isAdult = createFieldValidator<User>()('age', (val) => val >= 18);
// `val` is inferred as `number`!

// @ts-expect-error — 'unknownKey' is not a key of User
createFieldValidator<User>()('unknownKey', () => true);

// 2. Generic function with conditional return type
function unwrapOrThrow<T, TStrict extends boolean>(
  value: T | null | undefined,
  strict: TStrict
): TStrict extends true ? T : T | undefined {
  if (value == null) {
    if (strict) {
      throw new Error('Expected value to be defined');
    }
    return undefined as TStrict extends true ? T : T | undefined;
  }
  return value as TStrict extends true ? T : T | undefined;
}

const maybeUser: User | undefined = { id: '1', age: 25, role: 'admin' };
const definiteUser = unwrapOrThrow(maybeUser, true);  // User
const optionalUser = unwrapOrThrow(maybeUser, false); // User | undefined
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html) — conditional type syntax, constraints, and inference.
- [TypeScript Handbook: More on Functions — Guidelines for Good Generics](https://www.typescriptlang.org/docs/handbook/2/functions.html#type-parameters-should-appear-twice) — why type parameters should appear at least twice.
- [TypeScript GitHub Issue #26242: Partial Type Argument Inference](https://github.com/microsoft/TypeScript/issues/26242) — background on why the Partial Inference Problem exists and why currying is the standard idiom.

---

[← 4.3 The Art of Type Arguments](./03-art-of-type-arguments) · [Practice Q&A (4.4)](./tests-and-qa#4-4-advanced-generics) · [Next: 4.5 Function Overloads →](./05-function-overloads)
