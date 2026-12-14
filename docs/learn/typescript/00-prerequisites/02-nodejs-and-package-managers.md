---
description: "0.2 Node.js (v22+ LTS) & Package Managers (pnpm / npm): version management with fnm/nvm, package.json anatomy, ESM vs CJS, lockfiles, npx/pnpm exec, tsx for running TS scripts, and native Node 22+ features."
---

# 0.2 Node.js (v22+ LTS) & Package Managers (`pnpm` / `npm`)

Every modern TypeScript test stack (Playwright, Vitest, Zod, `tsc`, `tsx`) runs on **Node.js**. Understanding Node versions, `package.json`, lockfiles, and script runners eliminates 90% of "works on my machine" setup headaches.

---

## 1. Installing & Managing Node.js (v22+ LTS)

Never rely on the system-installed Node binary if you work across multiple repositories. Use a lightweight version manager so you can pin Node **v22+ LTS** per project.

### Option A: `fnm` (Fast Node Manager — Recommended)

```bash
# macOS (Homebrew)
brew install fnm

# Add to ~/.zshrc (or ~/.bashrc)
eval "$(fnm env --use-on-cd --shell zsh)"

# Install and activate Node 22 LTS
fnm install 22
fnm use 22
fnm default 22
```

### Option B: `nvm` (Node Version Manager)

```bash
nvm install 22
nvm use 22
nvm alias default 22
```

### Pinning the Version per Repo

Drop a `.nvmrc` (or `.node-version`) file in your repo root so teammates and CI use the same major version:

```text
22
```

Verify your environment:

```bash
node -v   # v22.x.x (or newer LTS)
npm -v    # 10.x.x+
```

---

## 2. `npm` vs. `pnpm` Command Cheat Sheet

Both `npm` (bundled with Node) and `pnpm` (faster, disk-efficient, strict `node_modules` isolation) are widely used in SDET repos.

To enable `pnpm` without installing it globally via npm, use Node's built-in **Corepack** (or Homebrew):

```bash
corepack enable
corepack prepare pnpm@latest --activate
pnpm -v
```

| Task | `npm` | `pnpm` |
| :--- | :--- | :--- |
| Initialize `package.json` | `npm init -y` | `pnpm init` |
| Install all deps (local dev) | `npm install` | `pnpm install` |
| Clean install in CI (fails if lockfile is out of sync) | `npm ci` | `pnpm install --frozen-lockfile` |
| Add runtime dependency (e.g. `zod`) | `npm install zod` | `pnpm add zod` |
| Add dev dependency (e.g. `typescript`, `vitest`) | `npm install -D typescript vitest` | `pnpm add -D typescript vitest` |
| Run a script from `package.json` | `npm run typecheck` | `pnpm typecheck` (or `pnpm run typecheck`) |
| Pass extra CLI flags to a script | `npm run test -- --ui` | `pnpm test --ui` |
| Run a local binary from `node_modules/.bin` | `npx tsc --noEmit` | `pnpm exec tsc --noEmit` |
| Run a one-off CLI without installing | `npx create-vite@latest` | `pnpm dlx create-vite@latest` |

### Lockfiles: Always Commit Them!

- `npm` creates `package-lock.json`; `pnpm` creates `pnpm-lock.yaml`.
- **Never commit both** in the same repo — pick one package manager per project.
- **Always commit your lockfile** so CI installs the exact same dependency tree you tested locally.

---

## 3. Anatomy of a Modern TypeScript `package.json`

Here is what every important field in an SDET `package.json` actually does:

```json
{
  "name": "ts-sdet-lab",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=22.0.0"
  },
  "scripts": {
    "typecheck": "tsc --noEmit",
    "typecheck:watch": "tsc --noEmit --watch",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "seed": "tsx scripts/seed-data.ts",
    "verify": "npm run typecheck && npm run test"
  },
  "dependencies": {
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.0",
    "@types/node": "^22.10.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

### Key Fields Explained

1. **`"private": true`**: Prevents accidentally publishing your internal test repo to the public npm registry.
2. **`"type": "module"`**: Tells Node.js to treat all `.js`/`.ts` files in this repo as **ES Modules** (`import`/`export`) instead of legacy CommonJS (`require`). Without this, Node will throw `SyntaxError: Cannot use import statement outside a module` when running plain scripts.
3. **`"dependencies"` vs. `"devDependencies"`**:
   - `dependencies`: Libraries needed at runtime by the app/package (e.g., `zod` if your helpers ship as a shared package).
   - `devDependencies`: Compilers, test runners, type definitions (`typescript`, `@types/node`, `vitest`, `@playwright/test`, `tsx`).
   - In a standalone E2E test repo that is never published, putting test tools in `devDependencies` is standard convention.
4. **`@types/node`**: TypeScript does **not** include type definitions for Node.js built-ins (`process`, `fs`, `path`, `Buffer`, `crypto`) by default. Installing `@types/node` matching your Node major version (`^22.x`) gives you full autocomplete and type checking for Node APIs.
5. **Version Ranges (`^` vs `~` vs exact)**:
   - `^5.7.0` allows minor & patch updates (`>=5.7.0 <6.0.0`).
   - `~5.7.0` allows patch updates only (`>=5.7.0 <5.8.0`).
   - `5.7.0` pins the exact version.

---

## 4. Running TypeScript Scripts Instantly with `tsx`

When you want to run a standalone `.ts` file (like a database seeder, test data generator, or quick playground script), Node's `node file.ts` historically failed on TypeScript syntax, and `ts-node` frequently broke with `"type": "module"`.

**`tsx`** (powered by `esbuild`) runs any `.ts` file with zero configuration:

```bash
# Run once
npx tsx scripts/seed-data.ts

# Re-run automatically whenever the file changes (great for practicing exercises!)
npx tsx watch src/playground.ts
```

### Bonus: Node.js v22.6+ Native Features You Should Know

Node 22 LTS ships with several built-in capabilities that used to require extra packages:

1. **Built-in `.env` file loading** (no `dotenv` package needed for simple scripts):
   ```bash
   node --env-file=.env.local scripts/check-health.mjs
   npx tsx --env-file=.env.local scripts/check-health.ts
   ```
2. **Built-in `fetch`, `WebSocket`, and `structuredClone`**: Available globally — no need to install `node-fetch`.
3. **Experimental native TypeScript type stripping (Node 22.6+ / default in Node 23.6+)**:
   ```bash
   node --experimental-strip-types scripts/simple.ts
   ```
   > **Note**: Node's native type-stripping rejects non-erasable TypeScript syntax like `enum`, `namespace`, and constructor parameter properties (`constructor(private page: Page)`). `tsx` supports all TypeScript syntax and `tsconfig.json` path aliases, so **`tsx` remains the safer daily driver** for SDET repos.

---

## Hands-on Exercise

**Scenario**: You just cloned a teammate's TypeScript Playwright repo on a fresh machine. You see `pnpm-lock.yaml` in the root and `"type": "module"` in `package.json`.

1. Which command should CI run to install dependencies so the build fails if `package.json` and `pnpm-lock.yaml` are out of sync?
2. You write a quick script `scripts/check-env.ts` that reads `process.env.API_URL` and uses `fetch()`. TypeScript complains `Cannot find name 'process'`. Which package is missing?
3. How do you execute `scripts/check-env.ts` directly without compiling it to `.js` first?

::: details Solution
1. **`pnpm install --frozen-lockfile`** (the `pnpm` equivalent of `npm ci`).
2. **`@types/node`** — install it with `pnpm add -D @types/node`.
3. **`pnpm exec tsx scripts/check-env.ts`** (or `npx tsx scripts/check-env.ts`).
:::

---

## Sources & Further Reading

- [Node.js Official Releases & LTS Schedule](https://nodejs.org/en/about/previous-releases)
- [`pnpm` Documentation](https://pnpm.io/motivation)
- [`tsx` Documentation](https://tsx.is/)
- [Node.js Docs: TypeScript Support (`--experimental-strip-types`)](https://nodejs.org/api/typescript.html)

---

[← Previous: 0.1 Modern JavaScript (ES2022+)](./01-modern-javascript) · [Section 0 Index](./) · [Next: 0.3 IDE Setup (VS Code / Neovim + `ts_ls`) →](./03-ide-setup)
