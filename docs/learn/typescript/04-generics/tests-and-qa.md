---
description: Section 4 Topic Tests & Q&A for TypeScript Generics — targeted conceptual questions and short coding drills for Topics 4.1 through 4.6 with collapsible answers and solutions.
---

# Section 4: Topic Tests & Q&A

Test your mastery of every topic in **Section 4: TypeScript Generics**. Try answering each question or solving each drill *before* opening the collapsible answer block.

---

## 4.1 Intro to Generics

### Q1. Why use `<T extends HasId>` instead of just typing the parameter as `HasId`?
```ts
interface HasId { id: string }
function getFirstA(items: HasId[]): HasId | undefined { return items[0]; }
function getFirstB<T extends HasId>(items: T[]): T | undefined { return items[0]; }
```
What is the practical difference when calling both with `User[]` where `User` has `{ id: string; email: string }`?

::: details Answer
- `getFirstA(users)` returns `HasId | undefined` — TypeScript **erases** `email` because the return type was widened to `HasId`.
- `getFirstB(users)` enforces that each element has at least `id: string`, **and** preserves the full `User` type in the return value (`User | undefined`).
:::

### Q2. What is wrong with this `merge` function?
```ts
function merge<T>(a: T, b: T) {
  return { ...a, ...b };
}
merge({ id: '1' }, { role: 'admin' });
```

::: details Answer
Two bugs:
1. Both `a` and `b` share a **single** type parameter `T`, so TypeScript rejects `{ role: 'admin' }` because it doesn't match `{ id: string }`. Use two independent type parameters: `<TFirst extends object, TSecond extends object>`.
2. Without `extends object`, spreading an unconstrained `T` (`{ ...a }`) triggers a TypeScript error (`Spread types may only be created from object types`).

**Fix**:
```ts
function merge<TFirst extends object, TSecond extends object>(
  a: TFirst,
  b: TSecond
): TFirst & TSecond {
  return { ...a, ...b };
}
```
:::

### Q3. Coding Drill — Generic `firstOrThrow`
Write a generic function `firstOrThrow<T>(items: readonly T[], label?: string): T` that returns the first element of `items`, or throws an `Error` if the array is empty.

::: details Solution
```ts
function firstOrThrow<T>(items: readonly T[], label = 'array'): T {
  if (items.length === 0) {
    throw new Error(`Expected ${label} to have at least one item`);
  }
  return items[0]!;
}

const firstUser = firstOrThrow([{ id: '1', name: 'Ada' }], 'users');
//    ^? { id: string; name: string }
```
:::

---

## 4.2 Passing Type Arguments

### Q1. Why does `items.reduce((acc, item) => { acc[item.id] = item; return acc; }, {})` fail to compile in strict TypeScript?

::: details Answer
Because `{}` is inferred as the empty object type `{}` (with no index signature), so TypeScript infers `reduce`'s accumulator type `U` as `{}` and refuses to let you assign `acc[item.id] = item`.

**Fix**: Pass the accumulator type explicitly to `.reduce<Record<string, Item>>(...)`:
```ts
const map = items.reduce<Record<string, Item>>((acc, item) => {
  acc[item.id] = item;
  return acc;
}, {});
```
:::

### Q2. When combining a constraint and a default on a generic parameter, which order is valid?
- A) `<T = string extends string | number>`
- B) `<T extends string | number = string>`

::: details Answer
**B** (`<T extends string | number = string>`). The `extends` constraint **always** comes before the `=` default type, and the default type must satisfy the constraint.
:::

### Q3. Coding Drill — Safe Default on `createMockResponse`
Write a generic function `createMockResponse<T = unknown>(data: T, status = 200)` that returns `{ status: number; data: T }`. Explain what type `createMockResponse(undefined)` vs `createMockResponse<{ ok: boolean }>({ ok: true })` produces.

::: details Solution
```ts
function createMockResponse<T = unknown>(
  data: T,
  status = 200
): { status: number; data: T } {
  return { status, data };
}

const res1 = createMockResponse(undefined);
//    ^? { status: number; data: undefined }  (inferred from argument!)

const res2 = createMockResponse<{ ok: boolean }>({ ok: true }, 201);
//    ^? { status: number; data: { ok: boolean } }
```
*(Note: The default `= unknown` only kicks in when `T` cannot be inferred from any argument — for instance if `data?: T` is omitted.)*
:::

---

## 4.3 The Art of Type Arguments

### Q1. Why does `defineEnvs<const T extends string[]>(envs: T)` fail to infer a `readonly` tuple of literals?

::: details Answer
Because `<const T>` attempts to infer a **`readonly` tuple** (e.g., `readonly ['dev', 'prod']`), which is **not** assignable to a mutable `string[]` constraint! TypeScript falls back to widening to `string[]`.

**Fix**: Always use `readonly` in the constraint:
```ts
function defineEnvs<const T extends readonly string[]>(envs: T): T {
  return envs;
}
```
:::

### Q2. Why does TypeScript's built-in `Object.keys(obj)` return `string[]` instead of `(keyof T)[]`?

::: details Answer
Because TypeScript is **structurally typed**. An object passed as `{ a: number }` might actually have extra properties at runtime (e.g., `{ a: number; b: string }`). If `Object.keys` returned `('a')[]`, iterating over it could unexpectedly yield `'b'` at runtime. When you *know* an object is sealed (like a static test fixture map), you can write a small `typedKeys<K extends string>(obj: Record<K, unknown>): K[]` helper.
:::

### Q3. Coding Drill — Generic Function Wrapper
Write a generic `withTestStep` wrapper that accepts `(stepName: string, fn: (...args: TArgs) => Promise<TReturn>)` and returns a new async function with the **exact same parameters and return type** that logs `stepName` before calling `fn`.

::: details Solution
```ts
function withTestStep<TArgs extends unknown[], TReturn>(
  stepName: string,
  fn: (...args: TArgs) => Promise<TReturn>
): (...args: TArgs) => Promise<TReturn> {
  return async (...args: TArgs): Promise<TReturn> => {
    console.log(`[STEP START] ${stepName}`);
    const result = await fn(...args);
    console.log(`[STEP END] ${stepName}`);
    return result;
  };
}
```
:::

---

## 4.4 Advanced Generics

### Q1. Spot the Useless Generic!
Which of these two functions has a useless generic, and why?
```ts
function fnA<T extends { status: number }>(res: T): boolean {
  return res.status >= 200 && res.status < 300;
}

function fnB<T extends { status: number }>(res: T): T {
  if (res.status < 200 || res.status >= 300) throw new Error('Bad status');
  return res;
}
```

::: details Answer
**`fnA` has a useless generic**: `T` only appears **once** (in the parameter) and is never used in the return type or another parameter. It should simply be `function fnA(res: { status: number }): boolean`.

**`fnB` needs the generic**: `T` connects the input `res` to the return value so callers keep the full response type after the status assertion.
:::

### Q2. What is the "Partial Inference Problem" in TypeScript, and how do you solve it?

::: details Answer
In a single function call, TypeScript does not let you pass **some** explicit type arguments while inferring the **remaining** ones (unless the omitted ones have defaults).

**Solution**: Use **generic currying** — split the function into two calls so the outer function takes the explicit type parameter `<TEntity>()` and the inner function infers `<TKey extends keyof TEntity>(key: TKey)` from its runtime argument.
:::

### Q3. Why does TypeScript complain inside a generic function that returns a conditional type like `T extends 'a' ? number : string`?

::: details Answer
Inside the function body, `T` is still an unresolved generic type parameter — TypeScript does **not** narrow `T` based on runtime `if` checks when evaluating conditional return types. You must either use a controlled internal type assertion (`as T extends 'a' ? number : string`) or switch to **function overloads**.
:::

---

## 4.5 Function Overloads

### Q1. Why does this call fail even though the implementation signature accepts `string | number`?
```ts
function format(val: string): string;
function format(val: number): string;
function format(val: string | number): string {
  return String(val);
}

const input: string | number = Math.random() > 0.5 ? 'abc' : 123;
format(input); // ❌ Error!
```

::: details Answer
The **implementation signature is invisible to callers**. TypeScript only checks calls against the overload signatures (`string` or `number`), and `string | number` matches neither individual overload!

**Fix**: Since both inputs return `string`, replace the overloads with a single union parameter: `function format(val: string | number): string`.
:::

### Q2. What causes the error `'T' could be instantiated with a different subtype of constraint 'BaseConfig'`?

::: details Answer
It happens when your function promises to return `T` (where `T extends BaseConfig`), but inside the body you return a plain `BaseConfig` object (like a default fallback `{ retries: 3 }`). A caller could instantiate `T` as a **narrower subtype** `{ retries: number; baseUrl: string }`, in which case returning `{ retries: 3 }` would be missing `baseUrl`!

**Fix**: Use **function overloads** — one overload with no argument returning `BaseConfig`, and a second generic overload `<T extends BaseConfig>(override: T): T`.
:::

### Q3. Coding Drill — Order of Overloads
Fix the bug in this overloaded helper so `getDefaultTimeout('e2e')` returns the literal `30000` instead of `number`:
```ts
function getDefaultTimeout(suite: string): number;
function getDefaultTimeout(suite: 'e2e'): 30000;
function getDefaultTimeout(suite: 'unit'): 5000;
function getDefaultTimeout(suite: string): number {
  if (suite === 'e2e') return 30000;
  if (suite === 'unit') return 5000;
  return 10000;
}
```

::: details Solution
Put the **most specific** literal overloads **first**, and the general `string` fallback **last**:
```ts
function getDefaultTimeout(suite: 'e2e'): 30000;
function getDefaultTimeout(suite: 'unit'): 5000;
function getDefaultTimeout(suite: string): number;
function getDefaultTimeout(suite: string): number {
  if (suite === 'e2e') return 30000;
  if (suite === 'unit') return 5000;
  return 10000;
}

const t = getDefaultTimeout('e2e'); // 30000
```
:::

---

## 4.6 Generics Challenges

### Q1. How does `...args: TEvents[K] extends undefined ? [] : [payload: TEvents[K]]` control whether a second argument is required?

::: details Answer
In TypeScript, rest parameter types can be tuple types:
- When `TEvents[K]` is `undefined`, the conditional resolves to the empty tuple `[]` -> spreading `...args: []` means **0 additional arguments are allowed**.
- Otherwise, it resolves to `[payload: TEvents[K]]` -> spreading it means **1 required argument of type `TEvents[K]`**.
:::

### Q2. Coding Drill — Typed `pluckAll`
Write a generic function `pluckAll<T, K extends keyof T>(items: readonly T[], key: K): Array<T[K]>` that extracts a single property from every object in an array with full type safety.

::: details Solution
```ts
function pluckAll<T, K extends keyof T>(
  items: readonly T[],
  key: K
): Array<T[K]> {
  return items.map((item) => item[key]);
}

const ids = pluckAll(
  [
    { id: 'u_1', active: true },
    { id: 'u_2', active: false },
  ],
  'id'
);
// ids is inferred as string[]
```
:::

---

[← Back to Section 4 Overview](./index) · [Section 4 Capstone Project →](./index#section-4-capstone-project)
