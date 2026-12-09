---
description: "Section 1 overview, learning checklist, and capstone project for Playwright (TypeScript) Architecture, OOP Page/Component Objects, Custom Fixtures, Advanced Locators, and Test Structure."
---

# Section 1: Architecture, OOP & Custom Fixtures

Most Playwright tutorials stop at flat test files calling `page.locator()` directly. That works for 15 tests and collapses at 300.

In this section, you will build the **architectural backbone** of a senior-level TypeScript E2E framework — modeled after large production monorepos like [`trezor/trezor-suite` (`suite/e2e`)](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e). Instead of brittle inheritance trees and shared `beforeEach` globals, you will design **composable Component Objects**, **typed dependency-injected fixtures** via `test.extend()`, **resilient locator chains + custom matchers**, and **cleanly instrumented test suites** built for CLI and CI execution.

---

## Section 1 Study Checklist

- [ ] [1.1 OOP Page Objects & Component Objects](./01-oop-page-objects) — `abstract class BasePage`, parameter properties, Composition over Inheritance (`ComponentObject`), `trezor-suite`-style screen hierarchies, fluent chaining, and `expectLoaded()` contracts
- [ ] [1.2 Custom Fixtures & Dependency Injection](./02-custom-fixtures-di) — `test.extend<TestFixtures, WorkerFixtures>()`, automatic teardown, worker vs test scope, `auto: true` diagnostics, `option: true` project overrides, and `mergeTests()`
- [ ] [1.3 Advanced Locators, Shadow DOM & Custom Matchers](./03-locators-shadow-dom-and-assertions) — `.filter()`, `.or()` / `.and()`, open Shadow DOM piercing, typed `expect.extend()`, `expect.poll()`, and `expect().toPass()`
- [ ] [1.4 Test Structure, Steps, Tags & Annotations](./04-test-structure-and-hooks) — `test.step()` with `{ box: true }`, `test.describe.configure()`, `{ tag: ['@smoke'] }` + `--grep`, `testInfo.annotations`, `expect.soft()`, and hooks vs fixtures
- [ ] [Section 1 Topic Tests & Q&A](./tests-and-qa) — 12 targeted architectural Q&A and TypeScript coding drills across Topics 1.1–1.4

### Companion ZDocs05 Notes

- [Class Fields vs Parameter Properties in Playwright Page Objects](/notes/playwright/page-object-constructors) — why `constructor(protected readonly page: Page)` eliminates boilerplate while preserving strict encapsulation
- [Open Shadow DOM Piercing in Playwright](/notes/playwright/shadow-dom-piercing) — how Playwright's CSS and role engines traverse open shadow roots automatically and where the boundaries are

---

## Architectural Blueprint

```text
e2e/
├── fixtures/
│   ├── base.fixture.ts          # auto: true console/pageerror collector + options
│   ├── pages.fixture.ts         # DI for DashboardPage, SettingsPage, AccountsPage
│   └── index.ts                 # mergeTests(baseTest, pagesTest) + custom expect
├── components/
│   ├── base.component.ts        # abstract BaseComponent (root Locator encapsulation)
│   ├── header.component.ts      # HeaderComponent
│   ├── sidebar.component.ts     # SidebarComponent
│   ├── modal.component.ts       # Generic ConfirmModalComponent
│   └── table.component.ts       # TableComponent with row/cell filtering
├── pages/
│   ├── base.page.ts             # abstract BasePage + expectLoaded() contract
│   ├── dashboard.page.ts        # Composes Header + Sidebar + Table + Modal
│   └── settings.page.ts         # Composes Header + Sidebar + Settings forms
├── matchers/
│   └── custom-matchers.ts       # expect.extend() + TypeScript declaration merging
└── tests/
    ├── dashboard.spec.ts        # Tagged @smoke / @critical, boxed steps, soft audits
    └── settings.spec.ts
```

---

## Section 1 Capstone Project

> **Capstone Goal**: Build a **Modular OOP Page/Component Object Hierarchy & Composable Fixture Layer with Custom Matchers** against [Playwright TodoMVC](https://demo.playwright.dev/todomvc) or [Conduit (RealWorld)](https://conduit.bondaracademy.com/), verified strictly via CLI (`npx tsc --noEmit` and `npx playwright test`).

### Requirements

1. **Strict OOP Hierarchy (`pages/` & `components/`)**
   - Implement `abstract class BasePage` with `protected readonly page: Page`, `abstract readonly path: string`, `goto()`, and `abstract expectLoaded(): Promise<void>`.
   - Implement `abstract class BaseComponent` wrapping a `protected readonly root: Locator` so every child locator is strictly scoped to that component's subtree.
   - Build at least **3 reusable Component Objects** (e.g., `HeaderComponent`, `ItemListComponent`, `FilterBarComponent` or `ConfirmModalComponent`) composed inside your Page Objects rather than inherited.
   - Wrap multi-action POM methods in `test.step('...', async () => { ... }, { box: true })` so failures report the caller line in the spec file.
   - Return `this` for fluent chaining on same-page actions, and return the destination Page Object on navigation transitions.

2. **Composable Fixture Layer (`fixtures/`)**
   - Split fixtures into at least two modules (`diagnostics.fixture.ts` and `pages.fixture.ts`) and combine them with `mergeTests()`.
   - Add an `auto: true` test-scoped fixture that fails any test emitting uncaught `pageerror` exceptions or `console.error` logs (with an `option: true` toggle `failOnConsoleError` configurable in `playwright.config.ts`).
   - Add a worker-scoped fixture (`{ scope: 'worker' }`) that initializes a shared read-only test config or seeded metadata object once per worker and logs teardown on worker exit.

3. **Advanced Locators & Custom Matchers (`matchers/`)**
   - Use `.filter({ has, hasText })` and `.or()` for at least one dynamic UI state (e.g., empty-state banner vs populated list, or conditional dialog).
   - Register at least **2 custom TypeScript matchers** using `expect.extend()` (e.g., `toHaveOrder(expectedTexts: string[])` and `toBeLoadedWithoutErrors()`), with full `declare global` / `Matchers` type augmentation so `npx tsc --noEmit` passes with `strict: true`.
   - Use `expect.poll()` or `expect().toPass()` for an asynchronous state convergence check.

4. **CLI Execution & Tagging**
   - Tag tests with `{ tag: ['@smoke'] }` and `{ tag: ['@regression'] }`, plus attach a runtime `testInfo.annotations.push(...)`.
   - Use `expect.soft()` in one multi-field audit test to collect all mismatches before failing.
   - Verify all commands pass cleanly from the terminal:

```bash
npx tsc --noEmit
npx playwright test --grep @smoke
npx playwright test --grep-invert @slow --reporter=list
```

### Verification Checklist

- [ ] Zero raw `page.locator()` calls inside `*.spec.ts` files — all DOM interaction goes through Page/Component Objects injected via fixtures.
- [ ] Zero `any` casts in `fixtures/`, `pages/`, `components/`, or `matchers/`.
- [ ] `npx tsc --noEmit` exits with code `0`.
- [ ] Intentionally breaking a POM locator produces a boxed stack trace pointing directly to the calling line in the spec file.

---

**Next**: Start with [1.1 OOP Page Objects & Component Objects](./01-oop-page-objects) or jump to [Section 1 Topic Tests & Q&A](./tests-and-qa).
