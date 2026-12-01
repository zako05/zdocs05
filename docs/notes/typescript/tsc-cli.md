---
description: Using tsc --noEmit as a strict static type-checking gate in CI, why Playwright/Vite/esbuild/SWC skip type-checking, and useful CLI flags.
---

# tsc CLI (`tsc --noEmit`)

## Why `tsc --noEmit` Matters

Modern bundlers and test runners—**Playwright**, **Vitest**, **Vite / Rolldown (Oxc)**, **esbuild**, and **SWC**—all **strip TypeScript types** on the fly without actually running type-checking.

That means a broken Page Object method signature, a mistyped test fixture, or an invalid API payload type can **silently pass transpilation** and only explode halfway through a slow E2E test run (or never get caught if that branch isn't executed).

Running **`tsc --noEmit`** turns the TypeScript compiler into a **strict static type-checking gate** that verifies types across the entire project without writing any `.js` output files to disk.

## Essential Commands

```bash
# Type-check the whole project using tsconfig.json without emitting JS files
npx tsc --noEmit

# Type-check a specific config (e.g., dedicated Playwright test tsconfig)
npx tsc -p tsconfig.e2e.json --noEmit

# Watch mode locally while refactoring fixtures or Page Objects
npx tsc --noEmit --watch

# Monorepo / project references (builds .tsbuildinfo graph incrementally)
npx tsc --build --noEmit
```

## CI Gate Pattern (GitHub Actions)

Run `tsc --noEmit` as a **fast fail-early job** before spinning up browsers or sharded Playwright runners:

```yaml
jobs:
  typecheck:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx tsc --noEmit
```

Paired with [Biome](/notes/javascript/biome) (`npx @biomejs/biome ci .`), you catch syntax, formatting, lint, and type bugs in seconds instead of waiting 10 minutes for Playwright shards to fail.

## Useful `tsconfig.json` Settings for SDET Repos

```json
{
  "compilerOptions": {
    "strict": true,
    "noEmit": true,
    "skipLibCheck": true,
    "noUncheckedIndexedAccess": true,
    "moduleResolution": "bundler"
  }
}
```

- **`strict: true`**: Enables `strictNullChecks`, `noImplicitAny`, etc.
- **`noUncheckedIndexedAccess: true`**: Forces you to handle `undefined` when indexing arrays/records (catches classic `items[0].id` crashes in API tests).
- **`skipLibCheck: true`**: Skips type-checking inside `node_modules/**/*.d.ts` to keep CI fast.

## The Compile-Time Blind Spot

`tsc --noEmit` **only checks types at compile time**. TypeScript types are completely erased at runtime—when your Playwright test calls `await response.json()`, TypeScript blindly trusts whatever type cast (`as UserResponse`) you wrote.

To validate **live external payloads** (REST APIs, WebSockets, blockchain RPC nodes) at runtime, pair `tsc` with [Zod or Valibot](/notes/typescript/zod-and-valibot).

## Resources

- [TypeScript — `tsc` CLI Options](https://www.typescriptlang.org/docs/handbook/compiler-options.html)
- [TypeScript TSConfig — `noEmit`](https://www.typescriptlang.org/tsconfig/#noEmit)
- [TypeScript TSConfig — `strict`](https://www.typescriptlang.org/tsconfig/#strict)
- [TypeScript TSConfig — `noUncheckedIndexedAccess`](https://www.typescriptlang.org/tsconfig/#noUncheckedIndexedAccess)
