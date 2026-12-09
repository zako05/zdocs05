---
description: "Driving Electron desktop apps with Playwright _electron.launch(), mobile/device emulation, and low-level Chrome DevTools Protocol (CDP) sessions for network/CPU throttling and virtual WebAuthn passkeys."
---

# 2.4 Electron Apps, Emulation & CDP Sessions

## Good to Know (Prerequisites)

- **Electron Architecture (Main vs Renderer)**: An Electron desktop app (like `trezor/trezor-suite` Desktop, Slack, or Discord) runs **two** distinct process types:
  - **Main Process** (Node.js): Owns the app lifecycle, native OS menus, filesystem access, USB/hardware bridges, and `BrowserWindow` creation.
  - **Renderer Process** (Chromium): Renders the actual web UI inside each `BrowserWindow`. Main and Renderer communicate via **IPC** (`ipcMain` / `ipcRenderer`).
- **Playwright's `_electron` API**: Connects to an Electron binary over the Chrome DevTools Protocol, giving you a standard Playwright `Page` for each `BrowserWindow` *plus* `electronApp.evaluate()` to run code directly inside Electron's Node.js Main Process!
- **Chrome DevTools Protocol (CDP)**: The low-level JSON-RPC protocol exposed by Chromium. Playwright's `context.newCDPSession(page)` lets you send raw CDP commands for capabilities not yet exposed as cross-browser Playwright APIs (CPU throttling, Slow 3G bandwidth shaping, and virtual WebAuthn/FIDO2 authenticators). **CDP is Chromium-only.**

---

## 1. Driving Electron Desktop Apps (`_electron.launch()`)

In dual-target monorepos like `trezor/trezor-suite`, the same Page Object Models run against both the Web build (`page` fixture) and the Electron Desktop build (`_electron.launch()`). Because `electronApp.firstWindow()` returns a standard Playwright `Page`, your POMs require zero changes!

### Launching Electron, Accessing Windows & Evaluating Main-Process IPC

```ts
import { _electron as electron, test, expect, type ElectronApplication, type Page } from '@playwright/test';
import path from 'node:path';

test('launches Electron desktop app, inspects main process, and verifies UI', async () => {
  const electronApp: ElectronApplication = await electron.launch({
    args: [path.resolve(__dirname, '../../dist/main/index.js')],
    env: {
      ...process.env,
      NODE_ENV: 'test',
      ELECTRON_DISABLE_SECURITY_WARNINGS: 'true',
    },
  });

  try {
    // 1. Evaluate directly inside Electron's Node.js MAIN process
    const appMeta = await electronApp.evaluate(async ({ app }) => ({
      name: app.getName(),
      version: app.getVersion(),
      isPackaged: app.isPackaged,
      userDataPath: app.getPath('userData'),
    }));
    expect(appMeta.name).toBe('Trezor Suite');

    // 2. Wait for the first BrowserWindow and drive it like a normal Playwright Page
    const mainWindow: Page = await electronApp.firstWindow();
    await mainWindow.waitForLoadState('domcontentloaded');
    await expect(mainWindow.getByTestId('@suite/onboarding-welcome')).toBeVisible();

    // 3. Trigger or stub a Main-process IPC event (e.g., native menu or hardware event)
    await electronApp.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      win?.webContents.send('suite:deep-link', 'trezor://receive?coin=btc');
    });

    await expect(mainWindow.getByRole('heading', { name: 'Receive Bitcoin' })).toBeVisible();
  } finally {
    await electronApp.close();
  }
});
```

### Production Pattern: Dual-Target Fixture (`web` vs `electron`)

Encapsulate `_electron.launch()` in a custom fixture so test specs simply consume `{ page }` regardless of whether they run in Web or Electron mode:

```ts
// fixtures/electron.fixture.ts
import { _electron as electron, test as base, type ElectronApplication } from '@playwright/test';

type ElectronFixtures = {
  electronApp: ElectronApplication;
};

export const test = base.extend<ElectronFixtures>({
  electronApp: async ({}, use) => {
    const app = await electron.launch({
      executablePath: process.env.ELECTRON_BINARY_PATH,
      args: process.env.ELECTRON_ENTRY ? [process.env.ELECTRON_ENTRY] : [],
      env: { ...process.env, E2E_TEST: '1' },
    });
    await use(app);
    await app.close();
  },

  // Override the standard `page` fixture with Electron's first window
  page: async ({ electronApp }, use) => {
    const window = await electronApp.firstWindow();
    await window.waitForLoadState('domcontentloaded');
    await use(window);
  },
});

export { expect } from '@playwright/test';
```

> **CI Tip (Linux Headless)**: Electron requires an X server on Linux CI runners (even in headless GitHub Actions). Run Electron tests under `xvfb-run --auto-servernum npx playwright test --project=electron`.

---

## 2. Mobile, Viewport & Device Emulation

Playwright ships with a `devices` registry (`@playwright/test`) containing accurate viewports, `deviceScaleFactor`, `isMobile`, `hasTouch`, and `userAgent` strings for iOS and Android devices.

### Project-Level Device Emulation (`playwright.config.ts`)

```ts
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  projects: [
    {
      name: 'desktop-chrome',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } },
    },
    {
      name: 'mobile-safari',
      use: { ...devices['iPhone 15 Pro'] },
    },
    {
      name: 'mobile-chrome',
      use: { ...devices['Pixel 7'] },
    },
  ],
});
```

### Per-Test Responsive Layout Verification

```ts
import { test, expect, devices } from '@playwright/test';

test.use({ ...devices['Pixel 7'] });

test('collapses sidebar into mobile drawer and supports touch tap', async ({ page }) => {
  await page.goto('/dashboard');

  // Desktop sidebar is hidden on mobile viewport
  await expect(page.getByTestId('desktop-sidebar')).toBeHidden();

  // Tap mobile menu button (requires hasTouch: true, provided by Pixel 7 preset)
  await page.getByRole('button', { name: 'Open Navigation' }).tap();
  await expect(page.getByRole('dialog', { name: 'Navigation' })).toBeVisible();

  // Simulate rotating to landscape
  await page.setViewportSize({ width: 915, height: 412 });
  await expect(page.getByTestId('landscape-toolbar')).toBeVisible();
});
```

---

## 3. Low-Level Chrome DevTools Protocol (`context.newCDPSession(page)`)

When you need capabilities beyond Playwright's cross-browser API — such as **Slow 3G bandwidth throttling**, **CPU slowdown**, or **Virtual WebAuthn Passkeys** — attach a `CDPSession` to your Chromium page.

### A. Network & CPU Throttling (Performance & Skeleton Testing)

Unlike `context.setOffline(true)` (binary on/off), CDP's `Network.emulateNetworkConditions` lets you simulate real-world 3G latency, download/upload caps, and CPU bottlenecks:

```ts
import { test, expect, type CDPSession } from '@playwright/test';

const SLOW_3G = {
  offline: false,
  latency: 400, // ms RTT
  downloadThroughput: (500 * 1024) / 8, // 500 kbps in bytes/sec
  uploadThroughput: (500 * 1024) / 8,
} as const;

test('renders loading skeletons and remains responsive under Slow 3G + 4x CPU throttle', async ({
  context,
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'CDP sessions are Chromium-only');

  const cdp: CDPSession = await context.newCDPSession(page);

  try {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', SLOW_3G);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });

    const navPromise = page.goto('/portfolio');
    await expect(page.getByTestId('portfolio-skeleton')).toBeVisible();
    await navPromise;

    await expect(page.getByTestId('portfolio-loaded')).toBeVisible({ timeout: 15_000 });
  } finally {
    // Always reset throttling and detach CDP session
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    await cdp.detach();
  }
});
```

### B. Virtual WebAuthn / Passkey Authenticator via CDP

Modern apps increasingly replace passwords with **Passkeys / WebAuthn** (`navigator.credentials.create()` and `.get()`). Because a real biometric prompt or YubiKey cannot be clicked in headless CI, CDP lets you register a **Virtual Authenticator** that automatically approves passkey registration and login!

```ts
import { test, expect } from '@playwright/test';

test('registers and authenticates with a Passkey using CDP Virtual Authenticator', async ({
  context,
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'WebAuthn CDP virtual authenticator is Chromium-only');

  const cdp = await context.newCDPSession(page);
  await cdp.send('WebAuthn.enable');

  const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
    options: {
      protocol: 'ctap2',
      transport: 'internal',
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });

  try {
    await page.goto('/settings/passkeys');

    // Trigger navigator.credentials.create() — virtual authenticator signs automatically
    await page.getByRole('button', { name: 'Register New Passkey' }).click();
    await expect(page.getByText('Passkey registered')).toBeVisible();

    // Inspect stored credentials inside the virtual authenticator
    const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
    expect(credentials).toHaveLength(1);
    expect(credentials[0].isResidentCredential).toBe(true);
  } finally {
    await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
    await cdp.detach();
  }
});
```

---

## Hands-on Exercise

**Scenario**: Build a reusable TypeScript CDP fixture `virtualPasskey` that:
1. Skips gracefully if `browserName !== 'chromium'`.
2. Creates a `CDPSession`, enables `WebAuthn`, and registers a resident-key CTAP2 virtual authenticator with `isUserVerified: true`.
3. Exposes `{ cdp, authenticatorId, getCredentialsCount }` to the test.
4. Automatically removes the virtual authenticator and detaches the CDP session during teardown.

::: details Solution
```ts
// fixtures/webauthn.fixture.ts
import { test as base, type CDPSession } from '@playwright/test';

type VirtualPasskeyHandle = {
  cdp: CDPSession;
  authenticatorId: string;
  getCredentialsCount: () => Promise<number>;
};

export const test = base.extend<{ virtualPasskey: VirtualPasskeyHandle }>({
  virtualPasskey: async ({ context, page, browserName }, use) => {
    base.skip(browserName !== 'chromium', 'CDP WebAuthn requires Chromium');

    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable');

    const { authenticatorId } = await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });

    const getCredentialsCount = async (): Promise<number> => {
      const { credentials } = await cdp.send('WebAuthn.getCredentials', { authenticatorId });
      return credentials.length;
    };

    try {
      await use({ cdp, authenticatorId, getCredentialsCount });
    } finally {
      await cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId });
      await cdp.detach();
    }
  },
});

export { expect } from '@playwright/test';
```
:::

---

## Sources & Further Reading

- [Playwright API — `_electron` & `ElectronApplication`](https://playwright.dev/docs/api/class-electron)
- [Playwright Docs — Device & Viewport Emulation](https://playwright.dev/docs/emulation)
- [Playwright API — `CDPSession` (`context.newCDPSession`)](https://playwright.dev/docs/api/class-cdpsession)
- [Chrome DevTools Protocol — `WebAuthn` Domain](https://chromedevtools.github.io/devtools-protocol/tot/WebAuthn/)
- [MDN — Web Authentication API (WebAuthn)](https://developer.mozilla.org/en-US/docs/Web/API/Web_Authentication_API)
- [Checkly Learn Playwright — Emulation & Device Testing](https://www.checklyhq.com/learn/playwright/)

---

**Next Section**: [Section 3: Workers, Parallelism, Performance & Reporting](/learn/playwright/03-parallelism-performance-reporting/) · **Practice**: [Section 2 Topic Tests & Q&A](./tests-and-qa)
