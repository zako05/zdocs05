---
description: "Section 3 Topic Tests & Q&A for Playwright for SDETs (TypeScript): 9 targeted architecture questions and TypeScript coding drills covering workers, parallelism, performance engineering, custom reporters, and trace artifacts."
---

# Section 3: Topic Tests & Q&A

> **How to use this page**: Answer each question or write the TypeScript snippet from scratch before expanding the collapsible solution. Every topic (3.1–3.3) has 3 targeted drills.

---

## Topic 3.1 — Workers, Parallelism & Data Isolation

### Q3.1.1 — `workerIndex` vs `parallelIndex` on Worker Restart

A suite runs with `workers: 4` and `retries: 2`. You have an array of 4 pre-seeded test users: `USERS[0]` through `USERS[3]`. Halfway through the run, 2 tests fail and retry, and suddenly a third test crashes with `TypeError: Cannot read properties of undefined (reading 'email')`.

**Why did this happen, and how do you fix it?**

::: details Answer
**Root Cause**: The fixture indexed into `USERS` using `workerInfo.workerIndex` instead of `workerInfo.parallelIndex`.

Whenever a test fails, Playwright **terminates that OS worker process** and spawns a clean replacement. `workerIndex` monotonically increments on every newly spawned process (`0, 1, 2, 3, 4, 5...`), so after restarts `workerIndex` reaches `4` and `USERS[4]` is `undefined`.

**Fix**: Always index fixed-size pools by `workerInfo.parallelIndex`, which is strictly bounded to `0 .. workers - 1` and reused by replacement workers:

```typescript
const user = USERS[workerInfo.parallelIndex];
if (!user) {
  throw new Error(`No user configured for parallelIndex=${workerInfo.parallelIndex}`);
}
```
:::

---

### Q3.1.2 — Why Shared In-Memory State Fails Across Workers

An SDET writes a helper module `let cachedAuthToken: string | null = null;` expecting the first test to populate `cachedAuthToken` so the other 3 workers skip logging in. In CI with `workers: 4`, every worker still logs in independently.

**Explain why at the Node.js runtime level, and name the idiomatic Playwright pattern to reuse auth per worker.**

::: details Answer
Playwright runs each worker as a **separate OS child process** (via `child_process.fork()`), not as threads sharing memory. Each worker has its own V8 isolate and module cache, so mutating `cachedAuthToken` in Worker 0 is invisible to Workers 1–3.

**Idiomatic Playwright Patterns**:
1. **Worker-scoped fixture (`{ scope: 'worker' }`)**: Authenticates once per worker process (keyed by `workerInfo.parallelIndex`) and shares the token / `APIRequestContext` across all tests executed by that worker.
2. **Setup project + `storageState` file on disk**: Authenticates once before dependent projects start and persists cookies/localStorage to a JSON file read by all workers.
:::

---

### Q3.1.3 — Coding Drill: Safe Dynamic Worker Sizing + `serial` Override

Write a `playwright.config.ts` snippet that:
- Sets `fullyParallel: true`.
- Uses `2` workers on CI (`process.env.CI`), or `50%` of logical CPUs locally, unless `PW_WORKERS` env var is set to a positive integer.
- Then show how to configure a single `test.describe` block inside a spec file to run its tests sequentially (`serial`) with `retries: 1`.

::: details Solution
```typescript
// playwright.config.ts
import { defineConfig } from '@playwright/test';

function getWorkers(): number | string {
  const override = process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : undefined;
  if (override && Number.isInteger(override) && override > 0) {
    return override;
  }
  return process.env.CI ? 2 : '50%';
}

export default defineConfig({
  fullyParallel: true,
  workers: getWorkers(),
});
```

```typescript
// tests/ordered-migration.spec.ts
import { test } from '@playwright/test';

test.describe('Ordered migration flow', () => {
  test.describe.configure({ mode: 'serial', retries: 1 });

  test('step 1: initialize migration', async ({ request }) => {
    // ...
  });

  test('step 2: verify migrated state', async ({ page }) => {
    // ...
  });
});
```
:::

---

## Topic 3.2 — Performance Optimization & Speed Engineering

### Q3.2.1 — Why `waitUntil: 'networkidle'` Is an Anti-Pattern

Your team replaced `waitForTimeout(3000)` with `await page.goto('/app', { waitUntil: 'networkidle' })`. Now tests are still slow and intermittently time out after 30s on the dashboard page.

**Give two technical reasons why `networkidle` causes both slowness and timeouts, and provide the recommended replacement.**

::: details Answer
1. **Guaranteed 500 ms tax**: `networkidle` only resolves after **500 ms with zero active network connections**, adding half a second of dead wait to every navigation even when the UI is already interactive.
2. **Hangs on live traffic**: Modern SPAs frequently maintain long-lived connections (SSE, polling intervals, analytics beacons, feature-flag refreshes) that prevent the network from ever staying idle for 500 ms, causing 30s navigation timeouts.

**Replacement**: Navigate with `waitUntil: 'domcontentloaded'` (or default `load`) and synchronize on a concrete UI readiness locator or specific `page.waitForResponse(...)`:

```typescript
await page.goto('/app', { waitUntil: 'domcontentloaded' });
await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
```
:::

---

### Q3.2.2 — Artifact Overhead & `webServer.reuseExistingServer`

Compare the performance impact of:
- `trace: 'on'` vs `trace: 'on-first-retry'`
- `video: 'on'` vs `video: 'retain-on-failure'` vs `video: 'off'`
- `webServer.reuseExistingServer: !process.env.CI`

Why is `reuseExistingServer: true` dangerous in CI?

::: details Answer
- **`trace: 'on'` vs `'on-first-retry'`**: `'on'` captures DOM snapshots and network events on every action of every passing test, adding heavy CPU/disk overhead. `'on-first-retry'` costs **zero** on passing tests while still giving a full forensic trace whenever a test fails and retries.
- **`video: 'on'` vs `'retain-on-failure'` vs `'off'`**: Both `'on'` and `'retain-on-failure'` still encode video during test execution (FFmpeg CPU cost); `'retain-on-failure'` only saves disk/upload space by deleting passing videos. For maximum speed, use `video: 'off'` and rely on Trace Viewer (`trace: 'on-first-retry'`) + `screenshot: 'only-on-failure'`.
- **`reuseExistingServer` in CI**: Locally, `reuseExistingServer: true` skips cold-booting your dev server on every run. In CI, you want `reuseExistingServer: false` so Playwright guarantees it starts a clean server built from the exact commit under test rather than silently attaching to a stale background process.
:::

---

### Q3.2.3 — Coding Drill: Selective Analytics Blocking + `testInfo.duration` Guard

Write an `auto` Playwright TypeScript fixture `networkAndPerfGuard` that:
1. Aborts all requests whose hostname matches `googletagmanager.com` or `segment.io` using `page.route()`.
2. Allows all other requests through untouched.
3. After `await use()`, checks `testInfo.duration`; if it exceeds `8000` ms, adds a `testInfo.annotations` entry of type `'perf-budget'`.

::: details Solution
```typescript
// fixtures/network-and-perf-guard.ts
import { test as base } from '@playwright/test';

const TRACKER_REGEX = /(googletagmanager\.com|segment\.io)/i;
const MAX_DURATION_MS = 8_000;

export const test = base.extend<{ networkAndPerfGuard: void }>({
  networkAndPerfGuard: [
    async ({ page }, use, testInfo) => {
      await page.route(TRACKER_REGEX, (route) => route.abort('blockedbyclient'));

      await use();

      if (testInfo.duration > MAX_DURATION_MS) {
        testInfo.annotations.push({
          type: 'perf-budget',
          description: `Test took ${testInfo.duration}ms (limit: ${MAX_DURATION_MS}ms)`,
        });
      }
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
```
:::

---

## Topic 3.3 — Reporters, Custom TS Reporters & Trace Artifacts

### Q3.3.1 — Sharded Blob Reports & `merge-reports`

You run Playwright across 4 GitHub Actions matrix jobs with `--shard=1/4` through `--shard=4/4`.

1. Which built-in reporter must each shard use so results can be combined later?
2. What exact CLI command merges the downloaded shard archives from `./all-blob-reports` into a single HTML report?
3. How do you run a **custom TypeScript reporter** against the merged results of all 4 shards?

::: details Answer
1. Each shard must use the **`blob`** reporter (`--reporter=blob` or `['blob']` in `playwright.config.ts`).
2. CLI command:
   ```bash
   npx playwright merge-reports --reporter=html ./all-blob-reports
   ```
3. Pass a merge config file (`--config=merge.config.ts`) that lists both `html` and your custom TypeScript reporter in its `reporter` array:
   ```bash
   npx playwright merge-reports --config=merge.config.ts ./all-blob-reports
   ```
:::

---

### Q3.3.2 — Classifying Flaky Tests Inside a Custom `Reporter`

In a custom TypeScript `Reporter`, `onTestEnd(test, result)` is called **twice** for a test that fails on attempt 0 and passes on retry 1.

If you naively increment `failedCount++` whenever `result.status === 'failed'`, your final report will miscount that flaky test as a failure. How should you accurately classify `passed`, `failed`, and `flaky` tests across retries?

::: details Answer
Store the latest entry per `test.id` inside a `Map<string, ...>` and read **`test.outcome()`** instead of `result.status`:

- `'expected'` → passed on the first attempt (or matched `test.fail()`).
- `'flaky'` → failed initially, then passed on a retry.
- `'unexpected'` → failed all attempts.
- `'skipped'` → skipped.

Because `Map.set(test.id, ...)` overwrites attempt 0 with attempt 1, `onEnd()` sees each unique test exactly once with its true final `test.outcome()`.
:::

---

### Q3.3.3 — Coding Drill: Custom JSON Attachment on Failure + CLI Trace Inspection

1. Write a short `afterEach` hook (or `auto` fixture) that attaches the current browser URL and `localStorage` snapshot as `client-state.json` via `testInfo.attach()` **only when the test fails**.
2. Write the exact CLI command to open a `trace.zip` file from `test-results/auth-login-chromium-retry1/trace.zip`.

::: details Solution
```typescript
// fixtures/client-state-attachment.ts
import { test as base } from '@playwright/test';

export const test = base.extend<{ attachClientStateOnFailure: void }>({
  attachClientStateOnFailure: [
    async ({ page }, use, testInfo) => {
      await use();

      if (testInfo.status !== testInfo.expectedStatus) {
        let localStorageDump: Record<string, string> = {};
        try {
          localStorageDump = await page.evaluate(() => ({ ...window.localStorage }));
        } catch {
          // Page may be closed or on an opaque origin (e.g., about:blank)
        }

        await testInfo.attach('client-state.json', {
          body: JSON.stringify(
            {
              url: page.url(),
              localStorage: localStorageDump,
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

CLI command to inspect the trace:
```bash
npx playwright show-trace test-results/auth-login-chromium-retry1/trace.zip
```
:::

---

## Navigation

- **Back to Section 3 Overview**: [Section 3: Workers, Parallelism, Performance & Reporting](./)
- **Review Topics**: [3.1 Workers & Parallelism](./01-workers-and-parallelism) · [3.2 Performance & Speed](./02-performance-and-speed) · [3.3 Reporters & Artifacts](./03-reporters-and-artifacts)
- **Next Section**: [Section 4: APIs — REST, GraphQL & WebSockets](../04-apis-rest-graphql-websockets/)
