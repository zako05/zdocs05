---
description: "Learn Playwright Agent CLI (playwright-cli): persistent daemon architecture, ref-based accessibility snapshots, installable agent skills, and token-efficient TypeScript test authoring loops."
---

# 7.1 Playwright Agent CLI (`playwright-cli`)

`playwright-cli` (distributed as `@playwright/cli`) is Playwright's official command-line browser automation interface engineered specifically for **terminal-based coding agents** (such as Claude Code, Codex CLI, OpenCode, or custom shell agents). Instead of stuffing massive tool schemas and full DOM dumps into an LLM's prompt on every turn, `playwright-cli` uses a **persistent browser daemon** and **file-backed accessibility snapshots** to keep agent context windows fast, cheap, and focused on your codebase.

---

## Good to Know (Prerequisites)

Before diving into `playwright-cli`, make sure these foundational concepts are crystal clear:

1. **ARIA Accessibility Tree**: Browsers build an accessibility tree from semantic HTML and ARIA attributes (`role="button"`, `aria-label`, accessible name, checked/expanded state). Unlike raw HTML—which is bloated with `<div>` wrappers, utility CSS classes, and SVG paths—an accessibility tree captures *only* what a user (or assistive technology) can perceive and interact with.
2. **LLM Context Windows & Token Budgets**: Every tool definition, command output, and DOM snapshot consumes input tokens. In a 15-step browser exploration loop, injecting a 15,000-token DOM or screenshot payload on every step quickly burns 200k+ tokens, slows down latency, and degrades the model's reasoning over your TypeScript source files ("context rot").
3. **Daemon Architecture**: Launching a fresh Chromium process for every CLI command adds 500–1500 ms of startup overhead and destroys page state (cookies, SPA in-memory state, WebSocket connections). A background daemon keeps the browser process alive across separate shell invocations until explicitly closed.
4. **Headless vs. Headed Execution**: Coding agents run in terminals, SSH sessions, and CI containers where no display server exists. Running **headless by default** guarantees portability; opting into `--headed` is strictly for local human observation.

---

## 1. Why `playwright-cli` Exists for Coding Agents

When an SDET asks a terminal coding agent to explore a feature and write a Playwright Page Object + spec, the agent needs to:
1. Open the live app.
2. Inspect interactive elements and state transitions.
3. Verify selectors and edge cases.
4. Write clean, strict TypeScript code in the repo.

With traditional approaches, agents hit two bottlenecks:
- **Raw scripts**: Writing and running throwaway `node` scripts for every click incurs full browser launch latency and breaks flow.
- **Heavy MCP tool payloads**: Exposing dozens of JSON tool schemas plus returning full inline accessibility trees on every tool response inflates the conversation history.

`playwright-cli` solves both by turning browser control into **composable shell commands** backed by a persistent daemon:

```
┌──────────────────┐   concise CLI command   ┌────────────────────────┐
│  Coding Agent    │ ──────────────────────► │  playwright-cli client │
│ (Terminal / CLI) │ ◄────────────────────── │  (zero startup cost)   │
└──────────────────┘   compact state +       └───────────┬────────────┘
                       snapshot file path                │ IPC / local socket
                                                         ▼
                                             ┌────────────────────────┐
                                             │  Persistent Browser    │
                                             │  Daemon (Headless by   │
                                             │  default, multi-session)│
                                             └────────────────────────┘
```

### Core Architectural Advantages
- **Zero Per-Command Startup Cost**: `playwright-cli open <url>` boots the daemon once. Subsequent `click`, `fill`, `press`, and `snapshot` commands execute in milliseconds over IPC.
- **Ref-Based Accessibility Snapshots**: Instead of dumping 80 KB of HTML into stdout, `playwright-cli` writes a compact YAML accessibility snapshot to disk (`.playwright-cli/`) and prints a short summary (URL, title, snapshot path). Each interactive node receives a short deterministic reference like `e12` or `e21`, so the agent only reads the snapshot when needed and acts via `playwright-cli click e21`.
- **Installable Agent Skills**: Running `playwright-cli install --skills` installs concise skill documentation directly for your coding agent so it knows exact subcommands and flags without guessing or hallucinating syntax.
- **Isolated Named Sessions**: Run concurrent browser contexts (e.g., `-s=admin` and `-s=viewer`) in parallel without cookie collisions.

---

## 2. Installation & Agent Skill Setup

Install `@playwright/cli` globally (Node.js 22+ LTS recommended) and register its skills in your project or home directory:

```bash
# 1. Install the Playwright Agent CLI globally
npm install -g @playwright/cli@latest

# 2. Verify installation
playwright-cli --version

# 3. Install agent skills into the current project (recommended for repos)
playwright-cli install --skills

# Or install skills globally across all projects
playwright-cli install --skills -g
```

---

## 3. Core Workflow: Open → Snapshot → Interact → Close

By default, `playwright-cli` runs **headless**, making it safe for terminal agents, containers, and remote SSH shells. Pass `--headed` only when you want to watch the browser locally.

### Interactive CLI Session Example (Exploring TodoMVC / `pw-sdet-lab`)

```bash
# 1. Start a headless daemon session and navigate to the app
playwright-cli open https://demo.playwright.dev/todomvc/

# 2. Capture the current accessibility snapshot to disk
playwright-cli snapshot

# Example excerpt from the generated snapshot file:
# - textbox "What needs to be done?" [ref=e4]
# - heading "todos" [level=1] [ref=e2]

# 3. Interact using deterministic element refs (no brittle CSS selectors)
playwright-cli fill e4 "Audit CI shard timings"
playwright-cli press Enter

playwright-cli fill e4 "Add Replay.io upload step"
playwright-cli press Enter

# 4. Re-snapshot to inspect updated DOM state & new refs
playwright-cli snapshot

# Example excerpt after adding two items:
# - listitem [ref=e18]:
#   - checkbox "Toggle Todo" [ref=e21]
#   - text "Audit CI shard timings"
# - listitem [ref=e25]:
#   - checkbox "Toggle Todo" [ref=e28]
#   - text "Add Replay.io upload step"
# - link "Active" [ref=e34]
# - link "Completed" [ref=e36]

# 5. Toggle the first item and filter by Completed
playwright-cli check e21
playwright-cli click e36

# 6. Inspect console errors or network requests if anything looks off
playwright-cli console
playwright-cli network

# 7. Capture an optional visual artifact and shut down the daemon cleanly
playwright-cli screenshot
playwright-cli close
```

### Multi-Session Exploration (Admin vs. Customer)

When testing role-based access control (RBAC) or real-time updates in `pw-sdet-lab`, use named sessions (`-s=<name>`) so each session maintains isolated cookies and `localStorage`:

```bash
# Session 1: Admin creates an order
playwright-cli -s=admin open http://localhost:5173/login
playwright-cli -s=admin snapshot
playwright-cli -s=admin fill e5 "admin@lab.local"
playwright-cli -s=admin fill e8 "super-secret"
playwright-cli -s=admin click e10

# Session 2: Customer opens the dashboard simultaneously in a clean context
playwright-cli -s=customer open http://localhost:5173/login
playwright-cli -s=customer snapshot

# Clean up both sessions when finished
playwright-cli -s=admin close
playwright-cli -s=customer close
```

---

## 4. From `playwright-cli` Snapshot to Strict TypeScript POM & Spec

The biggest mistake teams make with AI browser tools is treating the CLI session as the test itself. **Never do that.** Use `playwright-cli` as a **discovery and verification loop**, then commit **100% deterministic TypeScript Playwright tests** built directly from the verified ARIA roles and accessible names observed in the snapshots.

Notice how the snapshot entries from Section 3 (`textbox "What needs to be done?"`, `checkbox "Toggle Todo"`, `link "Completed"`) map 1-to-1 to resilient Playwright user-facing locators:

### `pages/TodoPage.ts`

```typescript
import { type Locator, type Page, expect } from '@playwright/test';

export type TodoFilter = 'All' | 'Active' | 'Completed';

export class TodoPage {
  readonly newTodoInput: Locator;
  readonly todoItems: Locator;

  constructor(private readonly page: Page) {
    // Directly derived from playwright-cli accessibility snapshot roles & names
    this.newTodoInput = page.getByRole('textbox', {
      name: 'What needs to be done?',
    });
    this.todoItems = page.getByTestId('todo-item');
  }

  async goto(): Promise<void> {
    await this.page.goto('https://demo.playwright.dev/todomvc/');
    await expect(this.newTodoInput).toBeVisible();
  }

  async addTodo(title: string): Promise<void> {
    await this.newTodoInput.fill(title);
    await this.newTodoInput.press('Enter');
  }

  async toggleTodo(title: string): Promise<void> {
    const item = this.todoItems.filter({ hasText: title });
    await item.getByRole('checkbox', { name: 'Toggle Todo' }).check();
  }

  async filterBy(filter: TodoFilter): Promise<void> {
    await this.page.getByRole('link', { name: filter, exact: true }).click();
  }

  async expectVisibleTodos(expectedTitles: readonly string[]): Promise<void> {
    await expect(this.todoItems).toHaveText([...expectedTitles]);
  }
}
```

### `tests/todo.spec.ts`

```typescript
import { test } from '@playwright/test';
import { TodoPage } from '../pages/TodoPage';

test.describe('TodoMVC workflow (authored via playwright-cli snapshots)', () => {
  test('filters completed todos deterministically', async ({ page }) => {
    const todoPage = new TodoPage(page);

    await todoPage.goto();
    await todoPage.addTodo('Audit CI shard timings');
    await todoPage.addTodo('Add Replay.io upload step');
    await todoPage.toggleTodo('Audit CI shard timings');

    await todoPage.filterBy('Completed');
    await todoPage.expectVisibleTodos(['Audit CI shard timings']);

    await todoPage.filterBy('Active');
    await todoPage.expectVisibleTodos(['Add Replay.io upload step']);
  });
});
```

Then close the loop in the terminal:

```bash
npx tsc --noEmit && npx playwright test tests/todo.spec.ts
```

---

## Hands-on Exercise

### Task: Explore & Author a Deterministic Login + Filter Spec Using `playwright-cli`

1. Start a headless `playwright-cli` session against `https://demo.playwright.dev/todomvc/` (or your local `pw-sdet-lab` app).
2. Capture an accessibility snapshot, add **3** todos, mark **2** as completed, and click the **"Clear completed"** button using its snapshot `ref`.
3. Write a strict TypeScript method `clearCompleted(): Promise<void>` in `TodoPage` and a corresponding test in `tests/todo-clear.spec.ts` that verifies only the 1 active item remains—**without** using any CSS class selectors or `e21`-style refs inside the test code.
4. Close the `playwright-cli` daemon session cleanly.

::: details Solution

**1. Terminal exploration with `playwright-cli`:**

```bash
playwright-cli open https://demo.playwright.dev/todomvc/
playwright-cli snapshot

# Assume textbox ref is e4
playwright-cli fill e4 "Task A" && playwright-cli press Enter
playwright-cli fill e4 "Task B" && playwright-cli press Enter
playwright-cli fill e4 "Task C" && playwright-cli press Enter

# Re-snapshot to inspect item checkboxes and footer controls
playwright-cli snapshot

# Assume checkboxes for Task A and Task B are e15 and e21
playwright-cli check e15
playwright-cli check e21

# Re-snapshot to get the "Clear completed" button ref (e.g., e40)
playwright-cli snapshot
playwright-cli click e40

# Verify only Task C remains, then close the daemon
playwright-cli snapshot
playwright-cli close
```

**2. Strict TypeScript POM method (`pages/TodoPage.ts`):**

```typescript
export class TodoPage {
  // ...existing fields & constructor

  async clearCompleted(): Promise<void> {
    const clearButton = this.page.getByRole('button', {
      name: 'Clear completed',
    });
    await expect(clearButton).toBeVisible();
    await clearButton.click();
  }
}
```

**3. Deterministic Playwright spec (`tests/todo-clear.spec.ts`):**

```typescript
import { test } from '@playwright/test';
import { TodoPage } from '../pages/TodoPage';

test('clears completed todos and preserves active items', async ({ page }) => {
  const todoPage = new TodoPage(page);

  await todoPage.goto();
  await todoPage.addTodo('Task A');
  await todoPage.addTodo('Task B');
  await todoPage.addTodo('Task C');

  await todoPage.toggleTodo('Task A');
  await todoPage.toggleTodo('Task B');
  await todoPage.clearCompleted();

  await todoPage.expectVisibleTodos(['Task C']);
});
```

> **Why never put `e40` in your spec?** Element refs (`e4`, `e40`) are ephemeral identifiers generated per snapshot for the agent loop. Your committed Playwright specs must always use stable, user-facing locators (`getByRole`, `getByLabel`, `getByTestId`).

:::

---

## Sources & Further Reading

- [Playwright Agent CLI — Introduction](https://playwright.dev/agent-cli/introduction)
- [Playwright Docs — ARIA Snapshots](https://playwright.dev/docs/aria-snapshots)
- [Playwright Docs — Locators Best Practices](https://playwright.dev/docs/locators)
- [Playwright MCP — Introduction](https://playwright.dev/mcp/introduction)

---

**Next**: [7.2 Playwright MCP Server (`@playwright/mcp`) →](./02-playwright-mcp) · [Section 7 Topic Tests & Q&A](./tests-and-qa)
