---
description: "1.10 Solving the 10 Most Common TypeScript Errors: reading multi-line TS diagnostics bottom-up and fixing all 10 classic errors from Total TypeScript's Solving TypeScript Errors with SDET examples."
---

# 1.10 Solving the 10 Most Common TypeScript Errors

TypeScript errors can look intimidating when a single mistake prints 12 lines of indented diagnostics. Once you learn **how to read them** and recognize the **10 patterns that account for 90% of day-to-day errors**, debugging compiler messages takes seconds.

---

## Mental Model: Read Multi-Line TS Errors Bottom-Up!

TypeScript nests object/function assignability errors from the **outermost** container down to the **exact offending leaf property** at the bottom:

```text
Argument of type '{ env: string; retries: number; }' is not assignable to parameter of type 'RunConfig'.
  Types of property 'env' are incompatible.
    Type 'string' is not assignable to type '"local" | "staging" | "prod"'.   <-- READ THIS FIRST!
```

**Always jump straight to the last line first.** That line tells you the exact mismatch (`string` vs `'local' | 'staging' | 'prod'`), and the lines above it just tell you *where* inside the object that property lives.

---

## The 10 Most Common TypeScript Errors (Before & After)

### 1. `Type 'string' is not assignable to type '"a" | "b"'`
**Cause**: Passing a mutable `string` (often from `let`, an object property without `as const`, or `process.env`) where a narrow literal union is required.

```ts
type Env = 'local' | 'staging' | 'prod';
function runSuite(env: Env) {}

// BEFORE (Error: Type 'string' is not assignable to type 'Env')
const config = { env: 'staging' }; // `config.env` is inferred as `string`!
// runSuite(config.env);

// AFTER: Use `as const` or annotate `config`
const configFixed = { env: 'staging' } as const;
runSuite(configFixed.env); // OK!
```

---

### 2. `Property 'x' does not exist on type '{}'`
**Cause**: Initializing an empty object `{}` without telling TypeScript what keys/values it will hold, then attaching properties dynamically.

```ts
// BEFORE (Error: Property 'login' does not exist on type '{}')
const timings = {};
// timings.login = 420;

// AFTER: Type it with `Record<string, number>` (or an interface)
const timingsFixed: Record<string, number> = {};
timingsFixed.login = 420; // OK!
```

---

### 3. `'x' is possibly 'undefined'` (or `'null'`)
**Cause**: Accessing a property/method on a value returned by `Array.find()`, `Map.get()`, `process.env.KEY`, or indexed access under `noUncheckedIndexedAccess`.

```ts
const tests = [{ id: 'TC-1', name: 'Login' }];
const found = tests.find((t) => t.id === 'TC-1');

// BEFORE (Error: 'found' is possibly 'undefined')
// console.log(found.name);

// AFTER: Narrow with an early throw or optional chaining
if (!found) {
  throw new Error('Expected test TC-1 to exist');
}
console.log(found.name); // Narrowed to `{ id: string; name: string }`!
```

---

### 4. `Types of property 'x' are incompatible`
**Cause**: Usually a nested property inside a config/fixture object has a wider or wrong type (often a string literal widened inside an object literal, or a function returning `Promise<void>` where `void` or `string` was expected).

```ts
interface RequestOptions {
  method: 'GET' | 'POST';
  url: string;
}

function sendRequest(opts: RequestOptions) {}

// BEFORE: `req.method` is widened to `string` because `req` is a plain object literal
const req = { method: 'POST', url: '/api/orders' };
// sendRequest(req); // Types of property 'method' are incompatible

// AFTER: Annotate `req: RequestOptions` or use `satisfies RequestOptions`
const reqFixed = { method: 'POST', url: '/api/orders' } satisfies RequestOptions;
sendRequest(reqFixed); // OK!
```

---

### 5. `Type 'X | undefined' is not assignable to type 'X'` (Missing Return / Optional Prop)
**Cause**: Passing an optional property or a function that doesn't return on every branch into a slot requiring a non-optional value.

```ts
function getRetryCount(isCi: boolean): number {
  if (isCi) {
    return 2;
  }
  // BEFORE: If we forget the fallback return, TS errors:
  // Function lacks ending return statement and return type does not include 'undefined'
  return 0; // AFTER: Handle all branches
}
```

---

### 6. `Element implicitly has an 'any' type because expression of type 'string' can't be used to index type '...'`
**Cause**: Looking up a property on a statically-typed object using an arbitrary `string` variable.

```ts
const STATUS_LABELS = {
  200: 'OK',
  404: 'Not Found',
  500: 'Server Error',
} as const;

// BEFORE (Error: expression of type 'number' can't be used to index `typeof STATUS_LABELS`)
// function getLabel(code: number) { return STATUS_LABELS[code]; }

// AFTER Option A: Narrow the parameter type to `keyof typeof STATUS_LABELS`
type KnownCode = keyof typeof STATUS_LABELS;
function getKnownLabel(code: KnownCode): string {
  return STATUS_LABELS[code];
}

// AFTER Option B: Check membership at runtime with `in`
function getAnyLabel(code: number): string {
  if (code in STATUS_LABELS) {
    return STATUS_LABELS[code as KnownCode];
  }
  return 'Unknown';
}
```

---

### 7. `Property 'x' has no initializer and is not definitely assigned in the constructor`
**Cause**: Strict class property initialization (`strictPropertyInitialization`) catches fields that might be `undefined` when an instance is created.

```ts
import type { Page } from '@playwright/test';

class DashboardPage {
  // BEFORE (Error: Property 'page' has no initializer...)
  // page: Page;

  // AFTER: Initialize in constructor, give a default value, or mark optional `?:`
  readonly page: Page;
  lastLoadedUrl?: string;

  constructor(page: Page) {
    this.page = page;
  }
}
```

---

### 8. `Conversion of type 'X' to type 'Y' may be a mistake because neither type sufficiently overlaps`
**Cause**: Using `as` to cast between two completely unrelated types (e.g., `string` to `number`, or `Response` to `User`).

```ts
// BEFORE (Error: Conversion of type 'string' to type 'number' may be a mistake)
const rawPort = '8080';
// const port = rawPort as number;

// AFTER: Perform an actual runtime conversion (remember: `as` does nothing at runtime!)
const port = Number(rawPort);
if (Number.isNaN(port)) {
  throw new Error(`Invalid port: ${rawPort}`);
}
```

---

### 9. `'error' is of type 'unknown'`
**Cause**: Under `strict: true`, `catch (error)` types `error` as `unknown` so you don't assume every thrown value is an `Error` instance.

```ts
try {
  throw new Error('Timeout waiting for #checkout');
} catch (error) {
  // BEFORE (Error: 'error' is of type 'unknown')
  // console.error(error.message);

  // AFTER: Narrow with `instanceof Error`
  const message = error instanceof Error ? error.message : String(error);
  console.error(message);
}
```

---

### 10. `Could not find a declaration file for module 'some-pkg'`
**Cause**: Importing a JavaScript npm package that doesn't ship its own `.d.ts` types and doesn't have `@types/some-pkg` installed.

```ts
// BEFORE:
// import legacyHelper from 'untyped-test-helper'; // TS7016 error

// AFTER Step 1: Check if DefinitelyTyped types exist:
// npm install -D @types/untyped-test-helper

// AFTER Step 2 (if no @types package exists): Create `src/types/untyped-test-helper.d.ts`:
declare module 'untyped-test-helper' {
  export function generateFixtureId(prefix: string): string;
}
```

---

## Hands-on Exercise

Fix **all 4 TypeScript errors** in the broken SDET snippet below without using `any` or `@ts-ignore`:

```ts
const ENVIRONMENTS = {
  staging: 'https://staging.app.test',
  prod: 'https://app.test',
};

function getUrl(env: string): string {
  // Error 1: indexing ENVIRONMENTS with `string`
  return ENVIRONMENTS[env];
}

async function fetchStatus(url: string): Promise<string> {
  try {
    const res = await fetch(url);
    const headers = {};
    // Error 2: property does not exist on `{}`
    headers['content-type'] = res.headers.get('content-type');
    // Error 3: `string | null` not assignable to `string`
    return headers['content-type'];
  } catch (err) {
    // Error 4: `err` is of type `unknown`
    return `Failed: ${err.message}`;
  }
}
```

::: details Solution
```ts
const ENVIRONMENTS = {
  staging: 'https://staging.app.test',
  prod: 'https://app.test',
} as const;

type EnvKey = keyof typeof ENVIRONMENTS;

function getUrl(env: EnvKey): string {
  return ENVIRONMENTS[env];
}

async function fetchStatus(url: string): Promise<string> {
  try {
    const res = await fetch(url);
    const headers: Record<string, string | null> = {};
    headers['content-type'] = res.headers.get('content-type');
    return headers['content-type'] ?? 'unknown';
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return `Failed: ${message}`;
  }
}
```
:::

---

## Sources & Further Reading

- [Total TypeScript: Solving TypeScript Errors (Free Tutorial)](https://www.totaltypescript.com/tutorials/solving-typescript-errors)
- [Total TypeScript VS Code Error Translator](https://marketplace.visualstudio.com/items?itemName=mattpocock.ts-error-translator)
- [TypeScript Handbook: Narrowing](https://www.typescriptlang.org/docs/handbook/2/narrowing.html)

---

[← 1.9 Annotations, Assertions & `satisfies`](./09-annotations-and-satisfies) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.11 The Weird Parts, Modules & `tsconfig.json` →](./11-weird-parts-and-tsconfig)
