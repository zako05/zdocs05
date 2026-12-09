---
description: "Mastering Playwright reporters and artifacts in TypeScript: built-in reporters (list, dot, html, junit, json, github, blob), merging sharded blob reports via CLI, building a production custom TypeScript Reporter, attaching custom debug payloads with testInfo.attach(), and CLI Trace Viewer."
---

# 3.3 Reporters, Custom TS Reporters & Trace Artifacts

> **Goal**: Turn raw Playwright test runs into actionable engineering intelligence — by composing built-in reporters, merging sharded `blob` archives via CLI, writing a production custom TypeScript `Reporter` for slow-test histograms and flake summaries, attaching structured debug payloads with `testInfo.attach()`, and investigating failures with the CLI Trace Viewer.

---

## Good to Know (Prerequisites)

- **Reporter Execution Process**: Playwright reporters run in the **main orchestrator process**, not inside individual worker processes. That means a single reporter instance receives events (`onBegin`, `onTestEnd`, `onStepEnd`, `onEnd`) from *all* workers in real time—making it the ideal place to aggregate cross-worker metrics in memory (e.g., inside a `Map<string, number>` or array).
- **JSON & Blob Artifacts**:
  - `json` reporter serializes the run summary into a static JSON file for post-processing.
  - `blob` reporter writes a `.zip` archive containing full serialized test events, attachments, and metadata from a single shard so `npx playwright merge-reports` can replay them into *any* downstream reporter (`html`, `junit`, or even your custom TypeScript reporter).
- **CLI-First Debugging**: Every Playwright reporting and trace workflow works 100% from the terminal (`npx playwright test`, `npx playwright merge-reports`, `npx playwright show-report`, `npx playwright show-trace`) with zero IDE plugin dependencies.

---

## 1. Built-In Reporters & Multi-Reporter Composition

Playwright ships with battle-tested reporters that can be stacked together in `playwright.config.ts`:

| Reporter | Output Format | Best Environment | Primary Purpose |
| :--- | :--- | :--- | :--- |
| `list` | Line-by-line terminal output | Local dev | Readable progress with test titles and durations |
| `dot` | Compact `.` / `F` / `×` characters | CI logs | Keeps CI console logs clean for large suites |
| `html` | Interactive self-contained web UI | Local & merged CI artifact | Browsing screenshots, traces, errors, and filters |
| `junit` | XML (`results.xml`) | Jenkins, GitLab, Azure DevOps, GitHub checks | Standard CI test-result ingestion |
| `json` | Structured JSON (`results.json`) | Custom scripts / dashboards | Programmatic parsing of test outcomes |
| `github` | GitHub Actions workflow annotations | GitHub Actions PRs | Inline failure annotations directly on PR diffs |
| `blob` | Sharded `.zip` event archive | Sharded CI matrices (`--shard=x/y`) | Input to `npx playwright merge-reports` |

### Composing Local vs CI Reporters in `playwright.config.ts`

```typescript
// playwright.config.ts
import { defineConfig, type ReporterDescription } from '@playwright/test';

const isCI = Boolean(process.env.CI);

const reporters: ReporterDescription[] = isCI
  ? [
      ['dot'],
      ['github'],
      ['blob', { outputDir: 'blob-report' }],
      ['junit', { outputFile: 'test-results/junit.xml' }],
      ['./reporters/metrics-reporter.ts', { outputFile: 'test-results/metrics-summary.json', topN: 5 }],
    ]
  : [
      ['list'],
      ['html', { open: 'never' }],
      ['./reporters/metrics-reporter.ts', { outputFile: 'test-results/metrics-summary.json', topN: 5 }],
    ];

export default defineConfig({
  testDir: './tests',
  reporter: reporters,
});
```

---

## 2. Merging Sharded Blob Reports via CLI

When you split a suite across CI machines with `--shard=1/4` ... `--shard=4/4`, each shard produces a `blob-report/report-<hash>.zip` file. After downloading all shard zips into a single folder (e.g., `./all-blob-reports`), merge them with one CLI command:

```bash
# Merge all shard blobs into a single unified HTML report
npx playwright merge-reports --reporter=html ./all-blob-reports

# Open the merged report locally in your browser
npx playwright show-report playwright-report
```

### Merging Into Multiple Reporters Using a Merge Config

If you want `merge-reports` to emit **both** an HTML report and your custom TypeScript metrics summary across *all* shards combined, pass a dedicated `merge.config.ts`:

```typescript
// merge.config.ts
import type { PlaywrightTestConfig } from '@playwright/test';

const config: PlaywrightTestConfig = {
  reporter: [
    ['html', { outputFolder: 'playwright-report', open: 'never' }],
    ['junit', { outputFile: 'test-results/merged-junit.xml' }],
    ['./reporters/metrics-reporter.ts', { outputFile: 'test-results/merged-metrics.json', topN: 10 }],
  ],
};

export default config;
```

```bash
npx playwright merge-reports --config=merge.config.ts ./all-blob-reports
```

---

## 3. Building a Production Custom TypeScript `Reporter`

Playwright's `Reporter` interface (from `@playwright/test/reporter`) exposes lifecycle hooks:
- `onBegin(config, suite)` — called once before any tests run; receives total test count and resolved config.
- `onStepEnd(test, result, step)` — called whenever a `test.step()` (or Playwright action) completes.
- `onTestEnd(test, result)` — called after **each attempt** of a test (including retries!). Use `test.outcome()` (`'expected' | 'unexpected' | 'flaky' | 'skipped'`) to classify flakes accurately.
- `onEnd(result)` — called once after all tests finish; ideal for computing histograms, writing JSON summaries, or posting to Slack.
- `printsToStdio()` — return `true` if your reporter writes directly to stdout so Playwright coordinates output cleanly.

### Full Production Example: Slow-Test Histogram, Step Profiler & Flake Summary

```typescript
// reporters/metrics-reporter.ts
import fs from 'node:fs';
import path from 'node:path';
import type {
  FullConfig,
  FullResult,
  Reporter,
  Suite,
  TestCase,
  TestResult,
  TestStep,
} from '@playwright/test/reporter';

export interface MetricsReporterOptions {
  outputFile?: string;
  topN?: number;
  slackWebhookUrl?: string;
}

interface RecordedTestMetric {
  id: string;
  title: string;
  file: string;
  durationMs: number;
  outcome: ReturnType<TestCase['outcome']>;
  retries: number;
}

interface RecordedStepMetric {
  testTitle: string;
  stepTitle: string;
  durationMs: number;
}

function percentile(sortedAsc: readonly number[], p: number): number {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.ceil((p / 100) * sortedAsc.length) - 1);
  return sortedAsc[idx];
}

export default class MetricsReporter implements Reporter {
  private readonly outputFile: string;
  private readonly topN: number;
  private readonly slackWebhookUrl?: string;

  private totalScheduled = 0;
  private readonly latestByTestId = new Map<string, RecordedTestMetric>();
  private readonly userSteps: RecordedStepMetric[] = [];

  constructor(options: MetricsReporterOptions = {}) {
    this.outputFile = options.outputFile ?? 'test-results/metrics-summary.json';
    this.topN = options.topN ?? 5;
    this.slackWebhookUrl = options.slackWebhookUrl ?? process.env.SLACK_WEBHOOK_URL;
  }

  printsToStdio(): boolean {
    return true;
  }

  onBegin(config: FullConfig, suite: Suite): void {
    this.totalScheduled = suite.allTests().length;
    console.log(
      `[MetricsReporter] Starting ${this.totalScheduled} tests across ${config.workers} worker(s).`,
    );
  }

  onStepEnd(test: TestCase, _result: TestResult, step: TestStep): void {
    // Track only explicit test.step() blocks (category === 'test.step') to avoid noisy internal steps
    if (step.category === 'test.step') {
      this.userSteps.push({
        testTitle: test.titlePath().slice(1).join(' > '),
        stepTitle: step.title,
        durationMs: step.duration,
      });
    }
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    // Store the final attempt for each test ID; test.outcome() reflects retries automatically
    this.latestByTestId.set(test.id, {
      id: test.id,
      title: test.titlePath().slice(1).join(' > '),
      file: path.relative(process.cwd(), test.location.file),
      durationMs: result.duration,
      outcome: test.outcome(),
      retries: result.retry,
    });
  }

  async onEnd(result: FullResult): Promise<void> {
    const records = Array.from(this.latestByTestId.values());
    const durationsAsc = records.map((r) => r.durationMs).sort((a, b) => a - b);

    const passed = records.filter((r) => r.outcome === 'expected').length;
    const failed = records.filter((r) => r.outcome === 'unexpected').length;
    const flaky = records.filter((r) => r.outcome === 'flaky');
    const skipped = records.filter((r) => r.outcome === 'skipped').length;

    const topSlowestTests = [...records]
      .sort((a, b) => b.durationMs - a.durationMs)
      .slice(0, this.topN);

    const topSlowestSteps = [...this.userSteps]
      .sort((a, b) => b.durationMs - a.durationMs)
      .slice(0, this.topN);

    // Build simple latency histogram buckets
    const histogram: Record<string, number> = {
      '<1s': 0,
      '1s-3s': 0,
      '3s-10s': 0,
      '>10s': 0,
    };
    for (const ms of durationsAsc) {
      if (ms < 1_000) histogram['<1s']++;
      else if (ms < 3_000) histogram['1s-3s']++;
      else if (ms < 10_000) histogram['3s-10s']++;
      else histogram['>10s']++;
    }

    const summary = {
      status: result.status,
      totalScheduled: this.totalScheduled,
      counts: { passed, failed, flaky: flaky.length, skipped },
      percentilesMs: {
        p50: percentile(durationsAsc, 50),
        p95: percentile(durationsAsc, 95),
      },
      histogram,
      topSlowestTests,
      topSlowestSteps,
      flakyTests: flaky.map((f) => ({ title: f.title, file: f.file, retries: f.retries })),
    };

    fs.mkdirSync(path.dirname(this.outputFile), { recursive: true });
    fs.writeFileSync(this.outputFile, JSON.stringify(summary, null, 2), 'utf-8');

    console.log('\n=== MetricsReporter Summary ===');
    console.log(
      `Status: ${summary.status} | Passed: ${passed} | Failed: ${failed} | Flaky: ${flaky.length} | Skipped: ${skipped}`,
    );
    console.log(
      `Duration Percentiles: p50=${summary.percentilesMs.p50}ms, p95=${summary.percentilesMs.p95}ms`,
    );
    console.log('Histogram:', histogram);
    if (topSlowestTests.length > 0) {
      console.log(`Top ${topSlowestTests.length} Slowest Tests:`);
      for (const t of topSlowestTests) {
        console.log(`  - ${t.durationMs}ms | ${t.title}`);
      }
    }

    if (this.slackWebhookUrl && (failed > 0 || flaky.length > 0)) {
      await this.postSlackAlert(summary);
    }
  }

  private async postSlackAlert(summary: {
    status: string;
    counts: { passed: number; failed: number; flaky: number; skipped: number };
    percentilesMs: { p50: number; p95: number };
  }): Promise<void> {
    if (!this.slackWebhookUrl) return;
    await fetch(this.slackWebhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text:
          `*Playwright Run: ${summary.status.toUpperCase()}*\n` +
          `Passed: ${summary.counts.passed} | Failed: ${summary.counts.failed} | Flaky: ${summary.counts.flaky}\n` +
          `Latency: p50=${summary.percentilesMs.p50}ms, p95=${summary.percentilesMs.p95}ms`,
      }),
    });
  }
}
```

---

## 4. Attaching Custom Debug Payloads via `testInfo.attach()`

When a test fails in CI, a screenshot alone rarely explains *why* the backend rejected a request or what application state was in memory. Use `testInfo.attach()` inside an `auto` fixture to automatically capture failed HTTP responses, console errors, and custom JSON diagnostics directly into the HTML report and Trace Viewer.

```typescript
// fixtures/debug-attachments.ts
import { test as base } from '@playwright/test';

interface FailedHttpEntry {
  url: string;
  method: string;
  status: number;
  responseBody: string;
}

export const test = base.extend<{ captureFailureDiagnostics: void }>({
  captureFailureDiagnostics: [
    async ({ page }, use, testInfo) => {
      const consoleErrors: string[] = [];
      const failedResponses: FailedHttpEntry[] = [];

      page.on('console', (msg) => {
        if (msg.type() === 'error') {
          consoleErrors.push(msg.text());
        }
      });

      page.on('pageerror', (err) => {
        consoleErrors.push(`Uncaught pageerror: ${err.message}`);
      });

      page.on('response', async (res) => {
        if (res.status() >= 400) {
          let body = '';
          try {
            body = (await res.text()).slice(0, 2_000);
          } catch {
            body = '<unavailable>';
          }
          failedResponses.push({
            url: res.url(),
            method: res.request().method(),
            status: res.status(),
            responseBody: body,
          });
        }
      });

      await use();

      // Attach diagnostics only when the test actually fails or times out
      if (testInfo.status !== testInfo.expectedStatus) {
        if (failedResponses.length > 0) {
          await testInfo.attach('failed-http-responses.json', {
            body: JSON.stringify(failedResponses, null, 2),
            contentType: 'application/json',
          });
        }

        if (consoleErrors.length > 0) {
          await testInfo.attach('browser-console-errors.txt', {
            body: consoleErrors.join('\n'),
            contentType: 'text/plain',
          });
        }
      }
    },
    { auto: true },
  ],
});

export { expect } from '@playwright/test';
```

---

## 5. Mastering Trace Viewer via CLI

Playwright's Trace Viewer is a time-scrubbable forensic bundle (`trace.zip`) containing before/after DOM snapshots for every action, network waterfall, console logs, source code, and all `testInfo.attach()` payloads.

You do **not** need any IDE extension to inspect traces—use the CLI directly:

```bash
# Open a local trace file in your default browser
npx playwright show-trace test-results/checkout-pays-successfully-chromium-retry1/trace.zip

# Open a trace directly from a remote CI artifact URL
npx playwright show-trace https://ci.example.com/artifacts/run-482/trace.zip

# Bind to a specific host/port (useful inside containers or SSH port-forwarding)
npx playwright show-trace --host 0.0.0.0 --port 9323 path/to/trace.zip
```

### Rapid Triage Checklist Inside Trace Viewer

1. **Action List (Left)**: Jump straight to the red failing action; inspect **Before**, **Action** (red dot showing exact click coordinates), and **After** DOM snapshots.
2. **Call & Log Tabs**: Read the exact Playwright locator resolution and auto-wait retry log (e.g., `element is obscured by <div class="modal-backdrop">`).
3. **Network Tab**: Filter by `Fetch/XHR` and sort by status to spot 401/403/500 responses immediately.
4. **Console & Errors Tabs**: Catch React/Vue hydration errors or uncaught exceptions that preceded the timeout.
5. **Attachments Tab**: Inspect your custom `failed-http-responses.json` and `perf-breakdown.json` payloads right alongside the DOM timeline.

---

## Hands-on Exercise

**Scenario**: Your CI pipeline needs a lightweight custom TypeScript reporter (`reporters/flake-gate-reporter.ts`) that:
1. Tracks every test that ends with `test.outcome() === 'flaky'` inside a `Map<string, number>` mapping `testTitle` → `retryCount`.
2. Prints a clear table of flaky tests in `onEnd()`.
3. Writes `test-results/flakes.json` containing `{ flakyCount, maxAllowedFlakes, flakyTests }`.
4. Logs an explicit warning if `flakyCount > maxAllowedFlakes` (configurable via reporter options, defaulting to `2`).

Implement `reporters/flake-gate-reporter.ts` in strict TypeScript and show how to register it in `playwright.config.ts`.

::: details Solution
```typescript
// reporters/flake-gate-reporter.ts
import fs from 'node:fs';
import path from 'node:path';
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';

export interface FlakeGateOptions {
  maxAllowedFlakes?: number;
  outputFile?: string;
}

export default class FlakeGateReporter implements Reporter {
  private readonly maxAllowedFlakes: number;
  private readonly outputFile: string;
  private readonly flakyTests = new Map<string, number>();

  constructor(options: FlakeGateOptions = {}) {
    this.maxAllowedFlakes = options.maxAllowedFlakes ?? 2;
    this.outputFile = options.outputFile ?? 'test-results/flakes.json';
  }

  printsToStdio(): boolean {
    return true;
  }

  onTestEnd(test: TestCase, result: TestResult): void {
    const title = test.titlePath().slice(1).join(' > ');
    if (test.outcome() === 'flaky') {
      this.flakyTests.set(title, result.retry);
    } else {
      // Ensure non-flaky tests aren't left in the map
      this.flakyTests.delete(title);
    }
  }

  onEnd(_result: FullResult): void {
    const entries = Array.from(this.flakyTests.entries()).map(([title, retries]) => ({
      title,
      retries,
    }));

    const payload = {
      flakyCount: entries.length,
      maxAllowedFlakes: this.maxAllowedFlakes,
      flakyTests: entries,
    };

    fs.mkdirSync(path.dirname(this.outputFile), { recursive: true });
    fs.writeFileSync(this.outputFile, JSON.stringify(payload, null, 2), 'utf-8');

    if (entries.length === 0) {
      console.log('[FlakeGate] 0 flaky tests detected.');
      return;
    }

    console.log(`\n[FlakeGate] Detected ${entries.length} flaky test(s):`);
    for (const item of entries) {
      console.log(`  - ${item.title} (passed on retry #${item.retries})`);
    }

    if (entries.length > this.maxAllowedFlakes) {
      console.warn(
        `[FlakeGate] WARNING: Flake count (${entries.length}) exceeded threshold (${this.maxAllowedFlakes})!`,
      );
    }
  }
}
```

Register it in `playwright.config.ts`:
```typescript
// playwright.config.ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  retries: 2,
  reporter: [
    ['list'],
    ['./reporters/flake-gate-reporter.ts', { maxAllowedFlakes: 1, outputFile: 'test-results/flakes.json' }],
  ],
});
```
:::

---

## Sources & Further Reading

- [Playwright Docs: Reporters (Built-in & Custom)](https://playwright.dev/docs/test-reporters)
- [Playwright Docs: Reporter API Reference](https://playwright.dev/docs/api/class-reporter)
- [Playwright Docs: Merging Sharded Reports (`merge-reports`)](https://playwright.dev/docs/test-sharding#merging-reports-from-multiple-shards)
- [Playwright Docs: Trace Viewer CLI](https://playwright.dev/docs/trace-viewer)
- [Checkly Learn Playwright: Reporting & Debugging Traces](https://www.checklyhq.com/learn/playwright/)

---

## Next Steps

- **Test Your Understanding**: [Section 3 Topic Tests & Q&A](./tests-and-qa)
- **Next Section**: [Section 4: APIs — REST, GraphQL & WebSockets](../04-apis-rest-graphql-websockets/)
