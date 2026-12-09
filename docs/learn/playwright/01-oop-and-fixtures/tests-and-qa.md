---
description: "Section 1 Topic Tests and Q&A drills for Playwright TypeScript Architecture — OOP Page/Component Objects, Custom Fixtures & DI, Advanced Locators & Custom Matchers, and Test Structure."
---

# Section 1: Topic Tests & Q&A

Test your mastery of Section 1 with 12 senior-level architectural questions and TypeScript coding drills (3 per topic). Try solving each drill in your head or in a scratch `.ts` file before opening the collapsible answer.

---

## Topic 1.1: OOP Page Objects & Component Objects

### Q1.1.1 — Composition vs Inheritance
Why is a deep inheritance chain like `BasePage -> AuthenticatedPage -> SidebarPage -> ModalPage -> AccountsPage` an anti-pattern in large Playwright suites, and how does Component Object composition solve it?

::: details Answer
1. **Fragile coupling**: Changing a selector or constructor signature in `SidebarPage` ripples down to every subclass, even screens that don't render the sidebar (e.g., fullscreen checkout or onboarding).
2. **God-class bloat**: `BasePage` accumulates unrelated helpers (modals, tables, toasts, drawers) that pollute autocomplete on every page.
3. **No multi-instance support**: Inheritance gives you only one table or one modal per page.

**Solution**: Keep inheritance shallow (`ConcretePage extends BasePage` solely for shared navigation and `expectLoaded()`), and **compose** reusable `BaseComponent` subclasses (`readonly sidebar: SidebarComponent`, `readonly confirmModal: ConfirmModalComponent`, `readonly table: TableComponent`) rooted at scoped `Locator` instances.
:::

### Q1.1.2 — Encapsulation & Parameter Properties
Look at the two Page Object constructors below. Why is Version B preferred in a strict TypeScript Playwright codebase?

```ts
// Version A
export class SettingsPage {
  public page: Page;
  constructor(page: Page) {
    this.page = page;
  }
}

// Version B
export abstract class BasePage {
  constructor(protected readonly page: Page) {}
}
export class SettingsPage extends BasePage {
  private get saveButton(): Locator {
    return this.page.getByRole('button', { name: 'Save' });
  }
}
```

::: details Answer
- **`protected readonly`**: Prevents spec files from bypassing the POM (`settingsPage.page.locator(...)`) and prevents accidental reassignment of `this.page`, while still allowing subclasses to use `this.page`.
- **Parameter properties**: Eliminates duplicate field declarations + assignment boilerplate (see [Class Fields vs Parameter Properties](/notes/playwright/page-object-constructors)).
- **`private` locator getters**: Hide DOM selectors inside the class so specs interact only with domain methods or intentional public locators.
:::

### Q1.1.3 — Coding Drill: Scoped `BaseComponent`
Write a TypeScript `ToastComponent extends BaseComponent` scoped to `page.getByRole('status')` with:
- `expectMessage(text: string | RegExp): Promise<void>`
- `dismiss(): Promise<void>` (clicks a close button inside the toast and verifies the toast becomes hidden)

::: details Solution
```ts
import { expect, type Locator, type Page } from '@playwright/test';
import { BaseComponent } from './base.component';

export class ToastComponent extends BaseComponent {
  constructor(page: Page, root?: Locator) {
    super(page, root ?? page.getByRole('status'));
  }

  private get closeButton(): Locator {
    return this.root.getByRole('button', { name: /close|dismiss/i });
  }

  async expectMessage(text: string | RegExp): Promise<void> {
    await expect(this.root).toContainText(text);
  }

  async dismiss(): Promise<void> {
    await this.closeButton.click();
    await this.expectHidden();
  }
}
```
:::

---

## Topic 1.2: Custom Fixtures & Dependency Injection

### Q1.2.1 — Fixture Teardown Guarantee
What happens to code placed *after* `await use(resource)` in a Playwright fixture if the test fails with an assertion error? What if a test times out?

::: details Answer
Playwright **always** resumes fixture execution after `await use(resource)` when a test fails or times out, so teardown runs reliably.

However, wrapping `await use(resource)` in `try { await use(resource); } finally { await cleanup(); }` is still a best practice so cleanup executes even if an unexpected exception interrupts the fixture body. Remember that teardown must finish within the test's teardown timeout (default equals test timeout).
:::

### Q1.2.2 — Worker Scope vs Test Scope
You want to create a temporary test user via REST API. When should that fixture be `{ scope: 'worker' }` vs default test scope? What happens if a worker-scoped fixture tries to depend on `page`?

::: details Answer
- **Worker-scoped**: Use when setup is expensive and safe to share across sequential tests in the same worker (e.g., creating one isolated worker tenant, starting a mock server, or initializing an `APIRequestContext`).
- **Test-scoped**: Use when tests mutate the resource (e.g., deleting an account or changing permissions) and need a clean slate per test.
- **Depending on `page`**: Playwright throws a runtime error because a worker-scoped fixture **cannot** depend on a test-scoped fixture (`page`, `context`, `testInfo`). It can only depend on other worker-scoped fixtures (`browser`, `playwright`, `workerInfo`, or custom worker fixtures).
:::

### Q1.2.3 — Coding Drill: `option: true` + `auto: true` + `mergeTests()`
Write a small fixture module `networkGuardTest` that exposes an `option: true` boolean `failOn5xx` (default `true`) and an `auto: true` fixture that fails the test if any HTTP response has `status() >= 500`. Show how to merge it with `appTest` using `mergeTests()`.

::: details Solution
```ts
// fixtures/network-guard.fixture.ts
import { test as base, expect, type Response } from '@playwright/test';

export interface NetworkGuardOptions {
  failOn5xx: boolean;
}

export interface NetworkGuardFixtures extends NetworkGuardOptions {
  _network5xxGuard: void;
}

export const networkGuardTest = base.extend<NetworkGuardFixtures>({
  failOn5xx: [true, { option: true }],

  _network5xxGuard: [
    async ({ page, failOn5xx }, use) => {
      const serverErrors: string[] = [];
      const onResponse = (res: Response) => {
        if (res.status() >= 500) {
          serverErrors.push(`${res.status()} ${res.request().method()} ${res.url()}`);
        }
      };

      page.on('response', onResponse);
      await use();
      page.off('response', onResponse);

      if (failOn5xx) {
        expect(serverErrors, 'Unexpected 5xx responses detected').toEqual([]);
      }
    },
    { auto: true },
  ],
});

// fixtures/index.ts
import { mergeTests } from '@playwright/test';
import { networkGuardTest } from './network-guard.fixture';
import { appTest } from './app.fixture';

export const test = mergeTests(networkGuardTest, appTest);
export { expect } from '@playwright/test';
```
:::

---

## Topic 1.3: Advanced Locators, Shadow DOM & Custom Matchers

### Q1.3.1 — Shadow DOM Boundaries
A button lives inside `<checkout-widget>` -> `#shadow-root (open)` -> `<button>Pay</button>`.
1. Will `page.getByRole('button', { name: 'Pay' })` find it?
2. Will `page.locator('//button[text()="Pay"]')` find it?
3. What if the shadow root is `mode: 'closed'`?

::: details Answer
1. **Yes** — Playwright's user-facing locators (`getByRole`, `getByText`, `getByLabel`, `getByTestId`) and CSS engine pierce open Shadow DOM automatically.
2. **No** — XPath selectors **do not** pierce Shadow DOM in Playwright.
3. **No** — Closed shadow roots (`mode: 'closed'`) are intentionally sealed by the browser and cannot be pierced by Playwright's selector engine. See [Open Shadow DOM Piercing in Playwright](/notes/playwright/shadow-dom-piercing).
:::

### Q1.3.2 — `expect.poll()` vs `expect().toPass()`
When should you choose `expect.poll()` over `expect().toPass()`?

::: details Answer
- Use **`expect.poll()`** when you are retrying a **single asynchronous getter** that returns a value (e.g., an API status code, a `localStorage` item, or a DB query) and chaining a standard matcher (`.toBe('READY')`, `.toBeGreaterThan(0)`).
- Use **`expect().toPass()`** when you need to retry a **multi-step block** containing actions and/or multiple assertions together (e.g., clicking a Refresh button and asserting both a badge text and a table row count).
:::

### Q1.3.3 — Coding Drill: `.filter()` + `.or()` + Custom Matcher
1. Write a locator that finds a table `row` containing text `"ETH Vault"` that does **not** contain a badge `"Locked"`, and clicks its `"Withdraw"` button.
2. Write a typed `expect.extend()` matcher `toBeDisabledWithReason(expectedTooltip: string)` checking that a `Locator` is disabled and has an `aria-label` or `title` matching `expectedTooltip`.

::: details Solution
```ts
// 1. Chained .filter() locator
const ethRow = page
  .getByRole('row')
  .filter({ hasText: 'ETH Vault' })
  .filter({ hasNot: page.getByText('Locked') });

await ethRow.getByRole('button', { name: 'Withdraw' }).click();

// 2. Typed custom matcher
import { expect as baseExpect, type Locator, type MatcherReturnType } from '@playwright/test';

export const expect = baseExpect.extend({
  async toBeDisabledWithReason(
    locator: Locator,
    expectedReason: string,
  ): Promise<MatcherReturnType> {
    const name = 'toBeDisabledWithReason';
    let pass = false;
    let errorDetail = '';

    try {
      await baseExpect(locator).toBeDisabled();
      const title = (await locator.getAttribute('title')) ?? '';
      const ariaLabel = (await locator.getAttribute('aria-label')) ?? '';
      pass = title.includes(expectedReason) || ariaLabel.includes(expectedReason);
      if (!pass) {
        errorDetail = `title="${title}", aria-label="${ariaLabel}"`;
      }
    } catch (err) {
      errorDetail = err instanceof Error ? err.message : String(err);
    }

    return {
      name,
      pass,
      message: () =>
        `Expected locator to be disabled with reason "${expectedReason}". Details: ${errorDetail}`,
    };
  },
});
```
:::

---

## Topic 1.4: Test Structure, Steps, Tags & Annotations

### Q1.4.1 — Why `{ box: true }` on `test.step()` Matters
What changes in CLI error output and stack traces when you add `{ box: true }` to a `test.step()` inside a Page Object method?

::: details Answer
Without `{ box: true }`, a failure inside `accountsPage.createAccount()` points the error frame to the internal click/fill line inside `accounts.page.ts`. With `{ box: true }`, Playwright hides the internal frames from the primary failure location and highlights the **exact line in the `*.spec.ts` file** that called `createAccount()`, dramatically speeding up triage when a shared POM method is called by 50 tests. Internal actions remain inspectable inside Trace Viewer.
:::

### Q1.4.2 — `expect.soft()` Pitfall
If a test runs 5 `expect.soft()` assertions and then clicks a destructive `"Delete Account"` button, what happens if assertion #2 fails? How do you prevent the destructive click when any soft assertion failed?

::: details Answer
`expect.soft()` does **not** halt execution when it fails, so Playwright will still click `"Delete Account"`.

To guard a destructive follow-up step, insert a checkpoint assertion right before it:
```ts
expect(testInfo.errors, 'Aborting before delete due to soft assertion failures').toHaveLength(0);
```
:::

### Q1.4.3 — Coding Drill: CLI Tagging & Execution Modes
Write the exact CLI commands to:
1. Run all tests tagged `@smoke` in the `chromium-strict` project.
2. Run all tests tagged `@accounts` **except** those tagged `@slow` or `@flaky`.
3. Type-check the entire Playwright TypeScript codebase without emitting JS files.

::: details Solution
```bash
# 1. @smoke tests in a specific project
npx playwright test --project=chromium-strict --grep @smoke

# 2. @accounts excluding @slow and @flaky
npx playwright test --grep @accounts --grep-invert "@slow|@flaky"

# 3. Strict TypeScript check via CLI
npx tsc --noEmit
```
:::

---

**Back to**: [Section 1 Overview & Capstone](./) · **Next Section**: [Section 2: Browser Contexts, Auth & Multi-Tab State](/learn/playwright/02-contexts-auth-and-state/)
