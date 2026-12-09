---
description: "Master time-travel debugging in Replay.io with retroactive print statements, jumping to exceptions and React state transitions, diagnosing hydration and WebSocket race conditions, sharing deterministic links, and using Replay MCP with AI coding agents."
---

# 6.2 Time-Travel Debugging & Replay MCP

Recording a flaky CI failure is only half the win. The real leverage comes from **how you investigate a recording**—and how you hand that evidence to frontend engineers, backend engineers, or AI coding agents so nobody ever says *"works on my machine"* again.

---

## Good to Know (Prerequisites)

To get full value from time-travel debugging and Replay MCP, keep these concepts in mind:

1. **Deterministic Re-Execution**: Unlike a video or a Playwright trace, a Replay recording can fork execution at any point on the timeline and evaluate new JavaScript expressions in the exact lexical scope (closures, `this`, React props/state) that existed during the CI run.
2. **React Hydration Lifecycle**: In SSR frameworks (Next.js, Remix, Nuxt), HTML is painted *before* JavaScript bundles finish downloading and attaching event listeners. Clicking an element during that gap produces a classic race condition—see [Hydration & SSR Mismatches](/notes/javascript/hydration) for the full browser lifecycle.
3. **WebSocket Concurrency & State Ordering**: Real-time apps frequently combine an initial REST snapshot (`GET /api/portfolio`) with a live WebSocket stream (`wss://.../ws`). If a slow REST response resolves *after* newer WebSocket frames arrive, naive state setters overwrite fresh data with stale snapshots.
4. **Source Maps & Symbol Resolution**: Retroactive print statements evaluate against original variable names only when source maps are available; otherwise, you must inspect minified identifiers.

---

## Retroactive Print Statements (Logpoints)

Traditional debugging is a slow loop: guess where the bug is → add `console.log()` → rebuild → re-run CI → hope the flake happens again.

In Replay DevTools, **retroactive print statements** invert that loop:

1. Open the failed CI recording URL in Replay DevTools.
2. Open any source-mapped `.ts` or `.tsx` file (e.g., `useOrderBook.ts` or `CheckoutButton.tsx`).
3. Click the `+` icon next to any line number to add a print statement—**after the CI run has already finished**.
4. Replay's cloud workers evaluate your expression at **every execution hit** of that line across the entire recording and stream the results into the Console timeline in seconds.

### What You Can Evaluate in a Print Statement

- Plain variables and structured objects: `({ seq: frame.sequenceId, currentSeq: state.lastSeq, status: state.status })`
- Conditional filtering (e.g., only log when `order.id === 'ord_9821'` or `event.type === 'click'`)
- Execution hit counts: Replay immediately shows *"142 hits"* next to the line—letting you spot infinite re-render loops or duplicate WebSocket subscriptions at a glance.

> **SDET Pro Tip**: Click any printed line in the Replay Console to **time-travel the entire debugger** (DOM preview, React component tree, Network tab, and Call Stack) to that exact microsecond.

---

## Jumping Directly to Exceptions, Network & React State

Instead of scrubbing a 45-second timeline manually, use Replay's **event-driven jump points**:

1. **Uncaught & Caught Exceptions**: Open the Console panel, filter by **Exceptions**, and click the thrown error. The debugger pauses *inside* the exact frame before the stack unwound—so you can inspect every local variable and closure argument that led to the crash.
2. **Network Responses**: Open the **Network Monitor**, find a slow or failing `POST /api/orders` or `200 OK` stale response, and jump directly to its **Request Sent** or **Response Received** timestamp. Compare it against UI click timestamps on the same timeline.
3. **React State Transitions**: Open the **React DevTools** panel inside Replay. As you step forward or backward between print statements, the component tree and hook state (`useState`, `useReducer`, TanStack Query cache) update deterministically in sync with the DOM.

---

## Diagnosing Real SDET Nightmares

### Nightmare 1: Hydration Race Conditions

Suppose a Playwright test passes locally 100% of the time, but fails 15% of the time in CI with:

```text
Error: Timed out 5000ms waiting for expect(locator).toBeVisible()
Locator: getByRole('dialog', { name: 'Confirm Order' })
```

In Playwright Trace Viewer, you see the test clearly clicked the **Checkout** button—and the dialog simply never opened. Why?

#### Diagnosing It in Replay.io

1. Jump to the `click` event in Replay's **Events** panel.
2. Add a retroactive print statement inside your React component's `onClick` handler:
   ```typescript
   // Retroactive print statement on the first line of handleCheckoutClick
   console.log('handleCheckoutClick fired', { cartCount: items.length, isHydrated });
   ```
3. Notice that Replay reports **0 hits** for `handleCheckoutClick`, even though the browser clearly received the DOM `click` event!
4. Add a second print statement on `hydrateRoot(...)` in your app entrypoint (`entry-client.tsx`).
5. Compare the two timeline markers:
   - `t = 1.18s`: Playwright `click` event fires on SSR-rendered `<button>Checkout</button>`.
   - `t = 1.42s`: `hydrateRoot()` finishes attaching React event listeners.

You now have **irrefutable proof** of a [hydration race condition](/notes/javascript/hydration): Playwright clicked the server-rendered button 240 ms before React hydrated it.

#### Fixing Both App & Test deterministically

Expose a deterministic readiness signal (or disable interactive controls until hydrated) and wait on it cleanly in your Playwright Page Object:

```typescript
// app/components/CheckoutButton.tsx (app-side fix)
import { useEffect, useState } from 'react';

export function CheckoutButton({ onOpen }: { readonly onOpen: () => void }) {
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setHydrated(true);
  }, []);

  return (
    <button
      type="button"
      data-hydrated={hydrated ? 'true' : 'false'}
      disabled={!hydrated}
      onClick={onOpen}
    >
      Checkout
    </button>
  );
}
```

```typescript
// tests/pages/CheckoutPage.ts (Playwright SDET test-side fix)
import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';

export class CheckoutPage {
  readonly checkoutButton: Locator;
  readonly confirmDialog: Locator;

  constructor(private readonly page: Page) {
    this.checkoutButton = page.getByRole('button', { name: 'Checkout' });
    this.confirmDialog = page.getByRole('dialog', { name: 'Confirm Order' });
  }

  async openConfirmation(): Promise<void> {
    // Playwright's click() automatically waits for `disabled` to become false,
    // eliminating the hydration race without arbitrary waitForTimeout() calls.
    await expect(this.checkoutButton).toBeEnabled();
    await this.checkoutButton.click();
    await expect(this.confirmDialog).toBeVisible();
  }
}
```

---

### Nightmare 2: WebSocket Out-of-Order Frames & Stale REST Overwrites

Consider a live trading or order-status dashboard in `pw-sdet-lab`:
1. Page opens a WebSocket (`/ws`) and simultaneously fetches `GET /api/orders/123` (REST).
2. On a slow CI runner, the WebSocket pushes `{ orderId: '123', status: 'filled', version: 2 }` first.
3. 80 ms later, the slower REST response `{ orderId: '123', status: 'pending', version: 1 }` resolves and overwrites the store back to `'pending'`.
4. Playwright's `expect(statusBadge).toHaveText('filled')` fails intermittently.

#### Diagnosing It in Replay.io

1. Open the failed CI recording and locate the state reducer or store setter (`setOrder`).
2. Add a single retroactive print statement on the reducer entry line:
   ```typescript
   // Retroactive print statement in orderStore.ts
   ({ source, incomingVersion: next.version, currentVersion: state.version, status: next.status })
   ```
3. The Replay Console immediately prints the exact causal sequence:
   ```text
   1. { source: "ws",   incomingVersion: 2, currentVersion: 0, status: "filled"  }
   2. { source: "rest", incomingVersion: 1, currentVersion: 2, status: "pending" }  <-- Stale overwrite!
   ```

#### Fixing the Version Guard (TypeScript)

```typescript
// app/state/orderReducer.ts
export interface OrderState {
  readonly orderId: string;
  readonly status: 'pending' | 'filled' | 'cancelled';
  readonly version: number;
}

export type OrderUpdateSource = 'rest' | 'ws';

export function mergeOrderUpdate(
  current: OrderState | null,
  incoming: OrderState,
  _source: OrderUpdateSource,
): OrderState {
  // Reject stale out-of-order updates regardless of whether they came from REST or WebSocket
  if (current !== null && incoming.version <= current.version) {
    return current;
  }
  return incoming;
}
```

---

## Sharing Deterministic Links Instead of "Works on My Machine"

When you file a Jira ticket or GitHub issue from a Replay recording:

1. **Pin Comments to Exact Execution Points**: Click directly on the failing console log, network response, or print statement hit and add a Replay comment explaining what went wrong.
2. **Share One URL**: Frontend and backend engineers open the link in their browser and land on the *exact* paused call stack, React tree, and network payload—without pulling your branch, seeding a local database, or installing Playwright.
3. **Eliminate Reproduction Ping-Pong**: Instead of 12 back-and-forth Slack messages asking *"what browser version? what seed data?"*, the bug report **is** the live runtime.

---

## Replay MCP: AI-Assisted Root Cause Analysis Without Local Reproduction

**Replay MCP** (Model Context Protocol server for Replay.io) exposes Replay's deterministic debugging engine as structured tools for AI coding agents.

Instead of pasting screenshots or 500-line CI logs into an AI prompt, you hand the agent a **failed CI Replay recording ID** (for example, `rec_9a8f...` from your GitHub Actions Step Summary). The agent can then:

1. Query console errors, uncaught exceptions, and failed Playwright assertions from the recording.
2. Inspect network requests/responses and WebSocket frames at exact timestamps.
3. Evaluate expressions or inspect source-mapped call frames inside the recording—**without ever launching a local browser or trying to reproduce the flake**.
4. Cross-reference the exact failing runtime state with your local repository source code and propose a targeted TypeScript fix.

### Configuring Replay MCP for CLI Agents

Add the Replay MCP server to your MCP client configuration (such as Claude Code, Antigravity CLI, or any MCP-compatible agent runner), supplying your API key via environment variable:

```json
{
  "mcpServers": {
    "replay": {
      "command": "npx",
      "args": ["-y", "@replayio/mcp"],
      "env": {
        "REPLAY_API_KEY": "${REPLAY_API_KEY}"
      }
    }
  }
}
```

### Example Prompting Workflow for an SDET

Once Replay MCP is connected, you can triage a failed CI build directly from the terminal:

```text
Inspect Replay recording ID `7f3c91a2-4e8b-4d1a-9c2f-1a2b3c4d5e6f` from our failed GitHub Actions run.
1. Identify the failed Playwright assertion and the exact timestamp it timed out.
2. Check all network requests and console logs within 2 seconds before the timeout.
3. Inspect the `orderReducer.ts` state transitions to determine whether a REST response overwrote a newer WebSocket frame.
4. Propose a minimal TypeScript fix in our repo with a regression test.
```

### Automating Replay Metadata Extraction for MCP Triage in CI

You can structure your CI job to emit a machine-readable JSON artifact containing failed test titles and their Replay recording IDs—ready to feed into Section 7's automated AI triage pipelines:

```typescript
// scripts/export-replay-triage.ts
import { readFileSync, writeFileSync } from 'node:fs';

interface RawReplayEntry {
  readonly id: string;
  readonly metadata?: {
    readonly test?: {
      readonly title?: string;
      readonly file?: string;
      readonly result?: 'passed' | 'failed' | 'timedOut' | 'skipped';
    };
  };
}

export interface ReplayTriageItem {
  readonly recordingId: string;
  readonly recordingUrl: string;
  readonly testTitle: string;
  readonly testFile: string;
  readonly result: 'failed' | 'timedOut';
}

export function buildTriageManifest(
  entries: ReadonlyArray<RawReplayEntry>,
): ReadonlyArray<ReplayTriageItem> {
  const items: ReplayTriageItem[] = [];

  for (const entry of entries) {
    const result = entry.metadata?.test?.result;
    if (result !== 'failed' && result !== 'timedOut') {
      continue;
    }

    items.push({
      recordingId: entry.id,
      recordingUrl: `https://app.replay.io/recording/${entry.id}`,
      testTitle: entry.metadata?.test?.title ?? 'Unknown test',
      testFile: entry.metadata?.test?.file ?? 'unknown',
      result,
    });
  }

  return items;
}

if (process.argv[2] && process.argv[3]) {
  const raw = JSON.parse(readFileSync(process.argv[2], 'utf-8')) as ReadonlyArray<RawReplayEntry>;
  const manifest = buildTriageManifest(raw);
  writeFileSync(process.argv[3], JSON.stringify(manifest, null, 2), 'utf-8');
}
```

---

## Hands-on Exercise: Reproduce & Fix a Stale-Write Race Condition

**Goal**: Write a Playwright TypeScript test using `page.route()` and `page.routeWebSocket()` that deterministically forces the **REST-after-WebSocket stale overwrite** bug against a mock/lab page, verify that a naive reducer fails, and prove that a version-guarded reducer passes.

1. Use `page.route('**/api/orders/123', ...)` to delay the REST response (`version: 1, status: 'pending'`) by 300 ms.
2. Use `page.routeWebSocket('**/ws', ...)` to immediately send `{ orderId: '123', status: 'filled', version: 2 }`.
3. Assert `expect(page.getByTestId('order-status')).toHaveText('filled')` remains `'filled'` even *after* the delayed REST response finishes.

::: details Solution
```typescript
// tests/ws-ordering-race.spec.ts
import { test, expect } from '@playwright/test';

interface OrderPayload {
  readonly orderId: string;
  readonly status: 'pending' | 'filled' | 'cancelled';
  readonly version: number;
}

test('preserves newer WebSocket order status when stale REST response arrives late', async ({
  page,
}) => {
  const staleRestPayload: OrderPayload = {
    orderId: '123',
    status: 'pending',
    version: 1,
  };

  const freshWsPayload: OrderPayload = {
    orderId: '123',
    status: 'filled',
    version: 2,
  };

  let resolveRestResponse!: () => void;
  const restDelivered = new Promise<void>((resolve) => {
    resolveRestResponse = resolve;
  });

  // 1. Delay the stale REST snapshot so it resolves AFTER the WebSocket frame
  await page.route('**/api/orders/123', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(staleRestPayload),
    });
    resolveRestResponse();
  });

  // 2. Push the newer WebSocket update immediately on connection
  await page.routeWebSocket('**/ws', (ws) => {
    ws.send(JSON.stringify({ type: 'order.updated', payload: freshWsPayload }));
  });

  await page.goto('/orders/123');

  const statusBadge = page.getByTestId('order-status');

  // Fresh WS update renders first
  await expect(statusBadge).toHaveText('filled');

  // Wait until the delayed stale REST response has definitely been delivered
  await restDelivered;

  // With a version-guarded reducer (mergeOrderUpdate), UI must NOT revert to 'pending'
  await expect(statusBadge).toHaveText('filled');
});
```

> **Replay Tip**: Run this test with `REPLAY_ENABLED=true npx playwright test tests/ws-ordering-race.spec.ts --project=replay-chromium` *before* adding the `incoming.version <= current.version` guard, then add a retroactive print statement on your state setter in Replay DevTools to watch `version: 1` overwrite `version: 2`.
:::

---

## Sources & Further Reading

- [Replay.io — How It Works](https://replay.io/how-it-works)
- [Replay.io Documentation](https://docs.replay.io/)
- [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer)
- [Companion Note: Hydration & SSR Mismatches](/notes/javascript/hydration)

---

[Section 6 Topic Tests & Q&A →](./tests-and-qa) · [Next Section: 7. AI, Playwright Agent CLI, MCP & CI/CD →](/learn/playwright/07-ai-mcp-and-cicd/)
