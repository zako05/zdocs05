---
description: Learn why TypeScript types vanish at runtime, how to validate primitives and objects with Zod, and how to use .parse(), .safeParse(), and ZodError in Playwright and Vitest.
---

# 2.1 Runtime Type Checking & Object Schemas

## Why TypeScript Alone Is Not Enough at Runtime

TypeScript is a **compile-time** static type checker. When Playwright, Vitest, or Node runs your `.ts` files, the transpiler strips every `interface`, `type`, and `as` annotation away, leaving plain JavaScript behind.

That means any data entering your test from the outside world—REST responses, GraphQL payloads, WebSocket frames, `process.env`, or fixture JSON files—is completely unchecked at runtime:

```ts
interface User {
  id: string;
  email: string;
  age: number;
}

// ❌ Dangerous: `as User` tells the compiler to trust you, with ZERO runtime check!
const user = (await response.json()) as User;
console.log(user.email.toLowerCase());
// If the API returned `{ id: 42, email: null }`, this crashes with:
// TypeError: Cannot read properties of null (reading 'toLowerCase')
```

**Zod** solves this by letting you define runtime schemas that actually inspect incoming values and fail fast with structured, field-level error reports.

---

## Primitive Schemas & Built-In Refinements

Every Zod schema starts from primitive builders (`z.string()`, `z.number()`, `z.boolean()`, `z.date()`, `z.bigint()`, `z.undefined()`, `z.null()`) that can be chained with built-in constraints:

```ts
import { z } from 'zod';

// String schemas & common API format checks
const UserIdSchema = z.string().uuid();
const EmailSchema = z.string().email();
const AvatarUrlSchema = z.string().url();
const TimestampSchema = z.string().datetime(); // ISO 8601 UTC timestamp
const UsernameSchema = z.string().min(3).max(24).regex(/^[a-z0-9_]+$/);

// Number schemas & numeric constraints
const PortSchema = z.number().int().min(1).max(65535);
const PriceSchema = z.number().positive();       // > 0
const RetryCountSchema = z.number().nonnegative().int(); // >= 0
```

> **SDET Tip**: Add format checks like `.uuid()`, `.email()`, `.url()`, and `.datetime()` to your API contract schemas. A plain `z.string()` will happily accept `""` or `"not-a-date"`, missing subtle backend serialization bugs.

---

## Defining Object Schemas with `z.object()`

In API testing, most payloads are JSON objects. You model them with `z.object({ ... })`:

```ts
import { z } from 'zod';

const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  age: z.number().int().min(18),
  isActive: z.boolean(),
  createdAt: z.string().datetime(),
});
```

Every key inside `z.object()` is **required** by default. If a key is missing, `undefined`, or the wrong type, validation fails.

---

## `.parse()` vs. `.safeParse()`

Zod gives you two primary ways to execute a schema against unknown runtime data:

### 1. `.parse(data)` — Throw on Failure

Returns the validated, typed data on success; throws a `ZodError` on failure.

**Best for**: Positive Playwright API contract tests where any schema violation should immediately fail the test.

```ts
import { test, expect } from '@playwright/test';
import { z } from 'zod';

const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  isActive: z.boolean(),
});

test('GET /api/users/me adheres to UserSchema', async ({ request }) => {
  const res = await request.get('/api/users/me');
  expect(res.status()).toBe(200);

  // Immediately fails the test with a detailed diff if the contract breaks
  const user = UserSchema.parse(await res.json());

  // `user` is now safely typed as { id: string; email: string; isActive: boolean }
  expect(user.isActive).toBe(true);
});
```

### 2. `.safeParse(data)` — Return a Discriminated Result Object

Never throws. Instead, it returns `{ success: true, data }` or `{ success: false, error }`.

**Best for**: Negative tests, custom Playwright/Vitest matchers, or logging rich diagnostics before failing.

```ts
import { describe, it, expect } from 'vitest';
import { z } from 'zod';

const UserSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  age: z.number().int().positive(),
});

describe('UserSchema negative contract checks', () => {
  it('rejects invalid email and negative age', () => {
    const result = UserSchema.safeParse({
      id: 'not-a-uuid',
      email: 'broken-email',
      age: -5,
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((issue) => issue.path.join('.'));
      expect(paths).toEqual(['id', 'email', 'age']);
    }
  });
});
```

---

## Reading `ZodError` Issues in Playwright & Vitest

When validation fails, `ZodError` exposes an `issues` array where each issue contains:
- `path`: Array of keys/indices pointing to the exact failing field (e.g., `['items', 2, 'price']`)
- `code`: Machine-readable error code (e.g., `'invalid_type'`, `'invalid_string'`, `'too_small'`)
- `message`: Human-readable description

Formatting `ZodError` into a concise helper makes CI logs dramatically easier to read than raw JSON dumps:

```ts
import { ZodError } from 'zod';

export function formatZodError(error: ZodError): string {
  return error.issues
    .map((issue) => {
      const path = issue.path.length > 0 ? issue.path.join('.') : '<root>';
      return `  • ${path}: ${issue.message} (${issue.code})`;
    })
    .join('\n');
}
```

Example output in a Playwright failure report:

```text
API contract violation on GET /api/orders/42:
  • id: Invalid uuid (invalid_string)
  • amount: Number must be greater than 0 (too_small)
  • customer.email: Invalid email (invalid_string)
```

---

## Hands-on Exercise

Write a Vitest test file `env-and-health.test.ts` that:
1. Defines a `HealthResponseSchema` with:
   - `service`: non-empty string
   - `status`: string
   - `uptimeSeconds`: non-negative integer
   - `checkedAt`: ISO datetime string
   - `databaseConnected`: boolean
2. Writes a helper `assertValidHealth(payload: unknown)` that uses `.safeParse()` and throws a custom `Error` formatted with `path: message` for every issue if validation fails.
3. Tests both a valid health payload (returns parsed object) and a broken payload (throws an error mentioning every broken field path).

::: details Solution
```ts
import { describe, it, expect } from 'vitest';
import { z } from 'zod';

const HealthResponseSchema = z.object({
  service: z.string().min(1),
  status: z.string(),
  uptimeSeconds: z.number().int().nonnegative(),
  checkedAt: z.string().datetime(),
  databaseConnected: z.boolean(),
});

function assertValidHealth(payload: unknown) {
  const result = HealthResponseSchema.safeParse(payload);
  if (!result.success) {
    const details = result.error.issues
      .map((i) => `${i.path.join('.') || '<root>'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid /health contract: ${details}`);
  }
  return result.data;
}

describe('HealthResponseSchema', () => {
  it('accepts a valid health payload', () => {
    const payload = {
      service: 'billing-api',
      status: 'ok',
      uptimeSeconds: 4200,
      checkedAt: '2026-03-10T12:00:00.000Z',
      databaseConnected: true,
    };

    const parsed = assertValidHealth(payload);
    expect(parsed.service).toBe('billing-api');
  });

  it('throws a formatted error with all failing paths', () => {
    const broken = {
      service: '',
      status: 'ok',
      uptimeSeconds: -1.5,
      checkedAt: 'yesterday',
      databaseConnected: 'yes',
    };

    expect(() => assertValidHealth(broken)).toThrowError(/service:.*uptimeSeconds:.*checkedAt:.*databaseConnected:/);
  });
});
```
:::

---

## Sources & Further Reading

- [Zod Official Documentation — Basic Usage & Primitives](https://zod.dev/)
- [Total TypeScript — Zod Tutorial (Exercises 1–2)](https://www.totaltypescript.com/tutorials/zod)
- [Total TypeScript — Zod Tutorial GitHub Repo](https://github.com/total-typescript/zod-tutorial)
- [Playwright — API Testing Guide](https://playwright.dev/docs/api-testing)

---

[← Section 2 Overview](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 2.2 Arrays, `z.infer`, Optional & Default Values →](./02-arrays-infer-optional-defaults)
