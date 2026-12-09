---
description: Master TypeScript function overloads — overload vs implementation signatures, choosing between overloads, conditional types, and unions, debugging overload order, generic overloads, and solving the 'could be instantiated with a different subtype' error.
---

# 4.5 Function Overloads

Sometimes a single function can be called in **multiple distinct ways**, and the return type depends on *which* shape of arguments was passed. **Function overloads** let you declare multiple call signatures for one implementation — giving callers razor-sharp autocomplete and return types without needing conditional types or assertions.

---

## 1. Overload Signatures vs. Implementation Signature

A TypeScript function overload has two parts:
1. **Overload signatures** (top): The **public API** that callers see. There can be 2 or more.
2. **Implementation signature** (bottom): The **private** signature that actually has a `{ ... }` body. Callers can **never** call the implementation signature directly!

```ts
// Overload 1: pass a timestamp number -> returns Date
function parseDate(timestamp: number): Date;
// Overload 2: pass year, month, day -> returns Date
function parseDate(year: number, month: number, day: number): Date;
// Implementation signature (hidden from callers — must be compatible with ALL overloads)
function parseDate(
  timestampOrYear: number,
  month?: number,
  day?: number
): Date {
  if (month !== undefined && day !== undefined) {
    return new Date(timestampOrYear, month - 1, day);
  }
  return new Date(timestampOrYear);
}

const d1 = parseDate(1700000000000); // ✅ Matches Overload 1
const d2 = parseDate(2026, 12, 7);   // ✅ Matches Overload 2
// @ts-expect-error — No overload expects 2 arguments!
const d3 = parseDate(2026, 12);
```

> [!WARNING]
> **Key Pitfall**: The implementation signature is **invisible** to callers. Even if your implementation accepts `(a: string | number)`, a caller passing a `string | number` union variable will fail unless you ALSO have an overload signature that accepts `string | number`!

---

## 2. Overloads vs. Conditional Types vs. Union Types

When should you reach for **function overloads**, when for **union types**, and when for **conditional types**?

| Scenario | Best Choice | Why |
| :--- | :--- | :--- |
| Different input types always produce the **same** return type | **Union parameter** | Simplest! No overload boilerplate (`id: string \| number`) |
| **Different argument counts** or **distinct callback shapes** (e.g., with vs. without a schema/initialData) | **Function overloads** | Much cleaner than nested conditional types; great IDE hover docs |
| **Return type maps 1:1 from a single union/generic input** AND callers may pass union-typed variables | **Conditional type** (or overload + union fallback) | Conditional types distribute over unions automatically |

### Example: Why Union Parameters Beat Overloads When Return Type Doesn't Change

```ts
// ❌ Unnecessary overload
function formatIdBad(id: string): string;
function formatIdBad(id: number): string;
function formatIdBad(id: string | number): string {
  return `ID-${id}`;
}

// ✅ Simple union parameter (also accepts `const x: string | number`)
function formatIdGood(id: string | number): string {
  return `ID-${id}`;
}
```

---

## 3. Debugging Overload Resolution Order

TypeScript evaluates overload signatures **top to bottom** and picks the **first** signature that matches.

**Always order overloads from MOST specific to LEAST specific!**

```ts
// ❌ WRONG ORDER: the general `string` overload swallows `'admin'`!
function getPermissionsBad(role: string): string[];
function getPermissionsBad(role: 'admin'): ['read', 'write', 'delete'];
function getPermissionsBad(role: string): string[] {
  return role === 'admin' ? ['read', 'write', 'delete'] : ['read'];
}

const adminPermsBad = getPermissionsBad('admin');
//    ^? string[]  <-- Never reached the second overload!

// ✅ RIGHT ORDER: most specific literal first, general fallback last
function getPermissions(role: 'admin'): ['read', 'write', 'delete'];
function getPermissions(role: string): string[];
function getPermissions(role: string): string[] {
  return role === 'admin' ? ['read', 'write', 'delete'] : ['read'];
}

const adminPerms = getPermissions('admin');
//    ^? ["read", "write", "delete"]
```

---

## 4. Generics Inside Overloads & Inferring Initial Data

One of the highest-value patterns in real frameworks (React's `useState`, TanStack Query's `useQuery`, and SDET test fixtures) is **generic overloads that narrow `T | undefined` to `T` when `initialData` is provided**:

```ts
interface FixtureOptions<T> {
  load: () => Promise<T>;
  initialData?: T;
}

// Overload 1: `initialData` IS provided -> `current` is guaranteed to be `T` (never undefined!)
function createLazyFixture<T>(options: {
  load: () => Promise<T>;
  initialData: T;
}): { current: T; refresh: () => Promise<T> };

// Overload 2: `initialData` is NOT provided -> `current` is `T | undefined`
function createLazyFixture<T>(options: {
  load: () => Promise<T>;
}): { current: T | undefined; refresh: () => Promise<T> };

// Implementation
function createLazyFixture<T>(options: FixtureOptions<T>) {
  const state = {
    current: options.initialData as T | undefined,
    async refresh(): Promise<T> {
      const value = await options.load();
      state.current = value;
      return value;
    },
  };
  return state;
}

// Usage:
const withDefault = createLazyFixture({
  load: async () => ({ token: 'live_jwt' }),
  initialData: { token: 'seed_jwt' },
});
withDefault.current.token; // ✅ `current` is `{ token: string }` — NO undefined check needed!

const withoutDefault = createLazyFixture({
  load: async () => ({ token: 'live_jwt' }),
});
withoutDefault.current?.token; // `current` is `{ token: string } | undefined`
```

### SDET Bonus: Overloading `pollUntil` for Type-Guard Predicates

```ts
// Overload 1: predicate is a Type Guard `(val: T) => val is S` -> returns `Promise<S>`!
export function pollUntil<T, S extends T>(
  fn: () => Promise<T> | T,
  predicate: (value: T) => value is S,
  timeoutMs?: number
): Promise<S>;

// Overload 2: predicate is a plain boolean check -> returns `Promise<T>`
export function pollUntil<T>(
  fn: () => Promise<T> | T,
  predicate: (value: T) => boolean,
  timeoutMs?: number
): Promise<T>;

// Implementation
export async function pollUntil<T>(
  fn: () => Promise<T> | T,
  predicate: (value: T) => boolean,
  timeoutMs = 5000
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  while (true) {
    const value = await fn();
    if (predicate(value)) return value;
    if (Date.now() >= deadline) {
      throw new Error(`pollUntil timed out after ${timeoutMs}ms`);
    }
    await new Promise((r) => setTimeout(r, 100));
  }
}
```

---

## 5. Understanding the `"could be instantiated with a different subtype"` Error

Sooner or later, you will see this notorious TypeScript error:

> `Type '...' is not assignable to type 'T'. 'T' could be instantiated with an arbitrary type which could be unrelated to '...'`
> *(or `'... could be instantiated with a different subtype of constraint ...'`)*

### Why It Happens

Look at this broken generic function:

```ts
interface Config {
  retries: number;
}

// ❌ Error inside the function body!
function getConfig<T extends Config>(override?: T): T {
  if (override) {
    return override;
  }
  // ❌ Error: Type '{ retries: number; }' is not assignable to type 'T'.
  // '{ retries: number; }' is assignable to the constraint of type 'T',
  // but 'T' could be instantiated with a different subtype of constraint 'Config'.
  return { retries: 3 };
}
```

Think about what a caller *could* do:
```ts
interface ExtendedConfig extends Config {
  baseUrl: string;
}
const cfg = getConfig<ExtendedConfig>();
// Caller expects `cfg.baseUrl` to be a string!
// Returning `{ retries: 3 }` would violate `ExtendedConfig` at runtime!
```

TypeScript is **100% right** to stop you! A default value `{ retries: 3 }` satisfies `Config`, **not** every arbitrary subtype `T extends Config`.

### How to Fix It Properly (Overloads!)

If calling the function with *no argument* returns the base `Config`, and calling it *with an argument* returns `T`, express that honestly with **overloads**:

```ts
// Overload 1: no override -> returns base Config
function getConfig(): Config;
// Overload 2: override provided -> returns exact T
function getConfig<T extends Config>(override: T): T;
// Implementation: return type is `Config` (no lie!)
function getConfig(override?: Config): Config {
  return override ?? { retries: 3 };
}

const defaultCfg = getConfig();                                // Config
const customCfg = getConfig({ retries: 5, baseUrl: '/api' });  // { retries: number; baseUrl: string }
```

Zero assertions, zero lies, and 100% sound types!

---

## Hands-on Exercise

### Task: Overloaded `requestData` Client Helper

Write an overloaded generic function `requestData` for an API test client:
- **Overload 1**: `requestData<T>(url: string, parser: (raw: unknown) => T): Promise<T>` — fetches `url`, parses JSON, and passes it through `parser`, returning `Promise<T>` (inferred from `parser`).
- **Overload 2**: `requestData(url: string): Promise<unknown>` — fetches `url` and returns `Promise<unknown>` when no `parser` is given.
- Make sure the implementation signature compiles cleanly with **strict mode** and zero `any`.

::: details Solution
```ts
// Overload 1: with parser -> returns Promise<T>
async function requestData<T>(
  url: string,
  parser: (raw: unknown) => T
): Promise<T>;

// Overload 2: without parser -> returns Promise<unknown>
async function requestData(url: string): Promise<unknown>;

// Implementation
async function requestData<T>(
  url: string,
  parser?: (raw: unknown) => T
): Promise<T | unknown> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Request failed (${response.status}): ${url}`);
  }
  const json: unknown = await response.json();
  return parser ? parser(json) : json;
}

// Verification:
const parseUser = (raw: unknown) => raw as { id: string; email: string };

const user = await requestData('/api/users/1', parseUser);
//    ^? { id: string; email: string }

const unknownPayload = await requestData('/api/health');
//    ^? unknown
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Function Overloads](https://www.typescriptlang.org/docs/handbook/2/functions.html#function-overloads) — overload signatures, implementation signatures, and writing good overloads.
- [TypeScript Handbook: Writing Good Overloads](https://www.typescriptlang.org/docs/handbook/2/functions.html#writing-good-overloads) — when to prefer union types over overloads.

---

[← 4.4 Advanced Generics](./04-advanced-generics) · [Practice Q&A (4.5)](./tests-and-qa#4-5-function-overloads) · [Next: 4.6 Generics Challenges →](./06-challenges)
