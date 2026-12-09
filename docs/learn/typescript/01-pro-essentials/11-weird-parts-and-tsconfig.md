---
description: "1.11 The Weird Parts, Modules & tsconfig.json: excess property checks (fresh vs stale objects), Object.keys(), {} vs Record<PropertyKey, never>, evolving any, modules vs scripts, .d.ts files, production SDET tsconfig.json, isolatedModules, moduleResolution, and Project References."
---

# 1.11 The Weird Parts, Modules & `tsconfig.json`

Every language has sharp edges that confuse developers until someone explains *why* they work that way. This final topic of Section 1 demystifies TypeScript's structural typing quirks, explains how modules and `.d.ts` files work, and gives you a **battle-tested `tsconfig.json`** for Playwright and Vitest repositories.

---

## 1. Excess Property Checks: Fresh vs. Stale Objects

TypeScript uses **structural typing** ("duck typing"): if an object has *at least* the properties required by an interface, it is assignable to that interface.

So why does passing an extra property sometimes error and sometimes succeed?

```ts
interface LoginOptions {
  email: string;
  rememberMe?: boolean;
}

function login(opts: LoginOptions) {}

// 1. FRESH object literal passed directly -> EXCESS PROPERTY CHECK triggers!
// login({ email: 'qa@test.com', remeberMe: true }); // Error: 'remeberMe' does not exist in type 'LoginOptions'

// 2. STALE object (stored in a variable first) -> Structural typing applies, NO error!
const payload = { email: 'qa@test.com', extraDebugFlag: true };
login(payload); // Compiles! `payload` has `email: string`, so it satisfies `LoginOptions`.
```

TypeScript runs excess property checking **only on fresh object literals** because an extra key in a freshly-written literal is almost certainly a typo. Once stored in a variable, structural typing allows extra properties (which is why you can pass an API `User` object with 10 fields to a function that only needs `{ email: string }`).

---

## 2. Why `Object.keys(obj)` Returns `string[]` (Not `(keyof T)[]`)

Because of structural typing above! Since a variable typed as `LoginOptions` might actually hold extra runtime keys (like `extraDebugFlag`), TypeScript **cannot safely guarantee** that `Object.keys(opts)` will only contain `'email' | 'rememberMe'`. Therefore, `Object.keys()` intentionally returns `string[]`.

If you know an object is closed and want typed keys, either iterate over a known `as const` array of keys, or use a small typed helper when you control the object's creation:

```ts
function typedKeys<T extends object>(obj: T): Array<keyof T> {
  return Object.keys(obj) as Array<keyof T>;
}
```

---

## 3. `{}` vs. `Record<PropertyKey, never>` vs. `object`

One of TypeScript's biggest surprises: **`{}` does NOT mean "empty object"!**

- **`{}`** means **"any non-nullish value"** — including `'hello'`, `42`, `true`, arrays, and objects! Only `null` and `undefined` are excluded.
- **`object`** means any non-primitive (objects, arrays, functions).
- **`Record<PropertyKey, never>`** (or `Record<string, never>`) means a genuinely **empty object** with no properties.

```ts
const a: {} = 'this compiles!'; // Surprisingly valid!
const b: {} = 123;              // Also valid!

const empty: Record<PropertyKey, never> = {};
// const bad: Record<PropertyKey, never> = { a: 1 }; // Error!
```

---

## 4. Evolving `any`

If you declare `let x;` or `const list = [];` with no type annotation, TypeScript gives it an **evolving `any`** — its type changes as you assign or push values, and stabilizes once it leaves scope:

```ts
const errors = []; // evolving any[]
errors.push('404');
errors.push(500);
// `errors` is now inferred as `(string | number)[]`
```

In strict codebases, **always annotate empty arrays** (`const errors: string[] = []`) so accidental pushes of the wrong type are caught immediately instead of silently widening the array.

---

## 5. Modules vs. Scripts & `moduleDetection: "force"`

By default, TypeScript treats a `.ts` file as:
- A **Module** (isolated file scope) if it has at least one top-level `import` or `export`.
- A **Script** (global scope!) if it has **no** `import` or `export`!

That's why two test files without `import`/`export` that both declare `const url = '...'` clash with `Cannot redeclare block-scoped variable 'url'`.

**Fix**: Set `"moduleDetection": "force"` in `tsconfig.json`. Every `.ts` file is then treated as an isolated ES module automatically.

---

## 6. Declaration Files (`.d.ts`)

`.d.ts` files contain **only type declarations** and zero runtime code. You'll use them in SDET repos for three things:
1. **Ambient module declarations** for untyped npm packages (`declare module 'legacy-pkg' { ... }`).
2. **Global environment variable types** (`ProcessEnv` augmentation):

```ts
// src/types/env.d.ts
declare namespace NodeJS {
  interface ProcessEnv {
    readonly BASE_URL?: string;
    readonly API_TOKEN?: string;
    readonly CI?: string;
  }
}
```

3. **Importing `@total-typescript/ts-reset`** (`src/reset.d.ts`).

---

## 7. Production `tsconfig.json` for SDET Repos (Playwright / Vitest)

Here is a modern, strict, copy-paste-ready `tsconfig.json` for any SDET repo where Playwright, Vitest, or `tsx` runs the code and `tsc --noEmit` checks types:

```json
{
  "compilerOptions": {
    /* Language & Environment */
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],

    /* Modules */
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "moduleDetection": "force",
    "resolveJsonModule": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,

    /* Emit (disabled because Playwright/Vitest/tsx transpile) */
    "noEmit": true,

    /* Strict Type-Checking */
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "noFallthroughCasesInSwitch": true,
    "forceConsistentCasingInFileNames": true,

    /* Performance */
    "skipLibCheck": true
  },
  "include": ["src", "tests", "scripts", "playwright.config.ts"]
}
```

### Key Options Explained

| Option | What It Does & Why It Matters |
| :--- | :--- |
| **`"strict": true`** | Turns on `strictNullChecks`, `noImplicitAny`, `useUnknownInCatchVariables`, `strictFunctionTypes`, `strictPropertyInitialization`, etc. |
| **`"noUncheckedIndexedAccess": true`** | Types `arr[0]` and `record[key]` as `T | undefined` — prevents #1 runtime crash in tests. |
| **`"isolatedModules": true`** | Ensures every file can be transpiled independently by esbuild/SWC/Playwright (forbids `const enum`, flags type-only re-exports without `export type`). |
| **`"verbatimModuleSyntax": true`** | Enforces `import type { Page } from '@playwright/test'` for type-only imports so transpilers cleanly erase them. |
| **`"moduleResolution": "Bundler"`** | Matches how Vite, Vitest, `tsx`, and Playwright resolve imports (supports `package.json` `exports` without requiring `.js` extensions on relative imports). Use `"NodeNext"` instead if compiling straight to Node ESM with `tsc`. |
| **`"skipLibCheck": true`** | Skips type-checking `.d.ts` files inside `node_modules`, making `tsc --noEmit` much faster. |

### Project References (`references` + `composite`)
In large monorepos (e.g., `packages/app`, `packages/api-types`, `packages/e2e-tests`), compiling everything in one giant `tsconfig.json` gets slow. **TypeScript Project References** let you split configs (`tsconfig.base.json`, `packages/api-types/tsconfig.json` with `"composite": true`, and `packages/e2e-tests/tsconfig.json` referencing `../api-types`) and run `tsc --build` so TypeScript incrementally checks only the packages that changed.

---

## Hands-on Exercise

Answer and fix these 3 scenarios:

1. Why does `const cfg: {} = 42` compile, and what type should you use instead if a function must ONLY accept an empty object?
2. Fix this `tsconfig.json` snippet for a Playwright + Vitest repo that currently allows untyped array indexing, emits stray `.js` files next to `.spec.ts` files, and fails to catch missing `override` keywords:

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "strict": true
  }
}
```

3. Write a `src/types/env.d.ts` declaration that gives autocomplete for `process.env.E2E_BASE_URL` and `process.env.TEST_USER_EMAIL`.

::: details Solution
1. `{}` means "any non-nullish value" (anything except `null` and `undefined`). To require a truly empty object, use `Record<PropertyKey, never>`.
2. Updated `tsconfig.json`:
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "moduleDetection": "force",
    "isolatedModules": true,
    "noEmit": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "skipLibCheck": true
  }
}
```
3. `src/types/env.d.ts`:
```ts
declare namespace NodeJS {
  interface ProcessEnv {
    readonly E2E_BASE_URL?: string;
    readonly TEST_USER_EMAIL?: string;
  }
}
```
:::

---

## Sources & Further Reading

- [TypeScript TSConfig Reference](https://www.typescriptlang.org/tsconfig/)
- [Total TypeScript: The TSConfig Cheat Sheet](https://www.totaltypescript.com/tsconfig-cheat-sheet)
- [TypeScript Handbook: Project References](https://www.typescriptlang.org/docs/handbook/project-references.html)
- [TypeScript Handbook: Modules — Theory](https://www.typescriptlang.org/docs/handbook/modules/theory.html)

---

[← 1.10 Solving the 10 Most Common TS Errors](./10-solving-ts-errors) · [Section 1 Index](./) · [Take the Section 1 Tests & Q&A →](./tests-and-qa)
