---
description: "1.1 Setup & TypeScript in the Build Process: TS vs JS, tsc --noEmit, Vite/esbuild/SWC/Playwright transpilation, CI/CD type-checking gates, and tsx scripts."
---

# 1.1 Setup & TypeScript in the Build Process

Before writing a single interface or generic, you need an accurate mental model of **how TypeScript code actually executes**. One of the most common surprises for SDETs adopting Playwright or Vitest is seeing a test file with red squiggly TypeScript errors **still run and pass (or crash at runtime)**.

This happens because **type-checking** and **transpilation (running code)** are two separate steps in modern JavaScript tooling.

---

## TypeScript vs. JavaScript: Erase, Don't Transform

TypeScript is a **superset of JavaScript** that adds static types checked at compile time. Node.js and browsers (with the exception of Node 22.6+'s experimental type-stripping flag) do not execute TypeScript type annotations directly.

When TypeScript is converted to JavaScript, almost all type syntax is simply **erased**:

```ts
// Input: login.ts
interface Credentials {
  email: string;
  password: string;
}

export function buildAuthHeader(creds: Credentials): string {
  const token = Buffer.from(`${creds.email}:${creds.password}`).toString('base64');
  return `Basic ${token}`;
}
```

```js
// Output: login.js (after type erasure)
export function buildAuthHeader(creds) {
  const token = Buffer.from(`${creds.email}:${creds.password}`).toString('base64');
  return `Basic ${token}`;
}
```

Key takeaway: **Types do not exist at runtime.** They cannot validate an HTTP response from your backend or stop a malformed JSON payload from crashing a test — that requires runtime validation (which we cover in Section 2 with Zod). Static types protect *your own code* before it ever runs.

---

## `tsc` vs. Fast Transpilers (Vite, esbuild, SWC, Playwright)

There are two families of tools that touch `.ts` files:

| Tool | Type-Checks? | Emits JS / Runs Code? | Speed | Typical SDET Role |
| :--- | :---: | :---: | :--- | :--- |
| **`tsc` (TypeScript Compiler)** | Yes | Optional (`--noEmit` disables) | Slower (full program graph) | CI type-checking gate, IDE language server |
| **Playwright Transformer** (Babel/SWC) | **No** | Yes (in-memory) | Very fast | Runs `.spec.ts` files |
| **Vitest / Vite** (esbuild) | **No** | Yes (in-memory) | Very fast | Runs unit/API tests |
| **`tsx`** (esbuild) | **No** | Yes (in-memory) | Very fast | Runs standalone TS scripts (seeders, reporters) |
| **Node.js `--experimental-strip-types`** | **No** | Yes (native) | Instant | Native TS execution in Node 22.6+ / 23+ |

Because Playwright, Vitest, and `tsx` strip types **without running the type checker**, a typo like `await page.clik('#submit')` or passing a `number` where a `string` is expected will **not** be caught by `npx playwright test`. The test will launch a browser, navigate, and only fail minutes later at runtime.

---

## Using `tsc --noEmit` as Your Safety Net

When your test runner or bundler already handles transpilation, you should configure `tsc` to **only type-check** and never write `.js` files into your repository. That is what `--noEmit` does.

> For a deep dive into `tsc` flags, incremental builds, and project checks, see the companion note: [`tsc --noEmit` CLI Reference](/notes/typescript/tsc-cli).

Add a dedicated `typecheck` script to your `package.json`:

```json
{
  "scripts": {
    "typecheck": "tsc --noEmit",
    "typecheck:watch": "tsc --noEmit --watch",
    "test:unit": "vitest run",
    "test:e2e": "playwright test",
    "ci:verify": "npm run typecheck && npm run test:unit"
  }
}
```

### Why This Matters in CI/CD

Running `tsc --noEmit` as the **first step** in your CI pipeline gives you a fast, cheap gate:

```yaml
# .github/workflows/e2e.yml (excerpt)
jobs:
  e2e:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npm ci
      - name: Static Type Check (fail fast before launching browsers)
        run: npm run typecheck
      - name: Run Playwright Suite
        run: npx playwright test
```

If a PR renames a method on a Page Object or changes an API fixture shape, CI fails in **3 seconds** during `typecheck` instead of wasting 10 minutes spinning up Playwright browsers and sharded containers.

---

## Running Standalone TypeScript Scripts with `tsx`

SDETs frequently write small utility scripts: seeding test databases, cleaning up stale test accounts, generating test reports, or fetching auth tokens before a Playwright run.

Historically, teams used `ts-node`, which often fought with ESM (`"type": "module"`) and `tsconfig.json` settings. Today, **`tsx`** (powered by esbuild) is the standard zero-config runner:

```bash
# Install as a dev dependency
npm install -D tsx typescript @types/node

# Run any .ts script directly (supports ESM, CJS, and tsconfig paths)
npx tsx scripts/seed-users.ts

# Watch mode while developing a helper script
npx tsx watch scripts/parse-junit.ts
```

Example script (`scripts/seed-users.ts`):

```ts
// scripts/seed-users.ts
interface SeedUser {
  email: string;
  role: 'admin' | 'member';
}

const users: SeedUser[] = [
  { email: 'qa-admin@example.com', role: 'admin' },
  { email: 'qa-member@example.com', role: 'member' },
];

async function main(): Promise<void> {
  for (const user of users) {
    console.log(`Seeding ${user.role}: ${user.email}`);
  }
}

await main();
```

Remember: `tsx` **does not type-check**. Make sure your `scripts/` directory is included in `tsconfig.json` so `npm run typecheck` checks your helper scripts too.

---

## Minimal Practice Workspace Setup

If you haven't created a local lab yet, you can spin one up in 30 seconds:

```bash
mkdir ts-sdet-lab && cd ts-sdet-lab
npm init -y
npm install -D typescript tsx vitest @types/node
npx tsc --init
```

Then ensure your `tsconfig.json` has `"noEmit": true` and `"strict": true` (we will dissect every `tsconfig.json` option in [1.11 The Weird Parts, Modules & `tsconfig.json`](./11-weird-parts-and-tsconfig)).

---

## Hands-on Exercise

**Scenario**: Your team's Playwright repo currently runs `npx playwright test` in CI, and a broken refactor in `src/helpers/auth.ts` slipped into `main` because that file wasn't executed by the smoke test suite.

1. Write a `package.json` `scripts` block that provides:
   - `typecheck` (one-shot type-check without emitting JS)
   - `typecheck:watch` (continuous type-check during local dev)
   - `seed` (runs `scripts/seed-db.ts` using `tsx`)
   - `check` (runs typecheck first, then Vitest)
2. Explain in one sentence why `npx tsx scripts/seed-db.ts` would NOT catch a type error in `scripts/seed-db.ts` by itself.

::: details Solution
```json
{
  "scripts": {
    "typecheck": "tsc --noEmit",
    "typecheck:watch": "tsc --noEmit --watch",
    "seed": "tsx scripts/seed-db.ts",
    "check": "npm run typecheck && vitest run"
  }
}
```

**Why `tsx` won't catch the error**: `tsx` uses `esbuild` to strip TypeScript types for fast execution without invoking the TypeScript type checker (`tsc`), so type errors are ignored at runtime unless `tsc --noEmit` is run separately.
:::

---

## Sources & Further Reading

- [TypeScript Handbook: The Basics](https://www.typescriptlang.org/docs/handbook/2/basic-types.html)
- [TypeScript CLI Options (`tsc`)](https://www.typescriptlang.org/docs/handbook/compiler-options.html)
- [Playwright Documentation: TypeScript Support](https://playwright.dev/docs/test-typescript)
- [Total TypeScript: Beginner's TypeScript Tutorial](https://www.totaltypescript.com/tutorials/beginners-typescript)
- [Companion Note: `tsc --noEmit` CLI Reference](/notes/typescript/tsc-cli)

---

[Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.2 Essential Types & Notations →](./02-essential-types)
