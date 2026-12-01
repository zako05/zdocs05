---
description: What Biome is, how it replaces ESLint + Prettier with a single Rust binary, Biome 2.0 type-aware linting, and CI usage for SDETs.
---

# Biome

## What is Biome?

**Biome** is a single, fast, Rust-based toolchain that combines **linting**, **formatting**, and **import sorting** for JavaScript, TypeScript, JSX, JSON, CSS, and GraphQL.

It was created as a fork of Rome to replace the traditional **ESLint + Prettier** stack—eliminating slow Node.js runs, plugin dependency hell, and formatting-vs-linting rule conflicts (`eslint-config-prettier`).

## Why Teams Adopt It

- **One tool, one config (`biome.json`)**: Replaces `.eslintrc`, `.prettierrc`, `.eslintignore`, and dozens of npm packages with a single devDependency (`@biomejs/biome`).
- **Blazing fast**: Parses each file into an AST once in Rust and runs formatting + linting in milliseconds, making pre-commit hooks and CI lint gates near-instant.
- **Biome v2.0+ type-aware linting (without `tsc`)**: Includes a built-in Rust type inference engine enabling rules like `noFloatingPromises` (critical for catching missing `await` calls in Playwright/async tests!) without invoking the slow TypeScript compiler.
- **Monorepo support & plugins**: Supports nested `biome.json` configs (`"extends": "//"`) and custom linter plugins via GritQL.

## Essential Commands

```bash
# Install (pinned exact version is recommended by Biome)
npm install --save-dev --save-exact @biomejs/biome

# Initialize biome.json
npx @biomejs/biome init

# Run formatter + linter + import sorting (read-only, ideal for CI)
npx @biomejs/biome ci .

# Auto-fix safe issues and format locally
npx @biomejs/biome check --write .
```

## Biome vs. ESLint + Prettier (SDET Perspective)

| Aspect | Biome | ESLint + Prettier |
| --- | --- | --- |
| **Speed** | Milliseconds (Rust) | Seconds to minutes on large repos (Node.js) |
| **Setup complexity** | Single binary + `biome.json` | Multiple configs + plugin compatibility matrix |
| **Playwright-specific rules** | No native `eslint-plugin-playwright` equivalent yet (GritQL plugins emerging) | Mature `eslint-plugin-playwright` (catches `waitForTimeout`, missing `await expect()`, etc.) |
| **Type-aware linting** | Built-in Rust inference (`noFloatingPromises`, etc.) | `typescript-eslint` (most comprehensive, slower) |

## Gotchas

- **Playwright test repos**: If you rely heavily on `eslint-plugin-playwright` rules, you may either keep ESLint just for `tests/` (or run Biome for formatting + general linting alongside targeted ESLint rules) until equivalent custom Biome rules cover your needs.
- **Pin exact versions**: Formatter output can change slightly between minor releases, so Biome recommends `--save-exact` to prevent unexpected CI formatting failures.
- **Still not a type-checker**: Even with Biome 2.0's type-aware lint rules, it does **not** replace [`tsc --noEmit`](/notes/typescript/tsc-cli) in CI.

## Resources

- [Biome Official Docs](https://biomejs.dev/)
- [Biome CLI Reference](https://biomejs.dev/reference/cli/)
- [Biome Linter Rules](https://biomejs.dev/linter/rules/)
- [eslint-plugin-playwright](https://github.com/playwright-community/eslint-plugin-playwright)
