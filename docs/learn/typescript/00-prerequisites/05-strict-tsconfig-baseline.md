---
description: "0.5 Strict tsconfig.json Baseline: complete copy-pasteable SDET tsconfig.json, every flag enabled by strict: true, why noUncheckedIndexedAccess prevents runtime crashes, moduleResolution, and include/exclude."
---

# 0.5 Strict `tsconfig.json` Baseline

TypeScript's default `npx tsc --init` config is fairly lenient so legacy JavaScript repos can migrate gradually. For a greenfield SDET repo or your practice workspace, you want **maximum bug-catching power from day one** — specifically `"strict": true` plus `"noUncheckedIndexedAccess": true`.

---

## 1. Copy-Pasteable SDET `tsconfig.json` Baseline

Drop this into the root of any modern TypeScript + Playwright + Vitest + Zod repository:

```json
{
  "compilerOptions": {
    /* Runtime & Language Target */
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],

    /* Module System (for Playwright, Vitest, Vite, tsx) */
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "moduleDetection": "force",
    "resolveJsonModule": true,
    "esModuleInterop": true,

    /* Type-Check Only (test runners handle transpilation) */
    "noEmit": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,

    /* Strictness — The Core Safety Net */
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,

    /* Performance & Cross-OS Safety */
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": [
    "src/**/*.ts",
    "tests/**/*.ts",
    "scripts/**/*.ts",
    "*.config.ts"
  ],
  "exclude": ["node_modules", "dist", "playwright-report", "test-results"]
}
```

---

## 2. What `"strict": true` Actually Turns On

Setting `"strict": true` is a single master switch that enables a whole family of compiler checks. Here are the ones you will feel every day:

| Flag (enabled by `strict: true`) | What It Catches | Concrete SDET Example |
| :--- | :--- | :--- |
| **`strictNullChecks`** | Forbids using `null` or `undefined` where a value is required | `const user = users.find(...)` has type `User \| undefined`; you cannot access `user.email` until you check `if (!user) throw ...` |
| **`noImplicitAny`** | Forbids parameters or variables from silently falling back to `any` | `function formatPrice(amount)` is an error until you write `amount: number` |
| **`useUnknownInCatchVariables`** | Types `catch (err)` as `unknown` instead of `any` | Prevents crashing on `err.message` when someone throws a string or non-Error object |
| **`strictPropertyInitialization`** | Ensures every class field is initialized in the constructor or declaration | Catches forgetting `this.submitBtn = page.getByRole(...)` in a Page Object constructor |
| **`strictFunctionTypes`** | Enforces safe function parameter variance | Prevents passing a callback expecting a narrow type into a handler that passes a broader union |
| **`strictBindCallApply`** | Type-checks `.call()`, `.apply()`, and `.bind()` arguments | Catches wrong argument types when binding helper functions |

### Before vs. After `"strict": true`

```ts
// With strict: false -> COMPILES, then crashes at runtime with:
// TypeError: Cannot read properties of undefined (reading 'email')
function getAdminEmail(users: Array<{ email: string; role: string }>) {
  const admin = users.find((u) => u.role === 'admin');
  return admin.email;
}

// With strict: true -> COMPILE ERROR: 'admin' is possibly 'undefined'
function getAdminEmailSafe(users: Array<{ email: string; role: string }>): string {
  const admin = users.find((u) => u.role === 'admin');
  if (!admin) {
    throw new Error('Expected at least one admin user in test fixture');
  }
  return admin.email; // Narrowed to string!
}
```

---

## 3. Why `"noUncheckedIndexedAccess": true` Is a Must-Have

Even with `"strict": true`, TypeScript has one famous blind spot: **array indexing (`arr[0]`) and dictionary lookups (`record[key]`) assume the element always exists!**

```ts
const users = ['alice@example.com', 'bob@example.com'];
const thirdUser = users[2];
// Without noUncheckedIndexedAccess: type is `string` (LIE! It's actually undefined!)
// thirdUser.toUpperCase() -> compiles fine, CRASHES AT RUNTIME!

// With noUncheckedIndexedAccess: true:
// type of `thirdUser` is `string | undefined`!
if (thirdUser) {
  console.log(thirdUser.toUpperCase()); // Safe!
}
```

Same for `Record<string, string>` lookups (like `process.env` or parsed HTTP headers):

```ts
const headers: Record<string, string> = { 'content-type': 'application/json' };
const auth = headers['authorization'];
// With noUncheckedIndexedAccess: true -> type is `string | undefined`
// Forces you to check `if (!auth) throw new Error('Missing Authorization header')`
```

---

## 4. Every Other Flag in the Baseline Explained

- **`"target": "ES2022"` & `"lib": ["ES2022", "DOM", "DOM.Iterable"]`**:
  - Tells TypeScript you have modern JS APIs (`Array.at`, `Object.hasOwn`, `structuredClone`, `Promise.allSettled`) plus browser DOM types (`Document`, `HTMLElement`, `fetch`) needed for Playwright `page.evaluate()` and React Testing Library.
- **`"module": "ESNext"` & `"moduleResolution": "Bundler"`**:
  - Matches how **Vite, Vitest, Playwright, and `tsx`** resolve imports (no forced `.js` extension on `.ts` imports, supports `package.json` `"exports"`).
  - *(If you build a pure Node.js library published to npm and compiled with `tsc`, use `"module": "NodeNext"` and `"moduleResolution": "NodeNext"` instead.)*
- **`"moduleDetection": "force"`**:
  - Treats every `.ts` file as an isolated module even if it has no `import`/`export` statements yet — prevents accidental global variable collisions across exercise files!
- **`"isolatedModules": true`**:
  - Warns you if you write TypeScript syntax that single-file transpilers (esbuild/SWC/Playwright) cannot compile safely (e.g. `const enum` or re-exporting a type without `export type`).
- **`"verbatimModuleSyntax": true`**:
  - Requires explicit `import type { Page } from '@playwright/test'` for type-only imports so transpilers can cleanly erase them without leaving dead runtime imports behind.
- **`"noImplicitOverride": true`**:
  - Forces subclasses (like `LoginPage extends BasePage`) to write `override async goto()` when overriding a base method. If someone renames `goto()` on `BasePage`, TypeScript immediately flags every broken subclass!
- **`"skipLibCheck": true`**:
  - Skips re-checking `.d.ts` files inside `node_modules/`. Makes `tsc --noEmit` much faster and prevents unrelated third-party type library conflicts from blocking your builds.
- **`"forceConsistentCasingInFileNames": true`**:
  - macOS filesystems are case-insensitive by default, while Linux CI runners are case-sensitive. If you write `import './loginPage'` when the file is `LoginPage.ts`, it works on macOS and **breaks in CI** — this flag catches it locally on macOS immediately!

---

## Hands-on Exercise

Look at the following snippet and assume `"strict": true` and `"noUncheckedIndexedAccess": true` are both enabled:

```ts
export function getFirstErrorMessage(errors: string[]): string {
  const first = errors[0];
  return first.trim();
}
```

1. Which exact compiler flag catches the bug in `first.trim()`, and what is the inferred type of `first`?
2. Fix `getFirstErrorMessage` so it compiles cleanly and returns `'Unknown error'` if the `errors` array is empty.

::: details Solution
1. **`noUncheckedIndexedAccess`** catches it. With it enabled, `errors[0]` has type `string | undefined`, so calling `first.trim()` fails with `'first' is possibly 'undefined'`.
2. Fixed version using optional chaining + nullish coalescing:
```ts
export function getFirstErrorMessage(errors: string[]): string {
  return errors[0]?.trim() ?? 'Unknown error';
}
```
:::

---

## Sources & Further Reading

- [TypeScript TSConfig Reference](https://www.typescriptlang.org/tsconfig/)
- [Total TypeScript: The TSConfig Cheat Sheet](https://www.totaltypescript.com/tsconfig-cheat-sheet)
- [Next Deep Dive: 1.11 The Weird Parts, Modules & `tsconfig.json`](../01-pro-essentials/11-weird-parts-and-tsconfig)

---

[← Previous: 0.4 Compiler Basics (`tsc --noEmit` & Transpilers)](./04-compiler-basics) · [Section 0 Index](./) · [Next: 0.6 Practice Workspace (`ts-sdet-lab`) →](./06-practice-workspace)
