---
description: "Build composable Dependency Injection in Playwright TypeScript using test.extend(), worker vs test scopes, automatic teardown, auto: true diagnostic fixtures, option: true project overrides, and mergeTests()."
---

# 1.2 Custom Fixtures & Dependency Injection

## Good to Know (Prerequisites)

- **TypeScript Generics & Type Parameters**: `test.extend<TestFixtures, WorkerFixtures>()` takes two type parameters — the first for per-test fixtures, the second for per-worker fixtures.
- **Dependency Injection (DI)**: Instead of tests instantiating `new AccountsPage(page)` or managing shared `let` variables in `beforeEach`, Playwright inspects each test's destructured arguments (`async ({ accountsPage, apiClient }) => {}`) and lazily initializes *only* the requested fixtures.
- **Playwright Workers**: Each worker is an isolated OS child process running a subset of tests sequentially. Test-scoped fixtures reset per test; worker-scoped fixtures live for the lifetime of the worker process.

---

## Why Fixtures Beat `beforeEach` / `afterEach`

When you use `beforeEach` / `afterEach`:
- Setup runs for **every** test in the `describe` block even if a test doesn't need it.
- Teardown is physically separated from setup and easy to forget when setup throws halfway through.
- Sharing typed instances across files forces mutable `let` variables or helper boilerplate.

Playwright fixtures invert this model:
1. **Lazy**: A fixture only executes if a test (or another fixture) requests it (unless marked `auto: true`).
2. **Co-located lifecycle**: Setup runs *before* `await use(value)`, and teardown runs *after* `await use(value)` — even if the test fails!
3. **Composable**: Fixtures can depend on other fixtures (`page`, `request`, `browser`, or your own custom fixtures).

---

## 1. Typed `test.extend<TestFixtures, WorkerFixtures>()`

Here is a production-grade fixture file defining both **test-scoped** Page Objects and a **worker-scoped** API/environment helper:

```ts
// fixtures/app.fixture.ts
import { test as base, type APIRequestContext } from '@playwright/test';
import { AccountsPage } from '../pages/accounts.page';
import { SettingsPage } from '../pages/settings.page';

export interface AppTestFixtures {
  accountsPage: AccountsPage;
  settingsPage: SettingsPage;
  seededAccountId: string;
}

export interface AppWorkerFixtures {
  workerApi: APIRequestContext;
  workerPrefix: string;
}

export const test = base.extend<AppTestFixtures, AppWorkerFixtures>({
  // Worker-scoped: runs ONCE per worker process
  workerPrefix: [
    async ({}, use, workerInfo) => {
      const prefix = `w${workerInfo.parallelIndex}-${Date.now()}`;
      await use(prefix);
      // Teardown runs when the worker shuts down
    },
    { scope: 'worker' },
  ],

  // Worker-scoped API client with guaranteed disposal
  workerApi: [
    async ({ playwright }, use) => {
      const api = await playwright.request.newContext({
        baseURL: process.env.API_BASE_URL ?? 'http://localhost:3000',
        extraHTTPHeaders: { 'x-test-runner': 'playwright' },
      });
      await use(api);
      await api.dispose(); // Always runs on worker shutdown
    },
    { scope: 'worker' },
  ],

  // Test-scoped Page Objects (lazy: instantiated only if destructured by the test)
  accountsPage: async ({ page }, use) => {
    const accountsPage = new AccountsPage(page);
    await use(accountsPage);
  },

  settingsPage: async ({ page }, use) => {
    const settingsPage = new SettingsPage(page);
    await use(settingsPage);
  },

  // Test-scoped data fixture with automatic teardown AFTER test completes
  seededAccountId: async ({ workerApi, workerPrefix }, use) => {
    const res = await workerApi.post('/api/accounts', {
      data: { name: `${workerPrefix}-checking` },
    });
    const { id } = (await res.json()) as { id: string };

    try {
      await use(id);
    } finally {
      // Runs even if the test throws or times out
      await workerApi.delete(`/api/accounts/${id}`);
    }
  },
});

export { expect } from '@playwright/test';
```

> **Notice `try / finally` around `await use(id)`**: If a test fails, Playwright still resumes after `await use(id)`. Wrapping cleanup in `finally` makes teardown resilient even if Playwright interrupts or throws during fixture handoff.

---

## 2. `auto: true` Fixtures for Always-On Diagnostics

Some behaviors should run for **every single test** without requiring every spec to destructure a dummy parameter. Classic examples:
- Failing tests on uncaught browser `pageerror` exceptions
- Collecting `console.error` messages and attaching them to `testInfo`
- Tracing failed HTTP `5xx` responses

```ts
// fixtures/diagnostics.fixture.ts
import { test as base, expect } from '@playwright/test';

export interface DiagnosticsOptions {
  failOnConsoleError: boolean;
  failOnPageError: boolean;
}

export interface DiagnosticsFixtures extends DiagnosticsOptions {
  _browserDiagnostics: void;
}

export const diagnosticsTest = base.extend<DiagnosticsFixtures>({
  // Configurable options (overridable in playwright.config.ts or test.use())
  failOnConsoleError: [true, { option: true }],
  failOnPageError: [true, { option: true }],

  // Runs automatically on every test that imports this fixture
  _browserDiagnostics: [
    async ({ page, failOnConsoleError, failOnPageError }, use, testInfo) => {
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];

      const onConsole = (msg: import('@playwright/test').ConsoleMessage) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      };

      const onPageError = (err: Error) => {
        pageErrors.push(`${err.name}: ${err.message}`);
      };

      page.on('console', onConsole);
      page.on('pageerror', onPageError);

      await use();

      // Cleanup listeners
      page.off('console', onConsole);
      page.off('pageerror', onPageError);

      if (consoleErrors.length > 0) {
        await testInfo.attach('console-errors.log', {
          body: consoleErrors.join('\n'),
          contentType: 'text/plain',
        });
      }

      if (failOnPageError) {
        expect(pageErrors, 'Uncaught page errors detected').toEqual([]);
      }
      if (failOnConsoleError) {
        expect(consoleErrors, 'Browser console.error logs detected').toEqual([]);
      }
    },
    { auto: true },
  ],
});
```

---

## 3. Configurable `option: true` Fixtures in `playwright.config.ts`

Marking a fixture with `{ option: true }` exposes it as a typed configuration knob in both `playwright.config.ts` (per project) and individual spec files (`test.use({ ... })`).

```ts
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';
import type { DiagnosticsOptions } from './fixtures/diagnostics.fixture';

export default defineConfig<DiagnosticsOptions>({
  testDir: './tests',
  projects: [
    {
      name: 'chromium-strict',
      use: {
        ...devices['Desktop Chrome'],
        failOnConsoleError: true,
        failOnPageError: true,
      },
    },
    {
      name: 'legacy-widget-compat',
      use: {
        ...devices['Desktop Chrome'],
        // Third-party widget logs noisy console errors on this project
        failOnConsoleError: false,
        failOnPageError: true,
      },
    },
  ],
});
```

And inside a single spec file that intentionally triggers an error boundary:

```ts
test.describe('Error boundary recovery', () => {
  test.use({ failOnConsoleError: false, failOnPageError: false });

  test('renders fallback UI when widget throws', async ({ accountsPage }) => {
    // ...
  });
});
```

---

## 4. Modular Monorepo Composition with `mergeTests()`

In large monorepos like `trezor/trezor-suite`, putting every fixture into one monolithic `test.extend()` chain creates tight coupling between domains (e.g., Auth, Hardware Bridge, Page Objects, Diagnostics, Mocking).

Playwright provides `mergeTests()` so each domain exports its own independent `test` fixture module, and your central `fixtures/index.ts` composes them cleanly:

```ts
// fixtures/index.ts
import { mergeTests } from '@playwright/test';
import { diagnosticsTest } from './diagnostics.fixture';
import { test as appTest } from './app.fixture';
import { authTest } from './auth.fixture';

export const test = mergeTests(diagnosticsTest, authTest, appTest);
export { expect } from '@playwright/test';
```

Now any spec imports `{ test, expect }` from `../fixtures` and receives full TypeScript inference across all merged fixture modules:

```ts
// tests/accounts.spec.ts
import { test, expect } from '../fixtures';

test('displays seeded account in table', async ({ accountsPage, seededAccountId }) => {
  await accountsPage.goto();
  await expect(accountsPage.accountsTable.rowByText(seededAccountId)).toBeVisible();
});
```

> **Gotcha with `mergeTests()`**: All merged `test` instances must extend the same base `@playwright/test` `test`, and fixture names across merged modules must not conflict (unless intentionally overriding in a single `extend()` chain).

---

## Hands-on Exercise

**Task**: Build a composable two-module fixture setup:
1. Create `fixtures/timing.fixture.ts` with an `option: true` fixture `maxDurationMs` (default `15_000`) and an `auto: true` fixture `_slowTestGuard` that measures test execution duration and pushes a `slow-warning` annotation to `testInfo.annotations` if the test exceeds `maxDurationMs`.
2. Create `fixtures/todo.fixture.ts` providing a test-scoped `todoPage: TodoPage` fixture that navigates to `TodoPage` before calling `await use(todoPage)`.
3. Combine both modules in `fixtures/index.ts` using `mergeTests()`.

::: details Solution
```ts
// fixtures/timing.fixture.ts
import { test as base } from '@playwright/test';

export interface TimingOptions {
  maxDurationMs: number;
}

export interface TimingFixtures extends TimingOptions {
  _slowTestGuard: void;
}

export const timingTest = base.extend<TimingFixtures>({
  maxDurationMs: [15_000, { option: true }],

  _slowTestGuard: [
    async ({ maxDurationMs }, use, testInfo) => {
      const start = performance.now();
      await use();
      const elapsed = Math.round(performance.now() - start);

      if (elapsed > maxDurationMs) {
        testInfo.annotations.push({
          type: 'slow-warning',
          description: `Test took ${elapsed}ms (budget: ${maxDurationMs}ms)`,
        });
      }
    },
    { auto: true },
  ],
});

// fixtures/todo.fixture.ts
import { test as base } from '@playwright/test';
import { TodoPage } from '../pages/todo.page';

export interface TodoFixtures {
  todoPage: TodoPage;
}

export const todoTest = base.extend<TodoFixtures>({
  todoPage: async ({ page }, use) => {
    const todoPage = new TodoPage(page);
    await todoPage.goto();
    await use(todoPage);
  },
});

// fixtures/index.ts
import { mergeTests } from '@playwright/test';
import { timingTest } from './timing.fixture';
import { todoTest } from './todo.fixture';

export const test = mergeTests(timingTest, todoTest);
export { expect } from '@playwright/test';
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Test Fixtures](https://playwright.dev/docs/test-fixtures)
- [Playwright Docs — Combining Fixtures with `mergeTests`](https://playwright.dev/docs/test-fixtures#combine-custom-fixtures-from-multiple-modules)
- [Playwright Docs — Parameterize Tests & Options](https://playwright.dev/docs/test-parameterize#passing-environment-variables)
- [Checkly Learn — Playwright Fixtures Guide](https://www.checklyhq.com/learn/playwright/fixtures/)

---

**Next**: [1.3 Advanced Locators, Shadow DOM & Custom Matchers](./03-locators-shadow-dom-and-assertions) · **Practice**: [Section 1 Topic Tests & Q&A](./tests-and-qa)
