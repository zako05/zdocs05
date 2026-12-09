---
description: "1.6 Mutability & as const: readonly properties, Readonly<T>, ReadonlyArray<T> vs mutable arrays, Object.freeze vs as const, deep readonly, and @total-typescript/ts-reset."
---

# 1.6 Mutability & `as const`

Shared test fixtures, environment configs, and expected API payloads are a classic source of **flaky tests** when one test accidentally mutates an object or array used by another test. TypeScript gives you compile-time immutability tools — and `as const` unlocks narrow literal types at the same time.

---

## 1. `readonly` Properties & `Readonly<T>`

Mark individual properties `readonly` so TypeScript blocks accidental reassignment:

```ts
interface TestEnvironment {
  readonly name: 'local' | 'staging' | 'prod';
  readonly baseUrl: string;
  retries: number; // still mutable if desired
}

const env: TestEnvironment = {
  name: 'staging',
  baseUrl: 'https://staging.example.com',
  retries: 2,
};

// env.baseUrl = 'https://prod.example.com'; // Error: Cannot assign to 'baseUrl' because it is a read-only property
```

To make **every top-level property** of an existing type read-only, use `Readonly<T>`:

```ts
interface SharedFixture {
  userId: string;
  tags: string[];
}

const frozenFixture: Readonly<SharedFixture> = {
  userId: 'usr-42',
  tags: ['smoke'],
};

// frozenFixture.userId = 'usr-99'; // Error!
frozenFixture.tags.push('mutated'); // ALLOWED! Readonly<T> is SHALLOW!
```

---

## 2. `ReadonlyArray<T>` (and `readonly T[]`) vs. Mutable Arrays

`readonly string[]` and `ReadonlyArray<string>` are identical. They remove mutating methods like `.push()`, `.pop()`, `.splice()`, and `.sort()` from the type while keeping non-mutating methods like `.map()`, `.filter()`, and `.includes()`.

```ts
function logTestTags(tags: readonly string[]): void {
  // tags.push('extra'); // Error: Property 'push' does not exist on type 'readonly string[]'
  console.log(tags.join(', '));
}

const mutableTags: string[] = ['smoke', 'auth'];
logTestTags(mutableTags); // OK: a mutable array IS assignable to `readonly string[]`!
```

**Direction of assignability**:
- `string[]` → `readonly string[]` is **allowed** (the function promises not to mutate it).
- `readonly string[]` → `string[]` is **NOT allowed** (the function might call `.push()` on a read-only array).

Accepting `readonly T[]` in your helper functions is a great best practice: it lets callers pass both regular arrays *and* `as const` tuples.

---

## 3. `Object.freeze` vs. `as const`

Developers often confuse runtime `Object.freeze()` with TypeScript's `as const`. Here is how they differ:

| Feature | `Object.freeze(obj)` | `obj as const` |
| :--- | :--- | :--- |
| **Runs at runtime?** | Yes (throws in strict mode on mutation) | **No** (completely erased at compile time) |
| **Depth** | **Shallow** (nested objects/arrays remain mutable) | **Deep** (every nested object & array becomes `readonly`) |
| **Literal inference** | Preserves top-level literals only | Preserves **all nested literal values & tuples** |

```ts
// Object.freeze: shallow!
const frozen = Object.freeze({
  env: 'staging',
  ports: [3000, 3001],
});
// frozen.env is 'staging', but frozen.ports is `number[]` (still mutable!)
frozen.ports.push(9999); // Compiles AND mutates at runtime!

// as const: deep & literal!
const constConfig = {
  env: 'staging',
  ports: [3000, 3001],
} as const;
// Type: { readonly env: 'staging'; readonly ports: readonly [3000, 3001] }
// constConfig.ports.push(9999); // Compile error!
```

Notice that `as const` also turns arrays into **readonly tuples** (`readonly [3000, 3001]`), which is essential for deriving union types from arrays (covered in [1.8 Deriving Types from Values](./08-deriving-types)).

---

## 4. Deep Readonly Types

If you need a reusable type that makes nested objects and arrays read-only (not just top-level properties like `Readonly<T>`), you can define a recursive `DeepReadonly<T>` helper:

```ts
type DeepReadonly<T> = {
  readonly [K in keyof T]: T[K] extends object ? DeepReadonly<T[K]> : T[K];
};

interface SuiteConfig {
  name: string;
  browser: {
    headless: boolean;
    args: string[];
  };
}

const config: DeepReadonly<SuiteConfig> = {
  name: 'checkout',
  browser: {
    headless: true,
    args: ['--disable-gpu'],
  },
};

// config.browser.headless = false; // Error!
// config.browser.args.push('--no-sandbox'); // Error!
```

---

## 5. `@total-typescript/ts-reset`

TypeScript's built-in standard library (`lib.es*.d.ts`) has several legacy quirks that weaken type safety in everyday code:
1. `JSON.parse(...)` returns `any` instead of `unknown`.
2. `response.json()` (from Fetch API) returns `Promise<any>` instead of `Promise<unknown>`.
3. `readonlyArray.includes(str)` errors when `readonlyArray` is a narrow `as const` tuple (like `['admin', 'member'] as const`) and `str` is a general `string`!
4. `.filter(Boolean)` does not strip `undefined`/`null`/`false` from the array type.

Matt Pocock's free open-source package **`@total-typescript/ts-reset`** fixes these globally with a single import in one `.d.ts` or entry file (zero runtime code!):

```bash
npm install -D @total-typescript/ts-reset
```

```ts
// src/reset.d.ts
import '@total-typescript/ts-reset';
```

After adding that one line:
- `JSON.parse(str)` returns `unknown` (forcing safe narrowing or Zod parsing).
- `await res.json()` returns `unknown`.
- `['local', 'staging', 'prod'].includes(userInput)` compiles cleanly even when `userInput` is `string`.
- `[1, undefined, 2].filter(Boolean)` narrows to `number[]`.

> Note: Only use `@total-typescript/ts-reset` in **applications and test suites** (never in published npm libraries, where global type overrides would leak into consumers' projects).

---

## Hands-on Exercise

1. Define a constant `ALLOWED_ROLES` using `as const` containing `'admin'`, `'editor'`, and `'viewer'`.
2. Write a function `hasAccess(role: string, allowed: readonly string[]): boolean` that checks whether `role` is in `allowed` without mutating `allowed`.
3. Create a `TestCredentials` interface with `readonly email: string` and `readonly apiKey: string`, and verify why `Object.freeze` alone wouldn't protect a nested `scopes: string[]` property whereas `as const` does.

::: details Solution
```ts
const ALLOWED_ROLES = ['admin', 'editor', 'viewer'] as const;
// Type: readonly ['admin', 'editor', 'viewer']

function hasAccess(role: string, allowed: readonly string[]): boolean {
  return allowed.includes(role);
}

// Works because `readonly ['admin', 'editor', 'viewer']` is assignable to `readonly string[]`
const canEdit = hasAccess('editor', ALLOWED_ROLES);

interface TestCredentials {
  readonly email: string;
  readonly apiKey: string;
  readonly scopes: readonly string[];
}

const creds = {
  email: 'sdet@example.com',
  apiKey: 'key_test_123',
  scopes: ['read:orders', 'write:orders'],
} as const satisfies TestCredentials;

// creds.scopes.push('admin'); // Compile error: Property 'push' does not exist on readonly tuple
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: `readonly` Properties & `ReadonlyArray`](https://www.typescriptlang.org/docs/handbook/2/objects.html#readonly-properties)
- [TypeScript 3.4 Release Notes: `const` Assertions](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-4.html#const-assertions)
- [Total TypeScript: `ts-reset` Documentation](https://www.totaltypescript.com/ts-reset)

---

[← 1.5 Objects & Utility Types](./05-objects-and-utilities) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.7 Classes & TS-Only Features →](./07-classes-and-ts-features)
