---
description: "Mastering multi-tab workflows, shared BrowserContext credentials, race-free OAuth/SSO popup handling, cross-tab storage & BroadcastChannel sync, and nested iframes in Playwright TypeScript."
---

# 2.3 Multi-Window, Tabs, Popups & Sharing Credentials

## Good to Know (Prerequisites)

- **Shared `BrowserContext` State**: Every tab (`Page`) opened inside the same `BrowserContext` shares the exact same cookie jar, `localStorage`, `IndexedDB`, and Service Workers. Opening a second tab in an authenticated context is **immediately authenticated**.
- **`window.open` / `target="_blank"` Race Condition**: Clicking a link or OAuth button fires the new tab asynchronously. If you call `await button.click()` *first* and `await context.waitForEvent('page')` *second*, the `page` event can fire while `click()` is still resolving — causing a permanent timeout. Always start waiting **before** triggering the click via `Promise.all()`.
- **Cross-Tab Communication APIs**:
  - **`storage` event** (`window.addEventListener('storage', ...)`): Fires on **all other tabs** of the same origin whenever one tab mutates `localStorage` (it does *not* fire on the originating tab).
  - **`BroadcastChannel`**: A modern pub/sub channel shared across all tabs, iframes, and Web Workers of the same origin — widely used to broadcast logout events, theme changes, or live wallet lock states.
- **Iframes & Same-Origin/Cross-Origin Frames**: Third-party payment widgets (Stripe, 3DS) and embedded editors live in `<iframe>` elements. Playwright's `frameLocator()` pierces both same-origin and cross-origin iframes with full auto-waiting.

---

## 1. Sharing Credentials Across Multiple Tabs (`context.newPage()`)

Because `Page` instances inside a `BrowserContext` share cookies and `localStorage`, you can open additional tabs directly with `context.newPage()` without re-authenticating:

```ts
import { test, expect } from '@playwright/test';

test('second tab inherits authenticated session automatically', async ({ context, page }) => {
  await page.goto('/dashboard');
  await expect(page.getByTestId('user-menu')).toBeVisible();

  // Open a second tab in the SAME BrowserContext
  const secondTab = await context.newPage();
  await secondTab.goto('/settings/security');

  // Already logged in — no redirect to /login
  await expect(secondTab).toHaveURL(/\/settings\/security/);
  await expect(secondTab.getByRole('heading', { name: 'Security Settings' })).toBeVisible();

  // Inspect all open tabs in this context
  expect(context.pages()).toHaveLength(2);
});
```

---

## 2. Race-Free Handling of `target="_blank"` Tabs & OAuth/SSO Popups

Playwright exposes two complementary events for newly spawned pages:
- **`context.waitForEvent('page')`**: Fires for **any** new tab or popup opened in the context (works for both `target="_blank"` links and `window.open()`).
- **`page.waitForEvent('popup')`**: Fires specifically when *that* `page` opens a popup window (`window.open()` or `target="_blank"` with `opener`).

### Pattern A: Catching a `target="_blank"` Tab

```ts
import { test, expect, type Page } from '@playwright/test';

test('opens transaction receipt in a new tab without race conditions', async ({ context, page }) => {
  await page.goto('/transactions');

  // Register listener BEFORE clicking, wrapped in Promise.all
  const [receiptTab]: [Page, void] = await Promise.all([
    context.waitForEvent('page'),
    page.getByRole('link', { name: 'View Explorer Receipt' }).click(),
  ]);

  await receiptTab.waitForLoadState('domcontentloaded');
  await expect(receiptTab).toHaveURL(/\/explorer\/tx\/[a-f0-9]+/);
  await expect(receiptTab.getByTestId('tx-status')).toHaveText('Confirmed');

  // Return focus to the original tab
  await page.bringToFront();
  await expect(page.getByRole('heading', { name: 'Transactions' })).toBeVisible();
});
```

### Pattern B: Driving an OAuth / SSO Popup Window

OAuth flows (Google, GitHub, Auth0, hardware bridge popups like Trezor Connect) open a child popup, complete authentication there, send a `postMessage` back to `window.opener`, and close themselves.

```ts
import { test, expect } from '@playwright/test';

test('completes OAuth popup login and updates parent window', async ({ page }) => {
  await page.goto('/login');

  // Wait for the popup event specifically tied to this opener page
  const popupPromise = page.waitForEvent('popup');
  await page.getByRole('button', { name: 'Continue with SSO' }).click();
  const ssoPopup = await popupPromise;

  await ssoPopup.waitForLoadState();
  await ssoPopup.getByLabel('Corporate Email').fill('sdet@corp.example.com');
  await ssoPopup.getByLabel('Password').fill('sso-secret');

  // Wait for the popup to close automatically after posting credentials back
  const popupClosedPromise = ssoPopup.waitForEvent('close');
  await ssoPopup.getByRole('button', { name: 'Authorize' }).click();
  await popupClosedPromise;

  // Parent window receives token and navigates to dashboard
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByTestId('session-badge')).toHaveText('SSO Verified');
});
```

> **TypeScript Tip**: Prefer `Promise.all([context.waitForEvent('page'), trigger.click()])` over creating a dangling `const p = page.waitForEvent('popup')` when the click itself could throw — `Promise.all` ensures unhandled promise rejections never leak if the click fails before the popup opens.

---

## 3. Testing Cross-Tab State Sync (`storage` Event & `BroadcastChannel`)

Security-critical apps (banking, SaaS workspaces, crypto wallets) must synchronize state across all open tabs:
- **Global Logout**: Logging out in Tab 1 must immediately log out Tab 2 so sensitive data is never left on screen.
- **Wallet Lock / Account Switch**: Locking the vault in Tab 1 must lock Tab 2 via `BroadcastChannel`.

```ts
import { test, expect } from '@playwright/test';

test('logging out in Tab 1 immediately logs out Tab 2 via BroadcastChannel / storage event', async ({
  context,
  page: tab1,
}) => {
  await tab1.goto('/portfolio');
  await expect(tab1.getByTestId('total-balance')).toBeVisible();

  // Open Tab 2 in the same context (shares auth + BroadcastChannel)
  const tab2 = await context.newPage();
  await tab2.goto('/portfolio/activity');
  await expect(tab2.getByRole('heading', { name: 'Activity' })).toBeVisible();

  // Trigger logout from Tab 1
  await tab1.bringToFront();
  await tab1.getByRole('button', { name: 'Sign Out' }).click();

  // Assert BOTH tabs redirect to /login without manual reload
  await Promise.all([
    expect(tab1).toHaveURL(/\/login/),
    expect(tab2).toHaveURL(/\/login/),
  ]);
});
```

### Verifying `BroadcastChannel` Messages Directly

If you want to verify the exact payload published on a `BroadcastChannel` across tabs, attach a listener in Tab 2 via `page.evaluate()`:

```ts
test('publishes structured lock event on BroadcastChannel', async ({ context, page: tab1 }) => {
  await tab1.goto('/wallet');
  const tab2 = await context.newPage();
  await tab2.goto('/wallet');

  // Listen for the next BroadcastChannel message in Tab 2
  const messagePromise = tab2.evaluate(
    () =>
      new Promise<{ type: string; reason: string }>((resolve) => {
        const channel = new BroadcastChannel('wallet-session');
        channel.onmessage = (event) => {
          channel.close();
          resolve(event.data as { type: string; reason: string });
        };
      })
  );

  await tab1.getByRole('button', { name: 'Lock Wallet' }).click();

  const payload = await messagePromise;
  expect(payload).toEqual({ type: 'SESSION_LOCKED', reason: 'USER_ACTION' });
});
```

---

## 4. Working with Nested Iframes (`frameLocator`)

Never use the legacy `page.frame()` handle unless you explicitly need frame-level navigation events. **`page.frameLocator()`** is lazy, resilient to iframe reloads/re-mounts, and supports full auto-waiting and chaining for nested iframes (e.g., a Checkout iframe hosting a 3-D Secure challenge iframe).

```ts
import { test, expect } from '@playwright/test';

test('completes payment inside nested Stripe + 3DS iframes', async ({ page }) => {
  await page.goto('/checkout');

  // Outer payment widget iframe
  const paymentFrame = page.frameLocator('iframe[title="Secure Payment Form"]');
  await paymentFrame.getByLabel('Card number').fill('4242 4242 4242 4242');
  await paymentFrame.getByLabel('Expiration').fill('12/30');
  await paymentFrame.getByLabel('CVC').fill('123');

  await page.getByRole('button', { name: 'Pay $49.00' }).click();

  // Nested 3DS verification iframe inside the payment iframe
  const challengeFrame = paymentFrame.frameLocator('iframe[name="acs-challenge"]');
  await challengeFrame.getByLabel('One-time code').fill('123456');
  await challengeFrame.getByRole('button', { name: 'Confirm' }).click();

  // Back in the main document
  await expect(page.getByRole('heading', { name: 'Order Confirmed' })).toBeVisible();
});
```

> **Wait-Free Composition**: Notice that `paymentFrame` and `challengeFrame` are `FrameLocator` objects — not resolved element handles. You can even pass them into a Component Object constructor (from Section 1.1) so your Payment Component encapsulates all iframe selectors cleanly!

---

## Hands-on Exercise

**Scenario**: Build a typed helper `openAndVerifyPopup(context, triggerAction, expectedUrlPattern)` in TypeScript that:
1. Accepts a `BrowserContext`, an async trigger callback `() => Promise<void>`, and a `RegExp` URL pattern.
2. Uses `Promise.all()` to catch the newly opened `Page` race-free.
3. Waits for `domcontentloaded`, asserts the URL matches `expectedUrlPattern`, and returns the `Promise<Page>` so the caller can interact with or close it.
4. Demonstrates using it in a test that opens a `target="_blank"` billing portal tab, checks that the user is already authenticated inside it, and closes the tab.

::: details Solution
```ts
import { test, expect, type BrowserContext, type Page } from '@playwright/test';

async function openAndVerifyPopup(
  context: BrowserContext,
  triggerAction: () => Promise<void>,
  expectedUrlPattern: RegExp
): Promise<Page> {
  const [newPage] = await Promise.all([
    context.waitForEvent('page'),
    triggerAction(),
  ]);

  await newPage.waitForLoadState('domcontentloaded');
  await expect(newPage).toHaveURL(expectedUrlPattern);
  return newPage;
}

test('opens authenticated billing portal in a new tab', async ({ context, page }) => {
  await page.goto('/account');

  const billingTab = await openAndVerifyPopup(
    context,
    () => page.getByRole('link', { name: 'Open Billing Portal' }).click(),
    /\/billing\/invoices/
  );

  // Shared BrowserContext guarantees the new tab is already authenticated
  await expect(billingTab.getByRole('heading', { name: 'Invoices' })).toBeVisible();
  await billingTab.close();

  // Original tab remains intact
  await expect(page).toHaveURL(/\/account/);
});
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Pages, Multiple Tabs & Popups](https://playwright.dev/docs/pages)
- [Playwright Docs — Frames & `frameLocator()`](https://playwright.dev/docs/frames)
- [MDN — Broadcast Channel API](https://developer.mozilla.org/en-US/docs/Web/API/Broadcast_Channel_API)
- [MDN — Window `storage` Event](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event)
- [Checkly Learn Playwright — Multi-Tab & Popup Handling](https://www.checklyhq.com/learn/playwright/)

---

**Next**: [2.4 Electron Apps, Emulation & CDP Sessions](./04-desktop-electron-and-emulation) · **Practice**: [Section 2 Topic Tests & Q&A](./tests-and-qa)
