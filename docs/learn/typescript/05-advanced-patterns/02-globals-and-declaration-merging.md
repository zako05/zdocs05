---
description: Master TypeScript Globals, Declaration Merging, and Module Augmentation — declare global, extending Window and NodeJS.ProcessEnv, custom Playwright/Vitest expect matchers, and colocating ambient .d.ts files.
---

# 5.2 Globals & Declaration Merging

Every real test framework eventually needs to extend something that **already exists**: adding typed environment variables to `process.env`, exposing a test hook on `window`, or registering custom `expect` matchers in Playwright and Vitest.

Understanding **TypeScript's global scope**, **declaration merging**, and **module augmentation** lets you extend these surfaces cleanly — with full autocomplete and zero `as any` casts.

---

## 1. Scripts vs. Modules & TypeScript's Global Scope

TypeScript treats every `.ts` file as one of two things:
- **Script (ambient/global file)**: Contains **no** top-level `import` or `export`. Every type/variable declared at the top level is automatically added to the **global scope** across the entire project.
- **Module**: Contains at least one top-level `import` or `export`. Everything declared at the top level is scoped **strictly to that file**.

```ts
// env.d.ts (NO import/export -> Script / Global file)
// Any declaration here is global automatically.
declare const __TEST_RUN_ID__: string;
```

The moment you add an `import` to a `.d.ts` or `.ts` file (for example, to reference a type from another module), the file becomes a **module**, and top-level declarations are no longer global. To add globals from inside a module, you must wrap them in `declare global { ... }`.

```ts
// test-globals.ts (Has an import -> Module)
import type { UserId } from './01-branded-types';

declare global {
  interface Window {
    __E2E_TEST_USER__?: UserId;
    __RESET_APP_STATE__?: () => Promise<void>;
  }
}

// If a file has NO imports or exports, add `export {}` to force module mode
// so `declare global` is valid and local helpers don't leak into global scope.
export {};
```

> **Why `export {}` matters**: If you write `declare global { ... }` in a file that has no `import` or `export`, TypeScript throws:
> `TS2669: Augmentations for the global scope can only be directly nested in external modules or ambient module declarations.`
> Adding `export {}` turns the file into an external module and fixes the error immediately.

---

## 2. How Declaration Merging Works

**Declaration merging** is the TypeScript compiler's feature of combining multiple declarations with the **same name** in the same scope into a single definition.

| Declaration Kind | Merges? | Notes |
| :--- | :---: | :--- |
| `interface` + `interface` | ✅ Yes | The foundation of extending `Window`, `ProcessEnv`, and library matchers |
| `namespace` + `namespace` | ✅ Yes | Used by Node (`NodeJS.ProcessEnv`) and legacy libs |
| `type` + `type` | ❌ No | `Duplicate identifier` error — you cannot merge type aliases! |

```ts
interface TestConfig {
  baseUrl: string;
}

interface TestConfig {
  retries: number;
}

// Merged result: { baseUrl: string; retries: number }
const config: TestConfig = {
  baseUrl: 'http://localhost:3000',
  retries: 2,
};
```

> **Important rule**: When merging interfaces, non-function members with the same name must have the **exact same type**. Function members with the same name are merged as **overloads**, with later declarations taking higher priority.

---

## 3. Extending `Window` and `NodeJS.ProcessEnv`

### Extending `Window` for Playwright `page.evaluate()`

In E2E tests, apps often expose debug hooks or feature-flag overrides on `window` in test builds. Instead of writing `(window as any).__FEATURE_FLAGS__`, augment `Window`:

```ts
// src/types/window.d.ts
export {};

declare global {
  interface Window {
    __FEATURE_FLAGS__?: Record<string, boolean>;
    __PLAYWRIGHT_READY__?: boolean;
  }
}
```

Now inside Playwright's `page.evaluate()`, `window.__FEATURE_FLAGS__` is fully typed without a single cast:

```ts
await page.evaluate(() => {
  window.__FEATURE_FLAGS__ = { newCheckout: true };
});
```

### Extending `NodeJS.ProcessEnv` for Test Configuration

By default, `@types/node` types `process.env` as `NodeJS.ProcessEnv` (`{ [key: string]: string | undefined }`). You can merge your project's expected variables directly into `NodeJS.ProcessEnv`:

```ts
// src/types/env.d.ts
export {};

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      TEST_BASE_URL: string;
      TEST_ENV?: 'local' | 'staging' | 'ci';
      API_AUTH_SECRET: string;
    }
  }
}
```

> **SDET Reality Check**: Augmenting `NodeJS.ProcessEnv` tells TypeScript what *should* be there, **not** what is guaranteed at runtime! Always pair `ProcessEnv` augmentation with a startup validator (e.g., Zod in `globalSetup.ts`) so missing CI secrets fail fast with a clear message instead of producing `undefined` halfway through a test run.

---

## 4. Module Augmentation: Custom Playwright & Vitest `expect` Matchers

Unlike `Window` or `ProcessEnv`, third-party library types live inside **modules** (`@playwright/test`, `vitest`, `express`), not the global scope. To extend them, you use **Module Augmentation**: `declare module '<module-name>' { ... }`.

### Custom Playwright Matcher (`expect.extend`)

Suppose you want a custom Playwright matcher `expect(payload).toMatchZodSchema(UserSchema)`:

```ts
// src/matchers/to-match-zod-schema.ts
import { expect } from '@playwright/test';
import type { ZodTypeAny } from 'zod';

// 1. Runtime implementation
expect.extend({
  toMatchZodSchema(received: unknown, schema: ZodTypeAny) {
    const result = schema.safeParse(received);

    if (result.success) {
      return {
        pass: true,
        message: () => 'Expected value NOT to match the Zod schema, but it did.',
      };
    }

    const formatted = result.error.issues
      .map((i) => `  - ${i.path.join('.') || '(root)'}: ${i.message}`)
      .join('\n');

    return {
      pass: false,
      message: () => `Schema validation failed:\n${formatted}`,
    };
  },
});

// 2. Compile-time Module Augmentation
declare module '@playwright/test' {
  interface Matchers<R> {
    toMatchZodSchema(schema: ZodTypeAny): R;
  }
}
```

### Custom Vitest Matcher (`expect.extend`)

Vitest exposes `Assertion<T>` and `AsymmetricMatchersContaining` inside `'vitest'`:

```ts
// src/matchers/vitest-matchers.ts
import { expect } from 'vitest';

interface CustomMatchers<R = unknown> {
  toBeWithinRange(floor: number, ceiling: number): R;
}

declare module 'vitest' {
  interface Assertion<T = any> extends CustomMatchers<T> {}
  interface AsymmetricMatchersContaining extends CustomMatchers {}
}

expect.extend({
  toBeWithinRange(received: number, floor: number, ceiling: number) {
    const pass = received >= floor && received <= ceiling;
    return {
      pass,
      message: () =>
        `expected ${received} ${pass ? 'not ' : ''}to be within range ${floor}..${ceiling}`,
    };
  },
});
```

> **Pro Tip**: Always inspect the library's own `.d.ts` file (Cmd/Ctrl + Click on `expect` or `Matchers`) to see the exact interface name and generic parameters (`Matchers<R>`, `Assertion<T>`, etc.). If your generic parameter count doesn't match the original interface, TypeScript will report `TS2428: All declarations of 'Matchers' must have identical type parameters`.

---

## 5. Colocating Ambient `.d.ts` Files & `tsconfig.json` Gotchas

Where should your `.d.ts` files live, and how does TypeScript discover them?

1. **Colocate next to the feature or in `src/types/`**:
   - Put Playwright matcher augmentations right next to `expect.extend(...)` (so importing the matcher file automatically loads both runtime code and types), OR in a dedicated `src/types/playwright.d.ts`.
2. **Verify `tsconfig.json` `include`**:
   - TypeScript only loads ambient `.d.ts` files that match your `tsconfig.json` `include` globs (e.g., `"include": ["src", "tests"]`).
   - If you put `env.d.ts` in a folder outside `include`, TypeScript will silently ignore it!
3. **Avoid setting `"types": [...]` unless needed**:
   - By default, TypeScript loads all `@types/*` packages in `node_modules`. If you explicitly specify `"types": ["node"]` in `tsconfig.json`, other `@types/*` packages won't auto-load globally.
4. **Module-based augmentations must be reachable**:
   - If a file has `declare module '@playwright/test'`, TypeScript only applies that augmentation if the file is included in the compilation (either matched by `tsconfig.json`'s `include` or imported somewhere in the program).

---

## Hands-on Exercise

You are building a shared Playwright test helper library.

**Task**:
1. Create a global augmentation for `NodeJS.ProcessEnv` that adds `PLAYWRIGHT_BASE_URL: string` and `CI?: 'true' | 'false'`.
2. Create a global augmentation for `Window` that adds `__TEST_TELEMETRY__?: Array<{ event: string; ts: number }>`.
3. Create a module augmentation for `@playwright/test` adding a custom matcher `toBeValidIsoDate(): R` to `Matchers<R>`, along with its `expect.extend` runtime implementation.

::: details Solution
```ts
// src/test-augmentations.ts
import { expect } from '@playwright/test';

declare global {
  namespace NodeJS {
    interface ProcessEnv {
      PLAYWRIGHT_BASE_URL: string;
      CI?: 'true' | 'false';
    }
  }

  interface Window {
    __TEST_TELEMETRY__?: Array<{ event: string; ts: number }>;
  }
}

declare module '@playwright/test' {
  interface Matchers<R> {
    toBeValidIsoDate(): R;
  }
}

expect.extend({
  toBeValidIsoDate(received: unknown) {
    const isString = typeof received === 'string';
    const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;
    const pass = isString && isoRegex.test(received) && !Number.isNaN(Date.parse(received));

    return {
      pass,
      message: () =>
        `Expected ${JSON.stringify(received)} ${pass ? 'not ' : ''}to be a valid ISO-8601 date string`,
    };
  },
});

// Verification:
const url: string = process.env.PLAYWRIGHT_BASE_URL;
const isCi: 'true' | 'false' | undefined = process.env.CI;
expect('2026-05-01T12:00:00.000Z').toBeValidIsoDate();
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Declaration Merging](https://www.typescriptlang.org/docs/handbook/declaration-merging.html)
- [TypeScript Handbook — Module Augmentation](https://www.typescriptlang.org/docs/handbook/declaration-merging.html#module-augmentation)
- [TypeScript Handbook — Modules & Global Augmentation](https://www.typescriptlang.org/docs/handbook/modules/theory.html)
- [Playwright Docs — Custom Matchers (`expect.extend`)](https://playwright.dev/docs/test-assertions#add-custom-matchers-using-expectextend)

---

**Practice**: [Section 5 Topic Tests & Q&A](./tests-and-qa#52-globals-declaration-merging) · **Next**: [5.3 Type Predicates & Assertion Functions](./03-type-predicates-and-assertions)
