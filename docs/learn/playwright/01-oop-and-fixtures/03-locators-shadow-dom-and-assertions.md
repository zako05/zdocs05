---
description: "Master advanced Playwright TypeScript locators (.filter, .or, .and), open Shadow DOM piercing, typed expect.extend() custom matchers, expect.poll(), and expect().toPass() for eventually consistent UI/API states."
---

# 1.3 Advanced Locators, Shadow DOM & Custom Matchers

## Good to Know (Prerequisites)

- **Strict Mode**: Playwright locators enforce *strict mode* by default — if a locator matches more than 1 element during an action like `.click()`, Playwright throws immediately instead of silently clicking the first match.
- **Auto-Waiting vs Web-First Assertions**: `expect(locator).toBeVisible()` retries automatically until timeout. `expect(await locator.isVisible()).toBe(true)` evaluates **once** and causes flaky tests.
- **Shadow DOM**: Web Components encapsulate markup inside a `#shadow-root (open)` or `#shadow-root (closed)`. See [Open Shadow DOM Piercing in Playwright](/notes/playwright/shadow-dom-piercing) for the full mechanics.
- **TypeScript Declaration Merging**: Augmenting `PlaywrightTest.Matchers<R>` (or returning a typed `expect` from `expect.extend()`) lets you add domain-specific assertions with full IDE/CLI type safety.

---

## 1. User-Facing Locators, Chaining & `.filter()`

Prefer locators that mirror how users and assistive tech perceive the DOM: `getByRole()`, `getByLabel()`, `getByPlaceholder()`, `getByText()`, and `getByTestId()` as a stable escape hatch.

When a list or table contains many similar rows, **never** fall back to brittle XPath or `:nth-child()` indexes. Chain `.filter()` with `{ has, hasNot, hasText, hasNotText }`:

```ts
// Find the exact row for "BTC Main" that is NOT archived and has a "Send" button
const activeBtcRow = page
  .getByRole('row')
  .filter({ hasText: 'BTC Main' })
  .filter({ hasNot: page.getByText('Archived') })
  .filter({ has: page.getByRole('button', { name: 'Send' }) });

await activeBtcRow.getByRole('button', { name: 'Send' }).click();
```

### Why `.filter({ has })` Beats XPath Parent Traversal (`..`)

With XPath, you walk down to a child text node and climb back up (`//td[text()='BTC']/..`). That breaks the moment a `<div>` wrapper is added. `.filter({ has })` stays anchored at the semantic container (`row`, `listitem`, `article`) and narrows by descendant predicates regardless of nesting depth.

---

## 2. Dynamic UI States with `.or()` and `.and()`

Real apps have non-deterministic UI overlays (cookie banners, "What's New" modals, or empty-state vs populated-state views).

### Handling Conditional Overlays with `.or()`

```ts
const dashboardHeading = page.getByRole('heading', { name: 'Dashboard' });
const cookieAcceptBtn = page.getByRole('button', { name: 'Accept all cookies' });

// Wait until EITHER the dashboard is ready OR the cookie banner appears
await expect(dashboardHeading.or(cookieAcceptBtn)).toBeVisible();

if (await cookieAcceptBtn.isVisible()) {
  await cookieAcceptBtn.click();
}

await expect(dashboardHeading).toBeVisible();
```

### Narrowing Ambiguous Elements with `.and()`

`.and()` matches an element that satisfies **both** locators simultaneously — useful when a button has both a semantic role and a specific test ID or attribute:

```ts
// Match an element that is BOTH a button AND has data-testid="submit-order"
const submitButton = page
  .getByRole('button', { name: /submit/i })
  .and(page.getByTestId('submit-order'));

await submitButton.click();
```

---

## 3. Open Shadow DOM Piercing

Playwright's CSS and user-facing engines (`getByRole`, `getByText`, `getByLabel`, `locator('css')`) **automatically pierce open Shadow DOM roots** — even nested shadow roots.

```html
<!-- Rendered inside <wallet-card> -> #shadow-root (open) -> <action-bar> -> #shadow-root (open) -->
<wallet-card>
  #shadow-root (open)
    <action-bar>
      #shadow-root (open)
        <button>Sign Transaction</button>
    </action-bar>
</wallet-card>
```

```ts
// Works automatically across nested open shadow roots!
await page.getByRole('button', { name: 'Sign Transaction' }).click();

// Scoped to a specific Web Component host:
const card = page.locator('wallet-card', { hasText: 'Vault #2' });
await card.getByRole('button', { name: 'Sign Transaction' }).click();
```

> **Two rules to remember**:
> 1. **XPath does NOT pierce Shadow DOM** — another reason to avoid XPath in Playwright.
> 2. **Closed Shadow DOM (`mode: 'closed'`) cannot be pierced** by Playwright's selector engine. For workarounds and deeper details, read [Open Shadow DOM Piercing in Playwright](/notes/playwright/shadow-dom-piercing).

---

## 4. Custom TypeScript Matchers with `expect.extend()`

When your suite repeats domain assertions (checking sorted table order, verifying currency formatting, or asserting a locator has a specific `data-state`), encapsulate them into **custom Playwright matchers** with full TypeScript typing.

```ts
// matchers/custom-matchers.ts
import { expect as baseExpect, type Locator, type MatcherReturnType } from '@playwright/test';

export const expect = baseExpect.extend({
  /**
   * Asserts that a multi-element Locator's trimmed inner texts match `expected` in exact order.
   */
  async toHaveTextsInOrder(
    locator: Locator,
    expected: string[],
    options?: { timeout?: number },
  ): Promise<MatcherReturnType> {
    const assertionName = 'toHaveTextsInOrder';
    let pass = false;
    let actual: string[] = [];

    try {
      await baseExpect(locator).toHaveText(expected, {
        timeout: options?.timeout,
      });
      pass = true;
    } catch {
      actual = (await locator.allInnerTexts()).map((t) => t.trim());
      pass = false;
    }

    const message = () =>
      this.utils.matcherHint(assertionName, undefined, undefined, { isNot: this.isNot }) +
      '\n\n' +
      `Expected order: ${this.utils.printExpected(expected)}\n` +
      `Received order: ${this.utils.printReceived(actual)}`;

    return {
      name: assertionName,
      pass,
      message,
      expected,
      actual,
    };
  },

  /**
   * Asserts that an element displays a valid formatted currency amount (e.g. "$1,250.00").
   */
  async toHaveCurrencyAmount(
    locator: Locator,
    currencySymbol: '$' | '€' | '£',
  ): Promise<MatcherReturnType> {
    const escaped = currencySymbol.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`^${escaped}\\d{1,3}(,\\d{3})*(\\.\\d{2})?$`);
    let pass = false;
    let actual = '';

    try {
      await baseExpect(locator).toHaveText(regex);
      pass = true;
    } catch {
      actual = (await locator.innerText().catch(() => '<unavailable>')).trim();
      pass = false;
    }

    return {
      name: 'toHaveCurrencyAmount',
      pass,
      message: () =>
        `Expected locator to match ${currencySymbol} currency format (${regex}), received "${actual}"`,
      expected: regex.toString(),
      actual,
    };
  },
});
```

### TypeScript Global Augmentation (`declare global`)

If you export `expect` from `fixtures/index.ts`, Playwright infers the custom matcher types automatically on that `expect` instance. If you also want global `expect` type awareness across helper files or custom packages, augment `PlaywrightTest.Matchers`:

```ts
// types/playwright-matchers.d.ts
export {};

declare global {
  namespace PlaywrightTest {
    interface Matchers<R, T> {
      toHaveTextsInOrder(expected: string[], options?: { timeout?: number }): Promise<R>;
      toHaveCurrencyAmount(currencySymbol: '$' | '€' | '£'): Promise<R>;
    }
  }
}
```

> **Tip**: You can also combine custom matchers from multiple domain files using `mergeExpects(currencyExpect, tableExpect)` from `@playwright/test` — the assertion counterpart to `mergeTests()`.

---

## 5. Eventually Consistent States: `expect.poll()` & `expect().toPass()`

Sometimes the state you are asserting isn't a single DOM locator — it's an **asynchronous backend job**, a **webhook delivery**, an **API status transition**, or a **multi-step UI/API check**. Never use `page.waitForTimeout(5000)`. Use `expect.poll()` or `expect().toPass()`.

### `expect.poll()` — Retry a Single Async Value

Best for polling an API endpoint, `localStorage`, or a computed count until it converges:

```ts
await expect
  .poll(
    async () => {
      const response = await request.get(`/api/transfers/${transferId}`);
      const body = (await response.json()) as { status: string };
      return body.status;
    },
    {
      message: `Transfer ${transferId} did not settle to CONFIRMED`,
      timeout: 15_000,
      intervals: [500, 1_000, 2_000],
    },
  )
  .toBe('CONFIRMED');
```

### `expect().toPass()` — Retry an Entire Block of Assertions

Best when you need to **perform an action + multiple assertions** atomically until the entire block succeeds (e.g., clicking a Refresh button and verifying both status and balance):

```ts
await expect(async () => {
  await accountsPage.clickRefresh();
  await expect(accountsPage.syncStatusBadge).toHaveText('Synced');
  await expect(accountsPage.totalBalance).toHaveCurrencyAmount('$');
}).toPass({
  timeout: 20_000,
  intervals: [1_000, 2_000, 5_000],
});
```

---

## Hands-on Exercise

**Task**:
1. Write a custom TypeScript matcher `toHaveAttributeMatching(attr: string, pattern: RegExp)` using `expect.extend()` that retries via Playwright's web-first `toHaveAttribute` under the hood and formats a clear failure message.
2. Write an `expect.poll()` check that polls `page.evaluate(() => JSON.parse(localStorage.getItem('react-todos') ?? '[]').length)` on TodoMVC until it reaches `3`.

::: details Solution
```ts
// matchers/attribute-matcher.ts
import { expect as baseExpect, type Locator, type MatcherReturnType } from '@playwright/test';

export const expect = baseExpect.extend({
  async toHaveAttributeMatching(
    locator: Locator,
    attr: string,
    pattern: RegExp,
  ): Promise<MatcherReturnType> {
    const name = 'toHaveAttributeMatching';
    let pass = false;
    let actual: string | null = null;

    try {
      await baseExpect(locator).toHaveAttribute(attr, pattern);
      pass = true;
    } catch {
      actual = await locator.getAttribute(attr).catch(() => null);
      pass = false;
    }

    return {
      name,
      pass,
      message: () =>
        this.utils.matcherHint(name, undefined, undefined, { isNot: this.isNot }) +
        `\n\nAttribute: ${attr}\nExpected pattern: ${pattern}\nReceived: ${String(actual)}`,
      expected: pattern,
      actual,
    };
  },
});

// Usage with expect.poll()
await expect
  .poll(
    async () => {
      return page.evaluate(() => {
        const raw = localStorage.getItem('react-todos');
        return raw ? (JSON.parse(raw) as unknown[]).length : 0;
      });
    },
    {
      message: 'Expected 3 todos persisted in localStorage',
      timeout: 5_000,
      intervals: [100, 250, 500],
    },
  )
  .toBe(3);
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Locators & Filtering](https://playwright.dev/docs/locators)
- [Playwright Docs — Custom Expect Matchers (`expect.extend` & `mergeExpects`)](https://playwright.dev/docs/test-assertions#add-custom-matchers-using-expectextend)
- [Playwright Docs — `expect.poll` and `expect.toPass`](https://playwright.dev/docs/test-assertions#polling)
- [ZDocs05 Note — Open Shadow DOM Piercing in Playwright](/notes/playwright/shadow-dom-piercing)

---

**Next**: [1.4 Test Structure, Steps, Tags & Annotations](./04-test-structure-and-hooks) · **Practice**: [Section 1 Topic Tests & Q&A](./tests-and-qa)
