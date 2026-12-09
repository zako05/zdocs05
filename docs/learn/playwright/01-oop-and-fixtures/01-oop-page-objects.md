---
description: "Master production-grade TypeScript OOP Page Objects and Component Objects in Playwright — abstract BasePage, parameter properties, Composition over Inheritance, trezor-suite screen hierarchies, expectLoaded contracts, and fluent chaining."
---

# 1.1 OOP Page Objects & Component Objects

## Good to Know (Prerequisites)

Before diving into Playwright POM architecture, make sure these TypeScript and Playwright fundamentals are second nature:

- **TypeScript `abstract` classes & access modifiers**: `public`, `protected`, `private`, `readonly`, and TypeScript's **parameter properties** (`constructor(protected readonly page: Page)`) — see [Class Fields vs Parameter Properties](/notes/playwright/page-object-constructors).
- **Playwright `Locator` laziness**: A `Locator` is *not* an element handle and does *not* query the DOM when constructed. Creating locators in constructors or getters is free and safe across re-renders.
- **Composition vs Inheritance**: Inheritance models an *"is-a"* relationship (`DashboardPage is-a BasePage`). Composition models a *"has-a"* relationship (`DashboardPage has-a SidebarComponent` and `has-a ConfirmModalComponent`).
- **ES Getters (`get foo(): Locator`)**: Useful for lazy or derived locators that stay strictly encapsulated inside a class without exposing mutable fields.

---

## Why Naive Page Objects Collapse at Scale

A classic junior mistake in E2E suites is cramming every element of a modern SPA into giant `Page` classes — or worse, building a 4-level inheritance pyramid (`BasePage -> AuthenticatedPage -> WorkspacePage -> AccountSettingsPage`).

Modern apps (like `trezor/trezor-suite`, SaaS dashboards, or fintech portals) reuse the **same UI widgets** across dozens of screens:
- A persistent **Sidebar** and **Top Header**
- Reusable **Data Tables** with sorting, filtering, and row actions
- **Modals / Drawers** that appear over multiple pages

If you put sidebar and modal methods on `BasePage`, `BasePage` turns into a 1,500-line "God Class." The solution is **shallow inheritance for shared page contracts** (`BasePage`) combined with **composition of `ComponentObject` classes** for reusable UI regions.

---

## 1. The `abstract class BasePage` Contract

`BasePage` should stay lean. Its job is to hold the `Page` instance, define shared navigation mechanics, and enforce a loading contract (`expectLoaded()`) on every concrete screen.

```ts
// pages/base.page.ts
import { expect, type Page, type Locator } from '@playwright/test';

export abstract class BasePage {
  /**
   * Concrete pages declare their canonical route (e.g. '/accounts').
   */
  abstract readonly path: string;

  /**
   * Parameter property: declares and assigns `this.page` in one line.
   * `protected readonly` prevents external specs from calling raw `page` APIs
   * while allowing subclasses to access `this.page`.
   */
  constructor(protected readonly page: Page) {}

  /**
   * Every concrete page must define what "ready for interaction" means.
   */
  abstract expectLoaded(): Promise<void>;

  async goto(): Promise<this> {
    await this.page.goto(this.path, { waitUntil: 'domcontentloaded' });
    await this.expectLoaded();
    return this;
  }

  async waitForUrlMatch(pattern: RegExp | string): Promise<void> {
    await expect(this.page).toHaveURL(pattern);
  }

  protected getByTestId(id: string): Locator {
    return this.page.getByTestId(id);
  }
}
```

> **Why `protected readonly page: Page`?**
> Making `page` `protected` instead of `public` prevents spec files from cheating with `dashboardPage.page.locator('.hack')`. For a deeper comparison of parameter properties vs explicit class fields, read [Class Fields vs Parameter Properties](/notes/playwright/page-object-constructors).

---

## 2. Composition Over Inheritance: `BaseComponent`

A **Component Object** encapsulates a scoped DOM subtree rooted at a `Locator` (`this.root`). Every query inside the component is chained off `this.root`, which guarantees two things:
1. Two instances of the same component on one screen (e.g., two tables or nested modals) never collide.
2. You can drop the same `ComponentObject` into any Page Object with a single field.

```ts
// components/base.component.ts
import { expect, type Locator, type Page } from '@playwright/test';

export abstract class BaseComponent {
  constructor(
    protected readonly page: Page,
    protected readonly root: Locator,
  ) {}

  async expectVisible(): Promise<void> {
    await expect(this.root).toBeVisible();
  }

  async expectHidden(): Promise<void> {
    await expect(this.root).toBeHidden();
  }
}
```

### Reusable Component Examples (`HeaderComponent`, `ModalComponent`, `TableComponent`)

```ts
// components/modal.component.ts
import { expect, type Locator, type Page } from '@playwright/test';
import { BaseComponent } from './base.component';

export class ConfirmModalComponent extends BaseComponent {
  constructor(page: Page, root?: Locator) {
    super(page, root ?? page.getByRole('dialog'));
  }

  private get title(): Locator {
    return this.root.getByRole('heading');
  }

  private get confirmButton(): Locator {
    return this.root.getByRole('button', { name: /confirm|delete|continue/i });
  }

  private get cancelButton(): Locator {
    return this.root.getByRole('button', { name: /cancel|close/i });
  }

  async expectTitle(expected: string | RegExp): Promise<this> {
    await expect(this.title).toHaveText(expected);
    return this;
  }

  async confirm(): Promise<void> {
    await this.confirmButton.click();
    await this.expectHidden();
  }

  async cancel(): Promise<void> {
    await this.cancelButton.click();
    await this.expectHidden();
  }
}
```

```ts
// components/table.component.ts
import { type Locator, type Page } from '@playwright/test';
import { BaseComponent } from './base.component';

export class TableComponent extends BaseComponent {
  constructor(page: Page, root?: Locator) {
    super(page, root ?? page.getByRole('table'));
  }

  private get bodyRows(): Locator {
    return this.root.locator('tbody tr');
  }

  rowByText(text: string | RegExp): Locator {
    return this.bodyRows.filter({ hasText: text });
  }

  async getRowCount(): Promise<number> {
    return this.bodyRows.count();
  }

  async clickRowAction(rowText: string | RegExp, actionName: string | RegExp): Promise<void> {
    await this.rowByText(rowText)
      .getByRole('button', { name: actionName })
      .click();
  }

  async getColumnValues(columnIndex: number): Promise<string[]> {
    const cells = this.bodyRows.locator(`td:nth-child(${columnIndex + 1})`);
    return cells.allInnerTexts();
  }
}
```

```ts
// components/header.component.ts
import { type Locator, type Page } from '@playwright/test';
import { BaseComponent } from './base.component';

export class HeaderComponent extends BaseComponent {
  constructor(page: Page) {
    super(page, page.getByRole('banner'));
  }

  private get searchInput(): Locator {
    return this.root.getByRole('searchbox', { name: /search/i });
  }

  private get userMenuButton(): Locator {
    return this.root.getByRole('button', { name: /account|profile/i });
  }

  async search(query: string): Promise<void> {
    await this.searchInput.fill(query);
    await this.searchInput.press('Enter');
  }

  async openUserMenu(): Promise<void> {
    await this.userMenuButton.click();
  }
}
```

---

## 3. `trezor-suite`-Style Multi-Screen + Sidebar + Modal Hierarchy

In large monorepos like [`trezor/trezor-suite` (`suite/e2e`)](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e), screens share a persistent shell (sidebar navigation, top status bar, global confirmation modals) while each screen owns its own workspace content.

Instead of inheriting sidebar methods, each screen **composes** `HeaderComponent`, `SidebarComponent`, and `ConfirmModalComponent` as `readonly` properties:

```ts
// components/sidebar.component.ts
import { type Page } from '@playwright/test';
import { BaseComponent } from './base.component';

export type NavDestination = 'Dashboard' | 'Accounts' | 'Transactions' | 'Settings';

export class SidebarComponent extends BaseComponent {
  constructor(page: Page) {
    super(page, page.getByRole('navigation', { name: /main|sidebar/i }));
  }

  async navigateTo(destination: NavDestination): Promise<void> {
    await this.root.getByRole('link', { name: destination }).click();
  }
}
```

```ts
// pages/accounts.page.ts
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './base.page';
import { HeaderComponent } from '../components/header.component';
import { SidebarComponent } from '../components/sidebar.component';
import { TableComponent } from '../components/table.component';
import { ConfirmModalComponent } from '../components/modal.component';
import { SettingsPage } from './settings.page';

export class AccountsPage extends BasePage {
  readonly path = '/accounts';

  // Composition: reusable regions exposed as readonly components
  readonly header: HeaderComponent;
  readonly sidebar: SidebarComponent;
  readonly accountsTable: TableComponent;
  readonly deleteModal: ConfirmModalComponent;

  constructor(page: Page) {
    super(page);
    this.header = new HeaderComponent(page);
    this.sidebar = new SidebarComponent(page);
    this.accountsTable = new TableComponent(page, page.getByTestId('accounts-table'));
    this.deleteModal = new ConfirmModalComponent(page, page.getByTestId('delete-account-modal'));
  }

  // Encapsulated locators: private getters keep DOM structure hidden from specs
  private get heading(): Locator {
    return this.page.getByRole('heading', { name: 'Accounts' });
  }

  private get createAccountButton(): Locator {
    return this.page.getByRole('button', { name: 'Add account' });
  }

  private get accountNameInput(): Locator {
    return this.page.getByLabel('Account name');
  }

  private get saveAccountButton(): Locator {
    return this.page.getByRole('button', { name: 'Save' });
  }

  /**
   * Intentional contract assertion: guarantees the page is interactive.
   */
  async expectLoaded(): Promise<void> {
    await expect(this.heading).toBeVisible();
    await this.accountsTable.expectVisible();
  }

  /**
   * Fluent chaining: returns `this` for same-page operations.
   */
  async createAccount(name: string): Promise<this> {
    await this.createAccountButton.click();
    await this.accountNameInput.fill(name);
    await this.saveAccountButton.click();
    return this;
  }

  async requestDeleteAccount(name: string): Promise<ConfirmModalComponent> {
    await this.accountsTable.clickRowAction(name, 'Delete');
    await this.deleteModal.expectVisible();
    return this.deleteModal;
  }

  /**
   * Page transition: returns the destination Page Object, already verified loaded.
   */
  async goToSettings(): Promise<SettingsPage> {
    await this.sidebar.navigateTo('Settings');
    const settingsPage = new SettingsPage(this.page);
    await settingsPage.expectLoaded();
    return settingsPage;
  }
}
```

---

## 4. Assertions Inside POMs: The Pragmatic Rule

You will often hear *"never put `expect()` inside a Page Object."* That rule is too rigid in practice. Senior SDETs draw a clear boundary:

| Category | Belongs in POM? | Why |
| :--- | :---: | :--- |
| **Business assertions** (e.g., *"balance equals $420.00"*, *"error message says Invalid PIN"*) | **No** — keep in `*.spec.ts` | Tests should read like executable specifications. Hiding business expectations inside POMs obscures what the test actually proves. |
| **Readiness / Contract guards** (`expectLoaded()`, `expectVisible()` after opening a modal) | **Yes** | Prevents race conditions during navigation and guarantees callers receive a ready page/component. |
| **Read-only state / Locator exposure** (e.g., `getAccountRow(name): Locator` or `getBalanceText(): Promise<string>`) | **Yes** | Lets specs write expressive web-first assertions (`await expect(accountsPage.accountsTable.rowByText('BTC #1')).toBeVisible()`) without leaking raw CSS selectors. |

### Fluent Method Chaining vs `async` Ergonomics

Notice how `createAccount()` returns `Promise<this>` and `goToSettings()` returns `Promise<SettingsPage>`. In TypeScript/JavaScript, because methods are `async`, chaining looks like:

```ts
await (await accountsPage.goto()).createAccount('Cold Storage');
// Or cleaner with sequential awaits (preferred in most TS codebases):
await accountsPage.goto();
await accountsPage.createAccount('Cold Storage');

const modal = await accountsPage.requestDeleteAccount('Cold Storage');
await modal.expectTitle(/Delete Cold Storage/);
await modal.confirm();

const settingsPage = await accountsPage.goToSettings();
```

Returning the **next Page Object** or **opened Component Object** (`ConfirmModalComponent`, `SettingsPage`) is especially valuable because TypeScript guides the test author to the next valid actions via autocomplete.

---

## Hands-on Exercise

**Task**: Refactor a monolithic `TodoPage` into a clean OOP hierarchy for [Playwright TodoMVC](https://demo.playwright.dev/todomvc):
1. Create `abstract class BasePage` with `abstract readonly path: string`, `goto()`, and `abstract expectLoaded(): Promise<void>`.
2. Create `abstract class BaseComponent` taking `(page: Page, root: Locator)`.
3. Implement `TodoFilterBarComponent` (encapsulating the footer `.footer`, filter links `All` / `Active` / `Completed`, and `Clear completed` button).
4. Implement `TodoPage extends BasePage` composing `readonly filterBar: TodoFilterBarComponent`, with private locator getters for the new-todo input and todo items, plus `addTodo(title: string): Promise<this>` and `todoItem(title: string): Locator`.

::: details Solution
```ts
// pages/base.page.ts
import { type Page } from '@playwright/test';

export abstract class BasePage {
  abstract readonly path: string;

  constructor(protected readonly page: Page) {}

  abstract expectLoaded(): Promise<void>;

  async goto(): Promise<this> {
    await this.page.goto(this.path, { waitUntil: 'domcontentloaded' });
    await this.expectLoaded();
    return this;
  }
}

// components/base.component.ts
import { expect, type Locator, type Page } from '@playwright/test';

export abstract class BaseComponent {
  constructor(
    protected readonly page: Page,
    protected readonly root: Locator,
  ) {}

  async expectVisible(): Promise<void> {
    await expect(this.root).toBeVisible();
  }
}

// components/todo-filter-bar.component.ts
import { type Page } from '@playwright/test';
import { BaseComponent } from './base.component';

export type TodoFilter = 'All' | 'Active' | 'Completed';

export class TodoFilterBarComponent extends BaseComponent {
  constructor(page: Page) {
    super(page, page.locator('footer.footer'));
  }

  get remainingCountLabel() {
    return this.root.getByTestId('todo-count');
  }

  async selectFilter(filter: TodoFilter): Promise<void> {
    await this.root.getByRole('link', { name: filter, exact: true }).click();
  }

  async clearCompleted(): Promise<void> {
    await this.root.getByRole('button', { name: 'Clear completed' }).click();
  }
}

// pages/todo.page.ts
import { expect, type Locator, type Page } from '@playwright/test';
import { BasePage } from './base.page';
import { TodoFilterBarComponent } from '../components/todo-filter-bar.component';

export class TodoPage extends BasePage {
  readonly path = 'https://demo.playwright.dev/todomvc';
  readonly filterBar: TodoFilterBarComponent;

  constructor(page: Page) {
    super(page);
    this.filterBar = new TodoFilterBarComponent(page);
  }

  private get newTodoInput(): Locator {
    return this.page.getByPlaceholder('What needs to be done?');
  }

  private get todoItems(): Locator {
    return this.page.getByTestId('todo-item');
  }

  async expectLoaded(): Promise<void> {
    await expect(this.newTodoInput).toBeVisible();
  }

  async addTodo(title: string): Promise<this> {
    await this.newTodoInput.fill(title);
    await this.newTodoInput.press('Enter');
    return this;
  }

  todoItem(title: string): Locator {
    return this.todoItems.filter({ hasText: title });
  }

  async toggleTodo(title: string): Promise<this> {
    await this.todoItem(title).getByRole('checkbox').check();
    return this;
  }
}
```
:::

---

## Sources & Further Reading

- [Playwright Docs — Page Object Models](https://playwright.dev/docs/pom)
- [ZDocs05 Note — Class Fields vs Parameter Properties in Playwright Page Objects](/notes/playwright/page-object-constructors)
- [Trezor Suite E2E Architecture (`suite/e2e`)](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e)
- [Checkly Learn — Page Object Model with Playwright](https://www.checklyhq.com/learn/playwright/page-object-model/)

---

**Next**: [1.2 Custom Fixtures & Dependency Injection](./02-custom-fixtures-di) · **Practice**: [Section 1 Topic Tests & Q&A](./tests-and-qa)
