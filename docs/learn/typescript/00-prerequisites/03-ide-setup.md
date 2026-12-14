---
description: "0.3 IDE Setup (VS Code / Neovim + ts_ls): TypeScript Language Server, inline type hovers, inlay hints, Go to Definition, Rename Symbol, Total TypeScript Error Translator extension, Neovim LSP setup, and restarting TS Server."
---

# 0.3 IDE Setup (VS Code / Neovim + `ts_ls`)

Half of TypeScript's productivity comes from **real-time editor feedback** via the **TypeScript Language Server (`tsserver`)**. Instead of guessing what a Playwright locator returns or reading docs in a browser, your editor should tell you the exact type, signature, and error in milliseconds.

---

## 1. How the TypeScript Language Server Works

When you open a `.ts` file in VS Code or Neovim, your editor launches a background process (`tsserver`) that:
1. Finds the nearest `tsconfig.json` walking up from the file.
2. Loads your project's types (`node_modules/@types/*`, Playwright types, Zod types, and your own files).
3. Streams live diagnostics (red squiggles), hover types, autocompletion, and refactoring actions back to your editor.

> **Important**: Always make sure your editor uses the **workspace's** installed `typescript` version (from `node_modules/typescript`) rather than an older global/bundled version, so your IDE diagnostics match `npx tsc --noEmit` 100%.

---

## 2. VS Code Setup (Recommended Settings & Extensions)

### Essential Extensions

1. **[Pretty TypeScript Errors](https://marketplace.visualstudio.com/items?itemName=yoavbls.pretty-ts-errors)** or **[Total TypeScript](https://marketplace.visualstudio.com/items?itemName=mattpocock.ts-error-translator)** (`mattpocock.ts-error-translator`):
   - Translates deeply nested, cryptic TypeScript compiler errors into plain English directly inside hover popups.
2. **Playwright Test for VSCode** (`ms-playwright.playwright`) & **Vitest** (`vitest.explorer`):
   - Lets you run/debug individual tests directly from the gutter.

### Recommended Workspace Settings (`.vscode/settings.json`)

Drop this into `.vscode/settings.json` in your practice repo:

```json
{
  // Always use the repo's TypeScript version instead of VS Code's bundled one
  "typescript.tsdk": "node_modules/typescript/lib",
  "typescript.enablePromptUseWorkspaceTsdk": true,

  // Prefer clean relative/non-relative imports automatically
  "typescript.preferences.importModuleSpecifier": "shortest",

  // Show helpful inline type hints (toggle off any you find noisy)
  "typescript.inlayHints.parameterNames.enabled": "literals",
  "typescript.inlayHints.functionLikeReturnTypes.enabled": true,
  "typescript.inlayHints.variableTypes.enabled": false,

  // Auto-update import paths when moving or renaming files
  "typescript.updateImportsOnFileMove.enabled": "always"
}
```

### Core VS Code Shortcuts You Will Use Every Day

| Action | macOS | Windows / Linux | Why It Matters |
| :--- | :--- | :--- | :--- |
| **Hover / Inspect Type** | `Cmd+K Cmd+I` (or mouse hover) | `Ctrl+K Ctrl+I` | Check inferred types without adding manual annotations |
| **Go to Definition** | `F12` or `Cmd+Click` | `F12` or `Ctrl+Click` | Jump straight into Playwright's or Zod's `.d.ts` type definitions |
| **Peek Definition** | `Option+F12` | `Alt+F12` | Inspect a type definition inline without leaving your file |
| **Rename Symbol** | `F2` | `F2` | Safely rename a method/property across every test file in the repo |
| **Quick Fix / Code Action** | `Cmd+.` | `Ctrl+.` | Auto-import missing symbols, implement interface methods, fix typos |
| **Organize Imports** | `Shift+Option+O` | `Shift+Alt+O` | Sort imports and delete unused ones |
| **Restart TS Server** | `Cmd+Shift+P` → `TypeScript: Restart TS Server` | `Ctrl+Shift+P` → `TypeScript: Restart TS Server` | Fixes ghost errors after `npm install` or switching git branches |

---

## 3. Neovim Setup (`nvim-lspconfig` + `ts_ls` / `vtsls`)

If you develop in Neovim, you get the exact same `tsserver` superpowers via LSP.

### Installing the Language Server

Install **`typescript-language-server`** (configured as `ts_ls` in `nvim-lspconfig` — note that the old `tsserver` config name was renamed to `ts_ls`) via **Mason** (`:MasonInstall typescript-language-server`) or globally:

```bash
npm install -g typescript-language-server typescript
```

### Minimal `nvim-lspconfig` Setup (Neovim 0.10+ / 0.11+)

```lua
-- Neovim 0.11+ native vim.lsp.config style
vim.lsp.config('ts_ls', {
  settings = {
    typescript = {
      inlayHints = {
        includeInlayParameterNameHints = 'literals',
        includeInlayFunctionLikeReturnTypeHints = true,
        includeInlayVariableTypeHints = false,
      },
    },
  },
})
vim.lsp.enable('ts_ls')
```

*(If you use older `nvim-lspconfig` `setup()` syntax: `require('lspconfig').ts_ls.setup({ ... })`. Many Neovim users also like **`vtsls`** (`:MasonInstall vtsls`), which wraps VS Code's own TypeScript extension for faster large-monorepo performance.)*

### Essential Neovim LSP Keybindings

Neovim 0.10+/0.11+ includes built-in defaults for several LSP actions, and most configs map these standard keys in `LspAttach`:

| Action | Standard Keymap | Command / Lua API |
| :--- | :--- | :--- |
| **Hover (Inspect Type)** | `K` | `vim.lsp.buf.hover()` |
| **Go to Definition** | `gd` | `vim.lsp.buf.definition()` |
| **Go to Type Definition** | `gy` / `gt` | `vim.lsp.buf.type_definition()` |
| **Find References** | `gr` (or `grr` in Nvim 0.11) | `vim.lsp.buf.references()` |
| **Rename Symbol** | `<leader>rn` (or `grn` in Nvim 0.11) | `vim.lsp.buf.rename()` |
| **Code Action (Quick Fix)** | `<leader>ca` (or `gra` in Nvim 0.11) | `vim.lsp.buf.code_action()` |
| **Show Diagnostic Float** | `<leader>d` / `gl` | `vim.diagnostic.open_float()` |
| **Next / Prev Error** | `]d` / `[d` | `vim.diagnostic.jump({ count = 1 / -1 })` |
| **Restart TS Server** | `:LspRestart` | Restarts `ts_ls` after `npm install` or branch switches |

### Bonus: Human-Readable TS Errors in Neovim

You can install [`ts-error-translator.nvim`](https://github.com/dmmulroy/ts-error-translator.nvim) (the Neovim port of Matt Pocock's Total TypeScript error translator) to get plain-English explanations inside your diagnostic floats.

---

## 4. Troubleshooting Common IDE Issues

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| Red squiggles remain after `npm install` or `git checkout` | `tsserver` cached old `node_modules` | **Restart TS Server** (`Cmd+Shift+P` → `Restart TS Server` in VS Code, or `:LspRestart` in Neovim) |
| IDE shows **different** errors than `npx tsc --noEmit` | Editor is using a different TS version than `node_modules/typescript` | Switch VS Code to **Use Workspace Version** (`typescript.tsdk`) or check `:LspInfo` in Neovim |
| Hovering shows `any` for a third-party library | Missing `@types/<pkg>` package | Run `npm install -D @types/<pkg>` (e.g. `@types/node`) and restart TS Server |
| `Cannot find module` in a `.ts` file inside a subfolder | No `tsconfig.json` in the workspace root, or file is excluded | Check `include` / `exclude` in `tsconfig.json` |

---

## Hands-on Exercise

Open any `.ts` file in your editor (or create a temporary `demo.ts`) and paste this snippet:

```ts
const scores = [92, 85, 100];
const doubled = scores.map((n) => n * 2);
```

Verify that your IDE is properly wired up by performing all 4 actions:
1. **Hover** over `doubled` — confirm your editor displays `const doubled: number[]`.
2. **Go to Definition** on `.map` — confirm your editor jumps into `lib.es5.d.ts` showing the `Array<T>.map` signature.
3. **Rename Symbol** on `scores` → rename it to `testScores` — confirm both occurrences update atomically.
4. Intentionally change `n * 2` to `n.toUpperCase()` — confirm a red diagnostic appears explaining that `Property 'toUpperCase' does not exist on type 'number'`.

::: details Solution
If all 4 actions work:
- Your TypeScript Language Server (`tsserver` / `ts_ls`) is active and reading `lib.*.d.ts`.
- You are ready to use type introspection throughout Sections 1–6 (we dive even deeper into IDE workflows in [1.3 IDE Superpowers](../01-pro-essentials/03-ide-superpowers)).

If hover or Go to Definition does **not** work:
- In VS Code, check the bottom-right status bar for `TypeScript x.y.z` (click it to select the Workspace Version).
- In Neovim, run `:LspInfo` inside the `.ts` buffer and verify `ts_ls` (or `vtsls`) is attached to the buffer.
:::

---

## Sources & Further Reading

- [VS Code Docs: TypeScript Editing & Refactoring](https://code.visualstudio.com/docs/typescript/typescript-refactoring)
- [Total TypeScript VS Code Extension](https://marketplace.visualstudio.com/items?itemName=mattpocock.ts-error-translator)
- [`nvim-lspconfig`: `ts_ls` Configuration](https://github.com/neovim/nvim-lspconfig/blob/master/doc/configs.md#ts_ls)
- [Next Deep Dive: 1.3 IDE Superpowers](../01-pro-essentials/03-ide-superpowers)

---

[← Previous: 0.2 Node.js (v22+ LTS) & Package Managers](./02-nodejs-and-package-managers) · [Section 0 Index](./) · [Next: 0.4 Compiler Basics (`tsc --noEmit` & Transpilers) →](./04-compiler-basics)
