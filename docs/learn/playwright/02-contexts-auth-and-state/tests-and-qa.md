---
description: "Section 2 Topic Tests & Q&A for Playwright (TypeScript) — 12 architectural questions and coding drills covering BrowserContext isolation, storageState/IndexedDB auth, multi-tab/popup sync, Electron, and CDP."
---

# Section 2: Topic Tests & Q&A

Use these 12 targeted Q&As and TypeScript coding drills to verify your mastery of **Section 2 (2.1–2.4)**. Attempt each question or code drill before opening the collapsible answer.

---

## Topic 2.1 — BrowserContext Isolation & Multi-User Tests

### Q1. Why should a multi-user test call `browser.newContext()` instead of `chromium.launch()`?

::: details Answer
- **`chromium.launch()`** spawns a brand-new OS browser process (~100–300 MB RAM, ~300–800 ms startup overhead).
- **`browser.newContext()`** creates an isolated, incognito-like profile inside the *existing* `Browser` process in ~5–15 ms with minimal memory overhead.
- Each `BrowserContext` already provides complete isolation of cookies, `localStorage`, `sessionStorage`, `IndexedDB`, HTTP cache, Service Workers, permissions, locale, and offline state — making a second `Browser` process completely unnecessary.
:::

### Q2. What happens if you call `await context.setOffline(true)` during a dual-user test where both users were accidentally created via `context.newPage()`?

::: details Answer
`context.setOffline(true)` applies at the **`BrowserContext`** level, so **both** pages go offline simultaneously — and worse, both pages share the exact same cookies and storage, so they aren't even isolated users!

To take User A offline while User B stays online, each user **must** have their own `BrowserContext` created via `browser.newContext()`.
:::

### Q3. Coding Drill: Write a leak-safe TypeScript helper `withIsolatedContext` that creates a `BrowserContext` with custom `BrowserContextOptions`, passes its `Page` to a callback, and guarantees `context.close()` even if the callback throws.

::: details Solution
```ts
import { type Browser, type BrowserContextOptions, type Page } from '@playwright/test';

export async function withIsolatedContext<T>(
  browser: Browser,
  options: BrowserContextOptions,
  fn: (page: Page) => Promise<T>
): Promise<T> {
  const context = await browser.newContext(options);
  try {
    const page = await context.newPage();
    return await fn(page);
  } finally {
    await context.close();
  }
}
```
:::

---

## Topic 2.2 — Authentication, `storageState`, `sessionStorage` & `IndexedDB`

### Q4. Why does sharing a single `storageState` user account across 8 parallel workers cause intermittent `401 Unauthorized` failures in CI? How do you fix it?

::: details Answer
When multiple parallel workers share one account:
1. Any test that logs out, revokes sessions, or rotates a single-use refresh token immediately invalidates the active session for all other workers.
2. Concurrent mutations (editing profile settings, deleting resources) collide across tests.

**Fix**: Use a **worker-scoped** fixture keyed by `workerInfo.parallelIndex` (`0 .. workers - 1`) so each parallel worker authenticates its own dedicated account (`worker-0`, `worker-1`, ...) via API (`request.post()`) and caches its own `.auth/worker-${parallelIndex}.json`.
:::

### Q5. Your SPA stores an `HttpOnly` cookie, a `localStorage` flag, a `sessionStorage` CSRF token, and wallet account data in `IndexedDB`. What does `context.storageState({ path })` capture by default, and what extra steps are required for the rest?

::: details Answer
- **Captured by default**: `HttpOnly` cookies (and regular cookies) + `localStorage` per origin.
- **`IndexedDB`**: *Not* captured by default — pass `{ path, indexedDB: true }` (Playwright 1.51+) or seed `IndexedDB` programmatically inside `page.evaluate()`.
- **`sessionStorage`**: *Never* captured by `storageState` because it is tab-scoped — snapshot it via `page.evaluate()` and restore it with `context.addInitScript()` before page scripts run.
:::

### Q6. Coding Drill: Write a TypeScript setup test that authenticates via `request.post('/api/auth/login')`, verifies HTTP `200`, and saves `storageState` (including `IndexedDB`) to `playwright/.auth/admin.json`.

::: details Solution
```ts
import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

const ADMIN_AUTH_PATH = path.resolve(__dirname, '../playwright/.auth/admin.json');

setup('authenticate admin via API', async ({ request }) => {
  const response = await request.post('/api/auth/login', {
    data: {
      email: process.env.ADMIN_EMAIL ?? 'admin@example.com',
      password: process.env.ADMIN_PASSWORD ?? 'admin-secret',
    },
  });

  expect(response.ok(), `Admin login failed with status ${response.status()}`).toBe(true);

  fs.mkdirSync(path.dirname(ADMIN_AUTH_PATH), { recursive: true });
  await request.storageState({ path: ADMIN_AUTH_PATH, indexedDB: true });
});
```
:::

---

## Topic 2.3 — Multi-Window, Tabs, Popups & Sharing Credentials

### Q7. Why is the following code flaky/racy, and how should it be rewritten?

```ts
await page.getByRole('link', { name: 'Open Docs' }).click();
const newTab = await context.waitForEvent('page');
```

::: details Answer
Clicking the link triggers the new tab asynchronously. The `page` event can fire and complete *before* `context.waitForEvent('page')` is registered on the next line, causing `waitForEvent` to hang until timeout.

**Fix**: Register the listener *before* clicking using `Promise.all()`:
```ts
const [newTab] = await Promise.all([
  context.waitForEvent('page'),
  page.getByRole('link', { name: 'Open Docs' }).click(),
]);
```
:::

### Q8. What is the difference between the `storage` event and `BroadcastChannel` when testing cross-tab logout synchronization?

::: details Answer
- **`storage` event**: Automatically fired by the browser on **all other tabs** of the same origin whenever one tab writes/removes a key in `localStorage`. It only carries string key/oldValue/newValue and does *not* fire on the originating tab.
- **`BroadcastChannel`**: An explicit pub/sub channel shared across all tabs, iframes, and Web Workers of the same origin that supports structured cloned objects (`{ type: 'LOGOUT', reason: 'EXPIRED' }`) without mutating `localStorage`.

Both work seamlessly across `Page` instances inside the same Playwright `BrowserContext`.
:::

### Q9. Coding Drill: Write a Playwright test snippet that fills a card number inside a nested iframe (`iframe[title="Checkout"]` → `iframe[name="card-field"]`) using `frameLocator()` and asserts the outer page's "Pay Now" button becomes enabled.

::: details Solution
```ts
import { test, expect } from '@playwright/test';

test('fills card input in nested iframe and enables Pay Now', async ({ page }) => {
  await page.goto('/checkout');

  const cardFrame = page
    .frameLocator('iframe[title="Checkout"]')
    .frameLocator('iframe[name="card-field"]');

  await cardFrame.getByLabel('Card number').fill('4242 4242 4242 4242');
  await expect(page.getByRole('button', { name: 'Pay Now' })).toBeEnabled();
});
```
:::

---

## Topic 2.4 — Electron Apps, Emulation & CDP Sessions

### Q10. In an Electron test using `_electron.launch()`, what is the difference between `electronApp.evaluate()` and `mainWindow.evaluate()`?

::: details Answer
- **`electronApp.evaluate(({ app, BrowserWindow, ipcMain }) => ...)`** executes inside Electron's **Node.js Main Process**, giving you access to native Electron modules (`app`, `BrowserWindow`, `dialog`, `ipcMain`, filesystem/OS APIs).
- **`mainWindow.evaluate(() => ...)`** executes inside the **Chromium Renderer Process** (the DOM/window context of that specific `BrowserWindow`), just like a normal web page.
:::

### Q11. Why do `context.newCDPSession(page)` tests fail on Firefox and WebKit, and how should you guard them in a cross-browser Playwright suite?

::: details Answer
The Chrome DevTools Protocol (`CDPSession`) is **Chromium-only** — Firefox and WebKit use different debugging protocols and do not support `context.newCDPSession()`.

Always guard CDP-dependent tests (network throttling, CPU throttling, virtual WebAuthn) with:
```ts
test.skip(browserName !== 'chromium', 'CDP sessions are Chromium-only');
```
Or tag them (e.g., `@chromium-only`) and run them only in your Chromium project.
:::

### Q12. Coding Drill: Write a TypeScript helper `withCpuThrottle(context, page, rate, fn)` that attaches a `CDPSession`, sets `Emulation.setCPUThrottlingRate` to `rate`, runs `fn()`, and guarantees resetting the rate to `1` and detaching the session in `finally`.

::: details Solution
```ts
import { type BrowserContext, type Page } from '@playwright/test';

export async function withCpuThrottle<T>(
  context: BrowserContext,
  page: Page,
  rate: number,
  fn: () => Promise<T>
): Promise<T> {
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate });

  try {
    return await fn();
  } finally {
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
  }
}
```
:::

---

**Back to**: [Section 2 Overview & Capstone](./) · **Next Section**: [Section 3: Workers, Parallelism, Performance & Reporting](/learn/playwright/03-parallelism-performance-reporting/)
