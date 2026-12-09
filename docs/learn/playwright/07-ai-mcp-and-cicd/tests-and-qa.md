---
description: "Section 7 Topic Tests & Q&A: 9 conceptual questions and TypeScript, JSON, Bash, and GitHub Actions YAML drills covering playwright-cli, @playwright/mcp, and production AI failure triage."
---

# Section 7: Topic Tests & Q&A

Use these 9 targeted questions and drills (3 per topic) to verify your mastery of `playwright-cli`, `@playwright/mcp`, and deterministic AI-assisted CI/CD pipelines. Try answering before expanding each solution.

---

## Topic 7.1 — Playwright Agent CLI (`playwright-cli`)

### Q1. Why does `playwright-cli` use a persistent daemon and file-backed accessibility snapshots instead of launching Playwright per command and dumping HTML to stdout?

::: details Answer

1. **Zero per-command startup latency & preserved state**: Booting Chromium takes ~0.5–1.5 seconds per process and wipes SPA memory, cookies, and WebSocket connections. A persistent daemon keeps the browser alive across CLI calls so `fill`, `click`, and `snapshot` run in milliseconds over IPC.
2. **Token efficiency (preventing context rot)**: Full HTML dumps contain thousands of non-semantic `<div>` wrappers and utility classes. Writing a concise ARIA accessibility snapshot to disk with short deterministic element refs (`e12`, `e21`) keeps the LLM's context window lean and focused on your TypeScript codebase.

:::

### Q2. What is wrong with committing a test that contains `page.locator('[ref="e21"]')` after exploring an app with `playwright-cli`?

::: details Answer

Element refs like `e21` are **ephemeral snapshot identifiers** generated dynamically by `playwright-cli` for the agent interaction loop—they do **not** exist as DOM attributes in the real application. Committed Playwright tests must translate the observed ARIA role and accessible name from the snapshot into stable, user-facing locators such as `page.getByRole('checkbox', { name: 'Toggle Todo' })`.

:::

### Q3. Bash + TypeScript Drill: Multi-Session Exploration to POM
Write the Bash commands to open `http://localhost:5173/dashboard` in two isolated headless `playwright-cli` sessions (`admin` and `viewer`), take a snapshot in each, and close both cleanly. Then write a strict TypeScript Page Object method `expectAdminBannerVisible(): Promise<void>` using a role-based locator for `alert "Admin Mode Active"`.

::: details Solution

**Bash (`playwright-cli`):**

```bash
playwright-cli -s=admin open http://localhost:5173/dashboard
playwright-cli -s=admin snapshot

playwright-cli -s=viewer open http://localhost:5173/dashboard
playwright-cli -s=viewer snapshot

playwright-cli -s=admin close
playwright-cli -s=viewer close
```

**TypeScript (`pages/DashboardPage.ts`):**

```typescript
import { type Page, expect } from '@playwright/test';

export class DashboardPage {
  constructor(private readonly page: Page) {}

  async expectAdminBannerVisible(): Promise<void> {
    await expect(
      this.page.getByRole('alert', { name: 'Admin Mode Active' }),
    ).toBeVisible();
  }
}
```

:::

---

## Topic 7.2 — Playwright MCP Server (`@playwright/mcp`)

### Q4. Why does `@playwright/mcp` default to accessibility snapshots rather than vision screenshots, and when is `--caps=vision` actually justified?

::: details Answer

- **Why accessibility snapshots win by default**: ARIA snapshots are lightweight text trees containing semantic roles, accessible names, and deterministic element references. They work with fast text-only LLMs, avoid high image-token costs, and never break due to viewport scaling or sub-pixel coordinate drift.
- **When `--caps=vision` is justified**: Only when automating non-DOM surfaces that lack an accessibility tree—such as `<canvas>` editors, WebGL games, or embedded PDF/map renderers where coordinate-based interaction is the only option.

:::

### Q5. When should a senior SDET choose `playwright-cli` over `@playwright/mcp` (and vice versa)?

::: details Answer

- **Choose `playwright-cli`** when your coding agent already has terminal/shell access and is working inside a large TypeScript repository. It avoids injecting large JSON tool schemas on every turn, runs headless by default, and minimizes context-window consumption.
- **Choose `@playwright/mcp`** when your agent runs inside a sandboxed MCP host *without* shell access, or when you are composing multiple MCP servers (for example, Playwright MCP + Replay MCP + GitHub MCP) inside a structured JSON-RPC orchestrator.

:::

### Q6. JSON Configuration Drill: Headless Authenticated MCP Client
Write a valid `.mcp.json` configuration for `@playwright/mcp@latest` that:
1. Runs headless in `chromium` with an isolated profile.
2. Preloads `./playwright/.auth/sdet.json`.
3. Saves artifacts to `./test-results/mcp`.
4. Enables **only** the `testing` and `storage` capability groups.

::: details Solution

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": [
        "@playwright/mcp@latest",
        "--headless",
        "--browser",
        "chromium",
        "--isolated",
        "--storage-state",
        "./playwright/.auth/sdet.json",
        "--output-dir",
        "./test-results/mcp",
        "--caps=testing,storage"
      ]
    }
  }
}
```

:::

---

## Topic 7.3 — AI & MCP in Playwright CI/CD Pipelines

### Q7. Why should you NEVER let an AI "self-heal" a failing locator and pass the CI build automatically?

::: details Answer

A failing locator in CI is often a **real application regression** (for example, a checkout button failed to render, a permission check hid a control, or an accessibility label was accidentally deleted). Auto-mutating the locator and turning the build green silently masks production bugs and destroys trust in the test suite. AI may *propose* a root-cause hypothesis or suggested locator fix in a PR comment, but a human engineer must always review and commit the change.

:::

### Q8. Explain two distinct security or reliability failures that happen if you omit `continue-on-error: true` and strict data delimiters in a GitHub Actions AI triage step.

::: details Answer

1. **Reliability failure (missing `continue-on-error: true`)**: If the LLM API experiences an outage, rate limit (`HTTP 429`), or secret rotation issue, the CI job crashes on the triage step—obscuring the actual Playwright result or breaking unrelated workflow steps. Keeping triage advisory with `continue-on-error: true` and a short `timeout-minutes` ensures Playwright's exit code remains the sole source of truth.
2. **Security failure (missing prompt-injection defenses / read-only scope)**: Failed test logs and DOM excerpts often contain untrusted user or third-party text. Without explicit data delimiters (`<FAILURE_DATA>...</FAILURE_DATA>`) and a strictly read-only prompt/permission scope (no shell/git write tools), malicious text in the DOM could hijack the LLM output or attempt unauthorized actions.

:::

### Q9. GitHub Actions YAML Drill: Hardened Advisory Triage Step
Write a single GitHub Actions job step (YAML) named `Run AI Failure Triage` that:
- Runs **only** when a previous step failed AND the event is `pull_request`.
- Never blocks or fails the workflow if the LLM API is down.
- Times out after 4 minutes.
- Passes `secrets.OPENAI_API_KEY` via `env` and executes `npx tsx scripts/triage-failures.ts test-results/results.json`.

::: details Solution

```yaml
- name: Run AI Failure Triage
  if: failure() && github.event_name == 'pull_request'
  continue-on-error: true
  timeout-minutes: 4
  env:
    OPENAI_API_KEY: ${{ secrets.OPENAI_API_KEY }}
  run: npx tsx scripts/triage-failures.ts test-results/results.json
```

:::

---

**Navigation**: [← 7.3 AI & MCP in Playwright CI/CD](./03-ai-in-playwright-cicd) · [Section 7 Overview & Capstone](./) · [Back to Playwright Roadmap](/learn/playwright/)
