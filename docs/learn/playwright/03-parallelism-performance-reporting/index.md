---
description: "Section 3 overview for Playwright for SDETs (TypeScript): OS worker parallelism, race-free data isolation, E2E performance engineering, custom TypeScript reporters, blob merging, and the Section 3 Capstone Project."
---

# Section 3: Workers, Parallelism, Performance & Reporting

> **Goal**: Engineer Playwright suites that execute in **minutes instead of hours** without introducing flakiness — by mastering OS worker processes, deterministic per-worker data isolation, aggressive E2E speed optimizations, and custom TypeScript telemetry reporters.

---

## Why This Section Matters

A Playwright suite with 20 tests is easy to keep fast. A production suite with 400+ tests running on every pull request quickly collapses under three failure modes:

1. **Data collisions under parallelism** — tests pass locally with `--workers=1` but randomly fail in CI when 4–8 worker processes mutate the same user, cart, or database record simultaneously.
2. **Death by a thousand cuts** — UI logins, `waitUntil: 'networkidle'`, arbitrary `waitForTimeout()` calls, third-party analytics scripts, and always-on video recording bloat a 3-minute suite into a 25-minute bottleneck.
3. **Blind CI runs** — when a sharded run fails or slows down, raw console logs don't tell you *which* tests are flaking, *which* steps regressed in latency, or *what* backend state caused the failure.

This section gives you the architecture and TypeScript tooling to solve all three systematically.

---

## Section 3 Study Checklist

- [ ] [3.1 Workers, Parallelism & Data Isolation](./01-workers-and-parallelism) — OS worker processes, `fullyParallel`, `serial` vs `parallel` modes, worker restarts, `workerIndex` vs `parallelIndex`, CI worker sizing, and race-free per-worker data isolation
- [ ] [3.2 Performance Optimization & Speed Engineering](./02-performance-and-speed) — profiling E2E bottlenecks, API seeding over UI setup, selective `page.route()` asset/analytics blocking, eliminating `networkidle` and `waitForTimeout()`, artifact cost tuning, `reuseExistingServer`, and worker-scoped fixture reuse
- [ ] [3.3 Reporters, Custom TS Reporters & Trace Artifacts](./03-reporters-and-artifacts) — built-in reporters, merging sharded `blob` reports via CLI, building a custom TypeScript `Reporter` (`onBegin`, `onTestEnd`, `onStepEnd`, `onEnd`), `testInfo.attach()`, and CLI Trace Viewer mastery
- [ ] [Section 3 Topic Tests & Q&A](./tests-and-qa) — 9 targeted architecture questions and TypeScript coding drills covering 3.1–3.3

---

## Section 3 Capstone Project: High-Speed Parallel Suite + Custom Metrics Reporter

Build a production-grade parallel execution & observability layer for your `pw-sdet-lab` (or any multi-spec Playwright TypeScript repository).

### Capstone Objectives

1. **Race-Free Parallel Execution (`fullyParallel: true`)**
   - Enable `fullyParallel: true` in `playwright.config.ts` and dynamically size `workers` based on `process.env.CI` and available CPU cores.
   - Create a **worker-scoped isolation fixture** keyed by `testInfo.parallelIndex` that provisions a dedicated tenant/user namespace (and cleans up or resets it deterministically) so 4+ workers never collide on shared state.
   - Ensure at least 12 tests across 3 spec files pass 3 consecutive times with `--repeat-each=3 --workers=4`.

2. **Speed Engineering Pipeline**
   - Replace all UI login and prerequisite creation steps with direct `APIRequestContext` seeding.
   - Add an `auto` test fixture that blocks third-party analytics, ads, and non-essential telemetry via `page.route()`.
   - Configure cost-optimized artifacts: `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`, `video: 'retain-on-failure'`.
   - Attach structured diagnostic payloads (recent failed HTTP responses + test timing breakdown) via `testInfo.attach()` whenever a test fails.

3. **Custom TypeScript Metrics Reporter (`MetricsReporter`)**
   - Implement Playwright's `Reporter` interface in `reporters/metrics-reporter.ts` using `onBegin`, `onTestEnd`, `onStepEnd`, and `onEnd`.
   - Track:
     - Total passed, failed, skipped, and **flaky** tests (tests that failed on attempt 0 and passed on a retry).
     - **Top 5 slowest tests** and **Top 5 slowest `test.step()` calls** across the run.
     - **Duration percentiles** (`p50`, `p95`) computed from `TestResult.duration`.
   - Output a clean terminal summary AND write a machine-readable `test-results/metrics-summary.json` artifact suitable for CI dashboards or Slack notifications.

4. **Sharded Blob Merge Verification**
   - Run the suite locally as two simulated shards using the `blob` reporter and merge them into a single HTML report via CLI:

```bash
# Shard 1 & Shard 2 producing blob archives
npx playwright test --shard=1/2 --reporter=blob
npx playwright test --shard=2/2 --reporter=blob

# Merge into unified HTML + custom metrics report
npx playwright merge-reports --reporter=html ./blob-report

# Inspect a failure trace directly from the CLI
npx playwright show-trace test-results/<failed-test-dir>/trace.zip
```

### Target Project Layout

```text
pw-sdet-lab/
├── playwright.config.ts          # Dynamic workers, artifact tuning, multi-reporter setup
├── fixtures/
│   ├── worker-isolation.ts       # Worker-scoped account/namespace keyed by parallelIndex
│   ├── network-hygiene.ts        # Auto fixture blocking trackers + attaching failed API logs
│   └── index.ts                  # Merged test export via mergeTests()
├── reporters/
│   └── metrics-reporter.ts       # Custom TS Reporter (slowest tests, slowest steps, flake summary)
└── tests/
    ├── orders.spec.ts            # API-seeded parallel specs
    ├── catalog.spec.ts
    └── checkout.spec.ts
```

### Definition of Done

- [ ] `npx tsc --noEmit` exits with code `0` (strict mode enabled).
- [ ] `npx playwright test --workers=4 --repeat-each=3` passes with zero flaky failures.
- [ ] `test-results/metrics-summary.json` is generated on every run with `p50`, `p95`, `topSlowestTests`, `topSlowestSteps`, and `flakyTests`.
- [ ] Two local shards merge cleanly with `npx playwright merge-reports --reporter=html ./blob-report`.

---

## Navigation

- **Previous Section**: [Section 2: Browser Contexts, Auth & Multi-Tab State](../02-contexts-auth-and-state/)
- **Start Section 3**: [3.1 Workers, Parallelism & Data Isolation](./01-workers-and-parallelism)
- **Practice & Drills**: [Section 3 Topic Tests & Q&A](./tests-and-qa)
- **Next Section**: [Section 4: APIs — REST, GraphQL & WebSockets](../04-apis-rest-graphql-websockets/)
