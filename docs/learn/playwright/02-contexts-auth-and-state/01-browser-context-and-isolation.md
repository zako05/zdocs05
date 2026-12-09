---
description: "Deep dive into Playwright BrowserContext isolation, multi-user dual-context E2E tests, browser permissions, locale/timezone/geolocation emulation, and offline mode simulation."
---

# 2.1 BrowserContext Isolation & Multi-User Tests

## Good to Know (Prerequisites)

Before architecting multi-context tests, make sure these browser fundamentals are solid:

- **Process & Profile Isolation**: A browser engine (`Browser` process) can host many lightweight, incognito-like profiles (`BrowserContext`). Each context has its own cookie jar, HTTP cache, `localStorage`, `sessionStorage`, `IndexedDB`, Service Workers, and granted permissions.
- **Origin & Same-Origin Policy**: Storage (`localStorage`, `IndexedDB`) and permissions (`clipboard-read`, `geolocation`, `notifications`) are scoped per **origin** (`scheme + host + port`, e.g., `https://app.example.com:443`).
- **Navigator & Intl APIs**: Web apps read `navigator.language`, `Intl.DateTimeFormat().resolvedOptions().timeZone`, `navigator.onLine`, `navigator.geolocation`, and `window.matchMedia('(prefers-color-scheme: dark)')` to adapt formatting, currency, and UX. Playwright overrides these at the `BrowserContext` level before any page script executes.

---

## 1. The `Browser` → `BrowserContext` → `Page` Hierarchy

Understanding Playwright's three-tier object model is essential for writing fast, leak-free tests:

| Layer | Lifecycle & Cost | Isolation Boundary |
| :--- | :--- | :--- |
| **`Browser`** | Heavy OS process (~100–300 MB RAM, ~300–800 ms launch). Shared across tests in a worker. | OS process boundary (Chromium / Firefox / WebKit binary). |
| **`BrowserContext`** | Lightweight incognito session (~5–15 ms to create). Created fresh per test by default. | **Full state isolation**: cookies, storage, cache, permissions, locale, offline flag, route handlers. |
| **`Page`** | Single tab or popup window inside a `BrowserContext`. | **Shares** cookies, `localStorage`, `IndexedDB`, and network state with all sibling pages in the same context. |

```text
Browser (1 per worker)
├── BrowserContext A (Admin session, en-US, online)
│   ├── Page 1 (Admin Dashboard)
│   └── Page 2 (Audit Log tab — shares Admin cookies)
└── BrowserContext B (Buyer session, cs-CZ, offline)
    └── Page 1 (Checkout Page — completely isolated from Context A)
```

> **Senior SDET Rule**: Never launch a second `Browser` (`chromium.launch()`) inside a test when you only need a second user session. Always call `browser.newContext()` — it is ~50x faster and uses a fraction of the memory.

---

## 2. Multi-User Tests with Dual `BrowserContext` Instances

Real-time workflows — such as an **Admin** revoking a **Member's** access, a **Buyer** messaging a **Seller**, or a **Signer** approving a multisig transaction — cannot be tested cleanly by logging out and back in on a single page. Instead, spin up two independent contexts inside one test.

### Direct Multi-Context Pattern (with Guaranteed Teardown)

```ts
import { test, expect, type BrowserContext, type Page } from '@playwright/test';

test('admin revokes member role and member loses access in real time', async ({ browser }) => {
  let adminContext: BrowserContext | undefined;
  let memberContext: BrowserContext | undefined;

  try {
    adminContext = await browser.newContext({
      storageState: 'playwright/.auth/admin.json',
    });
    memberContext = await browser.newContext({
      storageState: 'playwright/.auth/member.json',
    });

    const adminPage: Page = await adminContext.newPage();
    const memberPage: Page = await memberContext.newPage();

    await Promise.all([
      adminPage.goto('/admin/users'),
      memberPage.goto('/workspace/billing'),
    ]);

    await expect(memberPage.getByRole('heading', { name: 'Billing Settings' })).toBeVisible();

    // Admin revokes billing access for the member
    const memberRow = adminPage.getByRole('row', { name: /member@example\.com/i });
    await memberRow.getByRole('button', { name: 'Revoke Billing' }).click();
    await expect(memberRow.getByText('Viewer')).toBeVisible();

    // Member's isolated session reflects the revocation (via WS push or reload)
    await memberPage.reload();
    await expect(memberPage.getByRole('alert')).toContainText('Access denied');
  } finally {
    // Always close manually created contexts so traces, videos, and memory flush cleanly
    await Promise.all([adminContext?.close(), memberContext?.close()]);
  }
});
```

### Production Pattern: Reusable Multi-Role Fixture

Manually managing `try / finally` in every test gets noisy. Wrap multi-user contexts in a custom fixture so teardown is automatic even when assertions fail:

```ts
// fixtures/multi-user.fixture.ts
import { test as base, type BrowserContext, type Page } from '@playwright/test';

type RoleSession = {
  context: BrowserContext;
  page: Page;
};

type MultiUserFixtures = {
  admin: RoleSession;
  buyer: RoleSession;
};

export const test = base.extend<MultiUserFixtures>({
  admin: async ({ browser }, use) => {
    const context = await browser.newContext({
      storageState: 'playwright/.auth/admin.json',
    });
    const page = await context.newPage();
    await use({ context, page });
    await context.close();
  },

  buyer: async ({ browser }, use) => {
    const context = await browser.newContext({
      storageState: 'playwright/.auth/buyer.json',
    });
    const page = await context.newPage();
    await use({ context, page });
    await context.close();
  },
});

export { expect } from '@playwright/test';
```

---

## 3. Permissions, Locale, Timezone, Geolocation & Color Scheme

Apps like crypto wallets (`trezor/trezor-suite`), fintech dashboards, and global e-commerce sites rely heavily on clipboard copy/paste, regional number/date formatting, and dark mode. Configure these at context creation or dynamically mid-test.

### Clipboard & Notifications Permissions

```ts
import { test, expect } from '@playwright/test';

test('copies receiving address to clipboard and formats fiat in Czech locale', async ({ browser }) => {
  const context = await browser.newContext({
    locale: 'cs-CZ',
    timezoneId: 'Europe/Prague',
    colorScheme: 'dark',
    geolocation: { latitude: 50.0755, longitude: 14.4378 },
    permissions: ['clipboard-read', 'clipboard-write', 'geolocation'],
  });

  try {
    const page = await context.newPage();
    await page.goto('/receive');

    // Verify dark theme applied via prefers-color-scheme
    const isDark = await page.evaluate(() =>
      window.matchMedia('(prefers-color-scheme: dark)').matches
    );
    expect(isDark).toBe(true);

    // Click "Copy Address" and verify actual system clipboard contents
    await page.getByRole('button', { name: 'Copy Address' }).click();
    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toMatch(/^bc1q[a-z0-9]{38,}$/);

    // Verify locale-specific formatting (cs-CZ uses comma decimal separator)
    await expect(page.getByTestId('fiat-balance')).toContainText('1 250,50');
  } finally {
    await context.close();
  }
});
```

### Granting & Revoking Permissions Dynamically

You can also toggle permissions during a test to verify denied-permission fallback UIs:

```ts
test('handles revoked geolocation gracefully', async ({ context, page }) => {
  await context.grantPermissions(['geolocation'], { origin: 'https://app.example.com' });
  await context.setGeolocation({ latitude: 37.7749, longitude: -122.4194 });

  await page.goto('https://app.example.com/locator');
  await expect(page.getByTestId('city-label')).toHaveText('San Francisco');

  // Revoke all permissions and verify fallback state
  await context.clearPermissions();
  await page.reload();
  await expect(page.getByText('Enable location access to find nearby branches')).toBeVisible();
});
```

> **Note on Browser Support**: `clipboard-read` and `clipboard-write` are Chromium-specific permissions. In cross-browser suites, guard Chromium-only permission grants with `test.skip(browserName !== 'chromium', 'Clipboard read permission is Chromium-only')` or abstract them behind a helper.

---

## 4. Simulating Offline Mode & Reconnection Recovery

Offline-first web apps and wallets must queue mutations, preserve unsaved state, and reconcile once connectivity returns. `context.setOffline(true)` drops all network requests across every page and Service Worker in that `BrowserContext` and flips `navigator.onLine` to `false`.

```ts
import { test, expect } from '@playwright/test';

test('queues draft transaction offline and syncs on reconnect', async ({ context, page }) => {
  await page.goto('/wallet/notes');

  // Drop network at the BrowserContext level
  await context.setOffline(true);

  const isOnline = await page.evaluate(() => navigator.onLine);
  expect(isOnline).toBe(false);

  // User performs an action while offline
  await page.getByLabel('Transaction Label').fill('Hardware backup');
  await page.getByRole('button', { name: 'Save Label' }).click();

  await expect(page.getByRole('status')).toContainText('Offline — queued for sync');

  // Restore connectivity and wait for background sync request
  const syncResponsePromise = page.waitForResponse(
    (res) => res.url().includes('/api/labels') && res.status() === 200
  );
  await context.setOffline(false);

  await syncResponsePromise;
  await expect(page.getByRole('status')).toContainText('All changes synced');
});
```

> **Gotcha**: `context.setOffline(true)` affects **every** page inside that context. If you are running a multi-user test where User A goes offline while User B stays online, they **must** live in separate `BrowserContext` instances!

---

## Hands-on Exercise

**Scenario**: You are testing a collaborative document editor with two roles: **Editor** (located in `America/New_York`, `en-US`, online) and **Reviewer** (located in `Asia/Tokyo`, `ja-JP`, dark mode).

Write a TypeScript Playwright test (using a custom fixture or `browser.newContext()`) that:
1. Opens the same document URL in both isolated contexts.
2. Takes the **Reviewer** context offline via `setOffline(true)` and verifies `navigator.onLine` is `false` for Reviewer while remaining `true` for Editor.
3. Grants `clipboard-read` + `clipboard-write` only to the Editor context, copies a share link, and asserts the clipboard starts with `https://`.
4. Brings Reviewer back online (`setOffline(false)`) and ensures both contexts are cleanly closed.

::: details Solution
```ts
import { test, expect, type BrowserContext } from '@playwright/test';

test('editor and reviewer operate in isolated contexts with independent network and locale', async ({
  browser,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'clipboard-read permission requires Chromium');

  let editorContext: BrowserContext | undefined;
  let reviewerContext: BrowserContext | undefined;

  try {
    editorContext = await browser.newContext({
      locale: 'en-US',
      timezoneId: 'America/New_York',
      permissions: ['clipboard-read', 'clipboard-write'],
    });

    reviewerContext = await browser.newContext({
      locale: 'ja-JP',
      timezoneId: 'Asia/Tokyo',
      colorScheme: 'dark',
    });

    const editorPage = await editorContext.newPage();
    const reviewerPage = await reviewerContext.newPage();

    const docUrl = 'https://app.example.com/docs/spec-42';
    await Promise.all([editorPage.goto(docUrl), reviewerPage.goto(docUrl)]);

    // Take only Reviewer offline
    await reviewerContext.setOffline(true);

    const [editorOnline, reviewerOnline] = await Promise.all([
      editorPage.evaluate(() => navigator.onLine),
      reviewerPage.evaluate(() => navigator.onLine),
    ]);
    expect(editorOnline).toBe(true);
    expect(reviewerOnline).toBe(false);

    // Editor copies share link to clipboard
    await editorPage.getByRole('button', { name: 'Copy Share Link' }).click();
    const shareLink = await editorPage.evaluate(() => navigator.clipboard.readText());
    expect(shareLink).toMatch(/^https:\/\//);

    // Verify Reviewer dark mode & restore connectivity
    const reviewerDarkMode = await reviewerPage.evaluate(() =>
      window.matchMedia('(prefers-color-scheme: dark)').matches
    );
    expect(reviewerDarkMode).toBe(true);

    await reviewerContext.setOffline(false);
    expect(await reviewerPage.evaluate(() => navigator.onLine)).toBe(true);
  } finally {
    await Promise.all([editorContext?.close(), reviewerContext?.close()]);
  }
});
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Browser Contexts & Isolation](https://playwright.dev/docs/browser-contexts)
- [Playwright API — `BrowserContext`](https://playwright.dev/docs/api/class-browsercontext)
- [Playwright Docs — Emulation (Locale, Timezone, Permissions, Color Scheme)](https://playwright.dev/docs/emulation)
- [MDN — Window `navigator.onLine` & Offline Events](https://developer.mozilla.org/en-US/docs/Web/API/Navigator/onLine)
- [Checkly Learn Playwright — Multi-User Contexts](https://www.checklyhq.com/learn/playwright/)

---

**Next**: [2.2 Authentication, `storageState`, `sessionStorage` & `IndexedDB`](./02-auth-and-storage-state) · **Practice**: [Section 2 Topic Tests & Q&A](./tests-and-qa)
