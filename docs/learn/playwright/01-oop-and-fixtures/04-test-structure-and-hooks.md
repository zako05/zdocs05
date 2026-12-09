---
description: "Structure large Playwright TypeScript test suites with boxed test.step() calls, test.describe.configure() execution modes, @smoke/@critical tags with CLI --grep, testInfo.annotations, expect.soft() audits, and hooks vs fixtures."
---

# 1.4 Test Structure, Steps, Tags & Annotations

## Good to Know (Prerequisites)

- **Playwright Trace Viewer & HTML Report**: Steps created via `test.step()` appear as collapsible, timed groups in both the HTML report and `npx playwright show-trace`.
- **CLI Filtering**: Playwright's CLI (`npx playwright test`) supports `--grep`, `--grep-invert`, and `--project` for running targeted subsets in local runs and CI pipelines.
- **Test Isolation Model**: By default, tests inside different files run in parallel across workers, while tests inside the same file run sequentially unless `fullyParallel: true` or `test.describe.configure({ mode: 'parallel' })` is set.

---

## 1. `test.step()` with `{ box: true }` for Clean POM Stack Traces

Wrapping multi-action Page Object methods in `test.step()` makes traces and HTML reports immediately readable to engineers and PMs.

However, without `{ box: true }`, a failure inside a POM method points the stack trace to a low-level line inside `accounts.page.ts` instead of the **test step in the spec file** that actually failed.

Adding `{ box: true }` collapses the internal POM frames and points the error directly at the caller in `*.spec.ts` (while still letting you expand the internal actions inside Trace Viewer):

```ts
// pages/accounts.page.ts
import { test, expect, type Page } from '@playwright/test';
import { BasePage } from './base.page';

export class AccountsPage extends BasePage {
  readonly path = '/accounts';

  constructor(page: Page) {
    super(page);
  }

  async expectLoaded(): Promise<void> {
    await test.step(
      'Verify Accounts page is loaded',
      async () => {
        await expect(this.page.getByRole('heading', { name: 'Accounts' })).toBeVisible();
      },
      { box: true },
    );
  }

  async createAccount(name: string, currency: 'BTC' | 'ETH'): Promise<this> {
    return test.step(
      `Create ${currency} account "${name}"`,
      async () => {
        await this.page.getByRole('button', { name: 'Add account' }).click();
        await this.page.getByLabel('Account name').fill(name);
        await this.page.getByLabel('Currency').selectOption(currency);
        await this.page.getByRole('button', { name: 'Save' }).click();
        return this;
      },
      { box: true },
    );
  }
}
```

> **Pro Tip**: `test.step()` returns whatever value its callback returns — so `return test.step('...', async () => { ...; return this; }, { box: true })` preserves fluent chaining and return types cleanly.

---

## 2. `test.describe.configure()` — Execution Modes, Retries & Timeouts

Use `test.describe.configure()` at the top of a file or `test.describe` block to control execution semantics locally without mutating global `playwright.config.ts`:

```ts
// tests/checkout-flow.spec.ts
import { test, expect } from '../fixtures';

// Run independent read-only tests in parallel across workers
test.describe('Dashboard widgets', () => {
  test.describe.configure({ mode: 'parallel', timeout: 20_000 });

  test('renders portfolio chart', async ({ accountsPage }) => {
    await accountsPage.goto();
    await expect(accountsPage.accountsTable.rowByText('BTC')).toBeVisible();
  });

  test('renders recent activity feed', async ({ accountsPage }) => {
    await accountsPage.goto();
    await expect(accountsPage.header.expectVisible()).resolves.toBeUndefined();
  });
});

// Use serial mode ONLY for multi-step stateful journeys where step 2 depends on step 1
test.describe('Hardware onboarding wizard', () => {
  test.describe.configure({ mode: 'serial', retries: 2, timeout: 60_000 });

  test('step 1: initialize device seed', async ({ page }) => {
    // If this fails, step 2 is skipped and the entire serial block retries from step 1
  });

  test('step 2: verify backup passphrase', async ({ page }) => {
    // Runs in the same worker right after step 1
  });
});
```

> **Warning on `mode: 'serial'`**: Serial mode couples tests together and reduces parallel throughput. Prefer independent tests with API/fixture seeding, and reserve `serial` for genuinely stateful hardware/wizard flows.

---

## 3. Tagging (`@smoke`, `@critical`) & CLI `--grep`

Playwright has first-class support for tags via the `tag` metadata option (Playwright v1.42+). Tags must start with `@`.

```ts
// tests/accounts.spec.ts
import { test, expect } from '../fixtures';

test.describe(
  'Account management',
  {
    tag: ['@accounts'],
  },
  () => {
    test(
      'creates a new BTC account',
      {
        tag: ['@smoke', '@critical'],
        annotation: [
          { type: 'issue', description: 'https://github.com/org/repo/issues/142' },
          { type: 'owner', description: 'team-wallet-core' },
        ],
      },
      async ({ accountsPage }) => {
        await accountsPage.goto();
        await accountsPage.createAccount('Cold Vault', 'BTC');
        await expect(accountsPage.accountsTable.rowByText('Cold Vault')).toBeVisible();
      },
    );

    test(
      'exports full transaction CSV history',
      {
        tag: ['@regression', '@slow'],
      },
      async ({ accountsPage }) => {
        test.slow(); // Triples the timeout for this heavy test
        await accountsPage.goto();
        // ...
      },
    );
  },
);
```

### Running Tagged Subsets via CLI

```bash
# Run only smoke tests
npx playwright test --grep @smoke

# Run smoke OR critical tests
npx playwright test --grep "@smoke|@critical"

# Run tests tagged BOTH @accounts AND @smoke (positive lookahead regex)
npx playwright test --grep "(?=.*@accounts)(?=.*@smoke)"

# Run everything EXCEPT @slow tests
npx playwright test --grep-invert @slow
```

---

## 4. Runtime `testInfo.annotations`

Static annotations (in `test(title, { annotation: ... })`) document known tickets and ownership. **Runtime annotations** via `testInfo.annotations.push(...)` record dynamic context discovered *during* execution — such as a feature flag state, dynamically generated account ID, or backend build SHA:

```ts
test('submits wire transfer', async ({ accountsPage, seededAccountId }, testInfo) => {
  testInfo.annotations.push({
    type: 'seeded-account',
    description: seededAccountId,
  });

  if (process.env.FEATURE_INSTANT_WIRE !== 'true') {
    testInfo.annotations.push({
      type: 'skip-reason',
      description: 'Instant wire feature flag disabled in this environment',
    });
    test.skip();
  }

  await accountsPage.goto();
  // ...
});
```

---

## 5. Multi-Field Audits with `expect.soft()`

A standard `expect()` aborts the test on the first mismatch. When auditing a summary card, invoice, or 10-column table row, aborting on field #1 hides failures on fields #2–#10 and wastes an entire CI cycle.

`expect.soft()` records failures and keeps executing, then fails the test at the end (or immediately if you add a checkpoint checking `testInfo.errors`):

```ts
test('invoice summary displays accurate totals and metadata', async ({ page }, testInfo) => {
  const summary = page.getByTestId('invoice-summary');

  await expect.soft(summary.getByTestId('invoice-status')).toHaveText('Paid');
  await expect.soft(summary.getByTestId('subtotal')).toHaveText('$100.00');
  await expect.soft(summary.getByTestId('tax')).toHaveText('$8.25');
  await expect.soft(summary.getByTestId('total')).toHaveText('$108.25');
  await expect.soft(summary.getByTestId('currency')).toHaveText('USD');

  // Optional checkpoint: abort before destructive follow-up actions if audit failed
  expect(testInfo.errors, 'Invoice audit failed before download step').toHaveLength(0);

  await page.getByRole('button', { name: 'Download PDF' }).click();
});
```

---

## 6. `beforeEach` / `afterEach` vs Custom Fixtures

| Dimension | `beforeEach` / `afterEach` | Custom Fixtures (`test.extend`) |
| :--- | :--- | :--- |
| **Execution** | Runs eagerly for every test in the `describe` scope | Runs lazily **only** if requested by the test (unless `auto: true`) |
| **Reusability** | Scoped to a single file / `describe` block | Shared across the entire repo via `fixtures/index.ts` |
| **Type Safety** | Requires mutable `let` variables in outer closure | Strictly typed parameters injected directly into `async ({ myFixture })` |
| **Teardown Safety** | Separate hook; easy to get out of sync with setup | Co-located after `await use(value)` in the same function |
| **Best Use Case** | One-off local navigation or route stubbing unique to a single `describe` block | Page Objects, auth states, API seeding, worker resources, diagnostics |

---

## Hands-on Exercise

**Task**: Refactor a flaky, untagged test into a well-structured spec:
1. Configure a `test.describe('Profile audit', ...)` block with `mode: 'parallel'` and tag `@profile`.
2. Add a test tagged `['@smoke', '@critical']` with a static `issue` annotation (`PROJ-889`).
3. Inside the test, attach a runtime annotation `{ type: 'env', description: process.env.TEST_ENV ?? 'local' }`.
4. Use `expect.soft()` to validate three fields (`displayName`, `email`, `role`) and add a `testInfo.errors` checkpoint before clicking `Save`.
5. Write the CLI command to run only `@profile` tests that are **not** tagged `@slow`.

::: details Solution
```ts
// tests/profile-audit.spec.ts
import { test, expect } from '../fixtures';

test.describe(
  'Profile audit',
  {
    tag: ['@profile'],
  },
  () => {
    test.describe.configure({ mode: 'parallel', timeout: 30_000 });

    test(
      'displays accurate user profile fields before saving',
      {
        tag: ['@smoke', '@critical'],
        annotation: { type: 'issue', description: 'PROJ-889' },
      },
      async ({ page }, testInfo) => {
        testInfo.annotations.push({
          type: 'env',
          description: process.env.TEST_ENV ?? 'local',
        });

        await page.goto('/settings/profile');

        await expect.soft(page.getByLabel('Display name')).toHaveValue('Ada Lovelace');
        await expect.soft(page.getByLabel('Email')).toHaveValue('ada@example.com');
        await expect.soft(page.getByLabel('Role')).toHaveValue('Admin');

        expect(testInfo.errors, 'Profile fields mismatch before save').toHaveLength(0);

        await page.getByRole('button', { name: 'Save' }).click();
      },
    );
  },
);
```

CLI command:

```bash
npx playwright test --grep @profile --grep-invert @slow
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Annotations, Tags & Runtime `testInfo.annotations`](https://playwright.dev/docs/test-annotations)
- [Playwright Docs — `test.step()` & Boxed Steps](https://playwright.dev/docs/api/class-test#test-step)
- [Playwright Docs — Soft Assertions (`expect.soft`)](https://playwright.dev/docs/test-assertions#soft-assertions)
- [Playwright Docs — Parallelism & `test.describe.configure()`](https://playwright.dev/docs/test-parallel)

---

**Next Section**: [Section 2: Browser Contexts, Auth & Multi-Tab State](/learn/playwright/02-contexts-auth-and-state/) · **Practice**: [Section 1 Topic Tests & Q&A](./tests-and-qa)
