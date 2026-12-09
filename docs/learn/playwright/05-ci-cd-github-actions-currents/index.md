---
description: "Section 5 of the Playwright for SDETs (TypeScript) study plan: Production CI/CD pipelines with GitHub Actions, Docker, native sharding, Currents.dev orchestration, alternatives, and Checkly Monitoring-as-Code."
---

# Section 5: CI/CD — GitHub Actions, Currents.dev & Alternatives

> **Companion Notes**: [`tsc --noEmit` & TypeScript CLI](/notes/typescript/tsc-cli) · [GitHub Merge Queue](/notes/git/github-merge-queue)
> **Track Navigation**: [← Section 4: REST, GraphQL & WebSockets](/learn/playwright/04-apis-rest-graphql-websockets/) · [Playwright Roadmap](/learn/playwright/) · [Section 6: Replay.io Debugging →](/learn/playwright/06-replay-io-debugging/)

Running Playwright cleanly on your laptop is only half the job. In production engineering organizations (such as large monorepos like [`trezor/trezor-suite`](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e)), the real test of an SDET's architecture is **CI/CD reliability, execution speed, and signal-to-noise ratio**:

- **Fast failure feedback**: Rejecting TypeScript errors in 10 seconds with `tsc --noEmit` before spinning up a single browser container.
- **Horizontal scale**: Distributing hundreds of E2E specs across parallel GitHub Actions runners using either native `--shard` + `blob` report merging or dynamic queue orchestration via **Currents.dev**.
- **Flake visibility & observability**: Separating genuine regressions from flaky tests, storing traces/videos in the cloud, and gating pull requests and [GitHub Merge Queue](/notes/git/github-merge-queue) runs cleanly.
- **Shift-right production confidence**: Reusing Playwright scripts beyond CI as 24/7 global synthetic monitors with **Checkly Monitoring-as-Code**.

---

## Study Checklist

- [ ] [5.1 GitHub Actions, Docker & Native Sharding](./01-github-actions-and-sharding) — `tsc --noEmit` fail-early gate, official Playwright Docker container vs cached installs, matrix `--shard=x/y` with `fail-fast: false`, `blob` reporter + `merge-reports`, concurrency cancellation, and CI config hardening.
- [ ] [5.2 Currents.dev Orchestration & Analytics](./02-currents-dev-and-orchestration) — eliminating "straggler" shards with dynamic queue orchestration (`@currents/playwright`, `pwc-p run`), `currents.config.ts`, GitHub Actions parallel worker setup, flake rate tracking, failure grouping, cloud traces, and PR commit statuses.
- [ ] [5.3 Currents Alternatives & Checkly Monitoring-as-Code](./03-orchestration-alternatives-and-checkly) — technical comparison matrix (Native Blob Merge, Knapsack Pro, Buildkite Test Engine, TraceLoom, Endform, BrowserStack, Argos/Allure) plus full Checkly Monitoring-as-Code (`checkly.config.ts`, `BrowserCheck`, `ApiCheck`, `npx checkly test` / `deploy`).
- [ ] [Section 5: Topic Tests & Q&A](./tests-and-qa) — 9 targeted architecture questions and YAML/TypeScript drills covering 5.1–5.3.

---

## Section 5 Capstone Project

### Production GitHub Actions Pipeline: Type-Check Gate + Sharded Blob Merge + Currents.dev + Checkly Synthetic Check

Build an end-to-end CI/CD and continuous monitoring pipeline for your `pw-sdet-lab` (or target TypeScript Playwright repo) that combines every pattern from Section 5:

#### Architecture Requirements

1. **Fail-Early Quality Gate (`typecheck` job)**
   - Runs `npx tsc --noEmit` and ESLint before any E2E matrix job starts (`needs: [typecheck]`).
   - Cancels stale in-progress runs on the same PR branch via `concurrency: { group: ..., cancel-in-progress: true }`, while never cancelling runs on `main` or `merge_group`.

2. **CI-Hardened `playwright.config.ts`**
   - Enforces `forbidOnly: !!process.env.CI`, `retries: process.env.CI ? 2 : 0`, `trace: 'on-first-retry'`, and `video: 'retain-on-failure'`.
   - Dynamically switches reporters based on environment: `blob` for native sharded runs, `currentsReporter()` when `CURRENTS_RECORD_KEY` is present, and `list` + `html` locally.

3. **Dual Execution Modes in GitHub Actions**
   - **Workflow A (`e2e-native-sharded.yml`)**: Uses the pinned `mcr.microsoft.com/playwright:v1.52.0-noble` Docker container, a 4-shard matrix (`fail-fast: false`), uploads <code v-pre>blob-report-${{ matrix.shardIndex }}</code>, and runs a downstream `merge-reports` job (<code v-pre>if: ${{ !cancelled() }}</code>) executing `npx playwright merge-reports --reporter html ./all-blob-reports`.
   - **Workflow B (`e2e-currents.yml`)**: Replaces static `--shard` with `npx pwc-p run` across 4 parallel GitHub Actions workers using `CURRENTS_RECORD_KEY` and `CURRENTS_PROJECT_ID` secrets, publishing aggregated PR status checks and cloud traces to Currents.dev.

4. **Shift-Right Synthetic Monitor (`checkly.config.ts` + `__checks__/`)**
   - Creates a Checkly `ApiCheck` monitoring `/api/health` every 5 minutes and a `BrowserCheck` reusing a Playwright login/smoke spec every 10 minutes across two regions (`us-east-1`, `eu-central-1`).
   - Adds a post-deploy GitHub Actions job that runs `npx checkly test` on staging PRs and `npx checkly deploy --force` on merges to `main`.

#### Verification Checklist

- [ ] Introducing an intentional TypeScript error fails `typecheck` in `< 20s` and skips all Playwright shard runners.
- [ ] Pushing two rapid commits to a PR cancels the first workflow run automatically.
- [ ] Failing 1 test in Shard 2 does **not** abort Shards 1, 3, and 4, and the `merge-reports` job still produces a unified HTML report with the failure trace attached.
- [ ] `npx pwc-p run` dynamically balances specs across parallel workers and reports a unified run ID (`--ci-build-id`) to Currents.dev.
- [ ] `npx checkly test` passes from the CLI against your deployed staging/production URL.

---

[Start with 5.1: GitHub Actions, Docker & Native Sharding →](./01-github-actions-and-sharding) · [Jump to Section 5 Q&A →](./tests-and-qa)
