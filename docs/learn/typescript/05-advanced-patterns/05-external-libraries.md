---
description: Master working with external TypeScript libraries — bundled .d.ts vs @types/*, reading Playwright/Zod/Express/Lodash type definitions, extracting unexported types, Zod + generics wrappers, and declare module overrides.
---

# 5.5 Working with External Libraries

As an SDET, you spend most of your day wrapping or extending third-party libraries: `@playwright/test`, `zod`, `vitest`, `express`, `lodash`, or your company's internal SDKs.

When an external library's types are confusing, incomplete, or don't export an internal type you need, junior developers reach for `as any`. Senior SDETs know how to **read `.d.ts` files directly**, **extract unexported types**, **wrap libraries with Zod + generics**, and **patch broken types via `declare module`**.

---

## 1. Where `.d.ts` Files Live: Bundled vs. `@types/*`

When you write `import { test } from '@playwright/test'`, how does TypeScript find its types?

1. **Bundled Types (modern default)**:
   - Libraries written in TypeScript (Playwright, Zod, Vitest, Axios, TanStack Query) ship `.d.ts` files directly inside `node_modules/<pkg>/`.
   - TypeScript locates them via `"types"` or `"exports": { ".": { "types": "./index.d.ts" } }` in the package's `package.json`.
2. **DefinitelyTyped (`@types/*`)**:
   - JavaScript-first libraries (Express, Lodash, Node.js itself) get community-maintained types from `@types/express`, `@types/lodash`, `@types/node` inside `node_modules/@types/`.
   - Always install `@types/*` as `devDependencies` (`pnpm add -D @types/lodash`).
3. **Untyped JS Libraries**:
   - If a package has neither bundled types nor `@types/*`, TypeScript raises `TS7016: Could not find a declaration file for module 'some-lib'`.
   - You can declare a minimal ambient module in `src/types/untyped-libs.d.ts` (covered in Section 5 below).

---

## 2. Navigating Real Library Definitions (Playwright, Zod, Express, Lodash)

**Your #1 superpower is "Go to Definition" (`F12` / `Cmd+Click`)** straight into `node_modules/**/*.d.ts`.

Here is how to read real library definitions without getting overwhelmed:

- **Playwright (`@playwright/test`)**:
  - Cmd+Click on `page.locator` → jumps into `playwright-core/types/types.d.ts`.
  - Look for **method overloads** and **options interfaces** (e.g., `Locator['click']` options, `Page['goto']` options).
  - Cmd+Click on `expect` → reveals `Matchers<R>` (which you augmented in 5.2!).
- **Zod (`zod`)**:
  - Cmd+Click on `z.object` → shows `ZodType<Output, Def, Input>`. Notice the **3rd type parameter (`Input`)** vs **1st (`Output`)** — critical when using `.transform()` (`z.input<typeof S>` vs `z.output<typeof S>` / `z.infer<typeof S>`).
- **Express (`@types/express`)**:
  - Cmd+Click on `Request` → reveals `Request<P, ResBody, ReqBody, ReqQuery, Locals>` — 5 positional generic parameters!
- **Lodash (`@types/lodash`)**:
  - Uses heavily overloaded function signatures (`_.get`, `_.groupBy`, `_.debounce`). Always read the overload that matches your exact argument count.

> **Reading Tip**: Ignore the giant `export interface` boilerplate at the top of `.d.ts` files. Use your editor's **Symbol Search** (`Cmd+Shift+O` in VS Code) to jump directly to the method or interface you care about.

---

## 3. Extracting Unexported Types (`Parameters`, `ReturnType`, Indexed Access)

Often a library exports a function or class, but **does not export** its options object or return type. Never copy-paste and manually redefine those types — they will drift out of sync on the next library upgrade!

Instead, **derive them directly** from the library's exported values/types:

```ts
import type { Page, Locator } from '@playwright/test';

// 1. Extract the options parameter of `page.goto(url, options?)`
// Parameters<Page['goto']> is [url: string, options?: { referer?: string; timeout?: number; waitUntil?: ... }]
type GotoOptions = NonNullable<Parameters<Page['goto']>[1]>;

// 2. Extract the options parameter of `locator.click(options?)`
type ClickOptions = NonNullable<Parameters<Locator['click']>[0]>;

// 3. Extract the resolved return type of an async library function
type ScreenshotBuffer = Awaited<ReturnType<Page['screenshot']>>;

// Now your wrapper stays 100% in sync with every Playwright upgrade!
export async function gotoAndWait(
  page: Page,
  path: string,
  options?: GotoOptions,
) {
  return page.goto(path, { waitUntil: 'networkidle', ...options });
}

export async function safeClick(
  locator: Locator,
  options?: ClickOptions,
) {
  await locator.waitFor({ state: 'visible' });
  await locator.click(options);
}
```

### Handling Overloaded Functions with `Parameters<T>`

Beware: `Parameters<typeof overloadedFn>` only extracts the **last overload signature**! If a library function has multiple overloads (like `lodash.debounce` or `express.use`), inspect the `.d.ts` file to see if an options interface is exported, or wrap the specific overload you need.

---

## 4. Combining Zod + Generics for Runtime-Safe Wrappers

External HTTP clients (like Playwright's `APIRequestContext.get()` or `fetch`) return `Promise<any>` from `.json()`. Combining **Zod** with **Generics** turns any untyped library call into a runtime-verified, compile-time-typed wrapper:

```ts
import type { APIRequestContext } from '@playwright/test';
import { z, type ZodType } from 'zod';

type FetchOptions = Parameters<APIRequestContext['get']>[1];

export async function getValidatedJson<TSchema extends ZodType>(
  request: APIRequestContext,
  url: string,
  schema: TSchema,
  options?: FetchOptions,
): Promise<z.infer<TSchema>> {
  const response = await request.get(url, options);

  if (!response.ok()) {
    throw new Error(`GET ${url} failed with HTTP ${response.status()}`);
  }

  const raw: unknown = await response.json();
  return schema.parse(raw);
}

// Usage: Return type is automatically inferred from the Zod schema!
const OrderSchema = z.object({
  id: z.string(),
  totalCents: z.number().int(),
  status: z.enum(['pending', 'paid', 'refunded']),
});

// `order` is inferred as `{ id: string; totalCents: number; status: 'pending' | 'paid' | 'refunded' }`
// AND validated at runtime!
declare const request: APIRequestContext;
const order = await getValidatedJson(request, '/api/orders/123', OrderSchema);
```

---

## 5. Overriding or Patching Library Types via `declare module`

What if an external library has:
1. **No types at all** (untyped JS package), OR
2. **An extra property** attached by middleware (like `req.testUser` in Express), OR
3. **A broken/missing type** in a third-party package?

### Case A: Typing an Untyped Package

Create `src/types/legacy-fixture-gen.d.ts`:

```ts
// No top-level import/export -> ambient module declaration
declare module 'legacy-fixture-gen' {
  export interface FixtureOptions {
    seed?: number;
    locale?: 'en' | 'de' | 'fr';
  }

  export function createFakeUser(options?: FixtureOptions): {
    id: string;
    email: string;
  };
}
```

### Case B: Augmenting an Existing Typed Library (e.g., Express `Request`)

```ts
// src/types/express.d.ts
import type { UserId } from './01-branded-types';

declare module 'express-serve-static-core' {
  interface Request {
    testRunId?: string;
    authenticatedUserId?: UserId;
  }
}
```

### Case C: Narrowing / Wrapping a Poorly Typed Function (Prefer Wrapper over Monkey-Patching)

Because `declare module` **merges** interfaces rather than replacing function types, you cannot delete a bad signature from a third-party function using `declare module`. When a library's function type is genuinely wrong (e.g., returns `any` or accepts `any`), the cleanest pattern is a **thin typed wrapper module** (`src/lib/safe-lodash.ts`) that isolates the single cast in one place and exports a strictly typed API to the rest of your test suite.

---

## Hands-on Exercise

Suppose you are wrapping a third-party retry utility with the following exported signature (imagine its options type is **not** exported):

```ts
// Pretend this comes from 'external-retry-lib'
export declare function retryAsync<T>(
  task: () => Promise<T>,
  options?: {
    retries?: number;
    delayMs?: number;
    onRetry?: (error: unknown, attempt: number) => void;
  },
): Promise<T>;
```

**Task**:
1. Extract the `options` type from `retryAsync` using `Parameters<typeof retryAsync>` and `NonNullable<...>` without manually rewriting the options interface.
2. Write a generic wrapper `retryValidated<TSchema extends ZodType>(task: () => Promise<unknown>, schema: TSchema, options?: RetryOptions): Promise<z.infer<TSchema>>` that calls `retryAsync`, parses the resolved result with `schema.parse(...)`, and defaults `retries` to `3`.

::: details Solution
```ts
import { z, type ZodType } from 'zod';

// Simulated external library export
declare function retryAsync<T>(
  task: () => Promise<T>,
  options?: {
    retries?: number;
    delayMs?: number;
    onRetry?: (error: unknown, attempt: number) => void;
  },
): Promise<T>;

// 1. Extract unexported options type directly from the library function
type RetryOptions = NonNullable<Parameters<typeof retryAsync>[1]>;

// 2. Generic Zod-validated wrapper
export async function retryValidated<TSchema extends ZodType>(
  task: () => Promise<unknown>,
  schema: TSchema,
  options?: RetryOptions,
): Promise<z.infer<TSchema>> {
  return retryAsync(
    async () => {
      const raw = await task();
      return schema.parse(raw);
    },
    { retries: 3, ...options },
  );
}

// Verification:
const HealthSchema = z.object({ healthy: z.literal(true) });
const result = await retryValidated(
  async () => ({ healthy: true }),
  HealthSchema,
  { delayMs: 250 },
);
// result is inferred as { healthy: true } ✅
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Declaration Files Introduction](https://www.typescriptlang.org/docs/handbook/declaration-files/introduction.html)
- [TypeScript Handbook — Utility Types (`Parameters`, `ReturnType`, `Awaited`)](https://www.typescriptlang.org/docs/handbook/utility-types.html)
- [TypeScript Handbook — Module Resolution & `types` Field](https://www.typescriptlang.org/docs/handbook/modules/reference.html#packagejson-main-and-types)

---

**Practice**: [Section 5 Topic Tests & Q&A](./tests-and-qa#55-working-with-external-libraries) · **Next**: [5.6 Identity Functions & `NoInfer`](./06-identity-functions-and-noinfer)
