---
description: "Performance optimization and speed engineering for Playwright TypeScript suites: profiling E2E latency, API seeding over UI setup, selective asset/analytics blocking via page.route(), replacing networkidle and waitForTimeout(), artifact cost tuning, webServer reuse, and worker-scoped fixtures."
---

# 3.2 Performance Optimization & Speed Engineering

> **Goal**: Cut E2E suite execution time by 50–80% without sacrificing test coverage or stability — by measuring where time is actually spent, shifting setup from UI to API, blocking third-party noise, eliminating slow wait anti-patterns, and tuning artifact overhead.

---

## Good to Know (Prerequisites)

Before optimizing Playwright execution speed, understand where wall-clock milliseconds go:

- **Playwright Test Lifecycle Timing**: Total `testInfo.duration` includes **test-scoped fixture setup + `beforeEach` + test body + `afterEach` + test-scoped fixture teardown** (plus artifact flushing like traces/videos). Worker-scoped fixture setup is amortized across every test that worker executes.
- **Browser Navigation Lifecycle Events**:
  - `domcontentloaded`: HTML parsed and deferred scripts executed (fast).
  - `load`: Stylesheets, images, and subframes finished loading (default for `page.goto()`).
  - `networkidle`: Zero network connections for **500 ms straight** (discouraged by Playwright—slow and fragile on modern SPAs with polling, analytics beacons, or SSE/WebSockets).
- **Artifact I/O Overhead**: Continuous trace recording (`trace: 'on'`) captures DOM snapshots, network payloads, and screenshots on every single action. Always-on video (`video: 'on'`) runs FFmpeg encoding per browser context. On CPU-constrained CI runners, recording everything on passing tests can add **20–40% execution overhead**.

---

## 1. Profile First: Where Does E2E Time Actually Go?

Never optimize blindly. Measure the breakdown across your suite first using `testInfo.duration` and lightweight phase markers.

Typical breakdown of an unoptimized 20-second Playwright test:
- **40%** — Logging in and creating prerequisite data through the UI.
- **25%** — Waiting on `networkidle`, hardcoded `waitForTimeout()`, or slow third-party scripts (Segment, Intercom, Hotjar, fonts).
- **20%** — Repeated browser/auth/database setup that could be worker-scoped.
- **15%** — Actual feature interaction and assertions under test.

### Profiling Fixture with `testInfo.duration` and Phase Budgets

```typescript
// fixtures/perf-profiler.ts
import { test as base } from '@playwright/test';

interface PerfTracker {
  measure<T>(label: string, fn: () => Promise<T>): Promise<T>;
}

type PerfFixtures = {
  perf: PerfTracker;
};

const SLOW_TEST_BUDGET_MS = 10_000;

export const test = base.extend<PerfFixtures>({
  perf: [
    async ({}, use, testInfo) => {
      const phases: Array<{ label: string; durationMs: number }> = [];

      const tracker: PerfTracker = {
        async measure<T>(label: string, fn: () => Promise<T>): Promise<T> {
          const start = performance.now();
          try {
            return await fn();
          } finally {
            phases.push({ label, durationMs: Math.round(performance.now() - start) });
          }
        },
      };

      await use(tracker);

      // Attach timing breakdown when a test exceeds its performance budget
      if (testInfo.duration > SLOW_TEST_BUDGET_MS) {
        testInfo.annotations.push({
          type: 'perf-warning',
          description: `Exceeded ${SLOW_TEST_BUDGET_MS}ms budget (${testInfo.duration}ms)`,
        });

        await testInfo.attach('perf-breakdown.json', {
          body: JSON.stringify(
            {
              title: testInfo.title,
              totalDurationMs: testInfo.duration,
              phases,
            },
            null,
            2,
          ),
          contentType: 'application/json',
        });
      }
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
```

---

## 2. Replace UI Login & UI Setup with Direct API Seeding

UI tests should test the **UI of the feature under test**—not re-test the login form and "Create Workspace" wizard 150 times.

Instead, keep **one** dedicated spec for the login UI, and use `APIRequestContext` for every other test's setup.

### Before (Slow UI Setup: ~7–10 seconds before the assertion even starts)

```typescript
// ❌ Anti-pattern: clicking through login + creation forms on every test
test('cancels an existing order (slow)', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill('buyer@lab.local');
  await page.getByLabel('Password').fill('Secret123!');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'New Order' }).click();
  await page.getByLabel('SKU').fill('WIDGET-42');
  await page.getByRole('button', { name: 'Submit Order' }).click();
  // ...finally tests cancellation
});
```

### After (Direct API Seeding + Pre-Authenticated Context: ~1.2 seconds)

```typescript
// ✅ Fast: seed prerequisites via APIRequestContext, then jump straight to the target URL
import { test, expect } from '@playwright/test';

interface CreatedOrder {
  id: string;
  status: 'pending' | 'cancelled';
}

test('cancels an existing order (fast)', async ({ page, request }) => {
  // 1. Seed order directly via backend API (~40ms)
  const createRes = await request.post('/api/orders', {
    data: { sku: 'WIDGET-42', quantity: 2 },
  });
  expect(createRes.ok()).toBe(true);
  const order = (await createRes.json()) as CreatedOrder;

  // 2. Navigate directly to the order detail page (domcontentloaded is faster than load)
  await page.goto(`/orders/${order.id}`, { waitUntil: 'domcontentloaded' });

  // 3. Test the actual UI behavior
  await page.getByRole('button', { name: 'Cancel Order' }).click();
  await page.getByRole('button', { name: 'Confirm Cancellation' }).click();

  await expect(page.getByTestId('order-status')).toHaveText('Cancelled');
});
```

---

## 3. Selective Asset & Third-Party Analytics Blocking via `page.route()`

Production web apps often load third-party analytics, chat widgets, A/B testing scripts, and marketing pixels (Google Analytics, Segment, Intercom, Sentry, Hotjar). In E2E runs, these external domains:
- Add 1–3 seconds of network latency per navigation.
- Trigger rate limits or random external timeouts that fail your CI build.
- Poll continuously in the background, keeping the main thread busy.

Use a reusable `auto` fixture with `page.route()` to abort non-essential third-party hosts **while keeping first-party assets and CSS intact** (blocking CSS/layout assets can break visibility/bounding-box checks!).

```typescript
// fixtures/block-third-party.ts
import { test as base } from '@playwright/test';

const BLOCKED_HOST_PATTERNS: readonly RegExp[] = [
  /google-analytics\.com/i,
  /googletagmanager\.com/i,
  /segment\.(io|com)/i,
  /hotjar\.com/i,
  /intercom\.(io|com)/i,
  /sentry\.io/i,
  /doubleclick\.net/i,
];

// Optional: block heavy decorative media/fonts ONLY if visual regression is not being tested
const BLOCKED_RESOURCE_TYPES = new Set<string>(['media']);

export const test = base.extend<{ blockThirdPartyNoise: void }>({
  blockThirdPartyNoise: [
    async ({ page }, use) => {
      await page.route('**/*', async (route) => {
        const request = route.request();
        const url = request.url();

        const isBlockedHost = BLOCKED_HOST_PATTERNS.some((pattern) => pattern.test(url));
        if (isBlockedHost || BLOCKED_RESOURCE_TYPES.has(request.resourceType())) {
          await route.abort('blockedbyclient');
          return;
        }

        await route.continue();
      });

      await use();
    },
    { auto: true },
  ],
});
```

> [!TIP]
> **Never block `stylesheet` or `script` from your own origin**—Playwright's actionability checks rely on computed styles (`display`, `visibility`, `pointer-events`, bounding boxes). Block only third-party trackers, ads, chat widgets, and heavy video/audio streams.

---

## 4. Why `networkidle` and `waitForTimeout()` Destroy Speed & Stability

Two lines of code account for more slow, flaky E2E suites than almost anything else:

1. **`await page.goto('/dashboard', { waitUntil: 'networkidle' })`**:
   - Guarantees a **minimum 500 ms tax on every single navigation** even when the page is already interactive.
   - Fails or hangs indefinitely if your app uses WebSockets, Server-Sent Events, polling intervals, or background telemetry.
2. **`await page.waitForTimeout(3000)`**:
   - Always wastes the full 3,000 ms on fast runs, and still flakes whenever CI takes 3,200 ms.

### Exact Replacements

```typescript
// ❌ Slow & brittle
await page.goto('/dashboard', { waitUntil: 'networkidle' });
await page.getByRole('button', { name: 'Refresh' }).click();
await page.waitForTimeout(2000);
const text = await page.getByTestId('revenue-total').textContent();
expect(text).toContain('$');

// ✅ Fast & deterministic: domcontentloaded + explicit response/web-first assertion
await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });
await expect(page.getByTestId('revenue-total')).toBeVisible();

// Pair UI action with the exact network response it triggers
const refreshPromise = page.waitForResponse(
  (res) => res.url().includes('/api/dashboard/metrics') && res.status() === 200,
);
await page.getByRole('button', { name: 'Refresh' }).click();
await refreshPromise;

// Web-first assertion auto-retries immediately as soon as DOM updates (0ms wasted)
await expect(page.getByTestId('revenue-total')).toContainText('$');
```

---

## 5. Tuning Artifact Recording Costs & `webServer.reuseExistingServer`

Recording traces, videos, and screenshots for **passing** tests burns CPU, disk I/O, and CI artifact upload time. Configure Playwright to capture rich diagnostics **only when something goes wrong**.

| Artifact Option | Cost on Passing Tests | Recommended CI Setting | Why |
| :--- | :--- | :--- | :--- |
| `trace` | High (DOM snapshots + network on every step) | `'on-first-retry'` | Zero overhead on passing tests; full trace captured on retry #1 |
| `video` | Very High (continuous FFmpeg encoding) | `'retain-on-failure'` or `'off'` | Prefer Trace Viewer over video; if video is required, never keep passing videos |
| `screenshot` | Low–Medium | `'only-on-failure'` | Instant visual snapshot at failure point with minimal overhead |

### Production `playwright.config.ts` Speed Profile

```typescript
// playwright.config.ts
import { defineConfig, devices } from '@playwright/test';

const isCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  retries: isCI ? 2 : 0,
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },

  use: {
    baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3000',
    // Fast, low-overhead diagnostics: zero trace/screenshot cost on passing runs
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
    video: isCI ? 'retain-on-failure' : 'off',
  },

  webServer: {
    command: isCI ? 'npm run build && npm run start' : 'npm run dev',
    url: 'http://127.0.0.1:3000/health',
    // Local DX: reuse your already-running dev server instead of cold-booting every run
    // CI determinism: always start a fresh server process
    reuseExistingServer: !isCI,
    timeout: 60_000,
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
```

---

## 6. Amortizing Expensive Setup with Worker-Scoped Fixtures

Any setup that takes 500 ms–2 s per test (minting JWTs, creating an authenticated `APIRequestContext`, seeding static catalog fixtures, or initializing a GraphQL client) should be hoisted from test scope to **worker scope** (`{ scope: 'worker' }`).

If a worker runs 25 tests:
- **Test-scoped setup (800 ms)**: `25 × 800 ms = 20,000 ms` wasted per worker.
- **Worker-scoped setup (800 ms)**: `1 × 800 ms = 800 ms` total (**96% reduction**).

```typescript
// fixtures/worker-api-client.ts
import { test as base, type APIRequestContext } from '@playwright/test';

type WorkerFixtures = {
  authedApi: APIRequestContext;
};

export const test = base.extend<Record<string, never>, WorkerFixtures>({
  authedApi: [
    async ({ playwright }, use, workerInfo) => {
      const loginContext = await playwright.request.newContext({
        baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3000',
      });

      const res = await loginContext.post('/api/auth/login', {
        data: {
          email: `worker-${workerInfo.parallelIndex}@lab.local`,
          password: process.env.TEST_USER_PASSWORD ?? 'Password123!',
        },
      });
      if (!res.ok()) {
        throw new Error(`Worker auth failed: ${res.status()}`);
      }

      const { accessToken } = (await res.json()) as { accessToken: string };
      await loginContext.dispose();

      // Reused across ALL tests executed by this worker process
      const authedApi = await playwright.request.newContext({
        baseURL: process.env.BASE_URL ?? 'http://127.0.0.1:3000',
        extraHTTPHeaders: {
          Authorization: `Bearer ${accessToken}`,
        },
      });

      await use(authedApi);
      await authedApi.dispose();
    },
    { scope: 'worker' },
  ],
});
```

> [!NOTE]
> **Checkly & Synthetic Monitoring Mindset**: Speed engineering isn't just for CI. When you reuse Playwright scripts as continuous production monitors (e.g., via [Checkly](https://www.checklyhq.com/learn/playwright/)), blocking third-party trackers, avoiding `networkidle`, and asserting tight `testInfo.duration` budgets directly lowers execution cost and catches real user-facing latency regressions early.

---

## Hands-on Exercise

**Scenario**: You inherited a slow spec that:
1. Logs in through the UI on every test.
2. Uses `page.goto('/products', { waitUntil: 'networkidle' })`.
3. Sleeps with `await page.waitForTimeout(2500)` after clicking "Create Product".
4. Loads external analytics scripts (`analytics.example-tracker.com`) that occasionally time out in CI.

Refactor this into a fast, deterministic Playwright setup by writing:
1. An `auto` fixture that aborts requests to `analytics.example-tracker.com` and logs a warning annotation if `testInfo.duration > 5000`.
2. A refactored `test('archives a product', ...)` that seeds the product via `request.post('/api/products')`, navigates with `waitUntil: 'domcontentloaded'`, clicks "Archive", waits for the `DELETE /api/products/:id` (or `PATCH`) response, and verifies the UI badge with a web-first assertion.

::: details Solution
```typescript
// fixtures/fast-suite.ts
import { test as base, expect } from '@playwright/test';

const BUDGET_MS = 5_000;

export const test = base.extend<{ speedGuard: void }>({
  speedGuard: [
    async ({ page }, use, testInfo) => {
      // Block flaky third-party tracker
      await page.route(/analytics\.example-tracker\.com/i, (route) =>
        route.abort('blockedbyclient'),
      );

      await use();

      if (testInfo.duration > BUDGET_MS) {
        testInfo.annotations.push({
          type: 'slow-test',
          description: `Took ${testInfo.duration}ms (budget: ${BUDGET_MS}ms)`,
        });
      }
    },
    { auto: true },
  ],
});

export { expect };
```

```typescript
// tests/products.spec.ts
import { test, expect } from '../fixtures/fast-suite';

interface Product {
  id: string;
  name: string;
}

test('archives a product without UI setup or hardcoded sleeps', async ({ page, request }) => {
  // 1. Seed via API instead of clicking through creation forms
  const createRes = await request.post('/api/products', {
    data: { name: `Fast Widget ${Date.now()}`, priceCents: 1999 },
  });
  expect(createRes.ok()).toBe(true);
  const product = (await createRes.json()) as Product;

  // 2. Navigate with domcontentloaded instead of networkidle
  await page.goto(`/products/${product.id}`, { waitUntil: 'domcontentloaded' });

  // 3. Synchronize on the exact API mutation instead of waitForTimeout()
  const archiveResponse = page.waitForResponse(
    (res) =>
      res.url().endsWith(`/api/products/${product.id}/archive`) &&
      res.request().method() === 'POST' &&
      res.status() === 200,
  );

  await page.getByRole('button', { name: 'Archive Product' }).click();
  await archiveResponse;

  // 4. Web-first assertion
  await expect(page.getByTestId('product-status-badge')).toHaveText('Archived');
});
```
:::

---

## Sources & Further Reading

- [Playwright Docs: Best Practices](https://playwright.dev/docs/best-practices)
- [Playwright Docs: Network Interception (`page.route`)](https://playwright.dev/docs/network)
- [Playwright Docs: Trace Viewer & Configuration](https://playwright.dev/docs/trace-viewer-intro)
- [Playwright Docs: Web Server (`reuseExistingServer`)](https://playwright.dev/docs/test-webserver)
- [Checkly Learn Playwright: Speeding Up & Optimizing Playwright Scripts](https://www.checklyhq.com/learn/playwright/)

---

## Next Steps

- **Test Your Understanding**: [Section 3 Topic Tests & Q&A](./tests-and-qa)
- **Next Topic**: [3.3 Reporters, Custom TS Reporters & Trace Artifacts](./03-reporters-and-artifacts)
