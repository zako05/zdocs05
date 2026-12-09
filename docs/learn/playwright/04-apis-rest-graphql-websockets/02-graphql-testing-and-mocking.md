---
description: "Deep dive into GraphQL testing and operation-based mocking in Playwright with TypeScript — GraphQL fundamentals, typed GraphQLClient with Zod, routing POST /graphql by operationName, route.fallback(), partial errors, latency, and variable verification."
---

# 4.2 GraphQL Testing & Operation-Based Mocking

Testing GraphQL apps breaks the mental model most engineers bring from REST. In REST, every resource has a distinct URL (`GET /api/users/42`, `POST /api/orders`), so `page.route('**/api/orders', ...)` targets one endpoint cleanly. In GraphQL, **every query and mutation hits the exact same URL: `POST /graphql`**.

If you intercept `**/graphql` naively, you break every unrelated query on the page. Mastering GraphQL in Playwright means building a typed **operation-aware** testing layer for both direct API tests (`APIRequestContext`) and browser interception (`page.route()`).

---

## Good to Know (Prerequisites)

Before writing GraphQL tests, internalize these core protocol mechanics:

- **Single Endpoint (`POST /graphql`)**:
  - Almost all GraphQL traffic is `POST /graphql` with `Content-Type: application/json` (some clients also send `GET /graphql?query=...` for persisted/cached queries).
- **Three Operation Types**:
  - `query` — read-only data fetch (analogous to `GET`).
  - `mutation` — state-changing write (analogous to `POST`/`PATCH`/`DELETE`).
  - `subscription` — real-time push stream, typically transported over **WebSockets** (`graphql-ws` protocol — see [4.3 WebSocket Testing](./03-websocket-testing-and-mocking)) or SSE.
- **Request Body Anatomy**:
  ```json
  {
    "operationName": "GetPortfolio",
    "variables": { "currency": "USD", "limit": 20 },
    "query": "query GetPortfolio($currency: String!, $limit: Int) { portfolio(currency: $currency, limit: $limit) { id balance } }"
  }
  ```
  - Always encourage frontend teams to name every GraphQL operation (`query GetPortfolio` instead of anonymous `query { ... }`). Named operations populate `operationName` and make tracing, metrics, and Playwright routing clean.
- **The #1 GraphQL Testing Trap — `200 OK` With `errors[]`**:
  - Unlike REST, GraphQL errors usually return **HTTP `200 OK`**! Application failures live inside the JSON body:
    ```json
    {
      "data": { "portfolio": { "id": "p-1", "balance": null } },
      "errors": [
        {
          "message": "Pricing oracle unavailable",
          "path": ["portfolio", "balance"],
          "extensions": { "code": "UPSTREAM_UNAVAILABLE" }
        }
      ]
    }
    ```
  - Notice **partial data**: `data` and `errors` can coexist in the same `200 OK` response. Checking `expect(res.status()).toBe(200)` alone will miss GraphQL errors completely!
- **Batched Operations & Persisted Queries**:
  - Apollo/urql clients can optionally batch multiple operations into a JSON array `[{ operationName, ... }, { operationName, ... }]`, or use APQ (Automatic Persisted Queries) where `query` is omitted and `extensions.persistedQuery.sha256Hash` is sent instead. Always check `operationName` first!

---

## 1. Strongly-Typed `GraphQLClient` Over `APIRequestContext` + Zod

For direct GraphQL API testing (seeding data, verifying schema contracts, testing authorization rules without a browser), wrap `APIRequestContext` in a generic `GraphQLClient` backed by **Zod** ([Zod & Valibot Runtime Validation](/notes/typescript/zod-and-valibot)).

First, define a reusable GraphQL error and envelope schema:

```ts
// api/schemas/graphql.schemas.ts
import { z, type ZodType } from 'zod';

export const GraphQLErrorSchema = z.object({
  message: z.string(),
  path: z.array(z.union([z.string(), z.number()])).optional(),
  locations: z.array(z.object({ line: z.number(), column: z.number() })).optional(),
  extensions: z.record(z.string(), z.unknown()).optional(),
});

export type GraphQLErrorItem = z.infer<typeof GraphQLErrorSchema>;

export function createGraphQLEnvelopeSchema<TData>(dataSchema: ZodType<TData>) {
  return z.object({
    data: dataSchema.nullable().optional(),
    errors: z.array(GraphQLErrorSchema).optional(),
    extensions: z.record(z.string(), z.unknown()).optional(),
  });
}
```

Now build the generic `GraphQLClient`:

```ts
// api/clients/graphql.client.ts
import type { APIRequestContext } from '@playwright/test';
import type { ZodType } from 'zod';
import {
  createGraphQLEnvelopeSchema,
  type GraphQLErrorItem,
} from '../schemas/graphql.schemas';

export interface GraphQLRequestOptions<TVars extends Record<string, unknown>> {
  operationName: string;
  query: string;
  variables?: TVars;
  headers?: Record<string, string>;
}

export interface GraphQLExecuteResult<TData> {
  status: number;
  data: TData | null;
  errors: GraphQLErrorItem[];
}

export class GraphQLClientError extends Error {
  constructor(
    public readonly operationName: string,
    public readonly errors: GraphQLErrorItem[],
  ) {
    const formatted = errors
      .map((e) => `${e.message} (code=${String(e.extensions?.code ?? 'NONE')}, path=${e.path?.join('.') ?? 'root'})`)
      .join('; ');
    super(`GraphQL operation "${operationName}" failed: ${formatted}`);
    this.name = 'GraphQLClientError';
  }
}

export class GraphQLClient {
  constructor(
    private readonly api: APIRequestContext,
    private readonly endpoint = '/graphql',
  ) {}

  /**
   * Executes a GraphQL operation and returns both data and errors without throwing on GraphQL errors.
   * Ideal for negative tests (FORBIDDEN, BAD_USER_INPUT, partial data).
   */
  async executeRaw<TData, TVars extends Record<string, unknown> = Record<string, never>>(
    options: GraphQLRequestOptions<TVars>,
    dataSchema: ZodType<TData>,
  ): Promise<GraphQLExecuteResult<TData>> {
    const response = await this.api.post(this.endpoint, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      data: {
        operationName: options.operationName,
        query: options.query,
        variables: options.variables ?? {},
      },
    });

    const status = response.status();
    const rawJson: unknown = await response.json();
    const envelopeSchema = createGraphQLEnvelopeSchema(dataSchema);
    const parsed = envelopeSchema.safeParse(rawJson);

    if (!parsed.success) {
      throw new Error(
        `GraphQL "${options.operationName}" contract violation (HTTP ${status}):\n` +
          parsed.error.issues.map((i) => `  • ${i.path.join('.')}: ${i.message}`).join('\n'),
      );
    }

    return {
      status,
      data: parsed.data.data ?? null,
      errors: parsed.data.errors ?? [],
    };
  }

  /**
   * Strict happy-path helper: asserts HTTP 200, zero GraphQL errors, and non-null validated data.
   */
  async execute<TData, TVars extends Record<string, unknown> = Record<string, never>>(
    options: GraphQLRequestOptions<TVars>,
    dataSchema: ZodType<TData>,
  ): Promise<TData> {
    const result = await this.executeRaw(options, dataSchema);

    if (result.status !== 200) {
      throw new Error(`GraphQL "${options.operationName}" returned HTTP ${result.status}`);
    }
    if (result.errors.length > 0) {
      throw new GraphQLClientError(options.operationName, result.errors);
    }
    if (result.data === null) {
      throw new Error(`GraphQL "${options.operationName}" returned null data with no errors`);
    }

    return result.data;
  }
}
```

Usage in a test is clean, concise, and 100% type-safe:

```ts
const GetPortfolioDataSchema = z.object({
  portfolio: z.object({
    id: z.string(),
    totalUsd: z.number(),
    assets: z.array(z.object({ symbol: z.string(), amount: z.number() })),
  }),
});

test('fetches portfolio via GraphQL with validated contract', async ({ request }) => {
  const gql = new GraphQLClient(request, '/graphql');

  const data = await gql.execute(
    {
      operationName: 'GetPortfolio',
      query: /* GraphQL */ `
        query GetPortfolio($currency: String!) {
          portfolio(currency: $currency) {
            id
            totalUsd
            assets { symbol amount }
          }
        }
      `,
      variables: { currency: 'USD' },
    },
    GetPortfolioDataSchema,
  );

  expect(data.portfolio.totalUsd).toBeGreaterThanOrEqual(0);
});
```

---

## 2. Operation-Based Mocking with `page.route()` & `mockGraphQL()`

When mocking GraphQL in browser E2E tests, you want to intercept **only specific operations** (by `operationName`) and let every other query/mutation pass straight through to the real backend — or to an earlier route handler — via **`route.fallback()`**.

> **Why `route.fallback()` instead of `route.continue()`?**
> Remember that Playwright evaluates `page.route()` handlers in LIFO order. If a base fixture registers a global `**/graphql` handler (e.g., mocking `GetFeatureFlags`) and a specific test registers another `**/graphql` handler for `CreateTransfer`, calling `route.continue()` in the test handler would bypass the base fixture and hit the real network! Calling `route.fallback()` delegates unhandled operations cleanly down the chain.

Here is a production-grade, reusable `mockGraphQL()` helper in TypeScript:

```ts
// api/mocks/graphql.mock.ts
import type { Page, Route } from '@playwright/test';

export interface GraphQLPayload<TVars = Record<string, unknown>> {
  operationName?: string;
  query?: string;
  variables?: TVars;
}

export interface GraphQLMockContext<TVars = Record<string, unknown>> {
  route: Route;
  variables: TVars;
  query: string;
  /** Convenience helper to fulfill with a standard GraphQL 200 OK JSON envelope */
  fulfillData: (data: unknown, options?: { status?: number; delayMs?: number }) => Promise<void>;
  /** Convenience helper to fulfill with GraphQL errors (and optional partial data) */
  fulfillErrors: (
    errors: Array<{ message: string; path?: Array<string | number>; extensions?: Record<string, unknown> }>,
    options?: { data?: unknown; status?: number; delayMs?: number },
  ) => Promise<void>;
  /** Hybrid helper: fetch the real GraphQL response and patch json.data */
  patchRealData: <TData extends Record<string, unknown>>(
    patcher: (data: TData) => TData | void,
  ) => Promise<void>;
}

export type GraphQLOperationHandler<TVars = Record<string, unknown>> = (
  ctx: GraphQLMockContext<TVars>,
) => Promise<void>;

/**
 * Extracts operationName from payload.operationName or falls back to parsing the query string
 * (handles clients that omit operationName in the JSON body).
 */
export function resolveOperationName(payload: GraphQLPayload): string | undefined {
  if (payload.operationName && payload.operationName.trim().length > 0) {
    return payload.operationName.trim();
  }
  if (!payload.query) return undefined;
  const match = payload.query.match(/\b(?:query|mutation|subscription)\s+([A-Za-z_]\w*)/);
  return match?.[1];
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

export async function mockGraphQL(
  page: Page,
  handlers: Record<string, GraphQLOperationHandler<any>>,
  endpointPattern: string | RegExp = '**/graphql',
): Promise<void> {
  await page.route(endpointPattern, async (route) => {
    const req = route.request();
    if (req.method() !== 'POST') {
      await route.fallback();
      return;
    }

    let payload: GraphQLPayload;
    try {
      payload = req.postDataJSON() as GraphQLPayload;
    } catch {
      await route.fallback();
      return;
    }

    const opName = resolveOperationName(payload);
    if (!opName || !(opName in handlers)) {
      // Unhandled operation -> fall through to earlier handlers or the real GraphQL server
      await route.fallback();
      return;
    }

    const handler = handlers[opName];

    const ctx: GraphQLMockContext = {
      route,
      variables: payload.variables ?? {},
      query: payload.query ?? '',
      fulfillData: async (data, opts) => {
        if (opts?.delayMs) await sleep(opts.delayMs);
        await route.fulfill({
          status: opts?.status ?? 200,
          contentType: 'application/json',
          body: JSON.stringify({ data }),
        });
      },
      fulfillErrors: async (errors, opts) => {
        if (opts?.delayMs) await sleep(opts.delayMs);
        await route.fulfill({
          status: opts?.status ?? 200,
          contentType: 'application/json',
          body: JSON.stringify({
            data: opts?.data ?? null,
            errors,
          }),
        });
      },
      patchRealData: async <TData extends Record<string, unknown>>(
        patcher: (data: TData) => TData | void,
      ) => {
        const realResponse = await route.fetch();
        const body = (await realResponse.json()) as { data?: TData; errors?: unknown[] };
        if (body.data) {
          const maybeReplaced = patcher(body.data);
          if (maybeReplaced) body.data = maybeReplaced;
        }
        await route.fulfill({
          response: realResponse,
          json: body,
        });
      },
    };

    await handler(ctx);
  });
}
```

---

## 3. Simulating Partial Data, Errors, Auth Failures & Latency

With `mockGraphQL()` in place, complex GraphQL UI resilience tests read like plain English:

```ts
import { test, expect } from '@playwright/test';
import { mockGraphQL } from '../api/mocks/graphql.mock';

test('renders partial portfolio data with degraded-pricing warning banner', async ({ page }) => {
  await mockGraphQL(page, {
    GetPortfolio: async ({ fulfillErrors }) => {
      await fulfillErrors(
        [
          {
            message: 'Fiat conversion rate unavailable',
            path: ['portfolio', 'totalUsd'],
            extensions: { code: 'PRICE_FEED_DEGRADED' },
          },
        ],
        {
          // Partial data: assets still load, only totalUsd is null!
          data: {
            portfolio: {
              id: 'p-1',
              totalUsd: null,
              assets: [{ symbol: 'BTC', amount: 0.42 }],
            },
          },
        },
      );
    },
  });

  await page.goto('/portfolio');
  await expect(page.getByText('BTC')).toBeVisible();
  await expect(page.getByTestId('price-warning-banner')).toContainText('Fiat rates temporarily unavailable');
});

test('shows loading skeleton during slow mutation and rolls back on FORBIDDEN error', async ({ page }) => {
  await mockGraphQL(page, {
    UpdateAccountLimit: async ({ fulfillErrors }) => {
      await fulfillErrors(
        [{ message: 'Step-up MFA required', extensions: { code: 'FORBIDDEN' } }],
        { delayMs: 800 },
      );
    },
  });

  await page.goto('/settings/limits');
  await page.getByLabel('Daily Limit').fill('50000');
  await page.getByRole('button', { name: 'Save Limit' }).click();

  // Verify loading indicator during the 800ms artificial latency
  await expect(page.getByRole('progressbar')).toBeVisible();

  // Verify error toast and optimistic state rollback
  await expect(page.getByRole('alert')).toContainText('Step-up MFA required');
  await expect(page.getByLabel('Daily Limit')).not.toHaveValue('50000');
});
```

### Hybrid GraphQL Testing (`patchRealData`)

When you want real backend data for 99% of the GraphQL graph and only override one field (e.g., forcing `kycStatus: 'EXPIRED'`):

```ts
await mockGraphQL(page, {
  GetCurrentUser: async ({ patchRealData }) => {
    await patchRealData<{ viewer: { kycStatus: string } }>((data) => {
      data.viewer.kycStatus = 'EXPIRED';
    });
  },
});
```

---

## 4. Verifying Outgoing GraphQL Variables Without Brittle Spies

Sometimes you do **not** want to mock the response at all — you want the real backend to execute the mutation, while asserting that the frontend sent the exact right GraphQL `variables` (for example, converted amounts in satoshis/cents, trimmed strings, or pagination cursors).

Use a typed `waitForGraphQLRequest()` helper built on `page.waitForRequest()`:

```ts
// api/helpers/wait-for-graphql.ts
import type { Page } from '@playwright/test';
import { resolveOperationName, type GraphQLPayload } from '../mocks/graphql.mock';

export async function waitForGraphQLRequest<TVars extends Record<string, unknown>>(
  page: Page,
  operationName: string,
  endpointSuffix = '/graphql',
): Promise<TVars> {
  const request = await page.waitForRequest((req) => {
    if (req.method() !== 'POST' || !req.url().includes(endpointSuffix)) {
      return false;
    }
    try {
      const payload = req.postDataJSON() as GraphQLPayload;
      return resolveOperationName(payload) === operationName;
    } catch {
      return false;
    }
  });

  const payload = request.postDataJSON() as GraphQLPayload<TVars>;
  return (payload.variables ?? {}) as TVars;
}
```

Use it with `Promise.all()` so it is 100% race-free:

```ts
const [sentVars] = await Promise.all([
  waitForGraphQLRequest<{ input: { recipient: string; amountCents: number } }>(
    page,
    'CreateTransfer',
  ),
  page.getByRole('button', { name: 'Confirm Transfer' }).click(),
]);

expect(sentVars.input).toEqual({
  recipient: 'alice@example.com',
  amountCents: 12500, // Confirms UI converted "$125.00" -> 12500 cents
});
```

> **Note on MSW**: If your team already shares GraphQL mocks between Vitest/Storybook and Playwright, [MSW's `graphql.query()` and `graphql.mutation()`](/learn/msw) provide built-in `operationName` matching out of the box. For Playwright-only E2E suites, `mockGraphQL()` above requires zero extra dependencies and gives you `route.fetch()` hybrid patching.

---

## Hands-on Exercise

**Scenario**: Your app loads `GetInvoices` (`query`) on `/billing` and triggers `PayInvoice` (`mutation`, variables: `{ invoiceId: string, useCredits: boolean }`) when clicking **"Pay Invoice"**.

Write a Playwright TypeScript test file that:
1. Uses `mockGraphQL()` to mock `GetInvoices` with one unpaid invoice (`id: 'inv-101'`, `amountCents: 9900`, `status: 'OPEN'`), while letting any other GraphQL operation fall through via `route.fallback()`.
2. Uses `Promise.all([waitForGraphQLRequest(...), click])` when clicking **"Pay Invoice"** (with the "Apply account credits" checkbox checked) and asserts `variables` equals `{ invoiceId: 'inv-101', useCredits: true }`.
3. Simulates a `200 OK` GraphQL error `{ code: 'INSUFFICIENT_CREDITS' }` on `PayInvoice` and asserts the UI displays an inline error without navigating away.

::: details Solution
```ts
import { test, expect } from '@playwright/test';
import { mockGraphQL } from '../api/mocks/graphql.mock';
import { waitForGraphQLRequest } from '../api/helpers/wait-for-graphql';

test('sends exact PayInvoice variables and handles INSUFFICIENT_CREDITS GraphQL error', async ({ page }) => {
  await mockGraphQL(page, {
    GetInvoices: async ({ fulfillData }) => {
      await fulfillData({
        invoices: [
          { id: 'inv-101', amountCents: 9900, status: 'OPEN' },
        ],
      });
    },
    PayInvoice: async ({ fulfillErrors }) => {
      await fulfillErrors([
        {
          message: 'Not enough account credits to cover invoice',
          path: ['payInvoice'],
          extensions: { code: 'INSUFFICIENT_CREDITS' },
        },
      ]);
    },
  });

  await page.goto('/billing');
  await expect(page.getByText('inv-101')).toBeVisible();

  await page.getByLabel('Apply account credits').check();

  const [variables] = await Promise.all([
    waitForGraphQLRequest<{ invoiceId: string; useCredits: boolean }>(page, 'PayInvoice'),
    page.getByRole('button', { name: 'Pay Invoice' }).click(),
  ]);

  expect(variables).toEqual({
    invoiceId: 'inv-101',
    useCredits: true,
  });

  await expect(page.getByRole('alert')).toContainText('Not enough account credits');
  await expect(page).toHaveURL(/\/billing$/);
});
```
:::

---

## Sources & Further Reading

- [GraphQL Official Docs — Queries, Mutations & Serving over HTTP](https://graphql.org/learn/serving-over-http/)
- [Playwright Docs — Network Interception & `route.fallback()`](https://playwright.dev/docs/api/class-route#route-fallback)
- [Playwright Docs — API Testing (`APIRequestContext`)](https://playwright.dev/docs/api-testing)
- [Checkly Learn Playwright — Intercepting & Mocking Requests](https://www.checklyhq.com/learn/playwright/intercept-requests/)
- [ZDocs05 — Zod & Valibot Runtime Validation](/notes/typescript/zod-and-valibot)
- [ZDocs05 — MSW Study Plan (GraphQL Handlers)](/learn/msw)

---

**Next:** [4.3 WebSocket Testing & Full-Duplex Mocking →](./03-websocket-testing-and-mocking) · [Section 4 Topic Tests & Q&A →](./tests-and-qa)
