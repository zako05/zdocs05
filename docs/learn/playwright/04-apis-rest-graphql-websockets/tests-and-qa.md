---
description: "Section 4 Topic Tests & Q&A — 12 senior-SDET review questions and TypeScript coding drills covering REST API testing, GraphQL operation-based mocking, and WebSocket full-duplex interception in Playwright."
---

# Section 4: Topic Tests & Q&A

Use these targeted review questions and TypeScript coding drills to verify your mastery of **REST, GraphQL, and WebSockets** in Playwright. Try answering or writing the code yourself before expanding each collapsible solution.

---

## 4.1 REST API Testing, Interception & HAR Replay

### Q1. Why is `page.waitForResponse()` flaky when awaited *after* `locator.click()`?

Explain the exact race condition and write the race-free TypeScript pattern.

::: details Answer
If you write:
```ts
await page.getByRole('button', { name: 'Save' }).click();
const res = await page.waitForResponse('**/api/profile'); // ❌ Race condition!
```
The HTTP response can arrive while `click()` is still resolving (especially on localhost or mocked routes). By the time `waitForResponse()` attaches its listener, the response event has already fired, causing a 30-second timeout.

**Race-free pattern** — attach the waiter *before* triggering the action with `Promise.all()`:
```ts
const [res] = await Promise.all([
  page.waitForResponse((r) => r.url().endsWith('/api/profile') && r.request().method() === 'PATCH'),
  page.getByRole('button', { name: 'Save' }).click(),
]);
expect(res.status()).toBe(200);
```
:::

---

### Q2. `route.continue()` vs `route.fallback()` — What happens when two routes match the same URL?

Suppose a base fixture registers `page.route('**/api/**', handlerA)` and a specific test registers `page.route('**/api/orders', handlerB)`. What happens if `handlerB` calls `route.continue()` vs `route.fallback()`?

::: details Answer
Playwright evaluates matching route handlers in **LIFO (Last In, First Out)** order, so `handlerB` runs first:
- **`route.continue()`** immediately dispatches the request to the network and **skips `handlerA`**.
- **`route.fallback()`** passes the request down to the next matching handler (`handlerA`). Only if `handlerA` also falls back (or no other handler matches) does the request hit the real network.

Always use `route.fallback()` in composable fixtures and partial overrides so base mocks aren't silently bypassed.
:::

---

### Q3. Coding Drill — Hybrid `route.fetch()` + Zod Validation

Write a Playwright TypeScript snippet that intercepts `GET **/api/users/me`, calls the real backend via `route.fetch()`, validates the real JSON against a Zod schema (`{ id: string, role: 'user' | 'admin', betaEnabled: boolean }`), overrides `betaEnabled` to `true`, and fulfills the browser with the patched payload.

::: details Solution
```ts
import { z } from 'zod';
import type { Page } from '@playwright/test';

const CurrentUserSchema = z.object({
  id: z.string(),
  role: z.enum(['user', 'admin']),
  betaEnabled: z.boolean(),
});

export async function enableBetaForCurrentUser(page: Page): Promise<void> {
  await page.route('**/api/users/me', async (route) => {
    if (route.request().method() !== 'GET') {
      await route.fallback();
      return;
    }

    const realResponse = await route.fetch();
    const validated = CurrentUserSchema.parse(await realResponse.json());

    await route.fulfill({
      response: realResponse,
      json: {
        ...validated,
        betaEnabled: true,
      },
    });
  });
}
```
:::

---

### Q4. When should you choose `page.routeFromHAR()` vs `page.route()` vs MSW?

::: details Answer
- **`page.routeFromHAR()`**: Best for freezing large, read-only third-party or catalog API payloads into deterministic snapshots without hand-writing JSON fixtures. Scope narrowly with `url` and scrub auth headers before committing.
- **`page.route()`**: Best for Playwright E2E suites needing surgical per-test edge cases (`500`, `429`, `route.abort()`), hybrid `route.fetch()` patching, and zero extra dependencies.
- **MSW (`/learn/msw`)**: Best when a team wants **one shared mock layer** across Vitest/Jest unit tests, React Testing Library, Storybook, and Playwright E2E.
:::

---

## 4.2 GraphQL Testing & Operation-Based Mocking

### Q5. Why is `expect(response.status()).toBe(200)` dangerously insufficient for GraphQL tests?

::: details Answer
Per the GraphQL-over-HTTP specification, application-level errors (validation failures, `FORBIDDEN`, downstream resolver timeouts) are normally returned with **HTTP `200 OK`** inside a top-level `errors[]` array — and can even coexist with partial `data`.

A test that only checks `status === 200` will falsely pass on broken mutations or degraded queries. Always parse the JSON envelope and explicitly assert `errors` is absent/empty (or matches expected error codes in negative tests).
:::

---

### Q6. How should you handle GraphQL clients that omit `operationName` in the JSON request body?

::: details Answer
Some lightweight GraphQL clients (or hand-written `fetch` calls) send `{ "query": "query GetOrders { orders { id } }" }` without a top-level `operationName` field.

Your router should check `payload.operationName` first, and fall back to extracting the operation name from `payload.query` with a regex:
```ts
const match = payload.query?.match(/\b(?:query|mutation|subscription)\s+([A-Za-z_]\w*)/);
const opName = payload.operationName?.trim() || match?.[1];
```
*(Best practice: enforce named operations via GraphQL ESLint rules in the frontend repo so every request populates `operationName` cleanly.)*
:::

---

### Q7. Coding Drill — Generic `GraphQLClient.execute<TData, TVars>` with Zod

Write a strict TypeScript method `execute<TData, TVars extends Record<string, unknown>>` on a class wrapping `APIRequestContext` that posts to `/graphql`, validates the response envelope with Zod, throws a descriptive error if `errors` is non-empty, and returns typed `TData`.

::: details Solution
```ts
import type { APIRequestContext } from '@playwright/test';
import { z, type ZodType } from 'zod';

const GraphQLErrorSchema = z.object({
  message: z.string(),
  path: z.array(z.union([z.string(), z.number()])).optional(),
  extensions: z.record(z.string(), z.unknown()).optional(),
});

export class MiniGraphQLClient {
  constructor(private readonly api: APIRequestContext, private readonly url = '/graphql') {}

  async execute<TData, TVars extends Record<string, unknown> = Record<string, never>>(
    operationName: string,
    query: string,
    variables: TVars,
    dataSchema: ZodType<TData>,
  ): Promise<TData> {
    const res = await this.api.post(this.url, {
      data: { operationName, query, variables },
    });

    if (res.status() !== 200) {
      throw new Error(`GraphQL ${operationName} HTTP ${res.status()}`);
    }

    const envelopeSchema = z.object({
      data: dataSchema.nullable().optional(),
      errors: z.array(GraphQLErrorSchema).optional(),
    });

    const parsed = envelopeSchema.parse(await res.json());

    if (parsed.errors && parsed.errors.length > 0) {
      const msg = parsed.errors.map((e) => e.message).join('; ');
      throw new Error(`GraphQL ${operationName} returned errors: ${msg}`);
    }
    if (parsed.data === null || parsed.data === undefined) {
      throw new Error(`GraphQL ${operationName} returned empty data`);
    }

    return parsed.data;
  }
}
```
:::

---

### Q8. Coding Drill — Partial Data + `errors[]` Simulation & Variable Assertion

Write a Playwright test snippet that intercepts `POST **/graphql`:
- For `GetDashboard`, returns HTTP `200` with partial data `{ user: { name: 'Ada' }, metrics: null }` and an error `{ message: 'Metrics service timeout', path: ['metrics'], extensions: { code: 'TIMEOUT' } }`.
- Lets all other operations pass through to earlier handlers or the real server.
- Asserts that clicking **"Retry Metrics"** fires a `GetMetrics` request with `{ range: '7d' }`.

::: details Solution
```ts
import { test, expect } from '@playwright/test';

test('handles partial GraphQL data and retries with expected variables', async ({ page }) => {
  await page.route('**/graphql', async (route) => {
    const req = route.request();
    if (req.method() !== 'POST') {
      await route.fallback();
      return;
    }

    const body = req.postDataJSON() as { operationName?: string };
    if (body.operationName !== 'GetDashboard') {
      await route.fallback();
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: { user: { name: 'Ada' }, metrics: null },
        errors: [
          {
            message: 'Metrics service timeout',
            path: ['metrics'],
            extensions: { code: 'TIMEOUT' },
          },
        ],
      }),
    });
  });

  await page.goto('/dashboard');
  await expect(page.getByText('Ada')).toBeVisible();
  await expect(page.getByTestId('metrics-error')).toContainText('Metrics service timeout');

  const [retryReq] = await Promise.all([
    page.waitForRequest((req) => {
      if (req.method() !== 'POST' || !req.url().includes('/graphql')) return false;
      const body = req.postDataJSON() as { operationName?: string };
      return body.operationName === 'GetMetrics';
    }),
    page.getByRole('button', { name: 'Retry Metrics' }).click(),
  ]);

  const { variables } = retryReq.postDataJSON() as { variables: { range: string } };
  expect(variables).toEqual({ range: '7d' });
});
```
:::

---

## 4.3 WebSocket Testing & Full-Duplex Mocking

### Q9. Why must `page.routeWebSocket()` be registered *before* `page.goto()`?

::: details Answer
`page.routeWebSocket()` hooks into the WebSocket constructor/upgrade handshake at connection creation time. Most SPAs open their WebSocket immediately during app bootstrap (`useEffect`, store init, or auth hydration). If you register `page.routeWebSocket()` *after* `page.goto()`, the socket has already connected to the real server and will not be intercepted.
:::

---

### Q10. In `page.routeWebSocket()` proxy mode (`ws.connectToServer()`), what subtle bug happens if you attach `server.onMessage()` without calling `ws.send()`?

::: details Answer
When you call `const server = ws.connectToServer()`, Playwright forwards frames automatically **only until** you attach an `onMessage` listener on that side.

The moment you attach `server.onMessage((msg) => { ... })`, automatic server→client forwarding is **disabled** — you now own forwarding for every server frame. If you forget to call `ws.send(msg)` for frames you didn't want to drop, the browser will never receive any messages from the server (silent hang!). The same applies in reverse for `ws.onMessage()` and `server.send(msg)`.
:::

---

### Q11. What is the behavioral difference your UI should exhibit between WebSocket close code `1006` and custom close code `4001`?

::: details Answer
- **`1006` (Abnormal Closure)**: Indicates a transient transport drop (Wi-Fi blip, proxy restart, laptop sleep). The UI should display a non-blocking **"Reconnecting..."** banner and retry with exponential backoff + jitter.
- **`4001` (Application-defined Unauthorized)**: Indicates an expired or revoked session token. Reconnecting in a tight loop with the same bad token will hammer the server uselessly — the UI should **stop reconnecting**, show a **"Session expired"** message, and prompt re-authentication (or trigger a token refresh flow).
:::

---

### Q12. Coding Drill — Zod `z.discriminatedUnion()` Frame Validator in MITM Proxy Mode

Write a Playwright TypeScript test using `page.routeWebSocket()` in proxy mode (`ws.connectToServer()`) that:
1. Validates every server→client JSON frame against a Zod `z.discriminatedUnion('type', [...])` supporting `ticker` (`symbol`, `price`) and `heartbeat` (`ts`).
2. Drops `heartbeat` frames to simulate a silent server stall, while forwarding valid `ticker` frames to the page.
3. Records any schema violation into an array and asserts `violations` is empty at the end of the test.

::: details Solution
```ts
import { test, expect } from '@playwright/test';
import { z } from 'zod';

const ServerFrameSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('ticker'), symbol: z.string(), price: z.number().positive() }),
  z.object({ type: z.literal('heartbeat'), ts: z.number().int().positive() }),
]);

test('validates live server WS frames with Zod and drops heartbeats to test stale warning', async ({ page }) => {
  const violations: string[] = [];

  await page.routeWebSocket(/\/ws\/feed$/, (ws) => {
    const server = ws.connectToServer();

    // Client -> Server: forward all frames
    ws.onMessage((msg) => server.send(msg));

    // Server -> Client: validate every JSON frame, drop heartbeats
    server.onMessage((msg) => {
      if (typeof msg !== 'string') {
        ws.send(msg);
        return;
      }

      const parsed = ServerFrameSchema.safeParse(JSON.parse(msg));
      if (!parsed.success) {
        violations.push(parsed.error.message);
        ws.send(msg);
        return;
      }

      if (parsed.data.type === 'heartbeat') {
        // Intentionally drop heartbeat to verify client stale-connection detection
        return;
      }

      ws.send(msg);
    });
  });

  await page.goto('/feed');
  await expect(page.getByTestId('stale-feed-warning')).toBeVisible({ timeout: 10_000 });
  expect(violations).toEqual([]);
});
```
:::

---

**Back to Section 4 Hub:** [4. REST, GraphQL & WebSockets ←](./) · **Next Section:** [5. GitHub Actions, Currents.dev & Alternatives →](/learn/playwright/05-ci-cd-github-actions-currents/)
