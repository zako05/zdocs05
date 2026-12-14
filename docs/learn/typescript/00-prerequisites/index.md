---
description: "Section 0 of TypeScript for SDETs: Prerequisites & Environment Setup — self-contained guides for Modern JavaScript (ES2022+), Node.js v22+ & pnpm/npm, VS Code/Neovim IDE setup, compiler basics, strict tsconfig.json, and building the ts-sdet-lab practice workspace."
---

# Section 0: Prerequisites & Environment Setup

Before diving into TypeScript's type system in Section 1, lock in these six foundations. Every guide below is **100% self-contained** with explanations, copy-pasteable configurations, and SDET-focused examples so you never have to stop and search the internet for basic JS syntax, Node tooling, editor setup, or `tsconfig.json` flags.

---

## Study & Setup Checklist

- [ ] **0.1** [Modern JavaScript (ES2022+)](./01-modern-javascript) — `async`/`await`, `Promise.all`/`allSettled`/`race`/`any`, destructuring, spread/rest, `Map`/`Set`, ES Modules (`import`/`export`), classes, optional chaining (`?.`), nullish coalescing (`??`), and `structuredClone`
- [ ] **0.2** [Node.js (v22+ LTS) & Package Managers (`pnpm` / `npm`)](./02-nodejs-and-package-managers) — version managers (`nvm`/`fnm`), `package.json` anatomy (`"type": "module"`, `scripts`, `dependencies` vs `devDependencies`), lockfiles (`npm ci` / `pnpm install --frozen-lockfile`), `tsx`, and native Node 22+ features (`--env-file`, `--experimental-strip-types`)
- [ ] **0.3** [IDE Setup (VS Code / Neovim + `ts_ls`)](./03-ide-setup) — TypeScript Language Server, inline type hovers, inlay hints, Go to Definition, Rename Symbol, Total TypeScript Error Translator extension, Neovim `ts_ls`/`vtsls` setup, and restarting TS Server
- [ ] **0.4** [Compiler Basics (`tsc --noEmit` & Transpilers)](./04-compiler-basics) — type erasure vs transpilation, why Playwright/Vitest/Vite/`tsx` strip types without checking them, `tsc --noEmit` in local dev & CI/CD gates
- [ ] **0.5** [Strict `tsconfig.json` Baseline](./05-strict-tsconfig-baseline) — complete annotated `tsconfig.json`, every flag enabled by `"strict": true`, why `"noUncheckedIndexedAccess": true` prevents runtime crashes, `moduleResolution`, and `include`/`exclude`
- [ ] **0.6** [Practice Workspace (`ts-sdet-lab`)](./06-practice-workspace) — step-by-step setup of a local lab repo with `typescript`, `tsx`, `vitest`, `zod`, and `@playwright/test`, verified with `npx tsc --noEmit && npx vitest run`

---

## Quick Readiness Check

You are ready to move on to **Section 1** when you can confirm all of the following:

- [ ] `node -v` outputs **v22.x** (or newer LTS) and `npm -v` / `pnpm -v` works in your terminal.
- [ ] Hovering over a variable in VS Code or pressing `K` in Neovim shows its inferred TypeScript type.
- [ ] You understand why `npx playwright test` or `npx vitest run` can execute a file that still has TypeScript errors.
- [ ] Your `ts-sdet-lab` repo runs `npx tsc --noEmit && npx vitest run` cleanly with exit code `0`.

---

::: tip Next Step
Start with [0.1 Modern JavaScript (ES2022+)](./01-modern-javascript), or skip straight to [0.6 Practice Workspace (`ts-sdet-lab`)](./06-practice-workspace) if you already know ES2022+ and Node.js well.
:::
