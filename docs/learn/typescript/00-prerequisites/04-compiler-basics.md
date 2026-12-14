---
description: "0.4 Compiler Basics: type erasure vs transpilation, why Playwright/Vitest/Vite/tsx strip types without type-checking, using tsc --noEmit locally and as a CI gate, and avoiding unchecked files."
---

# 0.4 Compiler Basics (`tsc --noEmit` & Transpilers)

The single biggest misconception when starting TypeScript in a Playwright or Vitest codebase is assuming: *"If my tests run and pass, my TypeScript must be valid."*

**That assumption is false.** Understanding why will save you hours of confusion and prevent broken code from landing in `main`.

---

## 1. Two Separate Jobs: Type-Checking vs. Transpilation

Browsers and Node.js execute **JavaScript**, not TypeScript. Going from a `.ts` file to running code involves two completely independent jobs:

1. **Type-Checking**: Reading your entire project, resolving imports and generics, verifying every variable/argument/return type matches, and reporting errors.
   - Done by **`tsc`** (the official TypeScript compiler) and your IDE's `tsserver`.
2. **Transpilation (Type Stripping)**: Erasing `: string`, `interface`, `type`, and `as` annotations so the file becomes valid runnable JavaScript.
   - Done by fast single-file transformers: **Playwright's built-in transformer**, **Vitest / Vite (esbuild)**, **SWC**, **Babel**, and **`tsx`**.

### Why Don't Test Runners Type-Check?

**Speed.** Full type-checking requires building a complete dependency graph of your project (taking 2–15 seconds). Stripping types file-by-file with `esbuild` or `SWC` takes **milliseconds**, so Playwright and Vitest intentionally skip type-checking to keep test startup instant.

---

## 2. Seeing the Difference in Action

Look at this Playwright helper with an obvious bug:

```ts
// src/helpers/wait.ts
export async function pause(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

// Bug: passing a string instead of a number!
await pause('5000');
```

What happens when you run different commands on this file?

| Command | What It Does | Result |
| :--- | :--- | :--- |
| `npx tsx src/helpers/wait.ts` | Strips `: number` and `: Promise<void>`, runs JS immediately | **Succeeds** (silently passes `'5000'` to `setTimeout`!) |
| `npx vitest run` | Strips types via Vite/esbuild, runs tests | **Runs without type error** |
| `npx playwright test` | Strips types via Playwright transformer, launches browsers | **Launches browsers and runs** — only fails if the bug crashes at runtime |
| `npx tsc --noEmit` | Full static type-check across the whole project | **Fails immediately** with `TS2345: Argument of type 'string' is not assignable to parameter of type 'number'` (exit code `2`) |

---

## 3. Running `tsc --noEmit` Locally & in CI

By default, running plain `tsc` both type-checks **and** writes compiled `.js` files next to your `.ts` files — which pollutes a Playwright/Vitest repo since the test runner already transpiles on the fly.

Adding **`--noEmit`** tells `tsc`: *"Check every type in my project, exit with code `0` if clean or non-zero if any error exists, and do NOT emit any `.js` files."*

> For a full CLI flag reference (`--project`, `--watch`, `--incremental`, `--listFiles`), see the companion note: [`tsc --noEmit` CLI Reference](/notes/typescript/tsc-cli).

### Standard `package.json` Scripts

```json
{
  "scripts": {
    "typecheck": "tsc --noEmit",
    "typecheck:watch": "tsc --noEmit --watch",
    "test": "vitest run",
    "test:e2e": "playwright test",
    "verify": "npm run typecheck && npm run test"
  }
}
```

### Fast-Fail CI Gate (GitHub Actions)

Put `npm run typecheck` **before** installing Playwright browsers or running E2E shards. If a PR breaks a Page Object signature, CI fails in ~5 seconds instead of burning 10 minutes of runner time:

```yaml
# .github/workflows/ci.yml (excerpt)
jobs:
  verify:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci

      # Gate 1: Static Type Check (seconds, no browser download needed)
      - name: Type Check
        run: npm run typecheck

      # Gate 2: Unit / Contract Tests
      - name: Unit Tests
        run: npm run test
```

---

## 4. Common `tsc` Gotchas to Watch Out For

1. **Passing a filename to `tsc` ignores `tsconfig.json`!**
   ```bash
   # BAD: ignores your tsconfig.json (strict mode is OFF!)
   npx tsc src/helpers/wait.ts --noEmit

   # GOOD: uses tsconfig.json from the current directory
   npx tsc --noEmit

   # GOOD: explicitly point to a specific config
   npx tsc -p tsconfig.json --noEmit
   ```
2. **Files outside `include` are silently skipped**:
   - If your `tsconfig.json` has `"include": ["src"]`, then `tests/login.spec.ts` and `scripts/seed.ts` are **not checked** by `tsc --noEmit`.
   - Always include your test directories, scripts, and config files (`playwright.config.ts`, `vitest.config.ts`) in `tsconfig.json`.
3. **Runtime validation is still required for external data**:
   - Even with `tsc --noEmit` passing 100%, TypeScript types are **erased at runtime**. A backend API returning `{ id: null }` instead of `{ id: "123" }` will only be caught at runtime using a validator like **Zod** (covered in Section 2).

---

## Hands-on Exercise

**Scenario**: Your teammate notices that `npx playwright test` passes locally even though `tests/checkout.spec.ts` calls `loginPage.signIn(12345)` where `signIn(email: string)` expects a `string`. Meanwhile, they ran `npx tsc tests/checkout.spec.ts --noEmit` and saw unrelated errors about missing `Promise` / `strict` settings.

Answer both questions:
1. Why did `npx playwright test` not report the type error before launching the browser?
2. Why did `npx tsc tests/checkout.spec.ts --noEmit` behave differently from `npx tsc --noEmit`?

::: details Solution
1. **Playwright only strips TypeScript types (transpilation)** to run tests quickly; it does **not** run the TypeScript type-checker (`tsc`).
2. **Passing explicit file arguments to `tsc` causes it to ignore `tsconfig.json`** and fall back to default (non-strict, older target) compiler options. Always run `npx tsc --noEmit` (or `npx tsc -p tsconfig.json --noEmit`) without individual file paths.
:::

---

## Sources & Further Reading

- [ZDocs05 Companion Note: `tsc --noEmit` CLI Reference](/notes/typescript/tsc-cli)
- [TypeScript Handbook: Compiler Options](https://www.typescriptlang.org/tsconfig/)
- [Playwright Docs: TypeScript Support](https://playwright.dev/docs/test-typescript)
- [Next Deep Dive: 1.1 Setup & TypeScript in the Build Process](../01-pro-essentials/01-setup-and-build)

---

[← Previous: 0.3 IDE Setup (VS Code / Neovim + `ts_ls`)](./03-ide-setup) · [Section 0 Index](./) · [Next: 0.5 Strict `tsconfig.json` Baseline →](./05-strict-tsconfig-baseline)
