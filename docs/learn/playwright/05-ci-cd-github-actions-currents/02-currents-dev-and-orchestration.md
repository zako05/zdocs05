---
description: "Eliminate straggler shards in Playwright CI with Currents.dev: dynamic queue orchestration via @currents/playwright and pwc-p run, currents.config.ts, GitHub Actions YAML, flake tracking, and PR status checks."
---

# 5.2 Currents.dev Orchestration & Analytics

Native Playwright `--shard=x/y` + `blob` merge is a great starting point, but once a TypeScript E2E suite crosses ~150–300 tests (especially with mixed fast UI checks and slow multi-step flows like checkout, hardware wallet pairing, or Electron bootups in [`trezor/trezor-suite`](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e)), two scaling walls appear:

1. **The Straggler Shard Problem**: Static sharding splits specs blindly by file/test count, not historical duration—leaving 3 runners idle while 1 overloaded shard drags on for 8 extra minutes.
2. **Zero Historical Observability**: Static HTML artifacts vanish after 14 days and cannot answer *"Which tests flaked >5% this week?"*, *"Did this exact error already fail on 4 other PRs?"*, or *"Which commit doubled our P95 spec duration?"*

**Currents.dev** solves both problems by pairing **dynamic cloud orchestration** with **Playwright-native test analytics**.

---

## Good to Know (Prerequisites)

- **Static vs. Dynamic Sharding**:
  - **Static sharding** (`--shard=1/4`): Partitioning happens *before* execution starts. Every machine gets a fixed slice of specs regardless of runtime variance or retries.
  - **Dynamic queue orchestration** (Currents `pwc-p`): A central cloud coordinator holds the queue of spec files sorted by historical duration (longest-first). Each CI machine pulls the next spec only when it finishes its current one, naturally equalizing finish times across all machines.
- **CI Build ID (`--ci-build-id`)**: When 6 independent GitHub Actions jobs run in parallel, the orchestration server needs a shared correlation key (e.g., <code v-pre>${{ github.run_id }}-${{ github.run_attempt }}</code>) to know all 6 workers belong to the **same test run**.
- **Secrets Management**: Currents requires a `CURRENTS_RECORD_KEY` (secret, authenticates uploads and orchestration) and a `CURRENTS_PROJECT_ID` (identifies the dashboard project).

---

## 1. Why Static `--shard` Suffers from "Straggler" Shards

Consider 8 spec files distributed across 4 static shards (`--shard=1/4` through `4/4`):

```text
Static Sharding (--shard=x/4) — Total Wall-Clock Time: 11m 00s
Shard 1: [checkout.spec 5m] [billing.spec 6m]            => 11m 00s  <-- Straggler!
Shard 2: [login.spec 1m]    [nav.spec 1m]                =>  2m 00s  (9m idle!)
Shard 3: [profile.spec 2m]  [settings.spec 1m]           =>  3m 00s  (8m idle!)
Shard 4: [search.spec 2m]   [filters.spec 2m]            =>  4m 00s  (7m idle!)

Dynamic Queue Orchestration (Currents pwc-p) — Total Wall-Clock Time: ~6m 00s
Worker 1: [billing.spec 6m]                              =>  6m 00s
Worker 2: [checkout.spec 5m] [nav.spec 1m]               =>  6m 00s
Worker 3: [profile.spec 2m]  [filters.spec 2m] [login 1m]=>  5m 00s
Worker 4: [search.spec 2m]   [settings.spec 1m]          =>  3m 00s (or finishes even faster as queue drains)
```

Static sharding also degrades further whenever **retries** trigger: if Shard 1 hits a 2-retry flake on a 3-minute spec, Shard 1 balloons by +6 minutes while Shards 2–4 have already shut down. With Currents' dynamic queue, other free workers absorb the remaining specs automatically.

---

## 2. How Currents.dev Works: Reporter Mode vs. Orchestration (`pwc-p`)

Currents integrates with Playwright via `@currents/playwright` in two tiers:

1. **Reporter-Only Mode (`currentsReporter`)**: Keep your existing `npx playwright test` (or native `--shard`), attach `currentsReporter()` in `playwright.config.ts`, and stream results, traces, screenshots, and videos to Currents.dev for analytics.
2. **Full Orchestration Mode (`npx pwc-p run`)**: Uses the Currents Playwright CLI orchestrator (`pwc-p`, short for *Playwright Currents Parallel*) to dynamically lease spec files from Currents' cloud queue across `N` parallel CI containers **and** stream full telemetry/artifacts automatically.

Install the package:

```bash
npm install -D @currents/playwright
```

### Configuring `currents.config.ts`

Keep Currents credentials and orchestration tuning in a strongly typed `currents.config.ts` at the repo root:

```ts
// currents.config.ts
import type { CurrentsConfig } from '@currents/playwright';

const config: CurrentsConfig = {
  recordKey: process.env.CURRENTS_RECORD_KEY ?? '',
  projectId: process.env.CURRENTS_PROJECT_ID ?? '',
  ciBuildId: process.env.CURRENTS_CI_BUILD_ID,
  // Tag runs by branch or suite type for dashboard filtering
  tag: [
    process.env.GITHUB_REF_NAME ?? 'local',
    process.env.TEST_SUITE ?? 'e2e',
  ],
  // Attach full traces, screenshots, and videos for failed/flaky tests
  coverage: {
    projects: true,
  },
};

export default config;
```

### Integrating `currentsReporter` in `playwright.config.ts`

```ts
// playwright.config.ts
import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import { currentsReporter, type CurrentsConfig } from '@currents/playwright';
import currentsConfig from './currents.config';

const isCI = Boolean(process.env.CI);
const useCurrents = Boolean(process.env.CURRENTS_RECORD_KEY);

function buildReporters(): ReporterDescription[] {
  const reporters: ReporterDescription[] = isCI ? [['github']] : [['list'], ['html', { open: 'on-failure' }]];

  if (useCurrents) {
    // Pass typed CurrentsConfig directly to the reporter
    reporters.push(currentsReporter(currentsConfig satisfies CurrentsConfig));
  }

  return reporters;
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  reporter: buildReporters(),
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    // Currents automatically uploads generated traces/videos/screenshots to cloud storage
    trace: 'on-first-retry',
    video: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
});
```

---

## 3. Complete GitHub Actions YAML for Currents Dynamic Orchestration

Notice two major simplifications compared to native sharding:
- **No `--shard=x/y` math** — every parallel worker runs the exact same `npx pwc-p run` command and pulls specs from the shared queue.
- **No `blob` upload or `merge-reports` job** — Currents aggregates all workers in real time under a single `--ci-build-id` and publishes a unified GitHub PR commit status check and summary comment.

```yaml
# .github/workflows/playwright-currents.yml
name: Playwright E2E (Currents Orchestration)

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  merge_group:

concurrency:
  group: currents-e2e-${{ github.ref }}
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' && github.event_name != 'merge_group' }}

jobs:
  typecheck:
    name: TypeScript Gate
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npm run typecheck

  e2e-currents:
    name: Currents Worker ${{ matrix.worker }}
    needs: [typecheck]
    runs-on: ubuntu-latest
    timeout-minutes: 20
    container:
      image: mcr.microsoft.com/playwright:v1.52.0-noble
      options: --ipc=host
    strategy:
      fail-fast: false
      matrix:
        # 4 identical workers pulling from the same Currents dynamic queue
        worker: [1, 2, 3, 4]
    env:
      CI: 'true'
      BASE_URL: ${{ vars.STAGING_BASE_URL || 'http://localhost:3000' }}
      CURRENTS_RECORD_KEY: ${{ secrets.CURRENTS_RECORD_KEY }}
      CURRENTS_PROJECT_ID: ${{ secrets.CURRENTS_PROJECT_ID }}
      # Include run_attempt so re-running failed jobs creates a clean Currents run
      CURRENTS_CI_BUILD_ID: ${{ github.run_id }}-${{ github.run_attempt }}
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Install dependencies
        run: npm ci

      - name: Run orchestrated Playwright suite
        run: >-
          npx pwc-p run
          --key "$CURRENTS_RECORD_KEY"
          --project-id "$CURRENTS_PROJECT_ID"
          --ci-build-id "$CURRENTS_CI_BUILD_ID"
          --tag "${{ github.ref_name }},chromium"
          -- --project=chromium
```

> **Crucial Detail — `github.run_attempt`**: Always append <code v-pre>-${{ github.run_attempt }}</code> to `--ci-build-id`. If you only use <code v-pre>${{ github.run_id }}</code> and click **"Re-run failed jobs"** in GitHub Actions, Currents will see the old finished build ID and reject or collide with the previous run. Including `run_attempt` guarantees every re-run gets a fresh orchestration queue.

---

## 4. Observability Features That Matter for Senior SDETs

Once tests stream into Currents.dev, you unlock four workflows that dramatically cut triage time (widely used in large suites like `trezor/trezor-suite`):

1. **Flake Rate & Severity Tracking**:
   - Currents classifies any test that failed on attempt 1 and passed on retry as **Flaky** (`flaky` status in Playwright).
   - Dashboards rank tests by **flake rate (%)**, **total CI minutes wasted on retries**, and **first-seen commit**, letting you quarantine the top 5 offenders systematically instead of guessing.
2. **Failure Grouping (Error Deduplication)**:
   - When an API outage or broken selector fails 42 tests across 4 workers, Currents hashes the stack trace / error signature and groups all 42 failures under **1 root-cause cluster**—so you triage 1 bug instead of clicking through 42 red rows.
3. **Cloud Trace, Video & Screenshot Hosting**:
   - Instead of downloading a 400 MB GitHub artifact zip, unzipping it, and running `npx playwright show-trace`, engineers click a single URL from the PR comment to open Playwright Trace Viewer directly in the browser.
4. **GitHub PR Commit Status Checks & Comments**:
   - Currents posts a single consolidated GitHub Check + PR summary table (Passed / Failed / Flaky / Skipped + direct links to failing traces).
   - You can also configure **Currents Actions** (e.g., Slack alerts when `main` flake rate exceeds 3%, or automatic Jira/Linear issue creation).

---

## Hands-on Exercise

### Task: Migrate a Static-Sharded Workflow to Currents.dev Dynamic Orchestration

You currently have a 6-shard GitHub Actions workflow using <code v-pre>--shard=${{ matrix.shard }}/6</code> with an average runtime of 14 minutes because `checkout-flow.spec.ts` alone takes 9 minutes.

1. Write a typed `currents.config.ts` that reads `CURRENTS_RECORD_KEY`, `CURRENTS_PROJECT_ID`, and `CURRENTS_CI_BUILD_ID` from `process.env` and fails fast with a descriptive `Error` if `CI=true` and `CURRENTS_RECORD_KEY` is missing.
2. Write the GitHub Actions job (`e2e-currents`) running **6 parallel workers** with `pwc-p run`, targeting only the `chromium` project, tagged with the branch name and `'nightly'` when `github.event_name == 'schedule'`.

::: details Solution
```ts
// currents.config.ts
import type { CurrentsConfig } from '@currents/playwright';

function requireEnv(name: string): string {
  const value = process.env[name];
  if (process.env.CI && !value) {
    throw new Error(`Missing required CI environment variable: ${name}`);
  }
  return value ?? '';
}

const config: CurrentsConfig = {
  recordKey: requireEnv('CURRENTS_RECORD_KEY'),
  projectId: requireEnv('CURRENTS_PROJECT_ID'),
  ciBuildId: process.env.CURRENTS_CI_BUILD_ID,
  tag: [
    process.env.GITHUB_REF_NAME ?? 'local',
    process.env.RUN_TRIGGER ?? 'pr',
  ],
};

export default config;
```

```yaml
# .github/workflows/e2e-currents.yml (job excerpt)
jobs:
  e2e-currents:
    name: Currents Worker ${{ matrix.worker }}
    runs-on: ubuntu-latest
    timeout-minutes: 20
    container:
      image: mcr.microsoft.com/playwright:v1.52.0-noble
      options: --ipc=host
    strategy:
      fail-fast: false
      matrix:
        worker: [1, 2, 3, 4, 5, 6]
    env:
      CI: 'true'
      CURRENTS_RECORD_KEY: ${{ secrets.CURRENTS_RECORD_KEY }}
      CURRENTS_PROJECT_ID: ${{ secrets.CURRENTS_PROJECT_ID }}
      CURRENTS_CI_BUILD_ID: ${{ github.run_id }}-${{ github.run_attempt }}
      RUN_TRIGGER: ${{ github.event_name == 'schedule' && 'nightly' || 'pr' }}
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - name: Run Playwright via Currents Orchestration
        run: >-
          npx pwc-p run
          --key "$CURRENTS_RECORD_KEY"
          --project-id "$CURRENTS_PROJECT_ID"
          --ci-build-id "$CURRENTS_CI_BUILD_ID"
          --tag "${{ github.ref_name }},$RUN_TRIGGER"
          -- --project=chromium
```
:::

---

## Sources & Further Reading

- [Currents.dev — Playwright Orchestration (`pwc-p`)](https://currents.dev/readme/guides/playwright-orchestration)
- [Currents.dev — `@currents/playwright` Reporter & Config Reference](https://currents.dev/readme/integration-with-playwright/currents-playwright)
- [Currents.dev — GitHub Actions Integration](https://currents.dev/readme/ci-integration/github-actions)
- [Trezor Suite E2E (`suite/e2e`) — Real-World Large-Scale Playwright Suite](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e)
- [Playwright Docs — Reporters & Traces](https://playwright.dev/docs/test-reporters)

---

[← 5.1 GitHub Actions, Docker & Native Sharding](./01-github-actions-and-sharding) · [Section 5 Topic Tests & Q&A](./tests-and-qa) · [Next: 5.3 Currents Alternatives & Checkly Monitoring-as-Code →](./03-orchestration-alternatives-and-checkly)
