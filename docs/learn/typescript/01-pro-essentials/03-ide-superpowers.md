---
description: "1.3 IDE Superpowers: TypeScript Language Server, hover introspection, JSDoc comments, Go to Definition, Rename Symbol, Organize Imports, Quick Fixes, and restarting TS Server."
---

# 1.3 IDE Superpowers

Half of TypeScript's productivity boost doesn't come from catching bugs in CI — it comes from the **TypeScript Language Server (`tsserver`)** running inside your editor (VS Code, Cursor, Neovim with `ts_ls`, or WebStorm). Learning to drive your IDE well turns TypeScript from "extra typing" into an interactive map of your entire test framework and Playwright's API.

---

## How the TypeScript Language Server Works

Whenever you open a `.ts` (or `.js`) file, your editor launches a background Node process running `tsserver`. It reads your `tsconfig.json`, indexes your project files plus `node_modules/@types` and package `.d.ts` definitions (like `@playwright/test`), and continuously answers editor queries:

- **Hover**: What is the inferred type of this variable or expression?
- **Autocomplete**: What methods/properties exist on `page.locator(...)`?
- **Diagnostics**: Where are the red/yellow squiggles?
- **Refactorings**: Safely rename a Page Object method across 40 spec files.

---

## 1. Hover Introspection (Your #1 Debugging Tool)

Hovering over any symbol (or pressing `Cmd+K Cmd+I` in VS Code / `K` in Neovim) shows the exact type TypeScript inferred.

Use hover **constantly** when:
- Checking whether a value is `string | undefined` (e.g., from `process.env.API_KEY` or `Map.get()`).
- Verifying that a type guard actually narrowed a union inside an `if` block.
- Inspecting what a Playwright method returns (e.g., `page.locator('button').all()` returns `Promise<Locator[]>`).

::: tip Pro Tip: Inspecting Intermediate Expressions
If a chained expression has a weird error, hover over each segment (`res`, `res.json()`, `items[0]`) from left to right to see the exact point where the type diverges from what you expected.
:::

---

## 2. JSDoc Comments for Rich Hovers

TypeScript reads **JSDoc** comments (`/** ... */`) and displays them in hover tooltips and autocomplete popups across your whole repository — even without needing a separate documentation site.

```ts
/**
 * Authenticates via the API and injects the session cookie into the browser context.
 *
 * @param email - Registered test user email (e.g. `qa-admin@example.com`)
 * @param role - Role used to pick default permissions
 * @throws {Error} When the `/api/login` endpoint returns a non-2xx status
 * @example
 * ```ts
 * await loginViaApi(page, 'qa-admin@example.com', 'admin');
 * ```
 */
export async function loginViaApi(
  page: Page,
  email: string,
  role: 'admin' | 'member' = 'member',
): Promise<void> {
  // ...
}
```

Use `@deprecated` to guide teammates off old test helpers without breaking their PRs immediately:

```ts
/** @deprecated Use `loginViaApi()` instead — UI login adds 4s per test. */
export async function loginViaUi(page: Page): Promise<void> {
  // ...
}
```

VS Code will strike through `loginViaUi` everywhere it is called and show your migration message on hover.

---

## 3. Navigating Codebases: Go to Definition & Find All References

Instead of searching the web for Playwright options, jump directly into the `.d.ts` type definitions shipped in `node_modules`:

| Action | VS Code Shortcut | What It Does |
| :--- | :--- | :--- |
| **Go to Definition** | `F12` or `Cmd+Click` | Jumps to where a function, type, or Playwright API is declared |
| **Go to Type Definition** | Command Palette | Jumps to the *type* of a variable (e.g., from `page` directly to `interface Page`) |
| **Peek Definition** | `Option+F12` | Opens an inline preview without leaving your current file |
| **Find All References** | `Shift+F12` | Lists every test file calling a Page Object method or helper |

Try `Cmd+Click` on `test.extend` or `page.getByRole` in a Playwright spec — you will immediately see all valid ARIA roles and overloads straight from `@playwright/test`'s `.d.ts` files.

---

## 4. Safe Refactoring: Rename Symbol (`F2`)

Never use Find-and-Replace to rename a Page Object method or test fixture property. Find-and-Replace blindly edits comments, unrelated variables, and strings.

**Rename Symbol (`F2`)** understands TypeScript's AST and scopes:
- Renaming `LoginPage.submitButton` updates every `.spec.ts` file that references it — and leaves `CheckoutPage.submitButton` untouched.
- Renaming a property on a shared `interface` updates all implementations, destructured usages, and test fixtures atomically.

---

## 5. Fast Imports, Organize Imports & Quick Fixes

| Feature | VS Code Shortcut | Why SDETs Love It |
| :--- | :--- | :--- |
| **Quick Fix** | `Cmd+.` (macOS) / `Ctrl+.` (Win/Linux) | Auto-imports missing symbols, adds missing `async`, generates `implements` stubs for classes, adds missing properties |
| **Organize Imports** | `Shift+Option+O` | Removes unused imports and sorts the remaining ones |
| **Add All Missing Imports** | Via Quick Fix menu | Imports all unimported symbols in a pasted snippet at once |

You can also enable automatic import cleanup on save in `.vscode/settings.json`:

```json
{
  "editor.codeActionsOnSave": {
    "source.organizeImports": "explicit"
  }
}
```

---

## 6. Total TypeScript VS Code Extension (Error Translator)

TypeScript error messages can be notoriously dense, especially with nested generics or Playwright fixtures. Install the free **[Total TypeScript VS Code Extension](https://marketplace.visualstudio.com/items?itemName=mattpocock.ts-error-translator)** (`mattpocock.ts-error-translator`).

It translates cryptic compiler diagnostics into plain English right inside your hover popup — for example, explaining *why* a type isn't assignable or *what* `TS2322` means in context.

---

## 7. Restarting the TypeScript Server

Sometimes `tsserver` gets out of sync with your filesystem — especially after:
- Running `npm install` / `pnpm install`
- Switching git branches
- Editing `tsconfig.json`
- Regenerating types (e.g., OpenAPI or GraphQL codegen)

When you see phantom red squiggles on code you know is valid:
1. Open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`).
2. Run **`TypeScript: Restart TS Server`**.

This takes ~2 seconds and fixes 95% of stale IDE type errors.

---

## Hands-on Exercise

Practice these IDE workflows in your local workspace:

1. Write a helper function `waitForHealthyEndpoint(url: string, maxAttempts?: number): Promise<boolean>` with a complete JSDoc comment including a summary, `@param` descriptions, and an `@example` block.
2. Add a `@deprecated` JSDoc tag to an older function `sleep(ms: number)` pointing teammates to Playwright's web-first assertions (`expect(locator).toBeVisible()`).
3. Use `F2` (Rename Symbol) to rename `maxAttempts` to `maxRetries` and verify that both the parameter and its references inside the function body update together.

::: details Solution
```ts
/**
 * Polls an HTTP health endpoint until it returns HTTP 200 or attempts are exhausted.
 *
 * @param url - Full URL of the health endpoint (e.g. `https://staging.app/health`)
 * @param maxRetries - Maximum number of polling attempts before returning `false`
 * @example
 * ```ts
 * const ready = await waitForHealthyEndpoint('http://localhost:3000/health', 5);
 * ```
 */
export async function waitForHealthyEndpoint(
  url: string,
  maxRetries = 3,
): Promise<boolean> {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    const res = await fetch(url);
    if (res.ok) return true;
  }
  return false;
}

/**
 * @deprecated Avoid hard sleeps in E2E tests. Use Playwright web-first assertions like `await expect(locator).toBeVisible()`.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
```
:::

---

## Sources & Further Reading

- [VS Code Docs: TypeScript Refactoring & Navigation](https://code.visualstudio.com/docs/typescript/typescript-refactoring)
- [TypeScript Docs: JSDoc Reference](https://www.typescriptlang.org/docs/handbook/jsdoc-supported-types.html)
- [Total TypeScript VS Code Extension (Marketplace)](https://marketplace.visualstudio.com/items?itemName=mattpocock.ts-error-translator)

---

[← 1.2 Essential Types & Notations](./02-essential-types) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.4 Unions, Literals & Narrowing →](./04-unions-and-narrowing)
