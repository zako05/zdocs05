---
description: Master z.array(), z.tuple(), single-source-of-truth type inference with z.infer, z.input vs z.output, and handling optional, nullable, nullish, and default fields in API tests.
---

# 2.2 Arrays, `z.infer`, Optional & Default Values

Real-world API responses rarely contain only flat, always-present primitives. They contain lists of items, fixed-length coordinate or key-value tuples, optional fields that may be omitted, nullable database columns, and defaults for test configuration.

---

## Arrays & Tuples: `z.array()` and `z.tuple()`

### `z.array()`

Validates homogeneous arrays and supports length constraints such as `.nonempty()`, `.min(n)`, `.max(n)`, and `.length(n)`:

```ts
import { z } from 'zod';

const TagSchema = z.string().min(1);

const ProductSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  tags: z.array(TagSchema).min(1).max(10),
});

// Validating a list endpoint response: GET /api/products
const ProductListSchema = z.array(ProductSchema);
```

> **SDET Tip**: Use `.nonempty()` (or `.min(1)`) when testing seeded endpoints that must never return an empty array. Even better, `z.array(ItemSchema).nonempty()` narrows the TypeScript type to `[Item, ...Item[]]`, guaranteeing `items[0]` is defined even with `"noUncheckedIndexedAccess": true`.

### `z.tuple()`

Validates fixed-length arrays where **each index has its own specific type**—common in geospatial APIs, order books (`[price, quantity]`), or CSV/chart series:

```ts
// Order book level: [price, size]
const OrderBookLevelSchema = z.tuple([z.number().positive(), z.number().positive()]);

// Optional trailing rest elements
const LogEntrySchema = z.tuple([z.string().datetime(), z.string()]).rest(z.unknown());
```

---

## Single Source of Truth with `z.infer<typeof Schema>`

Never maintain a manual TypeScript `interface` alongside a Zod schema—they will inevitably drift apart. Instead, infer the static type directly from the schema:

```ts
import { z } from 'zod';

export const OrderSchema = z.object({
  id: z.string().uuid(),
  symbol: z.string(),
  quantity: z.number().positive(),
});

// Automatically stays in sync whenever OrderSchema changes
export type Order = z.infer<typeof OrderSchema>;
```

### `z.input<typeof Schema>` vs. `z.output<typeof Schema>`

Whenever a schema uses `.default()` or `.transform()`, the **input** type (what you pass into `.parse()`) differs from the **output** type (what `.parse()` returns):

- `z.infer<typeof Schema>` is an alias for `z.output<typeof Schema>`.
- `z.input<typeof Schema>` represents the raw accepted input before defaults/transforms run.

```ts
const TestUserInputSchema = z.object({
  email: z.string().email(),
  role: z.string().default('viewer'),
  retries: z.number().int().default(2),
});

type RawTestUser = z.input<typeof TestUserInputSchema>;
// { email: string; role?: string | undefined; retries?: number | undefined }

type ParsedTestUser = z.output<typeof TestUserInputSchema>;
// { email: string; role: string; retries: number } (same as z.infer<typeof TestUserInputSchema>)
```

This distinction is gold when writing **Playwright test data factories**: your factory parameter accepts `RawTestUser` (so callers only pass `email`), while your test receives `ParsedTestUser` (where `role` and `retries` are guaranteed to be present).

---

## Optional, Nullable, Nullish & Default Values

APIs represent "missing data" in different ways. Choosing the exact right Zod modifier prevents false positives in contract tests:

| Modifier | Accepts `undefined` (or omitted key)? | Accepts `null`? | Output Type | Typical API / SDET Use Case |
| :--- | :---: | :---: | :--- | :--- |
| `z.string()` | No | No | `string` | Required field |
| `z.string().optional()` | Yes | No | `string \| undefined` | Omitted JSON key (e.g., `discountCode` not sent) |
| `z.string().nullable()` | No | Yes | `string \| null` | SQL `NULL` column always present in JSON (`"deletedAt": null`) |
| `z.string().nullish()` | Yes | Yes | `string \| null \| undefined` | Legacy APIs that inconsistently omit keys or send `null` |
| `z.string().default('en')` | Yes (replaced with `'en'`) | No | `string` | Test config / fixture factories with fallback values |

```ts
import { z } from 'zod';

const ProfileSchema = z.object({
  id: z.string().uuid(),
  // Always present in JSON, but may be null for active users
  deletedAt: z.string().datetime().nullable(),
  // May be omitted completely from the JSON payload
  referralCode: z.string().optional(),
  // Legacy field that could be missing OR null
  middleName: z.string().nullish(),
  // Falls back to 'UTC' if omitted or undefined
  timezone: z.string().default('UTC'),
});
```

### Common Pitfall: `.default()` Only Triggers on `undefined`, Not `null`

If an API returns `{ timezone: null }`, `z.string().default('UTC')` will **fail validation** because `null` is not `undefined`. If you truly want `null` to fall back to a default, combine `.nullish()` with `.transform((v) => v ?? 'UTC')` (covered in [Topic 2.5](./05-transformations-and-refinements)).

---

## Practical SDET Example: Typed Fixture Factory + MSW Contract

```ts
import { z } from 'zod';

const FeatureFlagSchema = z.object({
  key: z.string().min(1),
  enabled: z.boolean().default(false),
  rolloutPercent: z.number().int().min(0).max(100).default(0),
  description: z.string().nullable().default(null),
});

type FeatureFlagInput = z.input<typeof FeatureFlagSchema>;
type FeatureFlag = z.infer<typeof FeatureFlagSchema>;

export function buildFeatureFlag(overrides: FeatureFlagInput): FeatureFlag {
  // Validates overrides AND applies defaults in one step
  return FeatureFlagSchema.parse(overrides);
}

// Callers only need to specify the required `key`:
const flag = buildFeatureFlag({ key: 'dark-mode' });
// -> { key: 'dark-mode', enabled: false, rolloutPercent: 0, description: null }
```

---

## Hands-on Exercise

Create a schema and test data factory for a `TestRunConfigSchema`:
1. `baseUrl`: valid URL string (required)
2. `browsers`: non-empty array of strings, defaulting to `['chromium']`
3. `viewport`: tuple of `[width, height]` (both positive integers), defaulting to `[1280, 720]`
4. `proxyUrl`: nullable URL string, defaulting to `null`
5. `ciBuildId`: optional string
6. Export `TestRunConfigInput` (`z.input`) and `TestRunConfig` (`z.output`) and write a `createConfig(input: TestRunConfigInput): TestRunConfig` function.
7. Verify with Vitest that passing `{ baseUrl: 'https://staging.example.com' }` fills all defaults, and that passing an empty `browsers: []` or invalid `viewport: [1280]` fails.

::: details Solution
```ts
import { describe, it, expect } from 'vitest';
import { z } from 'zod';

const TestRunConfigSchema = z.object({
  baseUrl: z.string().url(),
  browsers: z.array(z.string().min(1)).nonempty().default(['chromium']),
  viewport: z.tuple([z.number().int().positive(), z.number().int().positive()]).default([1280, 720]),
  proxyUrl: z.string().url().nullable().default(null),
  ciBuildId: z.string().optional(),
});

type TestRunConfigInput = z.input<typeof TestRunConfigSchema>;
type TestRunConfig = z.output<typeof TestRunConfigSchema>;

function createConfig(input: TestRunConfigInput): TestRunConfig {
  return TestRunConfigSchema.parse(input);
}

describe('TestRunConfigSchema', () => {
  it('applies defaults for minimal input', () => {
    const config = createConfig({ baseUrl: 'https://staging.example.com' });
    expect(config).toEqual({
      baseUrl: 'https://staging.example.com',
      browsers: ['chromium'],
      viewport: [1280, 720],
      proxyUrl: null,
      ciBuildId: undefined,
    });
  });

  it('rejects empty browsers array and malformed viewport tuple', () => {
    const result = TestRunConfigSchema.safeParse({
      baseUrl: 'https://staging.example.com',
      browsers: [],
      viewport: [1280],
    });
    expect(result.success).toBe(false);
  });
});
```
:::

---

## Sources & Further Reading

- [Zod Docs — Arrays, Tuples, Optionals & Defaults](https://zod.dev/)
- [Total TypeScript — Zod Tutorial (Exercises 3–6)](https://www.totaltypescript.com/tutorials/zod)
- [Total TypeScript — Zod Tutorial GitHub Repo](https://github.com/total-typescript/zod-tutorial)

---

[← 2.1 Runtime Type Checking & Object Schemas](./01-runtime-checking-and-objects) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 2.3 Specific Allowed Types, Discriminated Unions & Strict Mode →](./03-enums-discriminated-unions-strict)
