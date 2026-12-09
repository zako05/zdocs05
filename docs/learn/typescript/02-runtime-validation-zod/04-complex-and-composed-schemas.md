---
description: Compose maintainable API contract schemas in Zod using nested objects, .extend(), .pick(), .omit(), .partial(), .required(), .merge(), and reusable generic schema factories like createPaginatedSchema<T>.
---

# 2.4 Complex & Composed Schemas

In a real test suite, you will test dozens of endpoints that share common structures: `POST /users` takes a subset of fields, `PATCH /users/:id` makes fields optional, `GET /users/:id` returns the full entity with timestamps, and `GET /users` wraps it in a paginated envelope.

Copy-pasting object schemas across files leads to drift. Instead, Zod gives you **schema composition primitives** that mirror TypeScript's utility types—at both compile time and runtime.

---

## Nested Objects & Shared Sub-Schemas

Break large payloads into small, reusable domain schemas and compose them:

```ts
import { z } from 'zod';

const AddressSchema = z.object({
  street: z.string().min(1),
  city: z.string().min(1),
  postalCode: z.string().min(3),
  country: z.string().length(2), // ISO-3166 alpha-2
});

const TimestampedSchema = z.object({
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const CustomerSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  name: z.string().min(1),
  billingAddress: AddressSchema,
  shippingAddress: AddressSchema.optional(),
});
```

---

## Object Schema Transformers

Every `z.object()` exposes methods that return a **new** schema without mutating the original:

| Method | Purpose | Common API / SDET Use Case |
| :--- | :--- | :--- |
| `.extend({ ... })` | Add or override fields | Add server-generated `id` & timestamps to a create payload |
| `.merge(OtherSchema)` | Combine two `z.object()` schemas | Mix in shared audit/timestamp fields (`BaseSchema.merge(TimestampedSchema)`) |
| `.omit({ key: true })` | Remove specific keys | Derive `CreateUserPayload` from `UserSchema` (omit `id`, `createdAt`) |
| `.pick({ key: true })` | Keep only specific keys | Derive a lightweight summary DTO for list views |
| `.partial()` | Make all (or selected) keys optional | Validate `PATCH` update payloads or test fixture overrides |
| `.required()` | Make all (or selected) optional keys required | Assert that an expanded endpoint (`?include=shipping`) populates optional fields |

```ts
import { z } from 'zod';

const BaseOrderSchema = z.object({
  customerId: z.string().uuid(),
  currency: z.enum(['USD', 'EUR', 'GBP']),
  amount: z.number().positive(),
  notes: z.string().optional(),
});

// 1. POST /api/orders request payload
const CreateOrderSchema = BaseOrderSchema;

// 2. Full GET /api/orders/:id response (adds server fields + timestamps)
const OrderSchema = BaseOrderSchema.extend({
  id: z.string().uuid(),
  status: z.enum(['pending', 'filled', 'cancelled']),
}).merge(TimestampedSchema);

// 3. PATCH /api/orders/:id payload (all fields optional, id cannot be changed)
const UpdateOrderSchema = BaseOrderSchema.partial();

// 4. Lightweight summary returned in dashboard widgets
const OrderSummarySchema = OrderSchema.pick({
  id: true,
  status: true,
  amount: true,
  currency: true,
});

// 5. Require `notes` for enterprise orders
const EnterpriseOrderSchema = OrderSchema.required({ notes: true });
```

> **Note on `.merge()` vs `.extend()`**: Both combine object shapes, and if keys collide, the right-hand schema wins. In modern Zod (v3/v4), `.extend(OtherSchema.shape)` is often preferred over `.merge(OtherSchema)` because `.extend()` keeps TypeScript inference fast and works cleanly across Zod versions.

---

## Reusable Generic Schema Factories (`createPaginatedSchema<T>`)

Almost every REST API wraps list endpoints in a shared envelope (`{ items, page, pageSize, total }` or `{ data, meta }`). Instead of rewriting that wrapper for every resource, build a **generic schema factory**:

```ts
import { z } from 'zod';

export function createPaginatedSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    items: z.array(itemSchema),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(100),
    total: z.number().int().nonnegative(),
    hasNext: z.boolean(),
  });
}

// Reuse for any resource in your test suite!
const PaginatedOrdersSchema = createPaginatedSchema(OrderSummarySchema);
const PaginatedCustomersSchema = createPaginatedSchema(CustomerSchema);

type PaginatedOrders = z.infer<typeof PaginatedOrdersSchema>;
// {
//   items: { id: string; status: 'pending' | 'filled' | 'cancelled'; amount: number; currency: 'USD' | 'EUR' | 'GBP' }[];
//   page: number;
//   pageSize: number;
//   total: number;
//   hasNext: boolean;
// }
```

### Playwright + MSW Usage Example

```ts
import { test, expect } from '@playwright/test';

test('GET /api/orders returns a valid paginated envelope', async ({ request }) => {
  const res = await request.get('/api/orders?page=1&pageSize=20');
  expect(res.status()).toBe(200);

  const pageData = PaginatedOrdersSchema.parse(await res.json());
  expect(pageData.page).toBe(1);
  expect(pageData.items.length).toBeLessThanOrEqual(pageData.pageSize);
});
```

---

## Hands-on Exercise

Build a reusable API envelope factory `createApiEnvelopeSchema<T>` and compose a `TicketSchema` hierarchy:
1. `createApiEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T)` returns a strict object with:
   - `requestId`: UUID string
   - `timestamp`: ISO datetime string
   - `data`: `dataSchema`
2. Define `TicketSchema` with `id` (UUID), `title` (min 3 chars), `priority` (`'low' | 'medium' | 'high'`), `assigneeId` (UUID, optional), and `createdAt` (ISO datetime).
3. Derive:
   - `CreateTicketSchema` by omitting `id` and `createdAt`.
   - `UpdateTicketSchema` by making `CreateTicketSchema` partial.
   - `TicketEnvelopeSchema` using `createApiEnvelopeSchema(TicketSchema)`.
4. Write a Vitest suite verifying that `CreateTicketSchema` rejects `id` when `.strict()` is applied, `UpdateTicketSchema` accepts `{ priority: 'high' }`, and `TicketEnvelopeSchema` validates a full API response.

::: details Solution
```ts
import { describe, it, expect } from 'vitest';
import { z } from 'zod';

function createApiEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z
    .object({
      requestId: z.string().uuid(),
      timestamp: z.string().datetime(),
      data: dataSchema,
    })
    .strict();
}

const TicketSchema = z.object({
  id: z.string().uuid(),
  title: z.string().min(3),
  priority: z.enum(['low', 'medium', 'high']),
  assigneeId: z.string().uuid().optional(),
  createdAt: z.string().datetime(),
});

const CreateTicketSchema = TicketSchema.omit({ id: true, createdAt: true }).strict();
const UpdateTicketSchema = CreateTicketSchema.partial();
const TicketEnvelopeSchema = createApiEnvelopeSchema(TicketSchema);

describe('Composed Ticket Schemas', () => {
  it('validates a full ticket envelope', () => {
    const parsed = TicketEnvelopeSchema.parse({
      requestId: '550e8400-e29b-41d4-a716-446655440000',
      timestamp: '2026-03-10T12:00:00.000Z',
      data: {
        id: '550e8400-e29b-41d4-a716-446655440001',
        title: 'Fix flaky checkout test',
        priority: 'high',
        createdAt: '2026-03-10T11:55:00.000Z',
      },
    });
    expect(parsed.data.priority).toBe('high');
  });

  it('rejects server-generated id in CreateTicketSchema', () => {
    const res = CreateTicketSchema.safeParse({
      id: '550e8400-e29b-41d4-a716-446655440001',
      title: 'New bug',
      priority: 'low',
    });
    expect(res.success).toBe(false);
  });

  it('allows partial updates in UpdateTicketSchema', () => {
    expect(UpdateTicketSchema.parse({ priority: 'high' })).toEqual({ priority: 'high' });
  });
});
```
:::

---

## Sources & Further Reading

- [Zod Docs — Object Methods (`.extend`, `.pick`, `.omit`, `.partial`, `.merge`)](https://zod.dev/)
- [Total TypeScript — Zod Tutorial (Exercises 8–9)](https://www.totaltypescript.com/tutorials/zod)
- [Total TypeScript — Zod Tutorial GitHub Repo](https://github.com/total-typescript/zod-tutorial)

---

[← 2.3 Specific Allowed Types, Discriminated Unions & Strict Mode](./03-enums-discriminated-unions-strict) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 2.5 Transformations & Custom Refinements →](./05-transformations-and-refinements)
