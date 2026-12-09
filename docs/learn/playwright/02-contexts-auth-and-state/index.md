---
description: "Section 2 of the Playwright for SDETs (TypeScript) track — BrowserContext isolation, multi-user tests, storageState & IndexedDB auth, multi-tab/popup state sync, Electron apps, and CDP sessions."
---

# Section 2: Browser Contexts, Auth & Multi-Tab State

> **Focus**: Master how Playwright models browser state and isolation — from multi-user `BrowserContext` orchestration and per-worker authentication to cross-tab `BroadcastChannel` synchronization, Electron desktop apps (like `trezor/trezor-suite`), and low-level Chrome DevTools Protocol (CDP) control.

---

## Study Checklist

- [ ] [2.1 BrowserContext Isolation & Multi-User Tests](./01-browser-context-and-isolation) — `Browser` vs `BrowserContext` vs `Page`, multi-user contexts (Admin + User), permissions, locale/timezone/geolocation emulation, and offline recovery
- [ ] [2.2 Authentication, `storageState`, `sessionStorage` & `IndexedDB`](./02-auth-and-storage-state) — setup projects (`dependencies: ['setup']`), fast API login, per-worker isolated accounts via `workerInfo.parallelIndex`, `sessionStorage` injection, and `IndexedDB` persistence
- [ ] [2.3 Multi-Window, Tabs, Popups & Sharing Credentials](./03-multi-window-tabs-and-popups) — shared context credentials, race-free `Promise.all([context.waitForEvent('page'), ...])` for `_blank` & OAuth popups, cross-tab `storage` / `BroadcastChannel` sync, and nested `frameLocator`
- [ ] [2.4 Electron Apps, Emulation & CDP Sessions](./04-desktop-electron-and-emulation) — `_electron.launch()` & main-process IPC evaluation, mobile/device emulation, and `context.newCDPSession(page)` for network/CPU throttling & virtual WebAuthn passkeys
- [ ] [Section 2 Topic Tests & Q&A](./tests-and-qa) — 12 targeted architectural Q&As and TypeScript coding drills covering 2.1–2.4

---

## Section 2 Capstone Project

### Multi-Role Authenticated E2E Harness (Per-Worker Auth, Multi-Tab Session Sync & Offline Recovery)

Build a production-grade authentication and multi-context harness in TypeScript (targeted at your `pw-sdet-lab` app or any multi-role SaaS/wallet app) that proves your mastery of every topic in Section 2.

#### Requirements

1. **Per-Worker Isolated Authentication Fixture (`worker` scope)**:
   - Use `workerInfo.parallelIndex` to assign each Playwright worker a dedicated test account (e.g., `admin-w0`, `member-w0`, `admin-w1`, `member-w1`).
   - Authenticate via `request.post('/api/auth/login')` (zero UI login latency) and cache the resulting `storageState` (including cookies, `localStorage`, and `IndexedDB` where applicable) in `playwright/.auth/worker-${parallelIndex}-${role}.json`.
   - Never let parallel workers overwrite each other's auth files or invalidate each other's refresh tokens.

2. **Multi-Role Dual-Context Fixture (`adminPage` + `memberPage`)**:
   - Create a custom Playwright fixture exposing both `adminPage` and `memberPage`, each backed by its own isolated `BrowserContext` loaded with its respective `storageState`.
   - Guarantee deterministic teardown (`await context.close()`) in both `finally` blocks or fixture cleanup.
   - Write an E2E test where `adminPage` revokes a permission or publishes a live update and `memberPage` observes the change immediately without logging out/in.

3. **Multi-Tab Credential Sharing & Cross-Tab Logout Sync**:
   - Inside a single authenticated `BrowserContext`, open a second tab (`const tab2 = await context.newPage()`) and verify it is already authenticated without re-logging in.
   - Trigger a logout (or account switch) in Tab 1 and assert that Tab 2 reacts automatically via `storage` event or `BroadcastChannel` and redirects to `/login`.
   - Catch a `target="_blank"` or OAuth/SSO popup race-free with `Promise.all([context.waitForEvent('page'), trigger.click()])`.

4. **Offline Mode & CDP Network Resilience**:
   - Toggle `await context.setOffline(true)` while the user performs a queued mutation (or views cached `IndexedDB` state), assert the offline banner and local persistence, then restore `await context.setOffline(false)` and verify background sync completes.
   - Add a Chromium-only test using `context.newCDPSession(page)` to simulate Slow 3G (`Network.emulateNetworkConditions`) and verify loading skeletons / retry UX.

#### Suggested Directory Layout

```text
tests/
  fixtures/
    auth-fixtures.ts        # Per-worker API login + storageState caching
    multi-role-fixtures.ts  # adminContext/adminPage + memberContext/memberPage
    cdp-fixtures.ts         # Typed CDP helper for throttling & WebAuthn
  e2e/
    multi-role-collab.spec.ts
    multi-tab-sync.spec.ts
    offline-recovery.spec.ts
playwright/.auth/           # Gitignored per-worker storageState snapshots
```

#### Verification Checklist

- [ ] `npx tsc --noEmit` passes with zero errors under `"strict": true`.
- [ ] `npx playwright test --workers=4` passes with zero cross-worker auth collisions or flaky popup races.
- [ ] `playwright/.auth/` is listed in `.gitignore` so session tokens are never committed.

---

**Ready to begin?** Start with [2.1 BrowserContext Isolation & Multi-User Tests](./01-browser-context-and-isolation), or jump straight to [Section 2 Topic Tests & Q&A](./tests-and-qa) to test your current knowledge.
