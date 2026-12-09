---
description: "Section 5 Topic Tests & Q&A: 9 architecture questions and TypeScript/YAML drills covering GitHub Actions sharding, Docker, Currents.dev orchestration, alternatives, and Checkly Monitoring-as-Code."
---

# Section 5: Topic Tests & Q&A

Use these 9 targeted questions and YAML/TypeScript drills to validate your mastery of **Section 5: CI/CD — GitHub Actions, Currents.dev & Alternatives** before moving on to Section 6.

---

## 5.1 GitHub Actions, Docker & Native Sharding

### Q1. Why does Playwright need a separate `tsc --noEmit` job in CI, and where should it sit in the workflow DAG?

::: details Answer
Playwright's built-in transpiler strips TypeScript types at execution time without running the TypeScript type-checker. As a result, type mismatches in Page Objects, custom fixtures, or API contracts will not stop `npx playwright test` from booting containers and may only surface deep into a run (or never, if the mismatch is purely type-level).

Placing a lightweight `typecheck` job (`npx tsc --noEmit`) at the root of the DAG and declaring `needs: [typecheck]` on all E2E shard jobs ensures broken TypeScript fails in ~10–20 seconds before any browser containers are provisioned.
:::

### Q2. Why should you pass `options: --ipc=host` on `mcr.microsoft.com/playwright` containers, and why is caching `~/.cache/ms-playwright` generally discouraged?

::: details Answer
1. **`--ipc=host`**: Docker defaults `/dev/shm` (shared memory) to **64 MB**. Chromium relies heavily on `/dev/shm` for multi-process rendering and IPC; under parallel worker load, exhausting 64 MB causes intermittent `Target page, context or browser has been closed` crashes. `--ipc=host` shares the host's `/dev/shm` (or allows full shared memory), eliminating those crashes.
2. **Caching `~/.cache/ms-playwright`**: Playwright officially discourages caching browser binaries in GitHub Actions because restoring a ~500 MB–1 GB archive over GitHub's cache network is frequently *slower* than downloading fresh binaries from Playwright's CDN, and you still have to run OS-level `--with-deps` installation anyway. If you want zero browser install time, use the pinned official Docker image instead.
:::

### Q3. YAML Drill — Write the `merge-reports` job that downloads 4 shard blobs and runs even if 1 shard failed (but not if cancelled).

Write the `merge-reports` GitHub Actions job YAML assuming the upstream job is named `e2e` and uploaded artifacts named `blob-report-1` through `blob-report-4`.

::: details Solution
```yaml
merge-reports:
  name: Merge Playwright Reports
  needs: [e2e]
  if: ${{ !cancelled() }}
  runs-on: ubuntu-latest
  timeout-minutes: 10
  steps:
    - uses: actions/checkout@v4
    - uses: actions/setup-node@v4
      with:
        node-version: 22
        cache: npm
    - run: npm ci
    - name: Download all shard blobs
      uses: actions/download-artifact@v4
      with:
        path: all-blob-reports
        pattern: blob-report-*
        merge-multiple: true
    - name: Merge blobs into HTML report
      run: npx playwright merge-reports --reporter html ./all-blob-reports
    - name: Upload unified HTML report
      uses: actions/upload-artifact@v4
      with:
        name: playwright-html-report
        path: playwright-report/
        retention-days: 14
```
:::

---

## 5.2 Currents.dev Orchestration & Analytics

### Q4. Explain the "straggler shard" problem in static `--shard=x/y` and how Currents.dev `pwc-p` eliminates it.

::: details Answer
Static `--shard=x/y` partitions test files deterministically *before* the run starts based purely on file/test count—ignoring historical execution time and runtime retries. If two slow 5-minute specs land on Shard 1 while Shard 2 gets two 30-second specs, Shard 2 sits idle for 9 minutes while the entire CI pipeline waits on Shard 1 (the "straggler").

Currents.dev `pwc-p` uses **dynamic queue orchestration**: a central cloud queue orders specs by historical duration (longest-first), and each parallel CI worker requests the next spec only when it finishes its current one. Fast workers automatically absorb more specs, and if one worker slows down due to retries, other workers drain the rest of the queue—minimizing total wall-clock time.
:::

### Q5. Why must `--ci-build-id` include <code v-pre>${{ github.run_attempt }}</code> in GitHub Actions?

::: details Answer
When an engineer clicks **"Re-run failed jobs"** or **"Re-run all jobs"** in GitHub Actions, `github.run_id` stays identical while `github.run_attempt` increments (`1` → `2`). If `--ci-build-id` only uses <code v-pre>${{ github.run_id }}</code>, Currents.dev sees an already-completed run ID and cannot cleanly open a fresh orchestration queue for the retry. Appending <code v-pre>-${{ github.run_attempt }}</code> guarantees every retry attempt gets a unique, conflict-free Currents build ID.
:::

### Q6. TypeScript Drill — Conditionally enable `currentsReporter` in `playwright.config.ts`.

Write a `resolveReporters()` helper in TypeScript for `playwright.config.ts` that:
- Locally (`!process.env.CI`), returns `[['list'], ['html', { open: 'on-failure' }]]`.
- In CI with `CURRENTS_RECORD_KEY` set, returns `[['github'], currentsReporter(currentsConfig)]`.
- In CI *without* `CURRENTS_RECORD_KEY`, falls back to `[['github'], ['blob', { outputDir: 'blob-report' }]]`.

::: details Solution
```ts
import type { ReporterDescription } from '@playwright/test';
import { currentsReporter, type CurrentsConfig } from '@currents/playwright';
import currentsConfig from './currents.config';

export function resolveReporters(): ReporterDescription[] {
  const isCI = Boolean(process.env.CI);
  const hasCurrentsKey = Boolean(process.env.CURRENTS_RECORD_KEY);

  if (!isCI) {
    return [
      ['list'],
      ['html', { open: 'on-failure' }],
    ];
  }

  if (hasCurrentsKey) {
    return [
      ['github'],
      currentsReporter(currentsConfig satisfies CurrentsConfig),
    ];
  }

  return [
    ['github'],
    ['blob', { outputDir: 'blob-report' }],
  ];
}
```
:::

---

## 5.3 Currents Alternatives & Checkly Monitoring-as-Code

### Q7. Match the right Playwright orchestration/reporting tool to each engineering constraint.

1. A fintech company with strict zero-data-egress compliance wants 80% cheaper CI compute on their own AWS Spot VMs.
2. A startup wants 300 tests to finish in ~90 seconds without maintaining any GitHub Actions matrix YAML.
3. A team already happy with Allure reports only wants dynamic queue splitting across their existing CI runners.
4. A team needs pixel/DOM visual regression diffs posted directly on GitHub PRs.

::: details Answer
1. **TraceLoom** (BYOC orchestration on your own AWS/GCP Spot instances — no SaaS data egress).
2. **Endform** (serverless per-test micro-VMs — 1 test per isolated micro-VM, zero matrix sharding YAML).
3. **Knapsack Pro (Queue Mode)** (pure dynamic queue splitting that pairs cleanly with existing reporters like Allure).
4. **Argos CI** (Playwright-native visual testing & PR diff review).
:::

### Q8. How does Checkly synthetic monitoring differ from CI E2E testing, and what is the difference between `npx checkly test` and `npx checkly deploy`?

::: details Answer
- **CI E2E vs. Synthetic Monitoring**: CI E2E runs *pre-merge/pre-deploy* against staging or ephemeral preview environments to block code regressions. Checkly synthetic monitoring runs *post-deploy, 24/7 on a schedule* from multiple global regions against live production to detect outages, DNS/SSL failures, third-party API breakages, and regional latency spikes.
- **`npx checkly test`**: Executes your local Checkly checks on-demand against a target URL (e.g., a PR preview or staging URL via `-e ENVIRONMENT_URL=...`) without modifying production schedules.
- **`npx checkly deploy`**: Syncs your Git-versioned `checkly.config.ts` and `*.check.ts` constructs to Checkly's cloud so they run continuously on their configured global schedules.
:::

### Q9. TypeScript Drill — Write a Checkly `BrowserCheck` with cross-region retry and Slack alerting.

Write a TypeScript snippet defining a `BrowserCheck` (`'prod-checkout-monitor'`) that runs `../tests/synthetics/checkout.spec.ts` every 10 minutes from `us-east-1` and `eu-central-1`, retries twice in a *different* region on failure (`sameRegion: false`), and alerts an imported `slackAlert` channel.

::: details Solution
```ts
import path from 'node:path';
import {
  BrowserCheck,
  Frequency,
  RetryStrategyBuilder,
} from 'checkly/constructs';
import { slackAlert } from './alert-channels';

new BrowserCheck('prod-checkout-monitor', {
  name: 'Production Checkout Synthetic Monitor',
  activated: true,
  frequency: Frequency.EVERY_10M,
  locations: ['us-east-1', 'eu-central-1'],
  alertChannels: [slackAlert],
  code: {
    entrypoint: path.join(__dirname, '../tests/synthetics/checkout.spec.ts'),
  },
  retryStrategy: RetryStrategyBuilder.fixedStrategy({
    baseBackoffSeconds: 10,
    maxRetries: 2,
    sameRegion: false,
  }),
});
```
:::

---

[← Section 5 Overview](./index) · [5.1 GitHub Actions & Sharding](./01-github-actions-and-sharding) · [5.2 Currents.dev](./02-currents-dev-and-orchestration) · [5.3 Alternatives & Checkly](./03-orchestration-alternatives-and-checkly) · [Next Section: 6. Replay.io Debugging →](/learn/playwright/06-replay-io-debugging/)
