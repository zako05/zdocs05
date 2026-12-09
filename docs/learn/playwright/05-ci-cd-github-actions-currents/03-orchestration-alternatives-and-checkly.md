---
description: "Compare Currents.dev alternatives (Native Blob Merge, Knapsack Pro, Buildkite Test Engine, TraceLoom, Endform, BrowserStack, Argos/Allure) and implement Checkly Monitoring-as-Code with TypeScript."
---

# 5.3 Currents Alternatives & Checkly Monitoring-as-Code

Currents.dev is one of the strongest all-in-one orchestration + analytics platforms for Playwright, but senior SDETs are often asked in architecture reviews and interviews: *"What are the alternatives, when should we stay native, and how do we reuse our Playwright tests to monitor production 24/7?"*

This guide covers both:
1. A sharp, engineering-focused **comparison matrix of Playwright orchestration & reporting alternatives**.
2. A hands-on TypeScript blueprint for **Checkly Monitoring-as-Code (MaC)**—turning your Playwright scripts into continuous global synthetic monitors.

---

## Good to Know (Prerequisites)

- **CI E2E Testing vs. Synthetic Monitoring**:
  - **CI E2E Testing** runs *pre-merge or pre-deploy* against ephemeral/staging environments to catch code regressions before users see them.
  - **Synthetic Monitoring** runs *post-deploy, 24/7 on a schedule* (e.g., every 1–10 minutes from multiple global regions like `us-east-1`, `eu-central-1`, `ap-southeast-1`) against **live production** to catch DNS outages, expired SSL certs, third-party payment gateway failures, and regional latency spikes.
- **Orchestration vs. Reporting vs. Compute**:
  - **Orchestration** decides *which worker runs which test* (e.g., Currents `pwc-p`, Knapsack Pro, Buildkite Test Engine).
  - **Reporting / Observability** stores history, traces, and visual diffs (e.g., Allure, Argos, BrowserStack Test Observability).
  - **Compute / Execution** provides the actual browser runners (e.g., GitHub Actions, AWS Spot/BYOC via TraceLoom, per-test micro-VMs via Endform).

---

## 1. Currents.dev Alternatives — Engineering Comparison Matrix

| Platform / Approach | Core Model | Dynamic Balancing? | Analytics & Flake Tracking | Infrastructure / Hosting | Best Fit For | Key Tradeoffs |
| :--- | :--- | :---: | :---: | :--- | :--- | :--- |
| **Native Playwright Blob Merge** | Static `--shard=x/y` + `merge-reports` | No (static) | None out of the box (ephemeral HTML) | Your existing CI (GitHub Actions, etc.) | Small-to-medium suites (`< 150` specs), zero external SaaS budget | Straggler shards, no historical flake trends, manual trace download |
| **Currents.dev** | Cloud queue orchestration (`pwc-p`) + Playwright-native dashboard | Yes (spec-level queue) | Deep (flake rate, error grouping, cloud Trace Viewer, PR checks) | Bring your own CI runners (SaaS control plane) | Teams wanting fast ROI on GitHub Actions with full Playwright trace hosting | Per-test-result / seat SaaS pricing; data leaves VPC unless enterprise |
| **Knapsack Pro (Queue Mode)** | Dynamic queue API (`@knapsack-pro/playwright`) | Yes (split by test/file dynamically) | Basic timing metrics (no full trace hosting) | Bring your own CI runners | Teams needing pure dynamic queue splitting across CI providers without replacing existing reporters | No built-in Trace Viewer hosting or visual diffing; pairs well with Allure/GitHub artifacts |
| **Buildkite Test Engine** | Dynamic test splitting (`bktec`) + test analytics | Yes (intelligent splitting + quarantine) | Strong (flake detection, automatic muting/quarantine, reliability scores) | Buildkite or external CI runners | Orgs already on Buildkite or needing automated test quarantine at scale | Best UX when paired with Buildkite pipelines; less Playwright-trace-specialized than Currents |
| **TraceLoom** | BYOC (Bring Your Own Cloud) orchestration on AWS/GCP Spot instances | Yes (dynamic scheduling across spot workers) | Trace & run telemetry in your own cloud | **Your own AWS/GCP account** (Spot VMs) | Security-strict / fintech teams needing massive parallelism at ~70–80% lower compute cost without SaaS data egress | Requires cloud IAM/VPC setup and managing spot interruption tolerance |
| **Endform** | Serverless per-test **micro-VMs** (`npx endform`) | Yes (1 test = 1 isolated micro-VM) | Real-time dashboard, traces, video | Managed cloud micro-VMs (no CI matrix needed) | Ultra-fast feedback (hundreds of tests in ~1–2 min) without maintaining CI sharding YAML | Vendor lock-in on execution compute; requires reachable preview URLs or secure tunneling |
| **BrowserStack Test Observability** | Unified analytics + optional cloud browser grid (Automate) | Via grid parallelism / sharding | Strong (AI failure categorization, flaky/new failure tagging, cross-browser matrices) | BrowserStack Cloud or local/CI runners | Enterprises already paying for BrowserStack real devices / Safari / legacy OS matrices | Heavier enterprise footprint; overkill if you only run headless Chromium on Linux |
| **Argos CI / Allure Report** | Specialized reporting & visual regression (not an orchestrator) | No (pairs with native `--shard` or Currents) | **Argos**: pixel/DOM visual diffs + PR checks; **Allure**: rich historical trends & categories | SaaS (Argos) or self-hosted S3/GitHub Pages (Allure) | Teams wanting best-in-class visual regression (Argos) or self-hosted executive dashboards (Allure) | Does not solve straggler shards on its own—combine with `--shard` or a queue runner |

### Architectural Decision Guide

- **Under 5 minutes total CI time?** Stick with **Native Playwright Blob Merge**—don't add vendor complexity prematurely.
- **10–40 minutes on GitHub Actions with stragglers & flakes?** **Currents.dev** or **Knapsack Pro + Allure/Argos**.
- **Strict data residency / huge AWS bill?** **TraceLoom** (BYOC Spot).
- **Need 500 tests in 90 seconds with zero matrix YAML?** **Endform** micro-VMs.
- **Need 24/7 production uptime + user-journey alerts?** Add **Checkly** (next section).

---

## 2. Checkly Monitoring-as-Code (MaC) with Playwright

Instead of maintaining separate Postman monitors, Pingdom checks, and Datadog scripts, **Checkly** executes your **actual Playwright TypeScript tests** from global AWS regions on a schedule and alerts Slack, PagerDuty, or Opsgenie the moment a critical production journey breaks.

Because Checkly uses **Monitoring-as-Code**, your monitors live in Git alongside your app and E2E tests—reviewed in PRs, type-checked with `tsc --noEmit`, tested against preview URLs (`npx checkly test`), and deployed automatically (`npx checkly deploy`).

### Step 1: Install Checkly CLI & Constructs

```bash
npm install -D checkly
```

### Step 2: Configure `checkly.config.ts`

```ts
// checkly.config.ts
import { defineConfig } from 'checkly';
import { Frequency } from 'checkly/constructs';

export default defineConfig({
  projectName: 'pw-sdet-lab-monitoring',
  logicalId: 'pw-sdet-lab-monitoring',
  repoUrl: 'https://github.com/your-org/pw-sdet-lab',
  checks: {
    activated: true,
    muted: false,
    runtimeId: '2024.09',
    frequency: Frequency.EVERY_10M,
    locations: ['us-east-1', 'eu-central-1'],
    tags: ['production', 'playwright'],
    checkMatch: '**/__checks__/**/*.check.ts',
    browserChecks: {
      frequency: Frequency.EVERY_10M,
      testMatch: '**/__checks__/**/*.spec.ts',
    },
  },
  cli: {
    runLocation: 'eu-central-1',
    reporters: ['list'],
  },
});
```

### Step 3: Define an `ApiCheck` and a `BrowserCheck` in TypeScript

You can define lightweight API health checks (`ApiCheck`) alongside full Playwright browser journeys (`BrowserCheck`) that reuse your existing Playwright spec files directly via `entrypoint`.

```ts
// __checks__/alert-channels.ts
import { SlackAlertChannel } from 'checkly/constructs';

export const slackAlert = new SlackAlertChannel('slack-oncall-channel', {
  url: new URL(process.env.SLACK_WEBHOOK_URL ?? 'https://hooks.slack.com/services/T000/B000/XXXX'),
  channel: '#alerts-prod-e2e',
  sendFailure: true,
  sendRecovery: true,
  sendDegraded: true,
});
```

```ts
// __checks__/critical-journeys.check.ts
import path from 'node:path';
import {
  ApiCheck,
  AssertionBuilder,
  BrowserCheck,
  Frequency,
  RetryStrategyBuilder,
} from 'checkly/constructs';
import { slackAlert } from './alert-channels';

// 1. Fast 5-minute API health & latency check
new ApiCheck('api-health-check', {
  name: 'Production API /health',
  activated: true,
  frequency: Frequency.EVERY_5M,
  locations: ['us-east-1', 'eu-central-1'],
  alertChannels: [slackAlert],
  degradedResponseTime: 1500,
  maxResponseTime: 5000,
  request: {
    method: 'GET',
    url: 'https://app.example.com/api/health',
    assertions: [
      AssertionBuilder.statusCode().equals(200),
      AssertionBuilder.jsonBody('$.status').equals('ok'),
    ],
  },
  retryStrategy: RetryStrategyBuilder.fixedStrategy({
    baseBackoffSeconds: 10,
    maxRetries: 2,
    sameRegion: false, // Retry from a second region to filter regional blips
  }),
});

// 2. 10-minute Playwright BrowserCheck reusing an existing E2E spec
new BrowserCheck('checkout-smoke-browser-check', {
  name: 'Production Login & Checkout Smoke',
  activated: true,
  frequency: Frequency.EVERY_10M,
  locations: ['us-east-1', 'eu-central-1'],
  alertChannels: [slackAlert],
  code: {
    entrypoint: path.join(__dirname, '../tests/synthetics/login-smoke.spec.ts'),
  },
  retryStrategy: RetryStrategyBuilder.linearStrategy({
    baseBackoffSeconds: 15,
    maxRetries: 2,
    sameRegion: false,
  }),
});
```

And the Playwright spec it executes (note how production synthetic tests must be **read-only or clean up after themselves** and never mutate real customer data):

```ts
// tests/synthetics/login-smoke.spec.ts
import { expect, test } from '@playwright/test';

test('@synthetic critical login and dashboard render', async ({ page }) => {
  const baseUrl = process.env.ENVIRONMENT_URL ?? 'https://app.example.com';

  await page.goto(`${baseUrl}/login`);
  await page.getByLabel('Email').fill(process.env.SYNTHETIC_USER_EMAIL ?? '');
  await page.getByLabel('Password').fill(process.env.SYNTHETIC_USER_PASSWORD ?? '');
  await page.getByRole('button', { name: 'Sign in' }).click();

  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible({
    timeout: 15_000,
  });
});
```

### Step 4: Test on PRs (`npx checkly test`) & Deploy on `main` (`npx checkly deploy`)

```yaml
# .github/workflows/checkly-synthetics.yml
name: Checkly Monitoring-as-Code

on:
  pull_request:
    branches: [main]
  push:
    branches: [main]

jobs:
  checkly:
    name: Test & Deploy Synthetic Monitors
    runs-on: ubuntu-latest
    timeout-minutes: 10
    env:
      CHECKLY_API_KEY: ${{ secrets.CHECKLY_API_KEY }}
      CHECKLY_ACCOUNT_ID: ${{ secrets.CHECKLY_ACCOUNT_ID }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm ci

      # On PRs: dry-run synthetic checks against the staging/preview deployment
      - name: Run Checkly test against staging
        if: github.event_name == 'pull_request'
        run: >-
          npx checkly test
          --record
          -e ENVIRONMENT_URL=${{ vars.STAGING_BASE_URL }}

      # On merge to main: deploy updated check definitions to Checkly global runners
      - name: Deploy Checkly monitors to production
        if: github.ref == 'refs/heads/main' && github.event_name == 'push'
        run: npx checkly deploy --force
```

---

## Hands-on Exercise

### Task: Add a Multi-Region Checkly Synthetic Monitor with Cross-Region Retry

You need to monitor a production GraphQL endpoint (`https://api.example.com/graphql`) and a Playwright checkout status page (`tests/synthetics/status-page.spec.ts`).

Write `__checks__/production-monitors.check.ts` using Checkly constructs that:
1. Creates an `ApiCheck` named `'graphql-ping'` sending a `POST` request with JSON body `{ "query": "{ __typename }" }`, asserting HTTP `200` and JSON body `$.data.__typename === "Query"`, running every 5 minutes from `us-east-1` and `eu-central-1`.
2. Creates a `BrowserCheck` named `'status-page-check'` pointing to `../tests/synthetics/status-page.spec.ts`, running every 15 minutes with a `RetryStrategyBuilder.fixedStrategy` that retries twice in a **different region** (`sameRegion: false`).

::: details Solution
```ts
// __checks__/production-monitors.check.ts
import path from 'node:path';
import {
  ApiCheck,
  AssertionBuilder,
  BrowserCheck,
  Frequency,
  RetryStrategyBuilder,
} from 'checkly/constructs';

const crossRegionRetry = RetryStrategyBuilder.fixedStrategy({
  baseBackoffSeconds: 10,
  maxRetries: 2,
  sameRegion: false,
});

new ApiCheck('graphql-ping', {
  name: 'Production GraphQL Ping',
  activated: true,
  frequency: Frequency.EVERY_5M,
  locations: ['us-east-1', 'eu-central-1'],
  degradedResponseTime: 1000,
  maxResponseTime: 4000,
  request: {
    method: 'POST',
    url: 'https://api.example.com/graphql',
    headers: [{ key: 'Content-Type', value: 'application/json' }],
    body: JSON.stringify({ query: '{ __typename }' }),
    bodyType: 'JSON',
    assertions: [
      AssertionBuilder.statusCode().equals(200),
      AssertionBuilder.jsonBody('$.data.__typename').equals('Query'),
    ],
  },
  retryStrategy: crossRegionRetry,
});

new BrowserCheck('status-page-check', {
  name: 'Production Status Page Browser Check',
  activated: true,
  frequency: Frequency.EVERY_15M,
  locations: ['us-east-1', 'eu-central-1'],
  code: {
    entrypoint: path.join(__dirname, '../tests/synthetics/status-page.spec.ts'),
  },
  retryStrategy: crossRegionRetry,
});
```
:::

---

## Sources & Further Reading

- [Checkly Docs — Monitoring-as-Code & CLI (`checkly.config.ts`)](https://www.checklyhq.com/docs/cli/)
- [Checkly Docs — `BrowserCheck` & `ApiCheck` Constructs](https://www.checklyhq.com/docs/cli/constructs-reference/)
- [Checkly — Learn Playwright](https://www.checklyhq.com/learn/playwright/)
- [Knapsack Pro — Playwright Queue Mode](https://docs.knapsackpro.com/playwright/)
- [Buildkite Test Engine Docs](https://buildkite.com/docs/test-engine)
- [Argos CI — Visual Testing for Playwright](https://argos-ci.com/docs/quickstart/playwright)
- [Playwright Docs — Sharding & Reporters](https://playwright.dev/docs/test-sharding)

---

[← 5.2 Currents.dev Orchestration & Analytics](./02-currents-dev-and-orchestration) · [Section 5 Topic Tests & Q&A](./tests-and-qa) · [Next Section: 6. Replay.io Debugging →](/learn/playwright/06-replay-io-debugging/)
