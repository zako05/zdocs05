---
description: "Deep dive into Playwright OS worker processes, fullyParallel vs file-level parallelism, serial/parallel describe modes, worker restarts on failure, workerIndex vs parallelIndex, CI worker sizing, and race-free per-worker data isolation in TypeScript."
---

# 3.1 Workers, Parallelism & Data Isolation

> **Goal**: Understand exactly how Playwright schedules tests across OS worker processes, why `workerIndex` and `parallelIndex` behave differently on retries, how to calculate optimal worker counts for local vs CI machines, and how to architect deterministic per-worker data isolation that eliminates parallel flakiness.

---

## Good to Know (Prerequisites)

Before tuning parallelism, keep these runtime fundamentals in mind:

- **Node.js OS Worker Processes vs `worker_threads`**: Playwright does **not** run workers in Node `worker_threads` sharing a single heap. Each Playwright worker is an **independent OS child process** spawned via `child_process.fork()`. Each worker has its own V8 isolate, memory space, module cache, environment variables, and dedicated browser instance(s). You cannot share in-memory JavaScript singletons (`let cache = {}`) across workers.
- **OS CPU Cores & RAM Budget**: Each worker typically drives at least one headless Chromium process (plus renderer/GPU/network sub-processes). A single Chromium instance commonly consumes **300–600 MB of RAM** and bursts **1–1.5 vCPUs** during heavy DOM hydration. Oversubscribing workers starves the CPU, causing artificial locator timeouts that look like app bugs.
- **Playwright Test Lifecycle**:
  1. Main orchestrator process discovers all tests and creates a work queue of test groups.
  2. Orchestrator spawns up to `workers` OS child processes.
  3. Inside a worker, **worker-scoped fixtures** initialize once; each test then gets fresh **test-scoped fixtures** (including a fresh `BrowserContext` and `Page`).
  4. If a test **fails**, Playwright **terminates that worker process** and spawns a clean replacement to guarantee no leaked state poisons subsequent tests.

---

## 1. How Playwright Parallelism Actually Works

By default (`fullyParallel: false`), Playwright runs **spec files in parallel**, while tests *inside* a single spec file run **sequentially** in the same worker.

When you enable `fullyParallel: true`, Playwright schedules **individual tests** across all available workers—even tests declared in the same file.

| Setting | Across Spec Files | Within a Single Spec File | Best Use Case |
| :--- | :--- | :--- | :--- |
| `fullyParallel: false` *(default)* | Parallel | Sequential (same worker) | Legacy suites where tests in a file share a mutable resource or ordered state |
| `fullyParallel: true` | Parallel | Parallel (any free worker) | Modern isolated suites aiming for minimum wall-clock time |
| `workers: 1` | Sequential | Sequential | Debugging race conditions or environments with a single un-isolatable hardware resource |

### Overriding Parallelism at File or `describe` Level

Even when your global config uses `fullyParallel: true`, you can control execution mode for specific suites using `test.describe.configure()`:

```typescript
// tests/billing-workflow.spec.ts
import { test, expect } from '@playwright/test';

// Force every test in this file to run in parallel (overrides fullyParallel: false)
test.describe.configure({ mode: 'parallel' });

test.describe('Independent invoice views', () => {
  test('renders monthly summary', async ({ page }) => {
    await page.goto('/billing/summary');
    await expect(page.getByRole('heading', { name: 'Monthly Summary' })).toBeVisible();
  });

  test('exports CSV report', async ({ page }) => {
    await page.goto('/billing/exports');
    await expect(page.getByRole('button', { name: 'Download CSV' })).toBeEnabled();
  });
});

// Use 'serial' ONLY for tightly coupled multi-step flows where step 2 depends on step 1
test.describe('Sequential subscription upgrade', () => {
  test.describe.configure({ mode: 'serial', retries: 2 });

  let subscriptionId = '';

  test('1. creates trial subscription', async ({ request }) => {
    const res = await request.post('/api/subscriptions', {
      data: { plan: 'pro-trial' },
    });
    expect(res.ok()).toBe(true);
    const body = (await res.json()) as { id: string };
    subscriptionId = body.id;
  });

  test('2. upgrades trial to annual billing', async ({ page }) => {
    await page.goto(`/billing/subscriptions/${subscriptionId}`);
    await page.getByRole('button', { name: 'Upgrade to Annual' }).click();
    await expect(page.getByText('Annual Plan Active')).toBeVisible();
  });
});
```

> [!WARNING]
> **Avoid `mode: 'serial'` unless truly required.** In `serial` mode, if test 1 fails, Playwright skips all remaining tests in that block and—if retries are enabled—re-runs the *entire* serial block from test 1. Prefer self-contained tests that seed their own state via API.

---

## 2. Worker Restarts on Failure: `workerIndex` vs `parallelIndex`

This is one of the most frequently misunderstood concepts in Playwright—and getting it wrong breaks per-worker account pools.

When a test fails, Playwright **kills that worker process** and spawns a brand-new OS process to prevent corrupted browser or fixture state from leaking into the next test.

Playwright exposes two indices on `testInfo` (and `workerInfo`):

| Property | Range | Behavior When a Worker Crashes / Restarts on Failure | Use For |
| :--- | :--- | :--- | :--- |
| `workerIndex` | `0, 1, 2, 3, 4, ...` *(unbounded)* | **Monotonically increments** every time a new worker process is spawned (`0 -> 1 -> 2 -> ...`). | Globally unique IDs per process lifetime (e.g., unique log filenames, ephemeral DB prefixes). |
| `parallelIndex` | `0` to `workers - 1` *(bounded)* | **Reused** by the replacement worker occupying that same concurrency slot. | Indexing into a **fixed-size pool** of pre-provisioned test accounts, ports, or DB shards! |

### Concrete Example: Observing the Difference

Suppose `workers: 2` and `retries: 1`:
- Slot 0 starts Worker `workerIndex = 0`, `parallelIndex = 0`.
- Slot 1 starts Worker `workerIndex = 1`, `parallelIndex = 1`.
- A test fails on Slot 0. Playwright kills Worker 0 and spawns a replacement in Slot 0:
  - New worker has `workerIndex = 2`, **`parallelIndex = 0`**.

If you indexed a 2-account pool `ACCOUNTS[workerInfo.workerIndex]`, Worker 2 would evaluate `ACCOUNTS[2]` → `undefined` and crash your entire retry!

```typescript
// fixtures/account-pool.ts
import { test as base } from '@playwright/test';

interface WorkerAccount {
  readonly email: string;
  readonly password: string;
  readonly tenantId: string;
}

const ACCOUNT_POOL: readonly WorkerAccount[] = [
  { email: 'sdet-slot-0@lab.local', password: 'Password123!', tenantId: 'tenant-0' },
  { email: 'sdet-slot-1@lab.local', password: 'Password123!', tenantId: 'tenant-1' },
  { email: 'sdet-slot-2@lab.local', password: 'Password123!', tenantId: 'tenant-2' },
  { email: 'sdet-slot-3@lab.local', password: 'Password123!', tenantId: 'tenant-3' },
];

type WorkerFixtures = {
  workerAccount: WorkerAccount;
};

export const test = base.extend<Record<string, never>, WorkerFixtures>({
  workerAccount: [
    async ({}, use, workerInfo) => {
      // ALWAYS use parallelIndex (bounded by workers - 1), NEVER workerIndex!
      const account = ACCOUNT_POOL[workerInfo.parallelIndex];
      if (!account) {
        throw new Error(
          `Account pool exhausted: parallelIndex=${workerInfo.parallelIndex}, poolSize=${ACCOUNT_POOL.length}. ` +
            `Increase ACCOUNT_POOL or cap workers to ${ACCOUNT_POOL.length}.`,
        );
      }
      await use(account);
    },
    { scope: 'worker' },
  ],
});
```

---

## 3. Calculating Optimal `workers` Count (Local vs CI)

More workers do **not** always mean faster tests. Beyond the CPU/RAM saturation point, context switching causes browser frames to drop, network requests to queue, and auto-waiting assertions to time out.

### Sizing Guidelines

- **Local Development (e.g., 8–16 core laptop, 16–32 GB RAM)**:
  - Default `50%` of logical CPU cores (`workers: '50%'`) keeps your machine responsive while running fast.
- **GitHub Actions Standard Runners (`ubuntu-latest`: 4 vCPUs, 16 GB RAM)**:
  - Start with `workers: 2` or `workers: 3` per shard (Chromium + your local `webServer` app both compete for those 4 vCPUs).
  - If testing against a remote staging environment (no local app server), `workers: 4` is usually optimal on a 4-vCPU runner.
- **Larger CI Runners (8 vCPUs, 32 GB RAM)**:
  - `workers: 4` to `workers: 6` depending on whether video/trace recording is active.

### Dynamic Worker Configuration in `playwright.config.ts`

```typescript
// playwright.config.ts
import os from 'node:os';
import { defineConfig, devices } from '@playwright/test';

function resolveWorkerCount(): number {
  // Allow explicit CLI/env override (e.g., PW_WORKERS=6 npx playwright test)
  const envWorkers = process.env.PW_WORKERS ? Number(process.env.PW_WORKERS) : undefined;
  if (envWorkers && Number.isInteger(envWorkers) && envWorkers > 0) {
    return envWorkers;
  }

  const cpuCount = os.cpus().length;

  if (process.env.CI) {
    // Reserve 1 vCPU for the app under test / OS overhead on small CI runners
    return Math.max(1, Math.min(4, cpuCount - 1));
  }

  // Local: use half of available logical cores, capped at 6 to protect laptop thermals/RAM
  return Math.max(2, Math.min(6, Math.floor(cpuCount / 2)));
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: resolveWorkerCount(),
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
```

---

## 4. Deterministic Per-Worker Data & Namespace Isolation

The #1 cause of flaky parallel tests is **shared mutable state**:
- Two workers log in as `admin@test.com` and one clicks "Log out all sessions".
- Worker 0 creates an order and asserts `expect(rows).toHaveCount(1)` while Worker 1 simultaneously inserts a second order into the same table.
- Worker 0 resets the global database via `POST /api/test/reset` while Worker 1 is mid-checkout.

### Three Isolation Patterns (Ranked Best to Worst)

1. **Per-Test Ephemeral Entities (Best)**: Every test creates its own uniquely named entity (`crypto.randomUUID()` or `w${parallelIndex}-t${retry}-${Date.now()}`) via API and only asserts on that specific entity's ID/row.
2. **Per-Worker Tenant / Account Namespace (Great for Auth & Lists)**: Each `parallelIndex` owns a dedicated user/tenant/workspace. Before each test (or worker), only *that* worker's namespace is reset—never the global DB.
3. **Global DB Reset (`serial` / `workers: 1`) (Last Resort)**: Only acceptable for legacy monoliths with un-partitionable global state.

### Production Pattern: Worker-Scoped Namespace + Per-Test Entity Factory

```typescript
// fixtures/isolated-data.ts
import crypto from 'node:crypto';
import { test as base, type APIRequestContext } from '@playwright/test';

export interface TenantNamespace {
  readonly tenantKey: string;
  readonly token: string;
  readonly api: APIRequestContext;
}

export interface DataFactory {
  createProject(prefix?: string): Promise<{ id: string; name: string }>;
}

type WorkerFixtures = {
  tenant: TenantNamespace;
};

type TestFixtures = {
  factory: DataFactory;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  // 1. Worker-scoped isolated tenant keyed by parallelIndex
  tenant: [
    async ({ playwright }, use, workerInfo) => {
      const tenantKey = `pw-slot-${workerInfo.parallelIndex}`;
      const api = await playwright.request.newContext({
        baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
      });

      // Provision or reset ONLY this worker slot's tenant
      const bootstrapRes = await api.post('/api/test/tenants/bootstrap', {
        data: { tenantKey },
      });
      if (!bootstrapRes.ok()) {
        throw new Error(`Failed to bootstrap tenant ${tenantKey}: ${bootstrapRes.status()}`);
      }

      const { token } = (await bootstrapRes.json()) as { token: string };

      const authedApi = await playwright.request.newContext({
        baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
        extraHTTPHeaders: {
          Authorization: `Bearer ${token}`,
          'X-Tenant-Key': tenantKey,
        },
      });

      await use({ tenantKey, token, api: authedApi });

      await authedApi.dispose();
      await api.dispose();
    },
    { scope: 'worker' },
  ],

  // 2. Test-scoped factory that tracks & cleans up every resource created during the test
  factory: async ({ tenant }, use, testInfo) => {
    const createdProjectIds: string[] = [];

    const factory: DataFactory = {
      async createProject(prefix = 'proj') {
        const uniqueSuffix = crypto.randomBytes(4).toString('hex');
        const name = `${prefix}-p${testInfo.parallelIndex}-r${testInfo.retry}-${uniqueSuffix}`;
        const res = await tenant.api.post('/api/projects', { data: { name } });
        if (!res.ok()) {
          throw new Error(`Project creation failed (${res.status()}): ${await res.text()}`);
        }
        const project = (await res.json()) as { id: string; name: string };
        createdProjectIds.push(project.id);
        return project;
      },
    };

    await use(factory);

    // Deterministic teardown: clean up only the entities this test created
    await Promise.allSettled(
      createdProjectIds.map((id) => tenant.api.delete(`/api/projects/${id}`)),
    );
  },
});

export { expect } from '@playwright/test';
```

Notice how cleanly this handles retries and crashes:
- If a test fails and its worker restarts, the new worker inherits the same `parallelIndex`, bootstraps `pw-slot-${parallelIndex}` cleanly, and every newly created entity gets a fresh `r${testInfo.retry}-${uniqueSuffix}` identifier.
- Zero cross-worker locks, zero `workers: 1` bottlenecks.

---

## Hands-on Exercise

**Scenario**: Your team has a pool of 4 test database schemas (`schema_0` through `schema_3`) and runs tests with `fullyParallel: true`, `workers: 4`, and `retries: 2`.

Write a TypeScript fixture file `fixtures/db-shard.ts` that:
1. Defines a worker-scoped fixture `dbShard` that assigns `schema_${workerInfo.parallelIndex}` and throws a clear error if `parallelIndex >= 4`.
2. Exposes a test-scoped fixture `uniqueEmail` that generates a collision-free email formatted as `user-w{parallelIndex}-r{retry}-{8-char-hex}@test.local`.
3. Logs both `workerIndex` and `parallelIndex` in a worker-scoped setup message so you can verify worker restarts when a test intentionally fails on retry `0` and passes on retry `1`.

::: details Solution
```typescript
// fixtures/db-shard.ts
import crypto from 'node:crypto';
import { test as base } from '@playwright/test';

const MAX_SHARDS = 4;

type WorkerFixtures = {
  dbShard: string;
};

type TestFixtures = {
  uniqueEmail: string;
};

export const test = base.extend<TestFixtures, WorkerFixtures>({
  dbShard: [
    async ({}, use, workerInfo) => {
      if (workerInfo.parallelIndex >= MAX_SHARDS) {
        throw new Error(
          `Shard index ${workerInfo.parallelIndex} exceeds MAX_SHARDS (${MAX_SHARDS}). ` +
            `Cap Playwright workers to ${MAX_SHARDS}.`,
        );
      }

      const shardName = `schema_${workerInfo.parallelIndex}`;
      console.log(
        `[worker-init] workerIndex=${workerInfo.workerIndex} parallelIndex=${workerInfo.parallelIndex} -> ${shardName}`,
      );

      await use(shardName);
    },
    { scope: 'worker' },
  ],

  uniqueEmail: async ({}, use, testInfo) => {
    const suffix = crypto.randomBytes(4).toString('hex');
    const email = `user-w${testInfo.parallelIndex}-r${testInfo.retry}-${suffix}@test.local`;
    await use(email);
  },
});

export { expect } from '@playwright/test';
```

To observe the worker restart behavior, run a temporary test with `--workers=2 --retries=1`:
```typescript
// tests/verify-restart.spec.ts
import { test, expect } from '../fixtures/db-shard';

test('observes workerIndex increment while parallelIndex stays constant', async ({
  dbShard,
  uniqueEmail,
}, testInfo) => {
  console.log({
    workerIndex: testInfo.workerIndex,
    parallelIndex: testInfo.parallelIndex,
    retry: testInfo.retry,
    dbShard,
    uniqueEmail,
  });

  // Fail on attempt 0 to trigger a worker restart; pass on retry 1
  expect(testInfo.retry).toBe(1);
});
```
On attempt 0 you will see `workerIndex: 0, parallelIndex: 0, dbShard: 'schema_0'`. On retry 1, Playwright kills Worker 0 and spawns a new worker with `workerIndex: 1, parallelIndex: 0, dbShard: 'schema_0'`.
:::

---

## Sources & Further Reading

- [Playwright Docs: Parallelism](https://playwright.dev/docs/test-parallel)
- [Playwright Docs: Fixtures — Worker-Scoped Fixtures](https://playwright.dev/docs/test-fixtures#worker-scoped-fixtures)
- [Playwright Docs: `TestInfo` & `WorkerInfo` API](https://playwright.dev/docs/api/class-testinfo)
- [Checkly Learn Playwright: Testing at Scale & Parallelism](https://www.checklyhq.com/learn/playwright/)

---

## Next Steps

- **Test Your Understanding**: [Section 3 Topic Tests & Q&A](./tests-and-qa)
- **Next Topic**: [3.2 Performance Optimization & Speed Engineering](./02-performance-and-speed)
