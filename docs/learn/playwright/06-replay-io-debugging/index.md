---
description: "Section 6 study guide for Deep-Dive Debugging with Replay.io in Playwright (TypeScript) — covering deterministic time-travel recording vs Trace Viewer, @replayio/playwright CI setup, retroactive print statements, hydration and WebSocket race conditions, Replay MCP, and a CI investigation capstone."
---

# Section 6: Deep-Dive Debugging — Replay.io

Most Playwright failures are straightforward: a changed locator, a 500 response, or an expired test token. For those 90% of failures, Playwright's built-in **Trace Viewer** is fast, free, and sufficient.

The remaining 10% are the bugs that eat entire engineering sprints: **CI-only race conditions**, **React hydration mismatches**, **WebSocket out-of-order frames**, and **Heisenbugs** that vanish the moment you run the test locally. You cannot `console.log()` your way out of a failure you cannot reproduce.

**Replay.io** solves this with a deterministic recording browser. Instead of capturing static DOM snapshots like Trace Viewer, it records every non-deterministic input at the OS/runtime boundary so the *exact* failed CI execution can be replayed, inspected with retroactive print statements, shared as a URL, or analyzed directly by an AI agent via **Replay MCP**.

> **Companion Notes**: [Hydration & SSR Mismatches](/notes/javascript/hydration) · [Playwright Trace Viewer Docs](https://playwright.dev/docs/trace-viewer)
> **Official Docs**: [How Replay.io Works](https://replay.io/how-it-works) · [Replay.io Documentation](https://docs.replay.io/)

---

## Learning Checklist

Work through each topic in order, complete the hands-on exercise at the end of each guide, and test your mastery in the Topic Tests & Q&A before building the capstone lab.

- [ ] [6.1 Replay.io Architecture & Playwright Setup](./01-replay-io-architecture-and-setup) — Deterministic recording browser vs Playwright Trace Viewer, when to use each, installing `@replayio/playwright` & `npx replayio install`, `replayDevices['Replay Chromium']`, `replayReporter`, cost-controlled CI upload in GitHub Actions, and source map strategy.
- [ ] [6.2 Time-Travel Debugging & Replay MCP](./02-time-travel-debugging-and-mcp) — Retroactive print statements (logpoints) evaluated after CI finishes, jumping to exceptions/network/React state transitions, diagnosing hydration & WebSocket race conditions, sharing deterministic links with devs, and using Replay MCP for AI-assisted root cause analysis.
- [ ] [Section 6: Topic Tests & Q&A](./tests-and-qa) — 6 targeted architecture questions and TypeScript/YAML configuration drills covering Topics 6.1–6.2.
- [ ] **Section 6 Capstone Project** — Build the Replay-Enabled Flaky Race Condition Investigation Lab in CI below.

---

## Trace Viewer vs. Replay.io at a Glance

| Dimension | Playwright Trace Viewer | Replay.io (`@replayio/playwright`) |
| :--- | :--- | :--- |
| **What It Records** | DOM snapshots, screenshots, action metadata, network HAR, console logs | Low-level non-deterministic runtime inputs (network bytes, timers, `Date.now()`, `Math.random()`, DOM events) |
| **Post-Mortem Execution** | Static replay of captured snapshots — cannot evaluate new expressions | Full deterministic re-execution in the cloud — inspect any closure, variable, or call stack |
| **Adding Logs After Failure** | Impossible without editing code and re-running | Add **retroactive print statements** on any line of JS/TS and see every hit instantly |
| **Best Used For** | Locator issues, layout shifts, failed assertions, 4xx/5xx API payloads | CI-only Heisenbugs, hydration races, React state desync, WebSocket ordering bugs |
| **Runtime & Storage Cost** | Minimal overhead; stored as local/CI `.zip` artifacts | Higher CPU/memory overhead; cloud upload metered per recording |
| **Recommended CI Policy** | `trace: 'on-first-retry'` for all projects | Dedicated `replay-chromium` project triggered on-demand, nightly, or failure-only retries |

---

## Section 6 Capstone Project: Replay-Enabled Flaky Race Condition Investigation Lab in CI

Put Topics 6.1 and 6.2 into practice inside your `pw-sdet-lab` repository by engineering an intentional, realistic CI race condition, capturing it deterministically with Replay.io in GitHub Actions, and documenting a reproducible root-cause report.

### Project Goal

Build a **Replay-Enabled Flaky Investigation Lab** that demonstrates:

1. A Playwright TypeScript project (`replay-chromium`) configured alongside your standard Chromium project without slowing down everyday PR runs.
2. Two realistic, non-deterministic failure scenarios in `pw-sdet-lab`:
   - **Scenario A (Hydration / Early Interaction Race)**: A Playwright test clicks a CTA button during a simulated client-side hydration window before React attaches event listeners, causing a silent dropped click on slow CI runners.
   - **Scenario B (Out-of-Order WebSocket / Async State Race)**: Two concurrent async updates (a stale REST fetch and a newer WebSocket price tick) resolve in nondeterministic order, occasionally overwriting fresh UI state with stale data.
3. A **cost-controlled GitHub Actions workflow** that runs the Replay project on failure/dispatch, uploads recordings *only for failed tests*, and posts the Replay recording URL(s) to the GitHub Actions Step Summary (`$GITHUB_STEP_SUMMARY`).
4. A **post-mortem investigation report** produced using retroactive print statements (and optionally Replay MCP) pinpointing the exact line, frame, and state transition that caused each failure.

### Architecture & Folder Layout

```text
pw-sdet-lab/
├── playwright.config.ts               # Standard chromium + replay-chromium projects & replayReporter
├── tests/
│   ├── hydration-race.spec.ts         # Reproduces early-click during hydration window
│   └── ws-ordering-race.spec.ts       # Reproduces REST vs WebSocket stale-write race
├── scripts/
│   └── summarize-replays.ts           # Reads Replay metadata & writes markdown links to Step Summary
├── .github/
│   └── workflows/
│       └── replay-debug.yml           # On-demand & failure-only Replay CI workflow with source maps
└── docs/
    └── postmortem-replay-lab.md       # Root cause analysis with recording URLs & logpoint findings
```

### Requirements

1. **Dual-Project `playwright.config.ts`**:
   - Keep `chromium` as the fast default project with `trace: 'on-first-retry'`.
   - Add a `replay-chromium` project using `replayDevices['Replay Chromium']` from `@replayio/playwright`.
   - Configure `replayReporter` with `apiKey: process.env.REPLAY_API_KEY` and `upload: process.env.REPLAY_UPLOAD === 'true'` so local runs never leak recordings unexpectedly.
2. **Source Map Readiness**:
   - Configure your Vite/bundler build for CI test builds to emit `sourcemap: true` (or `'hidden'`) so Replay DevTools maps bundled frames back to original `.ts`/`.tsx` files.
3. **Cost-Controlled CI Workflow (`.github/workflows/replay-debug.yml`)**:
   - Trigger via `workflow_dispatch` (with a `grep` input to target a specific flaky spec) and optionally on a nightly `schedule`.
   - Cache or install the Replay Chromium runtime via `npx replayio install`.
   - Run Playwright with `--project=replay-chromium --retries=1` and upload recordings **only when a test fails**.
   - Emit the failed recording URLs/IDs into `$GITHUB_STEP_SUMMARY` so engineers (or a Replay MCP-connected AI agent) can open them with one click.
4. **Time-Travel Post-Mortem (`docs/postmortem-replay-lab.md`)**:
   - Open a failed CI recording in Replay DevTools.
   - Add at least **two retroactive print statements** (e.g., logging hydration flag state on click, or logging `{ source, sequenceId, payload }` inside the state reducer).
   - Document the exact execution order, network/WebSocket timestamps, and the code fix (both app-side and test-side).

### Acceptance Criteria

- [ ] `npx tsc --noEmit` passes with zero errors under `"strict": true`.
- [ ] `npx playwright test --project=chromium` runs normally without requiring `REPLAY_API_KEY`.
- [ ] `npx playwright test --project=replay-chromium` records executions locally and uploads only failed runs in CI.
- [ ] Source maps resolve cleanly in Replay DevTools (original TypeScript lines visible, not minified bundle chunks).
- [ ] Post-mortem report includes exact retroactive print expressions, root cause explanation, and verified fix.

---

[Start Topic 6.1: Replay.io Architecture & Playwright Setup →](./01-replay-io-architecture-and-setup) · [Jump to Topic Tests & Q&A →](./tests-and-qa)
