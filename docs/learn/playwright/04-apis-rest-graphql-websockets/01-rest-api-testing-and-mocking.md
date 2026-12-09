---
description: "Master REST API testing and network interception in Playwright with TypeScript — APIRequestContext, Zod contract validation, page.route() fulfillment and response patching, race-free waitForResponse, HAR replay, and Playwright vs MSW."
---

# 4.1 REST API Testing, Interception & HAR Replay

Playwright is not just a browser driver — it ships a full HTTP client (`APIRequestContext`) and a programmable network proxy (`page.route()`, `page.routeFromHAR()`). Senior SDETs combine both: direct API calls to seed state and validate backend contracts in milliseconds, and surgical browser-level interception to test UI edge cases that are slow or impossible to trigger on a real server.

---

## Good to Know (Prerequisites)

Before diving into Playwright's REST APIs, make sure these HTTP fundamentals are second nature:

- **HTTP Verbs & Idempotency**:
  - `GET` (safe, idempotent read), `POST` (non-idempotent create/action), `PUT` (idempotent full replace), `PATCH` (partial update), `DELETE` (idempotent removal).
- **Status Code Families**:
  - `2xx` Success (`200 OK`, `201 Created`, `204 No Content` — note: `204` has an empty body, so calling `response.json()` throws!).
  - `3xx` Redirection (`301`/`302` redirects, `304 Not Modified`).
  - `4xx` Client Errors (`400 Bad Request`, `401 Unauthorized`, `403 Forbidden`, `404 Not Found`, `409 Conflict`, `422 Unprocessable Entity`, `429 Too Many Requests`).
  - `5xx` Server Errors (`500 Internal Server Error`, `502 Bad Gateway`, `503 Service Unavailable`, `504 Gateway Timeout`).
- **Key Headers**:
  - `Content-Type: application/json` (what you send), `Accept: application/json` (what you expect back), `Authorization: Bearer <token>`, `Cache-Control` / `ETag` (caching), and `X-Request-Id` (distributed tracing).
- **CORS Preflight (`OPTIONS`)**:
  - Cross-origin requests with custom headers or `application/json` trigger a browser `OPTIONS` preflight before the real `POST`/`PATCH`. When mocking cross-origin routes with `page.route()`, check `request.method()` so you don't accidentally fulfill an `OPTIONS` preflight with a JSON payload meant for `POST`.

---

## 1. Direct API Testing with `APIRequestContext`

Playwright gives you two ways to obtain an `APIRequestContext`:

1. **Built-in `request` fixture** — automatically inherits `baseURL` and `extraHTTPHeaders` from `playwright.config.ts` and is disposed after each test.
2. **`playwright.request.newContext()`** — lets you create an isolated HTTP client with its own `baseURL`, auth headers, or `storageState` (ideal for worker-scoped fixtures, multi-tenant tests, or calling a separate microservice).

```ts
// fixtures/api.fixtures.ts
import { test as base, request, type APIRequestContext } from '@playwright/test';

type ApiFixtures = {
  adminApi: APIRequestContext;
};

export const test = base.extend<ApiFixtures>({
  adminApi: async ({}, use) => {
    const context = await request.newContext({
      baseURL: process.env.API_BASE_URL ?? 'http://localhost:3000',
      extraHTTPHeaders: {
        Accept: 'application/json',
        Authorization: `Bearer ${process.env.ADMIN_API_TOKEN ?? ''}`,
      },
    });

    await use(context);
    // Always dispose manually created contexts to avoid leaking sockets/file handles
    await context.dispose();
  },
});
```

> **Tip**: A `page.request` property also exists on every `Page` (and `context.request` on `BrowserContext`). Unlike `request.newContext()`, `page.request` **shares cookies** with that browser context — perfect when you log in via UI and want to make authenticated API calls using the same session cookie.

---

## 2. Typed REST Client with Zod Contract Validation

Checking `expect(res.status()).toBe(200)` only proves the server didn't crash. It does **not** catch a backend team silently renaming `userId` to `user_id` or returning a string instead of a number. TypeScript types disappear at runtime — **Zod** closes that gap.

> See [Zod & Valibot Runtime Validation](/notes/typescript/zod-and-valibot) for deep-dive schema patterns (`z.infer`, refinements, transforms, and discriminated unions).

```ts
// api/schemas/order.schema.ts
import { z } from 'zod';

export const OrderStatusSchema = z.enum(['pending', 'paid', 'shipped', 'cancelled']);

export const OrderSchema = z.object({
  id: z.string().uuid(),
  customerEmail: z.string().email(),
  totalCents: z.number().int().nonnegative(),
  status: OrderStatusSchema,
  createdAt: z.string().datetime(),
});

export type Order = z.infer<typeof OrderSchema>;

export const CreateOrderInputSchema = z.object({
  customerEmail: z.string().email(),
  items: z.array(z.object({ sku: z.string().min(1), qty: z.number().int().positive() })).min(1),
});

export type CreateOrderInput = z.infer<typeof CreateOrderInputSchema>;
```

Now wrap `APIRequestContext` in a strict generic client that validates every response against a Zod schema:

```ts
// api/clients/rest.client.ts
import type { APIRequestContext, APIResponse } from '@playwright/test';
import type { ZodType } from 'zod';
import { OrderSchema, type CreateOrderInput, type Order } from '../schemas/order.schema';

export class ApiContractError extends Error {
  constructor(
    public readonly method: string,
    public readonly url: string,
    public readonly status: number,
    message: string,
  ) {
    super(`[${method} ${url} -> ${status}] ${message}`);
    this.name = 'ApiContractError';
  }
}

export class RestApiClient {
  constructor(private readonly api: APIRequestContext) {}

  private async parseAndValidate<T>(
    method: string,
    response: APIResponse,
    schema: ZodType<T>,
    expectedStatus: number,
  ): Promise<T> {
    const url = response.url();
    const status = response.status();

    if (status !== expectedStatus) {
      const body = await response.text();
      throw new ApiContractError(
        method,
        url,
        status,
        `Expected status ${expectedStatus}, got ${status}. Body: ${body.slice(0, 500)}`,
      );
    }

    const json: unknown = await response.json();
    const parsed = schema.safeParse(json);

    if (!parsed.success) {
      throw new ApiContractError(
        method,
        url,
        status,
        `Schema validation failed:\n${parsed.error.issues
          .map((i) => `  • ${i.path.join('.') || '(root)'}: ${i.message}`)
          .join('\n')}`,
      );
    }

    return parsed.data;
  }

  async createOrder(input: CreateOrderInput): Promise<Order> {
    const res = await this.api.post('/api/orders', { data: input });
    return this.parseAndValidate('POST', res, OrderSchema, 201);
  }

  async getOrder(orderId: string): Promise<Order> {
    const res = await this.api.get(`/api/orders/${orderId}`);
    return this.parseAndValidate('GET', res, OrderSchema, 200);
  }

  async deleteOrder(orderId: string): Promise<void> {
    const res = await this.api.delete(`/api/orders/${orderId}`);
    if (res.status() !== 204) {
      throw new ApiContractError('DELETE', res.url(), res.status(), 'Expected 204 No Content');
    }
  }
}
```

Every test using `RestApiClient` now gets **compile-time TypeScript inference** and **runtime contract verification** automatically.

---

## 3. Browser Network Interception with `page.route()`

`page.route(url, handler)` intercepts requests made by the page (or by the entire `BrowserContext` via `context.route()`). Four core actions cover 99% of real-world scenarios:

### A. Deterministic Mocks with `route.fulfill()`

Use `route.fulfill()` when you want instant, deterministic UI tests for states that are painful to engineer in a real database (empty lists, `429` rate limits, edge-case Unicode strings).

```ts
await page.route('**/api/orders', async (route) => {
  if (route.request().method() !== 'GET') {
    await route.fallback();
    return;
  }

  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ items: [], total: 0 }),
  });
});

await page.goto('/orders');
await expect(page.getByText('No orders yet')).toBeVisible();
```

### B. Hybrid Real-Backend Patching with `route.fetch()`

Pure mocks can drift from the real API. `route.fetch()` lets you **call the real server**, parse the real JSON, tweak only the field you care about (e.g., enabling a feature flag or simulating a low balance), and fulfill the browser with the patched response.

```ts
await page.route('**/api/account/summary', async (route) => {
  // 1. Hit the real backend
  const response = await route.fetch();
  const json = (await response.json()) as {
    balanceCents: number;
    featureFlags: Record<string, boolean>;
  };

  // 2. Patch only the fields needed for this scenario
  json.balanceCents = 0;
  json.featureFlags.instantPayouts = true;

  // 3. Return the real headers/status with the modified JSON body
  await route.fulfill({
    response,
    json,
  });
});
```

> **Why this pattern is gold**: Your test still catches real backend schema regressions on every other field, while deterministically forcing the exact edge state your UI test needs.

### C. Failure & Offline Resilience with `route.abort()` and `500` Injection

Verify that your frontend renders proper retry buttons and doesn't crash with an unhandled promise rejection when the network fails:

```ts
// Simulate a hard network drop (DNS/socket failure)
await page.route('**/api/orders/*/cancel', async (route) => {
  await route.abort('failed'); // also: 'timedout', 'internetdisconnected', 'connectionreset'
});

// Or simulate an HTTP 503 with Retry-After header
await page.route('**/api/checkout', async (route) => {
  await route.fulfill({
    status: 503,
    headers: { 'Retry-After': '30' },
    contentType: 'application/json',
    body: JSON.stringify({ code: 'SERVICE_UNAVAILABLE', message: 'Maintenance window' }),
  });
});
```

### D. Route Precedence (LIFO) & `route.fallback()`

Playwright evaluates matching routes in **reverse registration order (LIFO — Last In, First Out)**.
- `route.continue()` immediately sends the request to the network, **skipping** any earlier handlers.
- `route.fallback()` hands the request down to the **next matching handler** (and only hits the network if no other handler matches).

Always prefer `route.fallback()` when composing base fixtures with per-test overrides!

---

## 4. Race-Free `page.waitForResponse()`

A classic source of flaky tests is clicking a button *first* and calling `page.waitForResponse()` *second*. If the API responds in 15ms, the response arrives before Playwright attaches the listener, and the test times out.

Always start the waiter **before** triggering the action using `Promise.all()`:

```ts
const [createResponse] = await Promise.all([
  page.waitForResponse(
    (res) => res.url().endsWith('/api/orders') && res.request().method() === 'POST',
  ),
  page.getByRole('button', { name: 'Place Order' }).click(),
]);

expect(createResponse.status()).toBe(201);

const created = OrderSchema.parse(await createResponse.json());
await expect(page.getByTestId('order-id')).toHaveText(created.id);
```

Notice how we pair `page.waitForResponse()` with `OrderSchema.parse(...)` — asserting both the UI update and the live wire contract in a single test.

---

## 5. HAR Recording & Replay (`page.routeFromHAR()`)

A **HAR (HTTP Archive)** file records every request and response (headers, status, bodies) in JSON. Playwright can record a HAR directly from a real run and replay it deterministically later:

```ts
// Step 1: Record once against staging (set update: true temporarily or via env flag)
const shouldUpdateHar = process.env.UPDATE_HAR === '1';

await page.routeFromHAR('tests/fixtures/hars/catalog.har', {
  url: '**/api/catalog/**', // Only record/replay catalog endpoints, not auth or assets
  update: shouldUpdateHar,
  updateContent: 'embed',   // Embed response bodies inside the .har file for clean Git diffs
  notFound: 'fallback',     // Let unmatched requests proceed to other routes or the real network
});

await page.goto('/catalog');
await expect(page.getByTestId('product-card')).toHaveCount(12);
```

**Best practices for HARs**:
- Always scope `url` narrowly (`**/api/catalog/**`) — never record HTML/JS bundles or auth tokens into Git.
- Scrub sensitive headers (`Authorization`, `Cookie`, `Set-Cookie`) before committing `.har` files.
- Use `notFound: 'abort'` in strict offline suites so unexpected new API calls fail loudly instead of silently hitting the internet.

---

## 6. Playwright `page.route()` vs MSW (`/learn/msw`)

Both Playwright's `page.route()` and [Mock Service Worker (MSW)](/learn/msw) intercept HTTP traffic, but they operate at different layers:

| Dimension | Playwright `page.route()` | MSW (`/learn/msw`) |
| :--- | :--- | :--- |
| **Interception Layer** | Browser network stack (CDP / Playwright protocol) | Service Worker (browser) + Node interceptors (Node.js) |
| **Cross-Test Reuse** | Playwright-only | Shared across Vitest/Jest, React Testing Library, Storybook, **and** Playwright |
| **Setup Overhead** | Zero — built into every `page` and `context` | Requires worker script (`mockServiceWorker.js`) or `playwright-msw` bridge |
| **Real-Backend Patching** | First-class via `route.fetch()` + `route.fulfill({ response, json })` | Possible via `bypass()`, slightly more boilerplate |
| **Trace Viewer Integration** | Native — mocked requests appear cleanly in Playwright Trace Viewer | Appears as Service Worker responses in DevTools/Trace |
| **Best Fit** | E2E suites needing per-test overrides, HAR replay, and hybrid `route.fetch()` | Monorepos wanting one canonical mock layer for unit + component + E2E |

---

## Hands-on Exercise

**Scenario**: You have a checkout page (`/checkout`) that loads `GET /api/cart` on mount and submits `POST /api/orders` when clicking **"Pay Now"**.

Write a Playwright TypeScript test that:
1. Uses `route.fetch()` on `GET /api/cart` to patch `discountCode` to `'SDET20'` and `totalCents` to `4000` while keeping real items from the server.
2. Validates the patched response with a Zod schema.
3. Clicks **"Pay Now"** using a race-free `Promise.all([page.waitForResponse(...), click])`, verifies `POST /api/orders` returns `201`, and validates the created order payload with `OrderSchema`.
4. Includes a second test that simulates a `500` on `POST /api/orders` and asserts an error alert (`role="alert"`) appears with a **"Try Again"** button.

::: details Solution
```ts
import { test, expect } from '@playwright/test';
import { z } from 'zod';

const CartSchema = z.object({
  items: z.array(z.object({ sku: z.string(), qty: z.number().int().positive() })),
  discountCode: z.string().nullable(),
  totalCents: z.number().int().nonnegative(),
});

const OrderSchema = z.object({
  id: z.string().uuid(),
  totalCents: z.number().int().nonnegative(),
  status: z.enum(['pending', 'paid', 'shipped', 'cancelled']),
});

test.describe('Checkout REST contracts & resilience', () => {
  test('applies patched cart discount and validates created order contract', async ({ page }) => {
    await page.route('**/api/cart', async (route) => {
      if (route.request().method() !== 'GET') {
        await route.fallback();
        return;
      }

      const realResponse = await route.fetch();
      const cart = CartSchema.parse(await realResponse.json());

      const patchedCart = {
        ...cart,
        discountCode: 'SDET20',
        totalCents: 4000,
      };

      await route.fulfill({
        response: realResponse,
        json: patchedCart,
      });
    });

    await page.goto('/checkout');
    await expect(page.getByTestId('cart-total')).toHaveText('$40.00');

    const [orderResponse] = await Promise.all([
      page.waitForResponse(
        (res) => res.url().endsWith('/api/orders') && res.request().method() === 'POST',
      ),
      page.getByRole('button', { name: 'Pay Now' }).click(),
    ]);

    expect(orderResponse.status()).toBe(201);
    const createdOrder = OrderSchema.parse(await orderResponse.json());
    expect(createdOrder.totalCents).toBe(4000);
    await expect(page.getByTestId('order-confirmation-id')).toHaveText(createdOrder.id);
  });

  test('displays retryable error banner when order submission returns 500', async ({ page }) => {
    await page.route('**/api/orders', async (route) => {
      if (route.request().method() !== 'POST') {
        await route.fallback();
        return;
      }

      await route.fulfill({
        status: 500,
        contentType: 'application/json',
        body: JSON.stringify({ error: 'PAYMENT_GATEWAY_DOWN' }),
      });
    });

    await page.goto('/checkout');
    await page.getByRole('button', { name: 'Pay Now' }).click();

    await expect(page.getByRole('alert')).toContainText('Something went wrong');
    await expect(page.getByRole('button', { name: 'Try Again' })).toBeVisible();
  });
});
```
:::

---

## Sources & Further Reading

- [Playwright Docs — API Testing (`APIRequestContext`)](https://playwright.dev/docs/api-testing)
- [Playwright Docs — Mock APIs (`page.route`, `route.fetch`, HAR)](https://playwright.dev/docs/mock)
- [MDN Web Docs — HTTP Overview & Status Codes](https://developer.mozilla.org/en-US/docs/Web/HTTP/Status)
- [Checkly Learn Playwright — Request Interception](https://www.checklyhq.com/learn/playwright/intercept-requests/)
- [ZDocs05 — Zod & Valibot Runtime Validation](/notes/typescript/zod-and-valibot)
- [ZDocs05 — MSW Study Plan](/learn/msw)

---

**Next:** [4.2 GraphQL Testing & Operation-Based Mocking →](./02-graphql-testing-and-mocking) · [Section 4 Topic Tests & Q&A →](./tests-and-qa)
