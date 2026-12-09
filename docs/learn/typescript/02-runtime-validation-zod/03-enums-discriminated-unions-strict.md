---
description: Validate closed sets of values with z.enum and z.literal, model WebSocket and JSON-RPC messages with z.discriminatedUnion, and catch leaked API fields using .strict() vs .strip() vs .passthrough().
---

# 2.3 Specific Allowed Types, Discriminated Unions & Strict Mode

Validating that `status` is a `string` is too loose—what if the backend starts returning `"PENDING"` instead of `"pending"`, or introduces a brand-new status your UI doesn't handle? And what if a backend deploy accidentally leaks an internal `passwordHash` or `debugSql` property into a public JSON response?

This topic covers constraining exact values, modeling polymorphic event streams, and controlling unknown object keys.

---

## Exact Allowed Values: `z.enum()` and `z.literal()`

### `z.enum()`

Use `z.enum([...])` for a closed set of string literals:

```ts
import { z } from 'zod';

const OrderStatusSchema = z.enum(['pending', 'filled', 'cancelled']);
type OrderStatus = z.infer<typeof OrderStatusSchema>;
// 'pending' | 'filled' | 'cancelled'

// Access the allowed values array at runtime (handy for parameterized tests!)
OrderStatusSchema.options; // readonly ['pending', 'filled', 'cancelled']
```

> **Tip**: If you already have an `as const` tuple in your codebase (`const ROLES = ['admin', 'qa', 'viewer'] as const`), pass it straight into `z.enum(ROLES)`.

### `z.literal()`

Use `z.literal(value)` when a field must match **one exact value** (string, number, or boolean)—ideal for protocol versions, JSON-RPC envelopes, or discriminated union tags:

```ts
const JsonRpcVersionSchema = z.literal('2.0');
const SuccessFlagSchema = z.literal(true);
```

---

## `z.union()` vs. `z.discriminatedUnion()`

### `z.union()`

Matches if **any** member schema succeeds, trying them sequentially:

```ts
const IdSchema = z.union([z.string().uuid(), z.number().int().positive()]);
```

For simple primitives `z.union()` is great, but for **objects with a shared tag field** (like WebSocket messages, Redux actions, or API response envelopes), `z.union()` has two drawbacks:
1. It checks branches linearly until one succeeds.
2. When validation fails, it returns a noisy `invalid_union` error containing errors from *every* branch.

### `z.discriminatedUnion()`

`z.discriminatedUnion('type', [...])` inspects the discriminator key (`'type'`, `'event'`, `'status'`, etc.) in **O(1)** time and validates only the matching branch—producing crisp, pinpoint error messages.

```ts
import { z } from 'zod';

const OrderCreatedEvent = z.object({
  type: z.literal('order.created'),
  orderId: z.string().uuid(),
  amount: z.number().positive(),
});

const OrderCancelledEvent = z.object({
  type: z.literal('order.cancelled'),
  orderId: z.string().uuid(),
  reason: z.enum(['user_request', 'timeout', 'insufficient_funds']),
});

const HeartbeatEvent = z.object({
  type: z.literal('heartbeat'),
  ts: z.number().int(),
});

export const WsEventSchema = z.discriminatedUnion('type', [
  OrderCreatedEvent,
  OrderCancelledEvent,
  HeartbeatEvent,
]);

export type WsEvent = z.infer<typeof WsEventSchema>;
```

### Playwright WebSocket Contract Validation Example

```ts
import { test, expect } from '@playwright/test';
import { WsEventSchema, type WsEvent } from '../schemas/ws-events';

test('WebSocket stream emits valid contract frames', async ({ page }) => {
  const events: WsEvent[] = [];

  page.on('websocket', (ws) => {
    ws.on('framereceived', ({ payload }) => {
      if (typeof payload !== 'string') return;
      // Throws immediately if any frame drifts from the protocol
      const event = WsEventSchema.parse(JSON.parse(payload));
      events.push(event);
    });
  });

  await page.goto('/trading');
  await expect.poll(() => events.some((e) => e.type === 'order.created')).toBe(true);

  // Full TypeScript narrowing on the discriminated union!
  for (const event of events) {
    if (event.type === 'order.cancelled') {
      expect(event.reason).toBeDefined();
    }
  }
});
```

---

## Unknown Keys: `.strip()` vs. `.strict()` vs. `.passthrough()`

What happens when an API returns **extra keys** that are not declared in your `z.object()`?

| Mode | Behavior on Unknown Keys | SDET Use Case |
| :--- | :--- | :--- |
| **Default (`.strip()`)** | Silently removes unknown keys from the parsed output | Tolerant consumer tests that only care about a subset of fields |
| **`.strict()` / `z.strictObject()`** | **Fails validation** (`unrecognized_keys`) if any extra key is present | **Strict contract & security tests** — catches leaked PII, debug fields, or undocumented API changes |
| **`.passthrough()`** | Preserves unknown keys in the parsed output | Forwarding/proxying payloads (e.g., webhook envelopes with custom metadata) |

```ts
import { z } from 'zod';

const BaseUser = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
});

const payloadWithLeak = {
  id: '550e8400-e29b-41d4-a716-446655440000',
  email: 'qa@example.com',
  passwordHash: '$2b$10$secret', // Leaked internal column!
};

// Default (.strip()): passes and strips `passwordHash` — MISSES the leak!
BaseUser.parse(payloadWithLeak);

// .strict() / z.strictObject(): FAILS with Unrecognized key(s) in object: 'passwordHash'
const StrictUser = BaseUser.strict();
StrictUser.safeParse(payloadWithLeak); // { success: false, error: ... }

// .passthrough(): passes and keeps `passwordHash` intact
BaseUser.passthrough().parse(payloadWithLeak);
```

> **Note on Zod v3 & v4**: Both `z.object({ ... }).strict()` and `z.strictObject({ ... })` enforce strict key checking. `z.strictObject({ ... })` is especially readable when authoring strict-by-default API contract suites.

---

## Hands-on Exercise

Model a **JSON-RPC 2.0 response** schema (`JsonRpcResponseSchema`) using `z.literal()`, `z.strictObject()` (or `.strict()`), and `z.union()` / `z.discriminatedUnion()`:
- Every response has `jsonrpc: '2.0'` and `id: string | number`.
- A **success response** has `status: 'ok'` and `result: unknown` (no `error` key allowed).
- An **error response** has `status: 'error'` and `error: { code: integer, message: string }` (strict object).
- Write Vitest tests confirming:
  1. Valid success and error responses parse cleanly.
  2. A response with `jsonrpc: '1.0'` fails.
  3. An error response with an extra leaked key `stackTrace: '...'` inside `error` fails because of strict mode.

::: details Solution
```ts
import { describe, it, expect } from 'vitest';
import { z } from 'zod';

const RpcIdSchema = z.union([z.string(), z.number().int()]);

const RpcSuccessSchema = z
  .object({
    jsonrpc: z.literal('2.0'),
    id: RpcIdSchema,
    status: z.literal('ok'),
    result: z.unknown(),
  })
  .strict();

const RpcErrorSchema = z
  .object({
    jsonrpc: z.literal('2.0'),
    id: RpcIdSchema,
    status: z.literal('error'),
    error: z
      .object({
        code: z.number().int(),
        message: z.string().min(1),
      })
      .strict(),
  })
  .strict();

const JsonRpcResponseSchema = z.discriminatedUnion('status', [
  RpcSuccessSchema,
  RpcErrorSchema,
]);

describe('JsonRpcResponseSchema', () => {
  it('parses valid success and error responses', () => {
    expect(
      JsonRpcResponseSchema.parse({
        jsonrpc: '2.0',
        id: 1,
        status: 'ok',
        result: { blockNumber: '0x10' },
      }).status,
    ).toBe('ok');

    expect(
      JsonRpcResponseSchema.parse({
        jsonrpc: '2.0',
        id: 'req-9',
        status: 'error',
        error: { code: -32601, message: 'Method not found' },
      }).status,
    ).toBe('error');
  });

  it('rejects wrong jsonrpc version', () => {
    const res = JsonRpcResponseSchema.safeParse({
      jsonrpc: '1.0',
      id: 1,
      status: 'ok',
      result: null,
    });
    expect(res.success).toBe(false);
  });

  it('rejects leaked stackTrace inside error object', () => {
    const res = JsonRpcResponseSchema.safeParse({
      jsonrpc: '2.0',
      id: 2,
      status: 'error',
      error: {
        code: -32000,
        message: 'Internal error',
        stackTrace: 'Error: secret...',
      },
    });
    expect(res.success).toBe(false);
  });
});
```
:::

---

## Sources & Further Reading

- [Zod Docs — Enums, Literals, Discriminated Unions & Strict Objects](https://zod.dev/)
- [Total TypeScript — Zod Tutorial (Exercise 7: Unions & Enums)](https://www.totaltypescript.com/tutorials/zod)
- [Playwright — WebSocket API](https://playwright.dev/docs/api/class-websocket)
- [ZDocs05 Companion Note: Zod & Valibot](/notes/typescript/zod-and-valibot)

---

[← 2.2 Arrays, `z.infer`, Optional & Default Values](./02-arrays-infer-optional-defaults) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 2.4 Complex & Composed Schemas →](./04-complex-and-composed-schemas)
