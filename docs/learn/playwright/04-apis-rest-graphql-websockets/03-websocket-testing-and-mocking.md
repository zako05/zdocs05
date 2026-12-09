---
description: "Master WebSocket testing and full-duplex mocking in Playwright with TypeScript — WebSocket and JSON-RPC fundamentals, page.routeWebSocket() pure mock vs connectToServer() MITM proxy, forced disconnect/reconnect UI testing, Zod discriminatedUnion frame validation, and Playwright vs MSW ws."
---

# 4.3 WebSocket Testing & Full-Duplex Mocking

Real-time applications — crypto wallet sync & Blockbook backends (as in [`trezor/trezor-suite`](https://github.com/trezor/trezor-suite)), live market tickers, collaborative editors, order books, and chat — rely on persistent **WebSocket** connections. Historically, testing WebSockets meant spinning up brittle custom mock servers on random ports.

Playwright solves this natively with **`page.routeWebSocket()`** (and `context.routeWebSocket()`), giving you full-duplex control over every frame flowing between the browser and the server — in either **pure mock mode** or **proxy (MITM) mode**.

---

## Good to Know (Prerequisites)

Before intercepting WebSockets, understand how the protocol works on the wire:

- **HTTP Upgrade Handshake**:
  - Every WebSocket starts as an HTTP `GET` request with `Upgrade: websocket` and `Connection: Upgrade`. The server replies `101 Switching Protocols`, and the TCP socket switches to full-duplex WebSocket framing.
  - Because the connection is opened on page load (often in a React `useEffect` or store initializer), you **must** register `page.routeWebSocket()` **before** calling `page.goto()`.
- **Schemes**: `ws://` (plaintext, local dev) and `wss://` (TLS-encrypted, production).
- **Full-Duplex Frames**:
  - Unlike HTTP request/response, both client and server can push messages at any time independently.
  - Frames are either **UTF-8 text** (`string`, typically JSON) or **binary** (`Buffer` in Node / `ArrayBuffer` or `Blob` in the browser, e.g., Protobuf/MessagePack).
- **JSON-RPC 2.0 over WebSockets**:
  - Many real-time backends (Blockbook, Ethereum nodes, Trezor Suite streams) multiplex RPC calls and subscriptions over one socket:
    - Request: `{ "id": "1", "method": "subscribeFiatRates", "params": { "currencies": ["USD"] } }`
    - Response: `{ "id": "1", "result": { "subscribed": true } }`
    - Server Push: `{ "id": "sub-1", "data": { "symbol": "BTC", "priceUsd": 96500 } }`
- **Heartbeats (`ping`/`pong`) & Close Codes**:
  - Applications send periodic heartbeats (either protocol-level Ping/Pong frames or app-level `{ "type": "ping" }` / `{ "type": "pong" }` JSON) to detect dead connections.
  - Standard **WebSocket Close Codes** you will test:
    - `1000` — Normal Closure (clean logout / unmount).
    - `1001` — Going Away (server restart / tab close).
    - `1006` — Abnormal Closure (network drop, no close frame received — should trigger auto-reconnect!).
    - `1011` — Internal Server Error.
    - `4000–4999` — Application-defined codes (e.g., `4001` Unauthorized / expired JWT — should log out instead of infinitely reconnecting!).

---

## 1. Pure Mock Mode with `page.routeWebSocket()`

If you do **not** call `ws.connectToServer()`, Playwright intercepts the WebSocket completely inside the browser — no real WebSocket server is contacted at all.

You control the mock socket via `WebSocketRoute`:
- `ws.onMessage(handler)` — listens to messages sent **by the browser page** (`string | Buffer`).
- `ws.send(message)` — pushes a frame **to the browser page**.
- `ws.close({ code, reason })` — closes the page's socket with any close code.

### Building a Controllable `MockWebSocketController`

Instead of stuffing all assertions inside the `page.routeWebSocket()` callback, build a small TypeScript controller class so your test body can push live events and simulate disconnects imperatively:

```ts
// api/mocks/ws.controller.ts
import type { Page, WebSocketRoute } from '@playwright/test';

export class MockWebSocketController<TServerMsg, TClientMsg = unknown> {
  private activeRoute: WebSocketRoute | null = null;
  public readonly receivedFromClient: TClientMsg[] = [];
  public connectionCount = 0;

  private onClientMessageHook?: (msg: TClientMsg, ws: WebSocketRoute) => void;

  async attach(
    page: Page,
    urlPattern: string | RegExp,
    onClientMessage?: (msg: TClientMsg, ws: WebSocketRoute) => void,
  ): Promise<void> {
    this.onClientMessageHook = onClientMessage;

    await page.routeWebSocket(urlPattern, (ws) => {
      this.activeRoute = ws;
      this.connectionCount += 1;

      ws.onMessage((raw) => {
        if (typeof raw !== 'string') return;
        const parsed = JSON.parse(raw) as TClientMsg;
        this.receivedFromClient.push(parsed);
        this.onClientMessageHook?.(parsed, ws);
      });

      ws.onClose(() => {
        if (this.activeRoute === ws) {
          this.activeRoute = null;
        }
      });
    });
  }

  /** Push a typed server frame to the currently connected browser socket */
  push(message: TServerMsg): void {
    if (!this.activeRoute) {
      throw new Error('No active WebSocket connection to push message to.');
    }
    this.activeRoute.send(JSON.stringify(message));
  }

  /** Force-close the active socket (e.g., code 1006 for network drop, 4001 for auth expired) */
  disconnect(code = 1006, reason = 'Simulated network drop'): void {
    if (!this.activeRoute) {
      throw new Error('No active WebSocket connection to disconnect.');
    }
    this.activeRoute.close({ code, reason });
  }
}
```

Usage in a live ticker test:

```ts
import { test, expect } from '@playwright/test';
import { MockWebSocketController } from '../api/mocks/ws.controller';

type ServerFrame =
  | { type: 'subscribed'; channel: string }
  | { type: 'ticker'; symbol: string; priceUsd: number }
  | { type: 'pong'; ts: number };

type ClientFrame =
  | { type: 'subscribe'; channel: string }
  | { type: 'ping'; ts: number };

test('updates live BTC price ticker from WebSocket stream', async ({ page }) => {
  const wsMock = new MockWebSocketController<ServerFrame, ClientFrame>();

  await wsMock.attach(page, /\/ws\/market$/, (msg, ws) => {
    if (msg.type === 'subscribe') {
      ws.send(JSON.stringify({ type: 'subscribed', channel: msg.channel }));
    } else if (msg.type === 'ping') {
      ws.send(JSON.stringify({ type: 'pong', ts: msg.ts }));
    }
  });

  await page.goto('/markets');

  // Wait until the browser has subscribed
  await expect
    .poll(() => wsMock.receivedFromClient)
    .toContainEqual({ type: 'subscribe', channel: 'BTC-USD' });

  // Push live price ticks on demand
  wsMock.push({ type: 'ticker', symbol: 'BTC-USD', priceUsd: 95420.5 });
  await expect(page.getByTestId('btc-price')).toHaveText('$95,420.50');

  wsMock.push({ type: 'ticker', symbol: 'BTC-USD', priceUsd: 96100.0 });
  await expect(page.getByTestId('btc-price')).toHaveText('$96,100.00');
});
```

---

## 2. Proxy / MITM Mode with `ws.connectToServer()`

Just like `route.fetch()` for REST, Playwright lets you sit **in the middle** of a real WebSocket connection using `const server = ws.connectToServer()`.

> **Important default behavior**: Once you call `ws.connectToServer()`, Playwright forwards messages automatically **unless** you attach `ws.onMessage()` or `server.onMessage()`. As soon as you attach a listener on either side, **you own forwarding** for that direction (call `server.send(msg)` or `ws.send(msg)` explicitly).

This lets you:
1. **Modify** real server frames on the fly (e.g., simulate a sudden price crash or a confirmed blockchain transaction).
2. **Drop** specific frames (e.g., drop `pong` responses to test client heartbeat timeout).
3. **Inject** synthetic server frames into an otherwise real live stream.

```ts
test('MITM proxy: modifies real stream and injects synthetic whale alert', async ({ page }) => {
  let activePageSocket: import('@playwright/test').WebSocketRoute | null = null;

  await page.routeWebSocket(/\/ws\/market$/, (ws) => {
    activePageSocket = ws;
    const server = ws.connectToServer();

    // Client -> Server: forward everything unchanged
    ws.onMessage((message) => {
      server.send(message);
    });

    // Server -> Client: inspect, selectively drop, or modify frames
    server.onMessage((message) => {
      if (typeof message !== 'string') {
        ws.send(message);
        return;
      }

      const frame = JSON.parse(message) as Record<string, unknown>;

      // Example 1: Drop debug telemetry frames
      if (frame.type === 'debug_heartbeat') {
        return;
      }

      // Example 2: Patch real ticker price to test high-volatility badge
      if (frame.type === 'ticker' && frame.symbol === 'BTC-USD') {
        ws.send(JSON.stringify({ ...frame, priceUsd: 120000, change24hPct: 18.5 }));
        return;
      }

      // Forward all other real frames untouched
      ws.send(message);
    });
  });

  await page.goto('/markets');
  await expect(page.getByTestId('volatility-badge')).toBeVisible();

  // Example 3: Inject a synthetic server alert directly into the live session
  activePageSocket!.send(
    JSON.stringify({ type: 'alert', severity: 'high', message: 'Large block mined' }),
  );
  await expect(page.getByRole('status')).toContainText('Large block mined');
});
```

---

## 3. Testing Reconnect & Exponential Backoff UI

One of the highest-value WebSocket E2E tests is verifying that your UI **recovers gracefully** when a connection drops mid-session (e.g., laptop wakes from sleep or load balancer resets the socket with code `1006`).

Each time the frontend creates a `new WebSocket(url)` during reconnect, Playwright invokes your `page.routeWebSocket()` callback again:

```ts
test('displays reconnecting banner on 1006 drop and recovers automatically', async ({ page }) => {
  let attempt = 0;

  await page.routeWebSocket(/\/ws\/market$/, (ws) => {
    attempt += 1;

    if (attempt === 1) {
      // Initial connection succeeds, then drops after 300ms
      ws.send(JSON.stringify({ type: 'ticker', symbol: 'BTC-USD', priceUsd: 95000 }));
      setTimeout(() => ws.close({ code: 1006, reason: 'Transport lost' }), 300);
      return;
    }

    if (attempt === 2) {
      // First reconnect fails immediately to verify backoff & persistent banner
      ws.close({ code: 1006, reason: 'Still unreachable' });
      return;
    }

    // Third attempt succeeds and resumes live stream
    ws.send(JSON.stringify({ type: 'ticker', symbol: 'BTC-USD', priceUsd: 97500 }));
  });

  await page.goto('/markets');
  await expect(page.getByTestId('btc-price')).toHaveText('$95,000.00');

  // Banner appears while reconnecting
  await expect(page.getByTestId('ws-status-banner')).toContainText('Reconnecting');

  // Verify the client retried and recovered on attempt 3
  await expect.poll(() => attempt, { timeout: 10_000 }).toBeGreaterThanOrEqual(3);
  await expect(page.getByTestId('ws-status-banner')).toBeHidden();
  await expect(page.getByTestId('btc-price')).toHaveText('$97,500.00');
});
```

---

## 4. Validating Every Frame with Zod `z.discriminatedUnion()`

WebSocket protocols are notorious for silent contract drift because there is no OpenAPI or GraphQL schema enforced on the wire. Use **Zod's `z.discriminatedUnion()`** ([Zod & Valibot Runtime Validation](/notes/typescript/zod-and-valibot)) to validate **every** incoming and outgoing frame during your tests:

```ts
// api/schemas/ws.schemas.ts
import { z } from 'zod';

export const ClientWsFrameSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('subscribe'), channel: z.string().min(1) }),
  z.object({ type: z.literal('unsubscribe'), channel: z.string().min(1) }),
  z.object({ type: z.literal('ping'), ts: z.number().int().positive() }),
]);

export const ServerWsFrameSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('subscribed'), channel: z.string() }),
  z.object({
    type: z.literal('ticker'),
    symbol: z.string().regex(/^[A-Z]+-[A-Z]+$/),
    priceUsd: z.number().positive(),
  }),
  z.object({ type: z.literal('pong'), ts: z.number().int().positive() }),
  z.object({ type: z.literal('error'), code: z.string(), message: z.string() }),
]);

export type ClientWsFrame = z.infer<typeof ClientWsFrameSchema>;
export type ServerWsFrame = z.infer<typeof ServerWsFrameSchema>;
```

Attach a passive **contract validator** using `page.on('websocket')` (for real unmocked sockets) or inside `page.routeWebSocket()` so any malformed frame fails the test immediately:

```ts
test('validates all live WebSocket frames against Zod discriminated unions', async ({ page }) => {
  const violations: string[] = [];

  page.on('websocket', (ws) => {
    ws.on('framesent', ({ payload }) => {
      if (typeof payload !== 'string') return;
      const result = ClientWsFrameSchema.safeParse(JSON.parse(payload));
      if (!result.success) {
        violations.push(`Client frame invalid: ${result.error.message}`);
      }
    });

    ws.on('framereceived', ({ payload }) => {
      if (typeof payload !== 'string') return;
      const result = ServerWsFrameSchema.safeParse(JSON.parse(payload));
      if (!result.success) {
        violations.push(`Server frame invalid: ${result.error.message}`);
      }
    });
  });

  await page.goto('/markets');
  await expect(page.getByTestId('btc-price')).toBeVisible();

  expect(violations, `WebSocket contract violations:\n${violations.join('\n')}`).toEqual([]);
});
```

---

## 5. Playwright `page.routeWebSocket()` vs MSW `ws`

| Dimension | Playwright `page.routeWebSocket()` | MSW `ws.link()` (`/learn/msw`) |
| :--- | :--- | :--- |
| **Interception Layer** | Native browser WebSocket stack (Playwright protocol) | Intercepts `globalThis.WebSocket` in browser / Node |
| **Setup** | Zero dependencies — built into Playwright 1.48+ | Requires MSW v2+ and bundling/wiring into app or test harness |
| **MITM Proxy Mode** | `ws.connectToServer()` with clean bidirectional `onMessage` | `server.connect()` with client/server event forwarding |
| **Cross-Layer Reuse** | Playwright E2E only | Shared across Vitest/Jest, Storybook, and Playwright |
| **Binary Frames & Close Codes** | Full native support (`Buffer`, custom close codes like `1006` / `4001`) | Full support via `client.send(Uint8Array)` / `client.close()` |
| **Best Fit** | E2E resilience tests (reconnect banners, MITM frame injection, `trezor-suite`-style live feeds) | Teams already standardizing on MSW across unit + component + E2E |

---

## Hands-on Exercise

**Scenario**: Your wallet dashboard connects to `wss://*/ws/blockbook` and speaks JSON-RPC:
- Client sends: `{ "id": "1", "method": "subscribeAddress", "params": { "address": "bc1q..." } }`
- Server replies: `{ "id": "1", "result": { "subscribed": true } }`
- Server pushes live tx updates: `{ "type": "tx", "txid": "0xabc", "confirmations": 0 | 1, "amountSats": 50000 }`

Write a Playwright TypeScript test that:
1. Defines a Zod schema for both the outgoing JSON-RPC `subscribeAddress` frame and the incoming `tx` push frame.
2. Uses `page.routeWebSocket()` in pure mock mode to validate the incoming client subscription with Zod, reply with `{ id, result: { subscribed: true } }`, push an unconfirmed tx (`confirmations: 0`), assert the UI shows **"Pending"**, then push the same tx with `confirmations: 1` and assert the UI updates to **"Confirmed"**.
3. Forces a `4001` (Unauthorized) close and asserts the UI shows **"Session expired"** instead of reconnecting.

::: details Solution
```ts
import { test, expect } from '@playwright/test';
import { z } from 'zod';

const SubscribeAddressSchema = z.object({
  id: z.string(),
  method: z.literal('subscribeAddress'),
  params: z.object({ address: z.string().min(10) }),
});

const TxEventSchema = z.object({
  type: z.literal('tx'),
  txid: z.string(),
  confirmations: z.number().int().nonnegative(),
  amountSats: z.number().int().positive(),
});

test('handles live Blockbook tx confirmation and 4001 unauthorized close', async ({ page }) => {
  let socket: import('@playwright/test').WebSocketRoute | null = null;
  let connections = 0;

  await page.routeWebSocket(/\/ws\/blockbook$/, (ws) => {
    socket = ws;
    connections += 1;

    ws.onMessage((raw) => {
      if (typeof raw !== 'string') return;
      const req = SubscribeAddressSchema.parse(JSON.parse(raw));
      ws.send(JSON.stringify({ id: req.id, result: { subscribed: true } }));
    });
  });

  await page.goto('/wallet');
  await expect.poll(() => socket).not.toBeNull();

  // 1. Push unconfirmed transaction
  const pendingTx = TxEventSchema.parse({
    type: 'tx',
    txid: '0xabc123',
    confirmations: 0,
    amountSats: 50_000,
  });
  socket!.send(JSON.stringify(pendingTx));
  await expect(page.getByTestId('tx-0xabc123-status')).toHaveText('Pending');

  // 2. Push confirmed transaction
  const confirmedTx = TxEventSchema.parse({
    ...pendingTx,
    confirmations: 1,
  });
  socket!.send(JSON.stringify(confirmedTx));
  await expect(page.getByTestId('tx-0xabc123-status')).toHaveText('Confirmed');

  // 3. Force 4001 Unauthorized close -> UI must NOT reconnect
  socket!.close({ code: 4001, reason: 'Token expired' });
  await expect(page.getByRole('alert')).toContainText('Session expired');
  expect(connections).toBe(1);
});
```
:::

---

## Sources & Further Reading

- [Playwright Docs — `page.routeWebSocket()` & `WebSocketRoute`](https://playwright.dev/docs/api/class-websocketroute)
- [Playwright Docs — `page.on('websocket')` (`WebSocket` class)](https://playwright.dev/docs/api/class-websocket)
- [MDN Web Docs — The WebSocket API & CloseEvent Status Codes](https://developer.mozilla.org/en-US/docs/Web/API/CloseEvent/code)
- [Checkly Learn Playwright — Mocking & Network Testing](https://www.checklyhq.com/learn/playwright/intercept-requests/)
- [Trezor Suite E2E (`suite/e2e`) — Real-World Wallet/Stream Architecture](https://github.com/trezor/trezor-suite/tree/develop/suite/e2e)
- [ZDocs05 — Zod & Valibot Runtime Validation](/notes/typescript/zod-and-valibot)
- [ZDocs05 — MSW Study Plan (WebSocket Mocking)](/learn/msw)

---

**Next Section:** [Section 5: CI/CD — GitHub Actions, Currents.dev & Alternatives →](/learn/playwright/05-ci-cd-github-actions-currents/) · [Section 4 Topic Tests & Q&A →](./tests-and-qa)
