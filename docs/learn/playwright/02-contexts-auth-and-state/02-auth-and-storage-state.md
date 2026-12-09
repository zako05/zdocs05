---
description: "Production Playwright authentication patterns in TypeScript: Setup Projects, storageState, fast API login, per-worker isolated accounts, sessionStorage injection, and IndexedDB persistence."
---

# 2.2 Authentication, `storageState`, `sessionStorage` & `IndexedDB`

## Good to Know (Prerequisites)

Choosing the right auth caching strategy requires knowing *where* your app actually stores credentials and state:

| Browser Storage | Scope & Lifetime | Sent on HTTP Requests? | Captured by `storageState()`? |
| :--- | :--- | :--- | :--- |
| **Cookies (`HttpOnly`, `Secure`, `SameSite`)** | Per domain/path; expires by `Max-Age` or session | Yes (automatically) | **Yes** |
| **`localStorage`** | Per origin; persists across tabs & restarts | No (JS-only) | **Yes** |
| **`sessionStorage`** | Per **tab** (single `Page`) + origin; cleared when tab closes | No (JS-only) | **No** (must inject via `addInitScript`) |
| **`IndexedDB`** | Per origin; async structured DB (GBs of data) | No (JS-only) | **Optional** (`{ indexedDB: true }` in Playwright 1.51+, or custom seed) |

- **`HttpOnly` cookies** cannot be read by `document.cookie` in JS — only the browser engine (and Playwright's `context.storageState()`) can read and restore them.
- **`SameSite=Lax` / `SameSite=Strict` / `SameSite=None; Secure`** control whether cookies are sent on cross-site redirects (crucial for SSO/OAuth).
- **Offline-first & crypto wallet apps** (such as `trezor/trezor-suite`, Firebase Auth, or local-first SaaS apps) frequently store account metadata, encrypted vaults, or auth tokens inside **`IndexedDB`** rather than cookies or `localStorage`.

---

## 1. Playwright Setup Projects (`dependencies: ['setup']`)

Logging in via the UI in `beforeEach` wastes 2–5 seconds on *every* test and creates massive flakiness under load. Playwright's **Project Dependencies** pattern runs an authentication project once before your test projects, saves the session to disk, and injects it into every test's `BrowserContext`.

### `playwright.config.ts`

```ts
import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

export const AUTH_FILE = path.join(__dirname, 'playwright/.auth/user.json');

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    // 1. Setup project runs first and produces storageState
    {
      name: 'setup',
      testMatch: /.*\.setup\.ts/,
    },
    // 2. Main test project depends on 'setup' and reuses the saved state
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: AUTH_FILE,
      },
      dependencies: ['setup'],
    },
    // 3. Unauthenticated tests (login, signup, password reset) opt out
    {
      name: 'chromium-guest',
      testMatch: /.*\.guest\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        storageState: { cookies: [], origins: [] },
      },
    },
  ],
});
```

> **Security Rule**: Always add `playwright/.auth/` to `.gitignore`. Never commit live session tokens or cookies to version control.

---

## 2. Fast API-Based Authentication (`request.post()`)

Instead of filling a login form in the setup project, authenticate directly against your backend API with Playwright's `request` fixture (`APIRequestContext`). `request.storageState()` captures `Set-Cookie` headers directly without even launching a browser!

```ts
// tests/auth.setup.ts
import { test as setup, expect } from '@playwright/test';
import { AUTH_FILE } from '../playwright.config';

setup('authenticate via API', async ({ request }) => {
  const response = await request.post('/api/auth/login', {
    data: {
      email: process.env.E2E_USER_EMAIL ?? 'sdet@example.com',
      password: process.env.E2E_USER_PASSWORD ?? 'super-secret',
    },
  });

  expect(response.ok(), `Login failed with status ${response.status()}`).toBe(true);

  // Saves HttpOnly session cookies directly from APIRequestContext
  await request.storageState({ path: AUTH_FILE });
});
```

### When Auth Tokens Live in `localStorage` (JWT SPA Pattern)

If your API returns `{ accessToken: "..." }` in JSON and your frontend stores it in `localStorage` (rather than `Set-Cookie`), you can either hydrate `localStorage` via a quick `page.evaluate()` or construct the `storageState` JSON directly:

```ts
// tests/auth-jwt.setup.ts
import { test as setup, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';
import { AUTH_FILE } from '../playwright.config';

setup('authenticate via JWT API and write storageState', async ({ request, baseURL }) => {
  const res = await request.post('/api/v1/sessions', {
    data: { email: 'sdet@example.com', password: 'super-secret' },
  });
  expect(res.ok()).toBe(true);

  const { accessToken, refreshToken } = (await res.json()) as {
    accessToken: string;
    refreshToken: string;
  };

  const origin = new URL(baseURL ?? 'http://localhost:3000').origin;
  const storageState = {
    cookies: [],
    origins: [
      {
        origin,
        localStorage: [
          { name: 'auth.accessToken', value: accessToken },
          { name: 'auth.refreshToken', value: refreshToken },
        ],
      },
    ],
  };

  await fs.mkdir(path.dirname(AUTH_FILE), { recursive: true });
  await fs.writeFile(AUTH_FILE, JSON.stringify(storageState, null, 2), 'utf-8');
});
```

---

## 3. Per-Worker Isolated Accounts (`workerInfo.parallelIndex`)

Sharing **one** user account across 8 parallel workers is a classic source of CI flakiness:
- Worker 1 tests "Change password" or "Logout everywhere" → Workers 2–8 immediately receive `401 Unauthorized`.
- Worker 1 mutates user settings or deletes items that Worker 3 is asserting on.
- Single-session or rotating refresh-token backends invalidate older tokens the moment another worker refreshes.

**Solution**: Override the built-in `storageState` fixture with a **worker-scoped** fixture keyed by `workerInfo.parallelIndex`. Each parallel worker authenticates as its own dedicated account (`user-0`, `user-1`, ..., `user-N`) exactly once per worker lifecycle.

```ts
// fixtures/worker-auth.fixture.ts
import { test as baseTest, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export * from '@playwright/test';

type WorkerAccount = {
  email: string;
  password: string;
};

function acquireAccount(parallelIndex: number): WorkerAccount {
  // Map each parallel worker slot (0..workers-1) to a pre-seeded account
  return {
    email: `e2e-worker-${parallelIndex}@example.com`,
    password: process.env.E2E_WORKER_PASSWORD ?? 'worker-pass-123',
  };
}

export const test = baseTest.extend<object, { workerStorageState: string }>({
  // Override Playwright's built-in storageState for every test in this worker
  storageState: ({ workerStorageState }, use) => use(workerStorageState),

  // Runs once per parallel worker process
  workerStorageState: [
    async ({ browser }, use) => {
      const id = test.info().parallelIndex;
      const fileName = path.resolve(test.info().project.outputDir, `.auth/worker-${id}.json`);

      if (fs.existsSync(fileName)) {
        await use(fileName);
        return;
      }

      // Create an isolated request context (never inherits existing storageState)
      const context = await browser.newContext({ storageState: undefined });
      const account = acquireAccount(id);

      const response = await context.request.post('http://localhost:3000/api/auth/login', {
        data: account,
      });
      expect(response.ok(), `Worker ${id} login failed`).toBe(true);

      fs.mkdirSync(path.dirname(fileName), { recursive: true });
      await context.storageState({ path: fileName });
      await context.close();

      await use(fileName);
    },
    { scope: 'worker' },
  ],
});
```

> **Why `parallelIndex` and not `workerIndex`?** `parallelIndex` is bounded to `0 .. (workers - 1)` even when a worker crashes and respawns (which increments `workerIndex`). Bounding to `parallelIndex` guarantees you only need `N` pre-seeded accounts for `N` workers.

---

## 4. Handling What `storageState` Misses: `sessionStorage` & `IndexedDB`

### A. Persisting & Restoring `sessionStorage`

Because `sessionStorage` is tab-scoped, `storageState` intentionally ignores it. If your app stores a CSRF token, active workspace ID, or step-wizard state in `sessionStorage`, snapshot it during setup and re-inject it via `context.addInitScript()` before any page script runs:

```ts
// fixtures/session-storage.fixture.ts
import { test as base } from '@playwright/test';
import fs from 'node:fs/promises';

export async function saveSessionStorage(
  page: import('@playwright/test').Page,
  filePath: string
): Promise<void> {
  const snapshot = await page.evaluate((): Record<string, string> => {
    const entries: Record<string, string> = {};
    for (let i = 0; i < window.sessionStorage.length; i++) {
      const key = window.sessionStorage.key(i);
      if (key !== null) {
        entries[key] = window.sessionStorage.getItem(key) ?? '';
      }
    }
    return entries;
  });
  await fs.writeFile(filePath, JSON.stringify(snapshot, null, 2), 'utf-8');
}

export const test = base.extend({
  context: async ({ context }, use) => {
    const raw = await fs.readFile('playwright/.auth/session-storage.json', 'utf-8');
    const entries = JSON.parse(raw) as Record<string, string>;

    // Runs in every new page/navigation before app JS executes
    await context.addInitScript((data: Record<string, string>) => {
      if (window.location.origin === 'http://localhost:3000') {
        for (const [key, value] of Object.entries(data)) {
          window.sessionStorage.setItem(key, value);
        }
      }
    }, entries);

    await use(context);
  },
});
```

### B. Persisting & Seeding `IndexedDB` (Trezor Suite & Offline-First Pattern)

Apps like **`trezor/trezor-suite`**, Firebase Auth, and offline-first PWAs persist wallet accounts, transaction caches, and tokens in **`IndexedDB`**. You have two complementary tools:

#### Option 1: Built-in `indexedDB: true` in `storageState` (Playwright 1.51+)

Playwright natively snapshots and restores `IndexedDB` when you opt in explicitly:

```ts
// Capture cookies + localStorage + IndexedDB
await page.context().storageState({
  path: 'playwright/.auth/wallet-state.json',
  indexedDB: true,
});
```

Loading that file via `use: { storageState: 'playwright/.auth/wallet-state.json' }` automatically repopulates the `IndexedDB` databases before the test page loads.

#### Option 2: Programmatic `IndexedDB` Seeding (Deterministic Fixture)

When you want to seed a specific wallet state or test DB migrations without maintaining a brittle binary/JSON dump, seed `IndexedDB` directly inside `page.evaluate()` after navigating to the origin:

```ts
import { type Page } from '@playwright/test';

interface WalletAccountRecord {
  id: string;
  coin: 'btc' | 'eth';
  label: string;
  balanceSatoshis: number;
}

export async function seedWalletIndexedDB(
  page: Page,
  accounts: WalletAccountRecord[]
): Promise<void> {
  await page.evaluate(async (records: WalletAccountRecord[]) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open('suite-wallet-db', 1);
      req.onupgradeneeded = () => {
        const database = req.result;
        if (!database.objectStoreNames.contains('accounts')) {
          database.createObjectStore('accounts', { keyPath: 'id' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });

    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction('accounts', 'readwrite');
      const store = tx.objectStore('accounts');
      for (const record of records) {
        store.put(record);
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    db.close();
  }, accounts);
}
```

---

## Hands-on Exercise

**Scenario**: Your app uses a cookie-based login (`POST /api/login`), stores the active tenant ID in `sessionStorage` (`activeTenantId`), and supports running with `--workers=4` where parallel tests must never share the same user account.

Write a TypeScript fixture file `auth.fixture.ts` that:
1. Uses a worker-scoped fixture keyed by `workerInfo.parallelIndex` to authenticate `worker-${parallelIndex}@example.com` via `context.request.post('/api/login')`.
2. Saves the `storageState` (with `indexedDB: true`) to `.auth/worker-${parallelIndex}.json`.
3. Injects `sessionStorage.setItem('activeTenantId', 'tenant-${parallelIndex}')` via `context.addInitScript()` for every page in the worker.

::: details Solution
```ts
// fixtures/auth.fixture.ts
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

export { expect };

type WorkerAuthFixtures = {
  workerStorageState: string;
  workerTenantId: string;
};

export const test = base.extend<object, WorkerAuthFixtures>({
  workerTenantId: [
    async ({}, use, workerInfo) => {
      await use(`tenant-${workerInfo.parallelIndex}`);
    },
    { scope: 'worker' },
  ],

  workerStorageState: [
    async ({ browser }, use, workerInfo) => {
      const idx = workerInfo.parallelIndex;
      const authPath = path.resolve(workerInfo.project.outputDir, `.auth/worker-${idx}.json`);

      if (!fs.existsSync(authPath)) {
        const ctx = await browser.newContext({ storageState: undefined });
        const res = await ctx.request.post('/api/login', {
          data: {
            email: `worker-${idx}@example.com`,
            password: process.env.E2E_PASSWORD ?? 'test-password',
          },
        });
        expect(res.ok(), `Worker ${idx} login failed: ${res.status()}`).toBe(true);

        fs.mkdirSync(path.dirname(authPath), { recursive: true });
        await ctx.storageState({ path: authPath, indexedDB: true });
        await ctx.close();
      }

      await use(authPath);
    },
    { scope: 'worker' },
  ],

  storageState: ({ workerStorageState }, use) => use(workerStorageState),

  context: async ({ context, workerTenantId }, use) => {
    await context.addInitScript((tenantId: string) => {
      window.sessionStorage.setItem('activeTenantId', tenantId);
    }, workerTenantId);

    await use(context);
  },
});
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Authentication & `storageState`](https://playwright.dev/docs/auth)
- [Playwright Docs — Multiple Signed-In Roles & Per-Worker Accounts](https://playwright.dev/docs/auth#moderate-one-account-per-parallel-worker)
- [Playwright API — `browserContext.storageState()` (`indexedDB` option)](https://playwright.dev/docs/api/class-browsercontext#browser-context-storage-state)
- [MDN — Using IndexedDB](https://developer.mozilla.org/en-US/docs/Web/API/IndexedDB_API/Using_IndexedDB)
- [MDN — HTTP Cookies (`HttpOnly`, `SameSite`, `Secure`)](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Cookies)
- [Checkly Learn Playwright — Handling Login & Authentication](https://www.checklyhq.com/learn/playwright/authentication/)

---

**Next**: [2.3 Multi-Window, Tabs, Popups & Sharing Credentials](./03-multi-window-tabs-and-popups) · **Practice**: [Section 2 Topic Tests & Q&A](./tests-and-qa)
