---
description: How Vite 8 replaced esbuild + Rollup with Rolldown and Oxc, and why this matters for Vitest and modern frontend testing.
---

# Vite 8 & Rolldown

## Short Answer: Yes — Vite 8 runs on Rolldown

**Vite 8** (released stable in March 2026) completed the long-planned architectural shift from Vite's legacy **two-bundler architecture** to a single unified Rust bundler: **Rolldown**, backed by the **Oxc** compiler toolchain.

## Before vs. After

| Layer | Vite 2–7 (Legacy) | Vite 8+ (Current) |
| --- | --- | --- |
| **Dev pre-bundling & transforms** | `esbuild` (Go) | **Rolldown + Oxc** (Rust) |
| **Production bundling** | `Rollup` (JavaScript) | **Rolldown** (Rust) |
| **Minification & parsing** | `esbuild` / `Terser` | **Oxc** (Rust) |
| **Plugin API** | Rollup-compatible | Rollup-compatible (same ecosystem) |

## Why This Shift Happened

1. **Eliminates dev vs. prod parity bugs**:
   Previously, `esbuild` handled dev and `Rollup` handled production. Subtle differences in module resolution, tree-shaking, or CommonJS interop could cause code to pass locally in dev and break in production builds. Rolldown unifies both pipelines.
2. **Massive build speedups**:
   Replacing JS-based Rollup with Rust-based Rolldown + Oxc yields **10x–30x faster production builds** on medium-to-large apps, cutting CI build times dramatically.
3. **Drop-in ecosystem compatibility**:
   Rolldown implements Rollup's plugin API, so existing Vite and Rollup plugins continue to work, and Vite 8 provides a compatibility layer mapping legacy `esbuild` and `rollupOptions` configs to Rolldown/Oxc equivalents.

## Why SDETs Should Care

- **Vitest runs on Vite**:
  Vitest inherits Vite's module graph, transforms, and config (`vite.config.ts`). Faster transforms and unified Rolldown bundling directly speed up unit/component test runs and reduce "works in Vitest, fails in prod bundle" discrepancies.
- **CI build & preview times shrink**:
  E2E pipelines (Playwright running against a built app via `vite build && vite preview`) spend much less wall-clock time waiting for the production bundle before tests even start.
- **Still does NOT type-check**:
  Just like `esbuild` and `SWC`, **Oxc/Rolldown strips TypeScript types without checking them**. You still need [`tsc --noEmit`](/notes/typescript/tsc-cli) in CI as your static type-checking gate.

## Resources

- [Vite Official Guide](https://vite.dev/guide/)
- [Rolldown Official Docs](https://rolldown.rs/)
- [Oxc — The JavaScript Oxidation Compiler](https://oxc.rs/)
- [Vitest Official Docs](https://vitest.dev/)
