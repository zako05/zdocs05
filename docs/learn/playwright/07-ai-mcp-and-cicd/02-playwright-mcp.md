---
description: "Learn Playwright MCP Server (@playwright/mcp): Model Context Protocol architecture, accessibility-tree tool schemas without vision models, CLI/headless JSON client configuration, and playwright-cli vs MCP tradeoffs."
---

# 7.2 Playwright MCP Server (`@playwright/mcp`)

While `playwright-cli` excels for shell-native coding agents, many AI agent frameworks, autonomous workflows, and terminal MCP clients communicate over the **Model Context Protocol (MCP)**. `@playwright/mcp` is Microsoft's official MCP server that exposes Playwright browser automation as structured, typed JSON-RPC tools powered by the browser's **accessibility tree**—enabling fast, deterministic interaction without relying on vision models or pixel coordinates.

---

## Good to Know (Prerequisites)

1. **JSON-RPC 2.0 & Model Context Protocol (MCP)**: MCP is an open protocol (standardized at `modelcontextprotocol.io`) that lets an **MCP Host** (e.g., a CLI agent, orchestrator, or custom Node/TypeScript runtime) connect via an **MCP Client** to one or more **MCP Servers** using JSON-RPC 2.0 messages over `stdio` (local subprocess) or Streamable HTTP (remote server).
2. **ARIA Accessibility Tree vs. Vision Models**: Vision-based browser agents take full PNG screenshots, encode them into thousands of image tokens, and guess `(x, y)` pixel coordinates—which break across viewport sizes and cost significantly more. `@playwright/mcp` operates primarily on **structured ARIA accessibility snapshots**, making interactions fast, deterministic, and usable with text-only LLMs.
3. **Tool Schemas & Token Overhead**: Every MCP server advertises its available tools (`tools/list`) using JSON Schema definitions injected into the LLM's system prompt. Enabling extra tool groups increases capability *and* baseline prompt token overhead.

---

## 1. How `@playwright/mcp` Works Under the Hood

When a CLI agent or custom orchestrator connects to `@playwright/mcp`:

```
┌───────────────────────────┐   JSON-RPC 2.0 (stdio / HTTP)   ┌───────────────────────────┐
│   MCP Host / CLI Client   │ ◄─────────────────────────────► │     @playwright/mcp       │
│ (Claude Code, Codex CLI,  │   tools/list, tools/call        │  (Playwright MCP Server)  │
│  or TS MCP SDK Client)    │   { name: "browser_click", ... }│                           │
└───────────────────────────┘                                 └─────────────┬─────────────┘
                                                                            │ Playwright API
                                                                            ▼
                                                              ┌───────────────────────────┐
                                                              │   Browser Context / Page  │
                                                              │ (Chromium / Firefox / WK) │
                                                              └───────────────────────────┘
```

1. **Discovery**: The client invokes `tools/list`. `@playwright/mcp` returns structured schemas for core browser actions such as `browser_navigate`, `browser_snapshot`, `browser_click`, `browser_type`, `browser_fill_form`, `browser_wait_for`, and `browser_console_messages`.
2. **Structured Observation**: Calling `browser_snapshot` returns the page's accessibility tree with deterministic element references—no screenshot OCR or vision model required.
3. **Deterministic Action**: The LLM emits a typed tool call (for example, `browser_click` targeting the element ref and human-readable description). `@playwright/mcp` executes it via Playwright's auto-waiting engine and returns the updated state.

---

## 2. Configuring `@playwright/mcp` for CLI & Headless Agent Clients

Most terminal/CLI MCP clients (and custom Node/TypeScript MCP hosts) configure servers via a JSON manifest (`mcp.json` or `.mcp.json` in your repo root).

### Baseline Headless Configuration (`mcp.json`)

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
        "--output-dir",
        "./test-results/mcp-artifacts"
      ]
    }
  }
}
```

### Pre-Authenticated SDET Configuration with Capabilities (`--storage-state` & `--caps`)

By default, `@playwright/mcp` exposes only core navigation and interaction tools to keep schema overhead low. Use `--caps` (comma-separated) to opt into specialized SDET capabilities, and `--storage-state` alongside `--isolated` to boot directly into an authenticated session from your existing Playwright setup project:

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
        "./playwright/.auth/admin.json",
        "--output-dir",
        "./test-results/mcp-artifacts",
        "--caps=testing,storage,network,devtools"
      ]
    }
  }
}
```

### Essential `@playwright/mcp` CLI Flags

| Flag | Purpose | SDET Recommendation |
| :--- | :--- | :--- |
| `--headless` | Runs the browser without a GUI window | Always set in containers, SSH sessions, and CI/headless agents (`@playwright/mcp` defaults to **headed** locally). |
| `--browser <name>` | Selects `chromium`, `firefox`, `webkit`, or `msedge` | Match your primary CI project (typically `chromium`). |
| `--isolated` | Uses an ephemeral in-memory browser profile | Prevents stale cookies/cache from polluting exploratory runs. |
| `--storage-state <path>` | Preloads cookies + `localStorage` from a Playwright auth file | Reuse `./playwright/.auth/user.json` so agents skip login flows and never handle raw passwords. |
| `--output-dir <path>` | Directory for saved traces, screenshots, and downloads | Point to `./test-results/mcp-artifacts` (already `.gitignore`d). |
| `--caps <list>` | Opt-in capability groups: `testing`, `storage`, `network`, `devtools`, `vision` | Enable **only** what the workflow needs to minimize tool-schema token cost. |

### Capability Groups (`--caps`) Breakdown
- **`testing`**: Exposes assertion and locator-verification tools (verifying element/text visibility, form values, and generating Playwright locators).
- **`storage`**: Exposes `browser_storage_state` and `browser_set_storage_state` for exporting/restoring auth state.
- **`network`**: Exposes `browser_route`, `browser_route_list`, `browser_unroute`, and `browser_network_state_set` for live request interception and offline simulation.
- **`devtools`**: Exposes tracing, console inspection, and diagnostic tools.
- **`vision`**: Opt-in coordinate-based clicking for `<canvas>` / WebGL apps where no DOM accessibility tree exists.

---

## 3. Running `@playwright/mcp` as a Headless HTTP Server or Programmatic TS Client

For multi-container pipelines or custom TypeScript orchestrators (without a local `stdio` host), you can run `@playwright/mcp` over Streamable HTTP:

```bash
# Start a headless Playwright MCP server bound to localhost only (never expose 0.0.0.0 publicly!)
npx @playwright/mcp@latest \
  --headless \
  --isolated \
  --port 8931 \
  --host 127.0.0.1 \
  --output-dir ./test-results/mcp-artifacts \
  --caps=testing,devtools
```

You can also validate and generate your team's `mcp.json` safely in TypeScript so paths and capability flags never drift:

```typescript
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

export type McpCapability =
  | 'testing'
  | 'storage'
  | 'network'
  | 'devtools'
  | 'vision';

export interface PlaywrightMcpOptions {
  readonly browser: 'chromium' | 'firefox' | 'webkit';
  readonly headless: boolean;
  readonly isolated: boolean;
  readonly storageStatePath?: string;
  readonly outputDir: string;
  readonly caps: readonly McpCapability[];
}

export interface McpConfigFile {
  readonly mcpServers: {
    readonly playwright: {
      readonly command: 'npx';
      readonly args: readonly string[];
    };
  };
}

export function buildPlaywrightMcpConfig(
  options: PlaywrightMcpOptions,
): McpConfigFile {
  const args: string[] = [
    '@playwright/mcp@latest',
    '--browser',
    options.browser,
    '--output-dir',
    resolve(options.outputDir),
  ];

  if (options.headless) args.push('--headless');
  if (options.isolated) args.push('--isolated');
  if (options.storageStatePath) {
    args.push('--storage-state', resolve(options.storageStatePath));
  }
  if (options.caps.length > 0) {
    args.push(`--caps=${options.caps.join(',')}`);
  }

  return {
    mcpServers: {
      playwright: {
        command: 'npx',
        args,
      },
    },
  };
}

// Generate repo-level .mcp.json for headless CLI agents
const config = buildPlaywrightMcpConfig({
  browser: 'chromium',
  headless: true,
  isolated: true,
  storageStatePath: './playwright/.auth/admin.json',
  outputDir: './test-results/mcp-artifacts',
  caps: ['testing', 'network'],
});

writeFileSync('.mcp.json', `${JSON.stringify(config, null, 2)}\n`, 'utf8');
```

---

## 4. `playwright-cli` vs. Playwright MCP (`@playwright/mcp`)

Both tools are maintained by the Playwright team and share the same accessibility-tree philosophy—but they optimize for different architectures.

| Dimension | `playwright-cli` (`@playwright/cli`) | Playwright MCP (`@playwright/mcp`) |
| :--- | :--- | :--- |
| **Primary Interface** | Shell commands (`open`, `snapshot`, `click`, `fill`) | Structured JSON-RPC 2.0 tool schemas (`tools/call`) |
| **Token Cost** | **Lowest** — no large JSON tool schemas in prompt; snapshots written to disk and read selectively | **Higher** — full tool schemas injected every turn; snapshots returned inline in tool results |
| **Architecture** | Persistent local browser daemon + CLI client over IPC | Long-lived MCP server process over `stdio` or Streamable HTTP |
| **Headless vs. Headed Default** | **Headless by default** (`--headed` opt-in) | **Headed by default** (`--headless` required for terminal/CI servers) |
| **Session & Context Control** | Named CLI sessions (`-s=admin`, `-s=customer`) | Single server session per client (or `--isolated` + `--storage-state`) |
| **Protocol / Host Compatibility** | Any agent with bash/shell execution | Any MCP-compatible host, sandboxed agent without shell access, or custom MCP SDK app |
| **Best Use Cases** | Terminal coding agents (Claude Code, Codex CLI) exploring apps while editing large TS codebases | Sandboxed AI agents without shell access, multi-tool MCP orchestrators (e.g., combining Playwright MCP + Replay MCP + GitHub MCP), programmatic agent pipelines |

> **Rule of Thumb**: If your agent already has a shell and is working inside a large TypeScript repo, start with **`playwright-cli`** to preserve context window budget. Use **`@playwright/mcp`** when your agent cannot execute arbitrary shell commands, or when you are composing multiple MCP servers inside a structured agent host.

---

## Hands-on Exercise

### Task: Author a Least-Privilege Headless `.mcp.json` for Network Fault Exploration

You want a terminal MCP client to investigate how your `pw-sdet-lab` checkout page handles a `500 Internal Server Error` from `POST /api/orders`, starting as an already authenticated user (`./playwright/.auth/customer.json`).

Requirements:
1. Must run **headless** in **Firefox** with an **isolated** profile.
2. Must preload `./playwright/.auth/customer.json`.
3. Must write artifacts to `./test-results/mcp-faults`.
4. Must follow **least privilege**: enable **only** the capability groups required to intercept network requests and inspect console/traces (do **not** enable `vision` or `storage`).
5. Explain in 2 sentences why `--caps=vision` should remain disabled here.

::: details Solution

**`.mcp.json`:**

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx",
      "args": [
        "@playwright/mcp@latest",
        "--headless",
        "--browser",
        "firefox",
        "--isolated",
        "--storage-state",
        "./playwright/.auth/customer.json",
        "--output-dir",
        "./test-results/mcp-faults",
        "--caps=network,devtools"
      ]
    }
  }
}
```

**Why `--caps=vision` stays disabled:**
1. The checkout page is standard semantic HTML, so accessibility snapshots already provide deterministic element references at a fraction of the token cost of image/vision payloads.
2. Disabling unused capabilities shrinks the JSON tool schema list sent on every LLM turn, saving tokens and reducing tool-selection errors.

:::

---

## Sources & Further Reading

- [Playwright MCP — Introduction & Configuration](https://playwright.dev/mcp/introduction)
- [Model Context Protocol — Official Specification](https://modelcontextprotocol.io/)
- [Playwright Agent CLI — Introduction](https://playwright.dev/agent-cli/introduction)
- [Playwright Docs — Authentication & `storageState`](https://playwright.dev/docs/auth)

---

**Next**: [7.3 AI & MCP in Playwright CI/CD Pipelines →](./03-ai-in-playwright-cicd) · [Section 7 Topic Tests & Q&A](./tests-and-qa)
