---
description: Comparing esbuild (Go) and SWC (Rust), how Playwright and test runners use them for on-the-fly TypeScript execution, and the SDET toolchain bottom line.
---

# esbuild vs SWC

Both **esbuild** and **SWC** are native-speed JavaScript/TypeScript **transpilers** (and bundlers/minifiers) built to replace slow JavaScript-based tools like Babel and `tsc` emit.

Their superpower is **speed**—10x to 100x faster than Babel/`tsc`—because they run compiled native code and **strip TypeScript types without running full type-checking**.

## Side-by-Side Comparison

| Feature | **esbuild** | **SWC** (*Speedy Web Compiler*) |
| --- | --- | --- |
| **Language** | Go | Rust |
| **Primary role** | Bundler + transpiler + minifier | Transpiler + minifier (drop-in Babel replacement) |
| **TypeScript decorators / `emitDecoratorMetadata`** | No `emitDecoratorMetadata` | Full support (legacy decorators & metadata, e.g., NestJS/TypeORM) |
| **Plugin / AST ecosystem** | Limited JS/Go bundler plugins | Rich AST & Wasm plugin system |
| **Commonly used by** | Vite (v2–7), `tsx`, `tsup`, Remix, older Vitest | Next.js, Jest (`@swc/jest`), Turbopack, Deno, Parcel, Vitest (optional) |
| **Type-checking?** | **No** (strips types only) | **No** (strips types only) |

## Where You Encounter Them as an SDET

- **Playwright** transforms `.ts` test files on the fly (internally using a fast Babel/esbuild-style transform pipeline without running `tsc`), so your tests start immediately even if a file has a type error.
- **Jest + `@swc/jest`** or **`ts-jest`**: Switching Jest from `ts-jest` to `@swc/jest` dramatically speeds up test startup—at the cost of turning off compile-time type-checking during test runs.
- **`tsx` (powered by esbuild)**: Runs standalone TypeScript scripts (seeding scripts, CI helpers, API utilities) instantly without a build step.
- **Vite 8 / Vitest**: Moving from `esbuild` to **Rolldown + Oxc** (Rust), which follows the exact same philosophy: native-speed type stripping, no type-checking.

## Bottom Line for SDETs

Keep this 4-piece mental model of the modern JS/TS toolchain:

1. **[`tsc --noEmit`](/notes/typescript/tsc-cli)** — Your **strict CI static type-checking gate**. Bundlers and test runners skip type-checking for speed; `tsc` is the only tool that guarantees type safety across your test suite and app.
2. **[Vite / Rolldown](/notes/javascript/vite-rolldown)** — Powers **Vitest** and modern frontend builds (unified Rust bundler + Oxc transforms).
3. **esbuild / SWC** — Power **on-the-fly TypeScript compilation** in test runners, CLIs (`tsx`, `@swc/jest`), and legacy/existing build pipelines.
4. **[Zod / Valibot](/notes/typescript/zod-and-valibot)** — Your **runtime validation gate** inside tests, since `tsc` types disappear at runtime when live JSON arrives from APIs, WebSockets, or RPC nodes.

## Resources

- [esbuild Official Docs](https://esbuild.github.io/)
- [SWC Official Docs](https://swc.rs/)
- [Playwright — TypeScript Support](https://playwright.dev/docs/test-typescript)
- [tsx — TypeScript Execute](https://tsx.is/)
