---
description: Comprehensive 7-section Playwright (TypeScript) study plan for senior SDETs — covering OOP & Fixtures, Browser Contexts & Auth, Parallelism & Reporting, REST/GraphQL/WebSockets, GitHub Actions & Currents.dev, Replay.io, and AI/MCP in CI/CD.
---

# Playwright for SDETs — Advanced TypeScript Study Plan

> **Goal**: Master **production-grade Playwright architecture in TypeScript** — from strict OOP Page/Component Objects and composable `test.extend()` fixtures to multi-context auth, REST/GraphQL/WebSocket interception, GitHub Actions + Currents.dev orchestration, Replay.io time-travel debugging, and AI/MCP workflows in CI/CD.
>
> **Real-World Reference Architecture**: Patterns throughout this track are modeled after large-scale TypeScript monorepos like [`trezor/trezor-suite`](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e) (Web + Electron, custom fixtures, POM hierarchies, WebSocket/RPC streams, and Currents.dev sharding).
>
> **How this track is organized in ZDocs05**:
> Expand any section dropdown in the left sidebar to access:
> - **Section Overview & Capstone Project** (`index.md`)
> - **Dedicated Study Document per Topic** — *"Good to Know"* prerequisites, deep technical explanations with production TypeScript examples, hands-on exercises with solutions, and authoritative source links
> - **Separate Topic Tests & Q&A** (`tests-and-qa.md`) — review questions and coding drills for every topic in the section

---

## 0. Prerequisites & Practice App Strategy

### Technical Prerequisites
- [ ] **TypeScript Fluency** — classes, generics, `async`/`await`, discriminated unions, utility types *(see [TypeScript for SDETs Track](/learn/typescript/))*
- [ ] **Node.js (v22+ LTS) & CLI Workflow** — running `npx playwright test`, `tsc --noEmit`, inspecting traces via `npx playwright show-trace` (no VS Code extension required)
- [ ] **HTTP, Browser & Network Basics** — cookies vs `localStorage` vs `sessionStorage` vs `IndexedDB`, HTTP status codes, CORS, and basic DevTools Network tab inspection
- [ ] **Git & GitHub Actions Basics** — branches, secrets, matrix jobs, and artifact uploads

### What App Should You Run Your Tests Against? (Recommended Strategy)

A common trap when leveling up in Playwright is testing only against flaky public demo sites (which break, rate-limit you, and rarely have GraphQL or WebSockets). Use a **3-tier approach** depending on the section:

| Tier | Target App | Best For | Pros / Tradeoffs |
| :--- | :--- | :--- | :--- |
| **Tier 1: Public Sandboxes** | [Playwright TodoMVC](https://demo.playwright.dev/todomvc), [Conduit (RealWorld)](https://conduit.bondaracademy.com/), [Restful-Booker](https://restful-booker.herokuapp.com/), [SpaceX / Countries GraphQL](https://countries.trevorblades.com/) | **Sections 1–2** (fast OOP, locators, multi-tab, basic REST/GraphQL) | Zero setup, instant feedback. No control over DB state, no WebSockets, and can't reliably run sharded CI benchmarks. |
| **Tier 2: Your Own Minimal Full-Stack Lab (`pw-sdet-lab`)** *(Recommended Core)* | A lightweight local Vite + React app + single Node server (Fastify/Express) exposing **REST (`/api/*`), GraphQL (`/graphql`), WebSocket (`/ws`), and `/api/test/reset`** | **Sections 2–7** (Auth, `IndexedDB`, parallel workers, REST/GraphQL/WS, GitHub Actions, Currents.dev, Replay.io, MCP) | **100% deterministic**, starts via Playwright's `webServer`, supports parallel per-worker accounts, lets you inject real latency/500s/WS disconnects, and runs cleanly in GitHub Actions! |
| **Tier 3: Production Monorepo Study** | [`trezor/trezor-suite` (`suite/e2e`)](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e) | **Architecture Benchmarking** across all sections | Real-world patterns for Electron + Web dual targets, complex hardware/bridge fixtures, WebSocket streams, and Currents.dev sharding. |

> **Recommendation**: Start Section 1 against TodoMVC / Conduit so you write code in 5 minutes, then spin up a **single `pw-sdet-lab` repo** (~250 lines of Node + React) for Sections 2–7. Every Section Capstone in this track builds directly on that same lab repo until you have a portfolio-grade E2E framework running in GitHub Actions + Currents.dev + Replay.io + MCP!

---

## Roadmap Overview

| Section | Focus | Topics | Overview & Capstone | Topic Tests & Q&A |
| :--- | :--- | :---: | :--- | :--- |
| **Section 1** | Architecture, OOP & Custom Fixtures | 4 | [1. OOP & Custom Fixtures](/learn/playwright/01-oop-and-fixtures/) | [Section 1 Q&A](/learn/playwright/01-oop-and-fixtures/tests-and-qa) |
| **Section 2** | Browser Contexts, Auth & Multi-Tab State | 4 | [2. Contexts, Auth & State](/learn/playwright/02-contexts-auth-and-state/) | [Section 2 Q&A](/learn/playwright/02-contexts-auth-and-state/tests-and-qa) |
| **Section 3** | Workers, Parallelism, Performance & Reporting | 3 | [3. Parallelism & Reporting](/learn/playwright/03-parallelism-performance-reporting/) | [Section 3 Q&A](/learn/playwright/03-parallelism-performance-reporting/tests-and-qa) |
| **Section 4** | APIs: REST, GraphQL & WebSockets | 3 | [4. REST, GraphQL & WebSockets](/learn/playwright/04-apis-rest-graphql-websockets/) | [Section 4 Q&A](/learn/playwright/04-apis-rest-graphql-websockets/tests-and-qa) |
| **Section 5** | CI/CD: GitHub Actions, Currents.dev & Alternatives | 3 | [5. GitHub Actions & Currents](/learn/playwright/05-ci-cd-github-actions-currents/) | [Section 5 Q&A](/learn/playwright/05-ci-cd-github-actions-currents/tests-and-qa) |
| **Section 6** | Deep-Dive Debugging: Replay.io | 2 | [6. Replay.io Debugging](/learn/playwright/06-replay-io-debugging/) | [Section 6 Q&A](/learn/playwright/06-replay-io-debugging/tests-and-qa) |
| **Section 7** | AI, Playwright Agent CLI, MCP & CI/CD | 3 | [7. AI, MCP & CI/CD](/learn/playwright/07-ai-mcp-and-cicd/) | [Section 7 Q&A](/learn/playwright/07-ai-mcp-and-cicd/tests-and-qa) |

---

## Section 1: Architecture, OOP & Custom Fixtures

> **Section Hub & Capstone**: [1. OOP & Custom Fixtures](/learn/playwright/01-oop-and-fixtures/) · **Tests**: [Topic Tests & Q&A](/learn/playwright/01-oop-and-fixtures/tests-and-qa)
> **Companion Notes**: [Class Fields vs Parameter Properties](/notes/playwright/page-object-constructors) · [Open Shadow DOM Piercing](/notes/playwright/shadow-dom-piercing)

- [ ] [1.1 OOP Page Objects & Component Objects](/learn/playwright/01-oop-and-fixtures/01-oop-page-objects) — abstract base classes, composition vs inheritance, Component Objects, fluent chaining, `trezor-suite`-style screen architecture
- [ ] [1.2 Custom Fixtures & Dependency Injection](/learn/playwright/01-oop-and-fixtures/02-custom-fixtures-di) — `test.extend()`, worker vs test scope, auto fixtures, `option: true`, `mergeTests`
- [ ] [1.3 Advanced Locators, Shadow DOM & Custom Matchers](/learn/playwright/01-oop-and-fixtures/03-locators-shadow-dom-and-assertions) — `.filter()`, `or`/`and`, Shadow DOM piercing, `expect.extend()`, `expect.poll()`, `expect.toPass()`
- [ ] [1.4 Test Structure, Steps, Tags & Annotations](/learn/playwright/01-oop-and-fixtures/04-test-structure-and-hooks) — `test.step()`, `test.describe.configure`, `@smoke` tags, `testInfo.annotations`, soft assertions
- [ ] [Section 1 Topic Tests & Q&A](/learn/playwright/01-oop-and-fixtures/tests-and-qa)

---

## Section 2: Browser Contexts, Auth & Multi-Tab State

> **Section Hub & Capstone**: [2. Contexts, Auth & State](/learn/playwright/02-contexts-auth-and-state/) · **Tests**: [Topic Tests & Q&A](/learn/playwright/02-contexts-auth-and-state/tests-and-qa)

- [ ] [2.1 BrowserContext Isolation & Multi-User Tests](/learn/playwright/02-contexts-auth-and-state/01-browser-context-and-isolation) — Browser vs Context vs Page, permissions, locale/timezone, offline mode, dual-user contexts
- [ ] [2.2 Authentication, `storageState`, `sessionStorage` & `IndexedDB`](/learn/playwright/02-contexts-auth-and-state/02-auth-and-storage-state) — setup projects, per-worker auth, API login, persisting `sessionStorage` & `IndexedDB`
- [ ] [2.3 Multi-Window, Tabs, Popups & Sharing Credentials](/learn/playwright/02-contexts-auth-and-state/03-multi-window-tabs-and-popups) — `waitForEvent('page')`, OAuth popups, shared context cookies/storage across tabs, `frameLocator`
- [ ] [2.4 Electron Apps, Emulation & CDP Sessions](/learn/playwright/02-contexts-auth-and-state/04-desktop-electron-and-emulation) — `_electron.launch()`, device emulation, CDP network/CPU throttling & virtual WebAuthn
- [ ] [Section 2 Topic Tests & Q&A](/learn/playwright/02-contexts-auth-and-state/tests-and-qa)

---

## Section 3: Workers, Parallelism, Performance & Reporting

> **Section Hub & Capstone**: [3. Parallelism & Reporting](/learn/playwright/03-parallelism-performance-reporting/) · **Tests**: [Topic Tests & Q&A](/learn/playwright/03-parallelism-performance-reporting/tests-and-qa)

- [ ] [3.1 Workers, Parallelism & Data Isolation](/learn/playwright/03-parallelism-performance-reporting/01-workers-and-parallelism) — worker processes, `fullyParallel`, `parallelIndex` vs `workerIndex`, race-free test data isolation
- [ ] [3.2 Performance Optimization & Speed Engineering](/learn/playwright/03-parallelism-performance-reporting/02-performance-and-speed) — API seeding, asset blocking, `networkidle` anti-pattern, trace/video cost tuning, Checkly synthetics
- [ ] [3.3 Reporters, Custom TS Reporters & Trace Artifacts](/learn/playwright/03-parallelism-performance-reporting/03-reporters-and-artifacts) — built-in reporters, custom `Reporter` class, `blob` + `merge-reports`, `testInfo.attach()`, Trace Viewer
- [ ] [Section 3 Topic Tests & Q&A](/learn/playwright/03-parallelism-performance-reporting/tests-and-qa)

---

## Section 4: APIs — REST, GraphQL & WebSockets

> **Section Hub & Capstone**: [4. REST, GraphQL & WebSockets](/learn/playwright/04-apis-rest-graphql-websockets/) · **Tests**: [Topic Tests & Q&A](/learn/playwright/04-apis-rest-graphql-websockets/tests-and-qa)
> **Companion Notes**: [Zod & Valibot](/notes/typescript/zod-and-valibot) · [MSW Study Plan](/learn/msw)

- [ ] [4.1 REST API Testing, Interception & HAR Replay](/learn/playwright/04-apis-rest-graphql-websockets/01-rest-api-testing-and-mocking) — `APIRequestContext`, Zod contract validation, `page.route()`, `route.fetch()` patching, `routeFromHAR`
- [ ] [4.2 GraphQL Testing & Operation-Based Mocking](/learn/playwright/04-apis-rest-graphql-websockets/02-graphql-testing-and-mocking) — GraphQL fundamentals, typed GraphQL client, routing `POST /graphql` by `operationName`, error & partial-data simulation
- [ ] [4.3 WebSocket Testing & Full-Duplex Mocking](/learn/playwright/04-apis-rest-graphql-websockets/03-websocket-testing-and-mocking) — WebSocket & JSON-RPC fundamentals, `page.routeWebSocket()`, server proxying, scripted live feeds & reconnect testing
- [ ] [Section 4 Topic Tests & Q&A](/learn/playwright/04-apis-rest-graphql-websockets/tests-and-qa)

---

## Section 5: CI/CD — GitHub Actions, Currents.dev & Alternatives

> **Section Hub & Capstone**: [5. GitHub Actions & Currents](/learn/playwright/05-ci-cd-github-actions-currents/) · **Tests**: [Topic Tests & Q&A](/learn/playwright/05-ci-cd-github-actions-currents/tests-and-qa)
> **Companion Notes**: [`tsc --noEmit`](/notes/typescript/tsc-cli) · [GitHub Merge Queue](/notes/git/github-merge-queue)

- [ ] [5.1 GitHub Actions, Docker & Native Sharding](/learn/playwright/05-ci-cd-github-actions-currents/01-github-actions-and-sharding) — `tsc --noEmit` gate, official Docker image, matrix `--shard=x/y`, blob upload & `merge-reports`
- [ ] [5.2 Currents.dev Orchestration & Analytics](/learn/playwright/05-ci-cd-github-actions-currents/02-currents-dev-and-orchestration) — `@currents/playwright`, `pwc-p run` dynamic queue balancing, flake tracking, GitHub Actions setup
- [ ] [5.3 Currents Alternatives & Checkly Monitoring-as-Code](/learn/playwright/05-ci-cd-github-actions-currents/03-orchestration-alternatives-and-checkly) — Knapsack Pro, Buildkite, TraceLoom, Endform, BrowserStack, and Checkly continuous synthetic checks
- [ ] [Section 5 Topic Tests & Q&A](/learn/playwright/05-ci-cd-github-actions-currents/tests-and-qa)

---

## Section 6: Deep-Dive Debugging — Replay.io

> **Section Hub & Capstone**: [6. Replay.io Debugging](/learn/playwright/06-replay-io-debugging/) · **Tests**: [Topic Tests & Q&A](/learn/playwright/06-replay-io-debugging/tests-and-qa)

- [ ] [6.1 Replay.io Architecture & Playwright Setup](/learn/playwright/06-replay-io-debugging/01-replay-io-architecture-and-setup) — deterministic recording browser vs Trace Viewer, `@replayio/playwright`, `replayReporter`, CI upload
- [ ] [6.2 Time-Travel Debugging & Replay MCP](/learn/playwright/06-replay-io-debugging/02-time-travel-debugging-and-mcp) — retroactive print statements, stepping through race conditions/hydration bugs, Replay MCP for AI diagnosis
- [ ] [Section 6 Topic Tests & Q&A](/learn/playwright/06-replay-io-debugging/tests-and-qa)

---

## Section 7: AI, Playwright Agent CLI, MCP & CI/CD

> **Section Hub & Capstone**: [7. AI, MCP & CI/CD](/learn/playwright/07-ai-mcp-and-cicd/) · **Tests**: [Topic Tests & Q&A](/learn/playwright/07-ai-mcp-and-cicd/tests-and-qa)

- [ ] [7.1 Playwright Agent CLI (`playwright-cli`)](/learn/playwright/07-ai-mcp-and-cicd/01-playwright-agent-cli) — daemon architecture, accessibility snapshots, token-efficient agent browser loops
- [ ] [7.2 Playwright MCP Server (`@playwright/mcp`)](/learn/playwright/07-ai-mcp-and-cicd/02-playwright-mcp) — MCP architecture, JSON client config, accessibility tree vs vision, `playwright-cli` vs MCP tradeoffs
- [ ] [7.3 AI & MCP in Playwright CI/CD Pipelines](/learn/playwright/07-ai-mcp-and-cicd/03-ai-in-playwright-cicd) — automated failure triage PR bots, trace/Replay-driven root cause analysis, safe guardrails for AI-assisted tests
- [ ] [Section 7 Topic Tests & Q&A](/learn/playwright/07-ai-mcp-and-cicd/tests-and-qa)

---

## Core Official Resources

- [Playwright Official Documentation](https://playwright.dev/docs/intro) · [Playwright Test API](https://playwright.dev/docs/api/class-test)
- [Playwright Agent CLI](https://playwright.dev/agent-cli/introduction) · [Playwright MCP](https://playwright.dev/mcp/introduction)
- [Checkly Learn Playwright](https://www.checklyhq.com/learn/playwright/)
- [Currents.dev Docs](https://currents.dev/) · [Replay.io How It Works](https://replay.io/how-it-works)
- [Trezor Suite E2E (`suite/e2e`)](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e)
