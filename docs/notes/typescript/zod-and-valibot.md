---
description: Why runtime schema validation is needed alongside tsc, comparing Zod vs Valibot, and using them for API/WebSocket/RPC contract testing in Playwright.
---

# Zod & Valibot

## The Problem: TypeScript Disappears at Runtime

[`tsc --noEmit`](/notes/typescript/tsc-cli) only validates types at **compile time**. Once your code runs, all TypeScript interfaces and type annotations are completely erased.

When a Playwright test receives live JSON from a REST API, GraphQL endpoint, WebSocket stream, or blockchain RPC node:

```ts
// Dangerous: TypeScript blindly trusts `as User` — no runtime check happens!
const user = (await response.json()) as User;
```

If the backend silently renames `userId` to `id` or returns `null` for a string field, `as User` won't catch it—your test will either pass falsely or fail later with a cryptic `Cannot read properties of undefined` error.

**Zod** and **Valibot** solve this by validating external payloads **at runtime** and **inferring TypeScript types directly from the schema**—single source of truth for both runtime contract checks and static types.

## Zod vs. Valibot

Both solve the same problem with great TypeScript ergonomics, but differ in API style and bundle footprint:

| Aspect | **Zod** | **Valibot** |
| --- | --- | --- |
| **API style** | Method chaining (`z.string().email().min(5)`) | Functional, modular pipelines (`v.pipe(v.string(), v.email(), v.minLength(5))`) |
| **Bundle size / tree-shaking** | Larger core (improved in v4 / Zod Mini, still chain-oriented) | Ultra-lightweight & strictly tree-shakeable (only bundles functions you import) |
| **Ecosystem & adoption** | Industry standard (tRPC, Next.js, Playwright helpers, OpenAPI generators) | Growing rapidly, especially in bundle-sensitive frontends & edge runtimes |
| **Best fit for SDETs** | Default choice for Playwright/Node test suites (bundle size doesn't matter in Node) | Great if sharing schemas with a size-sensitive frontend app or edge worker |

## Playwright API Contract Testing Examples

### With Zod

```ts
import { test, expect } from '@playwright/test';
import { z } from 'zod';

const OrderSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['pending', 'filled', 'cancelled']),
  amount: z.number().positive(),
  createdAt: z.string().datetime(),
});

// Infer the static TypeScript type directly from the schema
type Order = z.infer<typeof OrderSchema>;

test('GET /api/orders/:id matches contract', async ({ request }) => {
  const res = await request.get('/api/orders/123');
  expect(res.status()).toBe(200);

  // Throws a detailed, field-level error immediately if the API contract broke
  const order: Order = OrderSchema.parse(await res.json());
  expect(order.status).toBe('filled');
});
```

### With Valibot

```ts
import * as v from 'valibot';

const OrderSchema = v.object({
  id: v.pipe(v.string(), v.uuid()),
  status: v.picklist(['pending', 'filled', 'cancelled']),
  amount: v.pipe(v.number(), v.gtValue(0)),
  createdAt: v.pipe(v.string(), v.isoTimestamp()),
});

type Order = v.InferOutput<typeof OrderSchema>;

// Validates at runtime and returns strongly-typed Order
const order: Order = v.parse(OrderSchema, await res.json());
```

## SDET Gotchas & Tips

- **Strict mode for catching unexpected fields**:
  By default, Zod and Valibot strip unknown keys. If you want to catch undocumented fields leaking into an API response (e.g., accidental PII/internal fields), use `z.strictObject(...)` / `.strict()` in Zod or `v.strictObject(...)` in Valibot.
- **`.parse()` vs `.safeParse()`**:
  - Use **`.parse()`** in tests when a schema mismatch should immediately fail the test with a full diff of invalid paths.
  - Use **`.safeParse()`** when testing negative/malformed payloads or building custom Playwright matchers.
- **Great for WebSockets & JSON-RPC**:
  Validating every incoming WebSocket frame or blockchain JSON-RPC response against a discriminated union schema (`z.discriminatedUnion('type', [...])`) catches silent protocol drift immediately.

## Resources

- [Zod Official Docs](https://zod.dev/)
- [Valibot Official Docs](https://valibot.dev/)
- [Playwright — API Testing](https://playwright.dev/docs/api-testing)
