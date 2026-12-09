---
description: "Learn how to architect production GitHub Actions pipelines for Playwright in TypeScript: tsc --noEmit gates, official Docker containers, matrix sharding, blob report merging, and concurrency control."
---

# 5.1 GitHub Actions, Docker & Native Sharding

Running Playwright tests in CI introduces constraints that never appear locally: ephemeral Linux VMs, browser binary download overhead, strict memory/CPU limits (standard GitHub-hosted `ubuntu-latest` runners have 4 vCPUs and 16 GB RAM for public repos, or 2 vCPUs / 7 GB RAM on legacy tiers), and multi-machine report aggregation.

A senior SDET designs the CI workflow as a **fast, deterministic, cost-aware pipeline**—not a single monolithic job that runs for 45 minutes and dies silently on a syntax error.

---

## Good to Know (Prerequisites)

Before writing production workflows, make sure you are solid on these GitHub Actions fundamentals:

- **Runners & Containers**: A `runs-on: ubuntu-latest` runner is a fresh ephemeral VM per job. Adding `container: image: ...` runs all job steps inside that Docker image on the runner VM, giving you exact OS + browser parity without reinstalling system libraries (`libgbm`, `libnss3`, fonts, etc.).
- **Strategy Matrix (`strategy.matrix`)**: Spawns `N` parallel copies of a job with different variable combinations (e.g., `shardIndex: [1, 2, 3, 4]`). By default, GitHub sets `fail-fast: true`, which **cancels all other shards the moment one shard fails**—usually undesirable for E2E suites where you want the full failure picture.
- **Artifacts (`actions/upload-artifact` & `actions/download-artifact`)**: Because each matrix job runs on an isolated VM, files written to disk disappear when the job finishes. Artifacts persist files (like Playwright `blob` reports or traces) across jobs and for post-run inspection.
- **Secrets & Environment Variables**: Sensitive tokens (`CURRENTS_RECORD_KEY`, `TEST_USER_PASSWORD`, `API_TOKEN`) live in GitHub Repository/Environment Secrets (<code v-pre>${{ secrets.MY_SECRET }}</code>), never hardcoded in YAML or `playwright.config.ts`.
- **Static vs. Dynamic Sharding**: Playwright's built-in `--shard=1/4` uses **static sharding**—it deterministically slices test files/tests across shards at startup without knowing how long each test takes. (We'll address dynamic queue balancing in [5.2 Currents.dev](./02-currents-dev-and-orchestration).)

---

## 1. CI-Hardened `playwright.config.ts`

Your `playwright.config.ts` must adapt automatically when `process.env.CI` is truthy (GitHub Actions sets `CI=true` on every runner). Key production guards:

- **`forbidOnly: !!process.env.CI`**: Immediately fails the run if someone accidentally committed `test.only(...)`, preventing a green CI run that only executed 1 out of 400 tests.
- **`retries`**: `2` in CI to catch transient network/infrastructure blips and surface flaky tests cleanly; `0` locally so failures stay loud during development.
- **`workers`**: Cap workers intentionally on CI runners (e.g., `process.env.CI ? 2 : undefined` or `50%`) to avoid Chromium OOM crashes and CPU thrashing.
- **`reporter`**: Use `'blob'` when running sharded CI jobs so a downstream job can merge all shards into a single HTML report.

```ts
// playwright.config.ts
import { defineConfig, devices, type ReporterDescription } from '@playwright/test';

const isCI = Boolean(process.env.CI);
const isSharded = Boolean(process.env.PW_SHARDED);

function resolveReporters(): ReporterDescription[] {
  if (isCI && isSharded) {
    // Emit a compact .zip blob per shard for downstream merge-reports
    return [
      ['blob', { outputDir: 'blob-report' }],
      ['github'],
    ];
  }

  if (isCI) {
    return [
      ['html', { open: 'never', outputFolder: 'playwright-report' }],
      ['github'],
    ];
  }

  return [
    ['list'],
    ['html', { open: 'on-failure' }],
  ];
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 2 : undefined,
  timeout: 30_000,
  expect: {
    timeout: 10_000,
  },
  reporter: resolveReporters(),
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    // Collect trace & video only when needed to keep CI fast and artifacts lean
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

## 2. Fail-Early `typecheck` Gate (`tsc --noEmit`)

Playwright strips TypeScript types at runtime using its internal transpiler (Babel/SWC-style)—it **does not type-check your tests**. A typo in a Page Object method signature or a broken fixture generic can slip past `npx playwright test` until that specific code path executes 12 minutes into a sharded CI run.

Large TypeScript monorepos like `trezor/trezor-suite` always run a fast **`typecheck` gate job** first using `tsc --noEmit` (see [`tsc --noEmit` & TypeScript CLI](/notes/typescript/tsc-cli)):

- Runs in **10–20 seconds** on a single lightweight runner (no browsers needed).
- All Playwright matrix shards declare `needs: [typecheck]`.
- If type-checking fails, **zero** browser containers are booted—saving minutes of CI compute and giving instant developer feedback.

```json
// package.json (relevant scripts)
{
  "scripts": {
    "typecheck": "tsc --noEmit --project tsconfig.json",
    "test:e2e": "playwright test"
  }
}
```

---

## 3. Official Playwright Docker Image vs. `playwright install --with-deps`

You have two primary ways to provision browsers in GitHub Actions:

| Approach | How It Works | Pros | Cons / Gotchas |
| :--- | :--- | :--- | :--- |
| **Official Docker Image** (`mcr.microsoft.com/playwright:vX.Y.Z-noble`) | Runs the entire job inside Microsoft's prebuilt container with Chromium, Firefox, WebKit, and OS deps preinstalled. | Zero `playwright install` step; exact OS + font + GPU library parity across CI and local Docker; deterministic visual snapshots. | **Version must strictly match** `@playwright/test` in `package-lock.json` (otherwise Playwright errors on browser revision mismatch); pulling a ~2.5 GB image takes ~25–40s on cold runners. |
| **Native Runner + `npx playwright install --with-deps`** | Runs directly on `ubuntu-latest` and installs only the browser(s) you need (e.g., `chromium`). | Always matches installed `@playwright/test` automatically; faster if you only install `chromium` without WebKit/Firefox; easier when tests also need Docker-in-Docker or host services. | Must install OS deps (`--with-deps`) every run unless using a custom runner image; **caching `~/.cache/ms-playwright` is officially discouraged** by Playwright because restoring a 500MB+ cache over the network is often slower than downloading fresh binaries and still requires `--with-deps`. |

### Best Practice: Pinned Docker Container with `ipc: host`

When using the official Docker container, always pass `--ipc=host` (`options: --ipc=host` in GitHub Actions). Without it, Docker defaults `/dev/shm` (shared memory) to **64 MB**, causing Chromium tabs to crash randomly with `Target page, context or browser has been closed` under parallel worker load.

```yaml
container:
  image: mcr.microsoft.com/playwright:v1.52.0-noble
  options: --ipc=host
```

---

## 4. Production GitHub Actions Workflow: Gate + Matrix Sharding + Blob Merge

Below is a complete, battle-tested workflow incorporating:

1. **Concurrency cancellation**: Cancels obsolete runs on PR pushes, while protecting `main` and `merge_group` (for [GitHub Merge Queue](/notes/git/github-merge-queue)).
2. **Fail-early `typecheck` job**: Runs `npm run typecheck` before booting shards.
3. **4-shard matrix (<code v-pre>--shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}</code>)**: Uses `fail-fast: false` so every shard finishes and reports its failures.
4. **Blob artifact upload**: Uploads each shard's `blob-report/` with <code v-pre>if: ${{ !cancelled() }}</code> so failed shards still upload their traces and results.
5. **Unified `merge-reports` job**: Downloads all shard blobs and runs `npx playwright merge-reports --reporter html ./all-blob-reports` to produce a single browsable HTML report.

```yaml
# .github/workflows/playwright-sharded.yml
name: Playwright E2E (Sharded)

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]
  merge_group:

concurrency:
  # Unique per workflow + branch/PR; never cancel main or merge_group runs
  group: playwright-${{ github.workflow }}-${{ github.ref }}
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' && github.event_name != 'merge_group' }}

jobs:
  typecheck:
    name: TypeScript Gate
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Run tsc --noEmit
        run: npm run typecheck

  e2e:
    name: E2E Shard ${{ matrix.shardIndex }}/${{ matrix.shardTotal }}
    needs: [typecheck]
    runs-on: ubuntu-latest
    timeout-minutes: 20
    container:
      image: mcr.microsoft.com/playwright:v1.52.0-noble
      options: --ipc=host
    strategy:
      fail-fast: false
      matrix:
        shardIndex: [1, 2, 3, 4]
        shardTotal: [4]
    env:
      CI: 'true'
      PW_SHARDED: 'true'
      BASE_URL: ${{ vars.STAGING_BASE_URL || 'http://localhost:3000' }}
      TEST_API_TOKEN: ${{ secrets.TEST_API_TOKEN }}
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Install dependencies
        run: npm ci

      - name: Run Playwright shard
        run: npx playwright test --project=chromium --shard=${{ matrix.shardIndex }}/${{ matrix.shardTotal }}

      - name: Upload shard blob report
        if: ${{ !cancelled() }}
        uses: actions/upload-artifact@v4
        with:
          name: blob-report-${{ matrix.shardIndex }}
          path: blob-report/
          retention-days: 1

  merge-reports:
    name: Merge Playwright Reports
    needs: [e2e]
    # Run even if one or more e2e shards failed, unless the workflow was cancelled
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - name: Checkout repository
        uses: actions/checkout@v4

      - name: Setup Node.js
        uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Download all shard blob reports
        uses: actions/download-artifact@v4
        with:
          path: all-blob-reports
          pattern: blob-report-*
          merge-multiple: true

      - name: Merge blobs into unified HTML report
        run: npx playwright merge-reports --reporter html ./all-blob-reports

      - name: Upload merged HTML report
        uses: actions/upload-artifact@v4
        with:
          name: playwright-html-report
          path: playwright-report/
          retention-days: 14
```

### Why `merge-multiple: true` Matters in `actions/download-artifact@v4`

In `actions/download-artifact@v4`, setting `pattern: blob-report-*` with `merge-multiple: true` flattens all `report-<shard>.zip` files directly into `./all-blob-reports/` so `npx playwright merge-reports` immediately discovers every shard's `.zip` archive without nested subdirectories.

> **Monorepo Tip (`trezor/trezor-suite` pattern)**: In large monorepos, you can also pass `--config=merge.config.ts` to `npx playwright merge-reports` to emit multiple merged reporters at once—for example, `html` for human inspection **and** `junit` (`results.xml`) for CI analytics or PR summary annotations.

```ts
// merge.config.ts
import type { PlaywrightTestConfig } from '@playwright/test';

const mergeConfig: PlaywrightTestConfig = {
  reporter: [
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['junit', { outputFile: 'playwright-report/junit.xml' }],
  ],
};

export default mergeConfig;
```

---

## Hands-on Exercise

### Task: Harden a Broken Sharded Workflow

A junior engineer committed the following workflow to `.github/workflows/e2e.yml`. It has **5 production bugs**:
1. No fail-early TypeScript check.
2. When Shard 1 fails, Shards 2–3 are immediately aborted and no report is uploaded.
3. Chromium crashes intermittently inside the Docker container under load.
4. Rapid commits to the same PR pile up duplicate runs and waste CI minutes.
5. `merge-reports` never runs when a test fails.

```yaml
name: Broken E2E
on: [pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    container: mcr.microsoft.com/playwright:v1.52.0-noble
    strategy:
      matrix:
        shard: [1, 2, 3]
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx playwright test --shard=${{ matrix.shard }}/3
      - uses: actions/upload-artifact@v4
        with:
          name: blob-${{ matrix.shard }}
          path: blob-report
  merge:
    needs: [test]
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - uses: actions/download-artifact@v4
        with:
          path: all-blobs
          pattern: blob-*
          merge-multiple: true
      - run: npx playwright merge-reports --reporter html ./all-blobs
```

Fix all 5 issues in a clean YAML workflow.

::: details Solution
```yaml
name: Hardened E2E
on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

# Fix 4: Cancel obsolete PR runs, protect main
concurrency:
  group: e2e-${{ github.ref }}
  cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}

jobs:
  # Fix 1: Fail-early TypeScript gate before starting containers
  typecheck:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci
      - run: npx tsc --noEmit

  test:
    needs: [typecheck]
    runs-on: ubuntu-latest
    timeout-minutes: 20
    # Fix 3: Add --ipc=host so Chromium does not OOM on 64MB /dev/shm
    container:
      image: mcr.microsoft.com/playwright:v1.52.0-noble
      options: --ipc=host
    strategy:
      # Fix 2a: Let all shards complete even if one fails
      fail-fast: false
      matrix:
        shard: [1, 2, 3]
    env:
      CI: 'true'
      PW_SHARDED: 'true'
    steps:
      - uses: actions/checkout@v4
      - run: npm ci
      - run: npx playwright test --shard=${{ matrix.shard }}/3
      # Fix 2b: Upload blob even on test failure (as long as not cancelled)
      - uses: actions/upload-artifact@v4
        if: ${{ !cancelled() }}
        with:
          name: blob-${{ matrix.shard }}
          path: blob-report/
          retention-days: 1

  merge:
    needs: [test]
    # Fix 5: Run merge even when `test` fails, unless workflow was cancelled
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
      - uses: actions/download-artifact@v4
        with:
          path: all-blobs
          pattern: blob-*
          merge-multiple: true
      - run: npx playwright merge-reports --reporter html ./all-blobs
      - uses: actions/upload-artifact@v4
        with:
          name: playwright-report
          path: playwright-report/
          retention-days: 14
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Continuous Integration (GitHub Actions)](https://playwright.dev/docs/ci-intro)
- [Playwright Docs — Sharding & Merging Blob Reports](https://playwright.dev/docs/test-sharding)
- [Playwright Docs — Docker Images (`mcr.microsoft.com/playwright`)](https://playwright.dev/docs/docker)
- [GitHub Actions Docs — Using a Matrix for Your Jobs & Concurrency](https://docs.github.com/en/actions/writing-workflows/choosing-what-your-workflow-does/running-variations-of-jobs-in-a-workflow)
- [ZDocs05 Note — `tsc --noEmit` & TypeScript CLI](/notes/typescript/tsc-cli)
- [ZDocs05 Note — GitHub Merge Queue](/notes/git/github-merge-queue)

---

[← Section 5 Overview](./index) · [Section 5 Topic Tests & Q&A](./tests-and-qa) · [Next: 5.2 Currents.dev Orchestration & Analytics →](./02-currents-dev-and-orchestration)
