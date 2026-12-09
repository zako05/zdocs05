---
description: "Section 6 Topic Tests and Q&A for Replay.io debugging in Playwright (TypeScript) — 6 targeted architecture questions and TypeScript/YAML configuration drills covering Topics 6.1 and 6.2."
---

# Section 6: Topic Tests & Q&A

Test your understanding of **Replay.io architecture, cost-controlled CI setup, time-travel debugging, and Replay MCP** with these 6 targeted questions and configuration drills (3 per topic). Try answering each prompt before expanding the collapsible solution.

---

## Topic 6.1 — Replay.io Architecture & Playwright Setup

### Q6.1.1 — Trace Viewer vs. Replay.io Under the Hood

**Question**: A teammate argues: *"We already have `trace: 'on-first-retry'` in Playwright. Why would we ever need Replay.io?"* Explain the fundamental architectural difference between Playwright Trace Viewer and Replay.io, and name **two specific failure classes** where Trace Viewer is insufficient.

::: details Answer
**Architectural Difference**:
- **Playwright Trace Viewer** captures **static snapshots** (serialized DOM trees, screenshots, network HAR entries, and already-logged console output) around Playwright actions. It does not preserve the live JavaScript execution state.
- **Replay.io** runs a **deterministic recording browser** (`Replay Chromium`) that records all non-deterministic inputs at the OS/runtime boundary (network bytes, `Date.now()`, `Math.random()`, timers, DOM events, thread scheduling). Replay's cloud can then re-execute the exact same instruction stream deterministically, allowing post-mortem inspection of any closure, heap object, or retroactive print statement.

**Two Failure Classes Where Trace Viewer Falls Short**:
1. **React Hydration / Event Listener Race Conditions**: Trace Viewer proves Playwright clicked a button, but cannot show whether React had attached its event handler yet or what internal hook state existed at that millisecond.
2. **CI-Only Async / WebSocket State Corruption**: When concurrent REST responses, timers, and WebSocket frames interleave in a rare order, Trace Viewer cannot inspect internal reducer variables or evaluate new print expressions without editing code and trying to reproduce the flake again.
:::

---

### Q6.1.2 — Configuration Drill: Safe Dual-Project `playwright.config.ts`

**Drill**: Spot the **three production bugs/anti-patterns** in the following `playwright.config.ts` snippet and write the corrected TypeScript version:

```typescript
// BUGGY playwright.config.ts
import { defineConfig } from '@playwright/test';
import { devices as replayDevices, replayReporter } from '@replayio/playwright';

export default defineConfig({
  reporter: [
    ['list'],
    replayReporter({
      apiKey: 'rwk_live_987654321',
      upload: true,
    }),
  ],
  use: {
    trace: 'on',
    video: 'on',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...replayDevices['Replay Chromium'] },
    },
  ],
});
```

::: details Solution
**Three Bugs / Anti-Patterns**:
1. **Hardcoded API key & unconditional upload**: `apiKey: 'rwk_live_987654321'` leaks a secret into Git, and `upload: true` uploads every local and passing test recording.
2. **Replacing stock `chromium` with Replay Chromium**: Running every PR test under Replay Chromium adds 1.5x–3x runtime overhead unnecessarily instead of isolating Replay in a dedicated `replay-chromium` project.
3. **Double recording overhead (`trace: 'on'`, `video: 'on'`)**: Enabling Playwright trace and video inside the Replay project wastes CPU and distorts timing.

**Corrected `playwright.config.ts`**:
```typescript
import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import { devices as replayDevices, replayReporter } from '@replayio/playwright';

const isReplayEnabled = process.env.REPLAY_ENABLED === 'true';

const reporters: ReporterDescription[] = [['list']];
if (isReplayEnabled) {
  reporters.push(
    replayReporter({
      apiKey: process.env.REPLAY_API_KEY,
      upload: process.env.REPLAY_UPLOAD === 'true',
    }),
  );
}

export default defineConfig({
  reporter: reporters,
  use: {
    trace: 'on-first-retry',
    video: 'off',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'replay-chromium',
      use: {
        ...replayDevices['Replay Chromium'],
        trace: 'off',
        video: 'off',
      },
    },
  ],
});
```
:::

---

### Q6.1.3 — CI Cost Control & Source Maps

**Question**: Your team's GitHub Actions workflow runs 400 Playwright specs on every PR. How would you integrate Replay.io and source maps so that:
1. Passing PRs incur **zero** Replay runtime or upload cost.
2. When a spec fails in CI, engineers still get a readable TypeScript stack trace in Replay DevTools without exposing `.js.map` files to public production users.

::: details Answer
1. **Zero Cost on Passing PRs**:
   - Run the fast `chromium` job first on every PR.
   - Add a downstream `replay-investigate` job with `needs: [e2e-fast]` and <code v-pre>if: ${{ always() && (github.event_name == 'workflow_dispatch' || needs.e2e-fast.result == 'failure') }}</code>.
   - Inside that job, run with `--project=replay-chromium --max-failures 3` and upload **only** recordings whose test result is `failed` or `timedOut`.
2. **Secure Source Maps**:
   - For ephemeral CI preview servers that are only reachable inside the GitHub Actions runner (`localhost`), build with `sourcemap: true` so Replay Chromium captures the `.js.map` files automatically.
   - For publicly accessible staging/production builds, build with `sourcemap: 'hidden'` (no `//# sourceMappingURL` comment served to public browsers) and upload the `.js.map` files privately to Replay during the CI build step.
:::

---

## Topic 6.2 — Time-Travel Debugging & Replay MCP

### Q6.2.1 — Diagnosing a Hydration Race Condition

**Question**: A CI Playwright test clicks a server-rendered **"Submit Payment"** button, and the subsequent confirmation modal never appears. Playwright Trace Viewer confirms the button was visible and clicked. Walk through the exact steps in **Replay DevTools** to prove whether this is a hydration race condition vs. a broken API call.

::: details Answer
1. **Locate the Click Event**: Open the failed Replay recording and jump to the DOM `click` event on the button in the **Events** panel.
2. **Add a Retroactive Print Statement on the React Handler**: Open the component's `.tsx` file and add a print statement on the first line of `onClick` (e.g., `({ isSubmitting, amount })`).
   - If Replay shows **1 hit** and you see a subsequent failed `POST /api/payments` in the **Network Monitor**, it is an API or handler bug—not hydration.
   - If Replay shows **0 hits** even though the DOM `click` event fired, React had not attached its event listeners yet.
3. **Confirm Against `hydrateRoot()`**: Add a second retroactive print statement on `hydrateRoot(...)` (or a `useEffect` mount hook) and compare its timestamp against the `click` timestamp. If `click` precedes `hydrateRoot()`, you have confirmed a [hydration race condition](/notes/javascript/hydration).
:::

---

### Q6.2.2 — TypeScript Drill: Guarding Against Out-of-Order WebSocket & REST Updates

**Drill**: In your Replay recording, a retroactive print statement on your order store reveals that a delayed REST response (`version: 3`, `status: 'processing'`) arrived *after* a WebSocket frame (`version: 4`, `status: 'shipped'`), causing the UI to regress. Implement a strict, generic TypeScript helper `applyVersionedUpdate<T extends { readonly version: number }>` that prevents stale overwrites while allowing equal-or-higher updates only when strictly newer (`incoming.version > current.version`).

::: details Solution
```typescript
export interface VersionedEntity {
  readonly version: number;
}

export function applyVersionedUpdate<T extends VersionedEntity>(
  current: T | null,
  incoming: T,
): T {
  if (current !== null && incoming.version <= current.version) {
    return current;
  }
  return incoming;
}

// Usage check:
interface OrderSnapshot extends VersionedEntity {
  readonly orderId: string;
  readonly status: 'processing' | 'shipped';
}

const afterWs = applyVersionedUpdate<OrderSnapshot>(null, {
  orderId: 'ord_42',
  status: 'shipped',
  version: 4,
});

const afterLateRest = applyVersionedUpdate(afterWs, {
  orderId: 'ord_42',
  status: 'processing',
  version: 3,
});
// afterLateRest.status === 'shipped' (version 4 preserved)
```
:::

---

### Q6.2.3 — Replay MCP Workflow & Limitations

**Question**: Explain how **Replay MCP** changes an AI coding agent's debugging workflow for a flaky CI test compared to giving the agent only the Playwright CLI error log. What prerequisite must your CI pipeline satisfy for an agent to use Replay MCP effectively?

::: details Answer
**How Replay MCP Changes the Workflow**:
- **Without Replay MCP**: An AI agent only sees the final assertion error (e.g., `Timeout 5000ms waiting for locator`) and must guess at root causes or ask you to reproduce the bug locally.
- **With Replay MCP**: Given a failed CI **Replay recording ID**, the agent can directly query the deterministic recording—inspecting console exceptions, network/WebSocket timelines, and runtime values at exact execution points—and then cross-reference those facts with your repository source code to propose an accurate fix *without local reproduction*.

**CI Prerequisites**:
1. The failed test must have been recorded with Replay Chromium and **uploaded** to Replay's cloud (`REPLAY_API_KEY`).
2. The CI pipeline must surface the **recording ID / URL** (e.g., in `$GITHUB_STEP_SUMMARY`, PR comment, or a JSON triage manifest) so the engineer or automated CI bot can pass that ID to the MCP-connected agent.
3. Source maps must be available for the recording so the agent inspects original TypeScript/TSX frames rather than minified bundles.
:::

---

[← Back to Section 6 Overview & Capstone](./) · [Next Section: 7. AI, Playwright Agent CLI, MCP & CI/CD →](/learn/playwright/07-ai-mcp-and-cicd/)
