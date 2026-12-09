---
description: "Deep dive into how Replay.io deterministic recording works compared to Playwright Trace Viewer, installing @replayio/playwright, configuring playwright.config.ts, cost-controlled GitHub Actions upload workflows, and source map configuration."
---

# 6.1 Replay.io Architecture & Playwright Setup

When a Playwright test fails once every 40 CI runs and passes 100% of the time on your laptop, standard debugging workflows break down. Adding `console.log()` statements, pushing a debug commit, and re-running CI hoping the race condition triggers again wastes hours of engineering and runner time.

**Replay.io** changes the debugging model from *"try to reproduce the bug"* to *"record the failure once and debug it forever."*

---

## Good to Know (Prerequisites)

Before wiring Replay.io into your Playwright suite, make sure you are comfortable with these four runtime fundamentals:

1. **Sources of Non-Determinism in JavaScript Runtimes**: A browser executing JavaScript is *mostly* deterministic—given the same bytecode and inputs, V8 produces the exact same result. Execution diverges across runs only because of **non-deterministic external inputs**: network packet arrival timing, `Date.now()` / `performance.now()`, `Math.random()`, `crypto.getRandomValues()`, timer callbacks (`setTimeout` / `requestAnimationFrame`), user/DOM events, and OS thread scheduling.
2. **Event Loop, Timers & Network Races**: In modern SPAs, a UI click, a `fetch()` response, a WebSocket frame, and a `setTimeout` debounce all compete on the browser's task and microtask queues. A 15 ms shift on a busy GitHub Actions runner can flip which callback runs first.
3. **Playwright Trace Viewer Limitations**: Playwright's [Trace Viewer](https://playwright.dev/docs/trace-viewer) records **snapshots** (serialized DOM trees, screenshots, network HAR entries, and console output) around Playwright actions. It is *not* a live JavaScript runtime—you cannot inspect local variables inside a React closure, step through a reducer, or evaluate new expressions after the fact.
4. **Source Maps**: Production and CI builds bundle and minify TypeScript/TSX into unreadable single-line JavaScript chunks. Source maps (`.js.map`) map compiled line/column positions back to your original `.ts`/`.tsx` files and variable names so time-travel debuggers can show readable code.

---

## How Replay.io Works Under the Hood

Playwright Trace Viewer and Replay.io solve different layers of the debugging problem because their underlying architectures are fundamentally different.

### Playwright Trace Viewer: Snapshot-Based Observability

Trace Viewer instruments Playwright's automation layer and Chrome DevTools Protocol (CDP):

- Before and after each Playwright action (`click`, `fill`, `expect`), it captures a DOM snapshot and screenshot.
- It records network request/response metadata and `console.*` messages emitted during the test.
- When you open `trace.zip`, you scrub through **static artifacts**. If the app did *not* log an internal variable before crashing, that data is gone forever.

### Replay.io: Deterministic Record & Replay

Replay.io ships a **custom-instrumented Chromium runtime** (`Replay Chromium`). Instead of screenshotting every frame or logging every variable (which would be prohibitively slow), it sits at the boundary between the browser engine and the operating system:

```text
┌─────────────────────────────────────────────────────────────────┐
│                    CI Runner (Recording Phase)                  │
│                                                                 │
│   OS / Network / Clock / RNG / DOM Events  ──▶  Recorded Log    │
│                 │                                (small file)   │
│                 ▼                                               │
│        Replay Chromium Runtime                                  │
│    (Executes your Playwright test)                              │
└─────────────────────────────────────────────────────────────────┘
                                │
                  Upload on failure (CLI / Reporter)
                                ▼
┌─────────────────────────────────────────────────────────────────┐
│                  Replay Cloud (Replay Phase)                    │
│                                                                 │
│   Recorded Input Log  ──▶  Re-execute Browser Deterministically │
│                                     │                           │
│           Pause at any tick, inspect closures & heap,           │
│           evaluate retroactive print statements on demand       │
└─────────────────────────────────────────────────────────────────┘
```

1. **Record**: During the Playwright run, Replay Chromium intercepts every non-deterministic input (OS syscalls, network bytes, timestamps, random numbers, thread interleaving) and writes a compact recording log to disk.
2. **Upload**: When a test fails, `@replayio/playwright` uploads the recording log and source maps to Replay's cloud.
3. **Deterministic Replay**: When you open the recording URL, Replay's backend spins up the matching browser build and feeds it the exact recorded inputs. Because all non-determinism is replayed identically, the browser executes the **exact same instructions in the exact same order**—allowing you to attach a full debugger to a past CI run.

---

## When to Use Trace Viewer vs. Replay.io

Do **not** replace Playwright Trace Viewer with Replay.io everywhere. Replay Chromium adds execution overhead (typically 1.5x–3x slower than stock Chromium) and cloud upload costs. Use a tiered debugging strategy:

| Scenario | Use Trace Viewer | Use Replay.io | Why |
| :--- | :---: | :---: | :--- |
| Broken locator / missing `data-testid` | **Yes** | No | Trace Viewer's DOM snapshot + Locator picker solves this in seconds. |
| API returned HTTP 500 or wrong JSON body | **Yes** | No | Trace Viewer's Network tab shows full request/response payloads immediately. |
| Flaky CI-only race condition (1-in-20 failure) | No | **Yes** | You need to inspect JS closures, timers, and state transitions without reproducing locally. |
| React hydration / dropped click / stale state | No | **Yes** | Trace Viewer shows the click happened, not *why* the React handler ignored it. |
| WebSocket out-of-order frame corruption | No | **Yes** | Retroactive print statements reveal the exact frame sequence and store mutations. |
| Handing a complex frontend bug to a dev team | Sometimes | **Yes** | A single Replay URL gives developers a live debugger with zero local setup. |

---

## Installing `@replayio/playwright` & Replay Chromium

Install the Replay Playwright integration and download the custom Replay Chromium binary via the CLI:

```bash
npm install -D @replayio/playwright
npx replayio install
```

Verify the installed runtime and authenticate locally (optional for local-only recording, required for uploading):

```bash
npx replayio ls
npx replayio login
```

> **CI Authentication**: Never run `npx replayio login` in CI. Instead, generate a **Team API Key** in your Replay.io workspace settings and store it as a GitHub Actions secret named `REPLAY_API_KEY`.

---

## Configuring `playwright.config.ts`

The cleanest production pattern is to keep your fast stock `chromium` project as the default and add a dedicated `replay-chromium` project using `replayDevices['Replay Chromium']` and `replayReporter`.

```typescript
// playwright.config.ts
import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import {
  devices as replayDevices,
  replayReporter,
  type ReplayReporterConfig,
} from '@replayio/playwright';

const isCI = Boolean(process.env.CI);
const isReplayRun = process.env.REPLAY_ENABLED === 'true';
const shouldUploadReplays = process.env.REPLAY_UPLOAD === 'true';

const replayReporterConfig: ReplayReporterConfig = {
  apiKey: process.env.REPLAY_API_KEY,
  // Upload only when explicitly enabled (e.g., CI failure investigation runs)
  upload: shouldUploadReplays,
  // Attach test metadata (branch, commit, spec title) to recordings
  metadata: {
    repository: process.env.GITHUB_REPOSITORY ?? 'local/pw-sdet-lab',
    commitSha: process.env.GITHUB_SHA ?? 'local',
    branch: process.env.GITHUB_REF_NAME ?? 'local',
  },
};

const reporters: ReporterDescription[] = [
  ['list'],
  ['html', { open: 'never' }],
];

if (isReplayRun) {
  reporters.push(replayReporter(replayReporterConfig));
}

export default defineConfig({
  testDir: './tests',
  fullyParallel: true,
  forbidOnly: isCI,
  retries: isCI ? 2 : 0,
  workers: isCI ? 4 : undefined,
  reporter: reporters,

  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },

  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
      },
    },
    {
      name: 'replay-chromium',
      use: {
        ...replayDevices['Replay Chromium'],
        // Disable Playwright video/trace when recording with Replay to avoid double overhead
        trace: 'off',
        video: 'off',
      },
    },
  ],
});
```

### Key Configuration Details

1. **Guard `replayReporter` behind an env flag**: Only register `replayReporter(...)` when `REPLAY_ENABLED=true`. Otherwise, normal `chromium` runs incur unnecessary reporter hooks.
2. **Disable `trace` and `video` in `replay-chromium`**: Replay already captures a deterministic recording of the entire execution. Running Playwright's tracer and video encoder simultaneously wastes CPU and can skew timing.
3. **Never hardcode `apiKey`**: Read `process.env.REPLAY_API_KEY` so local runs remain safe and credentials never enter Git.

Run a single flaky spec locally with Replay Chromium:

```bash
REPLAY_ENABLED=true npx playwright test tests/ws-ordering-race.spec.ts --project=replay-chromium
```

List and manually upload a local recording if needed:

```bash
npx replayio ls
npx replayio upload <recording-id>
```

---

## Controlling CI Cost: Upload Only on Failure or Retry

Recording *and* uploading every passing test on every PR burns quota quickly. In production CI pipelines, combine two cost controls:

1. **Targeted Execution**: Run `replay-chromium` only via manual `workflow_dispatch` (for triaging a known flake), nightly quarantine runs, or a dedicated **retry job** that runs *only* specs that failed in the fast `chromium` job.
2. **Failure-Only Uploads**: Discard recordings of passing tests and upload only failed recordings using Replay's CLI or reporter filtering.

### Typed Helper: Filtering Only Failed Recordings in CI

When `replayReporter` runs with `upload: false`, Replay Chromium still writes recordings locally to `~/.replay` (or `RECORD_ALL_CONTENT` directory) and records test outcomes in a metadata file. You can also control upload cleanly via `@replayio/playwright` or a post-test script that inspects Playwright's JSON report and uploads only failed test recordings.

Below is a production GitHub Actions workflow that runs fast `chromium` first, and **only if tests fail** (or when manually dispatched with a test grep), runs the failing tests under `replay-chromium` and uploads failed recordings:

```yaml
# .github/workflows/playwright-replay.yml
name: Playwright E2E + Replay Failure Investigation

on:
  pull_request:
  workflow_dispatch:
    inputs:
      test_grep:
        description: "Optional test title or file pattern to record with Replay"
        required: false
        default: ""
      repeat_each:
        description: "Number of times to repeat targeted test to catch intermittent flakes"
        required: false
        default: "5"

jobs:
  e2e-fast:
    if: github.event_name != 'workflow_dispatch'
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Install Playwright Chromium
        run: npx playwright install --with-deps chromium

      - name: Build app with source maps
        run: npm run build
        env:
          GENERATE_SOURCEMAP: "true"

      - name: Run fast E2E suite
        run: npx playwright test --project=chromium

  replay-investigate:
    needs: [e2e-fast]
    # Run automatically ONLY if e2e-fast failed, OR always on manual workflow_dispatch
    if: ${{ always() && (github.event_name == 'workflow_dispatch' || needs.e2e-fast.result == 'failure') }}
    runs-on: ubuntu-latest
    timeout-minutes: 25
    env:
      REPLAY_ENABLED: "true"
      REPLAY_API_KEY: ${{ secrets.REPLAY_API_KEY }}
      # Upload only recordings associated with failed tests
      REPLAY_UPLOAD: "true"
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - name: Install dependencies
        run: npm ci

      - name: Install Replay Chromium runtime
        run: npx replayio install

      - name: Build app with hidden source maps
        run: npm run build
        env:
          GENERATE_SOURCEMAP: "true"

      - name: Run tests under Replay Chromium
        id: replay_run
        continue-on-error: true
        run: |
          if [ -n "${{ inputs.test_grep }}" ]; then
            npx playwright test \
              --project=replay-chromium \
              --grep "${{ inputs.test_grep }}" \
              --repeat-each "${{ inputs.repeat_each }}" \
              --max-failures 1
          else
            npx playwright test \
              --project=replay-chromium \
              --retries 1 \
              --max-failures 3
          fi

      - name: Upload only failed recordings (if reporter upload is deferred)
        if: steps.replay_run.outcome == 'failure'
        run: |
          echo "### Replay.io Failed Recordings" >> "$GITHUB_STEP_SUMMARY"
          npx replayio ls --json > replay-list.json
          npx tsx scripts/upload-failed-replays.ts replay-list.json

      - name: Fail job if Playwright Replay run failed
        if: steps.replay_run.outcome == 'failure'
        run: exit 1
```

And the strongly typed companion script (`scripts/upload-failed-replays.ts`) that filters recordings, uploads only failures, and writes clickable links to `$GITHUB_STEP_SUMMARY`:

```typescript
// scripts/upload-failed-replays.ts
import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';

interface ReplayRecordingEntry {
  readonly id: string;
  readonly status: 'onDisk' | 'uploaded' | 'crashed';
  readonly metadata?: {
    readonly test?: {
      readonly title?: string;
      readonly result?: 'passed' | 'failed' | 'timedOut' | 'skipped';
    };
  };
}

function main(): void {
  const inputPath = process.argv[2];
  if (!inputPath) {
    throw new Error('Usage: tsx scripts/upload-failed-replays.ts <replay-list.json>');
  }

  const raw = readFileSync(inputPath, 'utf-8');
  const recordings = JSON.parse(raw) as ReadonlyArray<ReplayRecordingEntry>;

  const failedOnDisk = recordings.filter(
    (rec) =>
      rec.status === 'onDisk' &&
      (rec.metadata?.test?.result === 'failed' || rec.metadata?.test?.result === 'timedOut'),
  );

  const summaryPath = process.env.GITHUB_STEP_SUMMARY;

  if (failedOnDisk.length === 0) {
    console.log('No un-uploaded failed recordings found.');
    return;
  }

  for (const rec of failedOnDisk) {
    const title = rec.metadata?.test?.title ?? 'Unknown test';
    console.log(`Uploading failed recording ${rec.id} (${title})...`);

    const output = execFileSync('npx', ['replayio', 'upload', rec.id], {
      encoding: 'utf-8',
      env: process.env,
    });

    const urlMatch = output.match(/https:\/\/app\.replay\.io\/recording\/[^\s]+/);
    const url = urlMatch ? urlMatch[0] : `https://app.replay.io/recording/${rec.id}`;

    if (summaryPath) {
      appendFileSync(summaryPath, `- **${title}**: [Open Replay](${url}) (\`${rec.id}\`)\n`);
    }
  }
}

main();
```

> **Why `--max-failures 1` with `--repeat-each 5`?** When hunting a 1-in-5 CI flake via `workflow_dispatch`, `--max-failures 1` stops the job the moment the flake reproduces once—giving you a single high-signal recording without wasting runner minutes or upload quota.

---

## Source Map Considerations

A Replay recording without source maps still works, but you will be debugging minified bundle output (`chunk-8f2a9c.js:1:48219`) instead of your original TypeScript and React components.

### 1. Emit Source Maps in CI E2E Builds

In Vite (`vite.config.ts`), enable source maps for test/staging builds:

```typescript
// vite.config.ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    // 'hidden' generates .js.map files without appending //# sourceMappingURL to production bundles,
    // or use `true` in isolated CI preview builds served only to Playwright.
    sourcemap: process.env.GENERATE_SOURCEMAP === 'true' ? true : 'hidden',
  },
});
```

### 2. Inline vs. Uploaded Source Maps

- **CI Ephemeral Servers (Easiest)**: When Playwright tests run against a local `webServer` or private preview URL inside GitHub Actions, `sourcemap: true` lets Replay Chromium fetch the `.js.map` files directly during recording. Replay automatically bundles them with the recording.
- **Public Staging / Production-Like Builds (Security-First)**: Never expose `.js.map` files publicly on production domains. Use `sourcemap: 'hidden'` and upload maps privately via `@replayio/sourcemaps` (or Replay's source map upload CLI) during the CI build step so only authenticated Replay workspace members can resolve original TypeScript code.

---

## Hands-on Exercise: Wire a Cost-Controlled Replay Project

**Goal**: Add a `replay-chromium` project and conditional `replayReporter` to an existing Playwright TypeScript config so that:
1. Local default runs (`npx playwright test`) execute stock Chromium with `trace: 'on-first-retry'` and zero Replay overhead.
2. Passing `REPLAY_ENABLED=true` enables `replayReporter` and allows running `--project=replay-chromium` with `trace: 'off'` and `video: 'off'`.
3. Uploads only occur when `CI=true` **and** `REPLAY_API_KEY` is defined (throw a clear startup error if `REPLAY_UPLOAD=true` is set without `REPLAY_API_KEY`).

Write the TypeScript helper `buildReplayConfig()` and integrate it into `playwright.config.ts`.

::: details Solution
```typescript
// config/replay.ts
import {
  devices as replayDevices,
  replayReporter,
  type ReplayReporterConfig,
} from '@replayio/playwright';
import type { Project, ReporterDescription } from '@playwright/test';

export interface ReplaySetup {
  readonly reporter: ReporterDescription | null;
  readonly project: Project;
}

export function buildReplayConfig(env: NodeJS.ProcessEnv = process.env): ReplaySetup {
  const isEnabled = env.REPLAY_ENABLED === 'true';
  const wantsUpload = env.REPLAY_UPLOAD === 'true';
  const apiKey = env.REPLAY_API_KEY;

  if (wantsUpload && !apiKey) {
    throw new Error(
      'REPLAY_UPLOAD=true requires REPLAY_API_KEY to be set in the environment.',
    );
  }

  const reporterConfig: ReplayReporterConfig = {
    apiKey,
    upload: wantsUpload && env.CI === 'true',
  };

  return {
    reporter: isEnabled ? replayReporter(reporterConfig) : null,
    project: {
      name: 'replay-chromium',
      use: {
        ...replayDevices['Replay Chromium'],
        trace: 'off',
        video: 'off',
      },
    },
  };
}
```

```typescript
// playwright.config.ts
import { defineConfig, devices, type ReporterDescription } from '@playwright/test';
import { buildReplayConfig } from './config/replay';

const replay = buildReplayConfig();

const reporters: ReporterDescription[] = [
  ['list'],
  ['html', { open: 'never' }],
  ...(replay.reporter ? [replay.reporter] : []),
];

export default defineConfig({
  testDir: './tests',
  retries: process.env.CI ? 2 : 0,
  reporter: reporters,
  use: {
    baseURL: process.env.BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    replay.project,
  ],
});
```
:::

---

## Sources & Further Reading

- [Replay.io — How It Works](https://replay.io/how-it-works)
- [Replay.io Official Documentation](https://docs.replay.io/)
- [Playwright Trace Viewer Documentation](https://playwright.dev/docs/trace-viewer)
- [Companion Note: Hydration & SSR Mismatches](/notes/javascript/hydration)

---

[Next: 6.2 Time-Travel Debugging & Replay MCP →](./02-time-travel-debugging-and-mcp) · [Section 6 Topic Tests & Q&A →](./tests-and-qa)
