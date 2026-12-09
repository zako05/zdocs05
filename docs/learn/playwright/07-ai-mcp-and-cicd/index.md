---
description: "Section 7 overview, study checklist, and capstone project for AI, Playwright Agent CLI (playwright-cli), Playwright MCP (@playwright/mcp), and deterministic AI failure triage in GitHub Actions CI/CD."
---

# Section 7: AI, Playwright Agent CLI, MCP & CI/CD

> **Goal**: Combine **deterministic Playwright test execution** with **token-efficient AI tooling** — using `playwright-cli` for terminal-based coding agents, `@playwright/mcp` for structured tool-calling clients, and automated post-failure root-cause triage in GitHub Actions without sacrificing reliability or security.

Modern AI coding agents can explore a running web application, inspect its accessibility tree, draft strict TypeScript Page Object Models, and triage CI failures in seconds — *if* you give them the right interface and guardrails. In this final section, you will learn when to use `playwright-cli` versus `@playwright/mcp`, how to configure headless CLI/agent workflows, and how to build a safe, budget-capped AI failure-triage pipeline in GitHub Actions.

---

## Study Checklist

- [ ] [7.1 Playwright Agent CLI (`playwright-cli`)](./01-playwright-agent-cli) — persistent daemon architecture, ref-based accessibility snapshots, installable skills, headless-by-default agent loops, and generating strict TypeScript POMs
- [ ] [7.2 Playwright MCP Server (`@playwright/mcp`)](./02-playwright-mcp) — Model Context Protocol architecture, JSON client configuration (`--headless`, `--browser`, `--storage-state`, `--output-dir`, `--caps`), accessibility tree vs vision, and `playwright-cli` vs MCP tradeoffs
- [ ] [7.3 AI & MCP in Playwright CI/CD Pipelines](./03-ai-in-playwright-cicd) — deterministic test execution + post-failure AI triage, structured failure bundles, GitHub Actions PR root-cause comments, prompt-injection defense, and cost/reliability guardrails
- [ ] [Section 7 Topic Tests & Q&A](./tests-and-qa) — 9 targeted Q&A and TypeScript/JSON/YAML drills covering 7.1–7.3

---

## Section 7 Capstone Project

### AI-Assisted Playwright Failure Triage Workflow in GitHub Actions + `playwright-cli` Test Authoring Loop

Build an end-to-end AI-assisted workflow on top of your `pw-sdet-lab` repository that separates **local AI-accelerated authoring** from **100% deterministic CI execution + automated failure triage**.

#### Part A — Local `playwright-cli` Authoring Loop (Terminal / CLI Agent)
1. Install `@playwright/cli` and register its agent skills (`playwright-cli install --skills`).
2. Start `pw-sdet-lab` locally and drive a multi-step checkout or CRUD flow using `playwright-cli` in headless mode, capturing compact accessibility snapshots and element refs (`e12`, `e24`, etc.) across two isolated named sessions (`-s=admin` and `-s=customer`).
3. Translate the discovered ARIA roles and labels into a strict TypeScript Page Object (`pages/OrdersPage.ts`) and deterministic Playwright spec (`tests/orders.spec.ts`) — zero LLM calls inside the test itself.
4. Verify with `npx tsc --noEmit && npx playwright test tests/orders.spec.ts`.

#### Part B — Post-Failure AI Triage Pipeline in GitHub Actions
1. Configure `playwright.config.ts` to emit a machine-readable JSON report (`test-results/results.json`) alongside traces (`trace: 'on-first-retry'`) and optional Replay.io URLs.
2. Implement a strict TypeScript triage script (`scripts/triage-failures.ts`) that:
   - Parses `test-results/results.json` and extracts **only** failed tests (ignoring tests that passed on retry).
   - Caps input volume (maximum 5 failures, truncated error stacks and console/network excerpts).
   - Wraps untrusted DOM/console strings in explicit data delimiters to defend against prompt injection.
   - Calls an LLM API with a strict `max_tokens` ceiling and outputs a structured Markdown root-cause report (`triage-report.md`).
3. Wire a GitHub Actions workflow (`.github/workflows/playwright-ai-triage.yml`) that:
   - Runs `tsc --noEmit` and sharded Playwright tests deterministically.
   - Runs the triage job **only** when tests fail (`if: failure()`), with `continue-on-error: true` and a strict `timeout-minutes: 5` so AI outages never block or corrupt CI status.
   - Posts or updates a single PR comment containing the root-cause hypothesis, suspected layer (`app bug`, `test/locator drift`, `env/network flake`), and links to the Playwright trace / Replay.io recording.
   - **Never** auto-commits or auto-merges AI-suggested locator edits without human review.

#### Acceptance Criteria
- [ ] Local authoring loop uses `playwright-cli` snapshots (no vision screenshots required) and produces a passing TypeScript spec that compiles cleanly under `strict: true`.
- [ ] CI test execution contains **zero** non-deterministic AI calls; Playwright exit codes remain the sole source of truth for merge gating.
- [ ] Deliberately breaking a locator or backend endpoint on a test PR triggers the triage job and posts a structured root-cause comment within 60 seconds.
- [ ] Simulating an invalid LLM API key causes the triage step to fail gracefully (`continue-on-error: true`) while preserving the real Playwright test failure status.

---

**Navigation**: [← Section 6: Replay.io Debugging](/learn/playwright/06-replay-io-debugging/) · [Start 7.1 Playwright Agent CLI →](./01-playwright-agent-cli) · [Back to Playwright Roadmap](/learn/playwright/)
