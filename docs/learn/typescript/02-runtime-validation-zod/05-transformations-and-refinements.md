---
description: Transform incoming data with .transform(), z.coerce, and .pipe(), and enforce cross-field API invariants and async checks with .refine() and .superRefine().
---

# 2.5 Transformations & Custom Refinements

Sometimes checking the *shape* of a payload isn't enough. You also need to:
- **Coerce** string environment variables (`process.env.PORT`) or ISO timestamps into numbers and `Date` objects.
- **Transform** raw API data into a normalized shape for assertions.
- **Enforce business invariants** across multiple fields (e.g., `endDate > startDate`, `items.length <= pageSize`, or `discountPrice < regularPrice`).

---

## Coercion with `z.coerce`

`z.coerce` converts input values using JavaScript's built-in constructors (`String()`, `Number()`, `Boolean()`, `Date()`) **before** running validation rules.

This is the cleanest way to validate `process.env` in Playwright configs or query parameters in API tests:

```ts
import { z } from 'zod';

const EnvSchema = z.object({
  BASE_URL: z.string().url(),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  WORKERS: z.coerce.number().int().positive().default(4),
  // Note: avoid z.coerce.boolean() for env vars because Boolean("false") === true!
  CI: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
});

export const env = EnvSchema.parse(process.env);
```

> **Classic Gotcha**: Never use `z.coerce.boolean()` on string env vars! In JavaScript, `Boolean("false")` evaluates to `true` because `"false"` is a non-empty string. Use `z.enum(['true', 'false']).transform((v) => v === 'true')` instead.

---

## `.transform()` and `.pipe()`

### `.transform()`

Runs **after** validation succeeds and lets you return any derived value (even a different type):

```ts
const IsoToDateSchema = z
  .string()
  .datetime()
  .transform((iso) => new Date(iso));

// z.input<typeof IsoToDateSchema>  -> string
// z.output<typeof IsoToDateSchema> -> Date
```

### `.pipe()`

Chains the **output** of one schema into the **input** of another schema so you can validate the transformed value as well:

```ts
// Parse a JSON-encoded string header or query param, then validate its parsed number
const NumericHeaderSchema = z
  .string()
  .transform((val) => Number(val.trim()))
  .pipe(z.number().int().positive());

NumericHeaderSchema.parse(' 42 '); // 42
NumericHeaderSchema.safeParse('abc'); // { success: false, ... } (NaN rejected by .pipe)
```

---

## Custom Validation: `.refine()` vs. `.superRefine()`

### `.refine()` — Single Boolean Predicate

Use `.refine(predicate, options)` when you have one custom rule to verify:

```ts
const DateRangeSchema = z
  .object({
    startDate: z.coerce.date(),
    endDate: z.coerce.date(),
  })
  .refine((data) => data.endDate > data.startDate, {
    message: 'endDate must be strictly after startDate',
    path: ['endDate'], // attaches the error directly to `endDate`
  });
```

### `.superRefine()` — Multiple Issues & Conditional Cross-Field Invariants

Use `.superRefine((val, ctx) => ...)` when a single object has **multiple interdependent rules** and you want to report every violation at once with exact paths:

```ts
import { z } from 'zod';

const OrderContractSchema = z
  .object({
    id: z.string().uuid(),
    status: z.enum(['pending', 'filled', 'cancelled']),
    createdAt: z.coerce.date(),
    cancelledAt: z.coerce.date().nullable(),
    subtotal: z.number().nonnegative(),
    tax: z.number().nonnegative(),
    total: z.number().nonnegative(),
  })
  .superRefine((order, ctx) => {
    // Rule 1: cancelledAt must be present iff status === 'cancelled'
    if (order.status === 'cancelled' && order.cancelledAt === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cancelledAt'],
        message: 'cancelledAt is required when status is "cancelled"',
      });
    }

    if (order.status !== 'cancelled' && order.cancelledAt !== null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cancelledAt'],
        message: 'cancelledAt must be null unless status is "cancelled"',
      });
    }

    // Rule 2: cancelledAt cannot predate createdAt
    if (order.cancelledAt && order.cancelledAt < order.createdAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['cancelledAt'],
        message: 'cancelledAt cannot be earlier than createdAt',
      });
    }

    // Rule 3: financial invariant (rounded to cents)
    const expectedTotal = Math.round((order.subtotal + order.tax) * 100) / 100;
    if (Math.abs(order.total - expectedTotal) > 0.001) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['total'],
        message: `total (${order.total}) must equal subtotal + tax (${expectedTotal})`,
      });
    }
  });
```

---

## Async Refinements & `.parseAsync()`

If a refinement needs to perform an asynchronous check (for example, checking that a returned `imageUrl` responds with HTTP `200`, or verifying a foreign key against another endpoint), make the `.refine()` callback `async` and execute the schema with **`.parseAsync()`** or **`.safeParseAsync()`**:

```ts
const ReachableAssetSchema = z.object({
  id: z.string().uuid(),
  url: z
    .string()
    .url()
    .refine(async (url) => {
      const res = await fetch(url, { method: 'HEAD' });
      return res.ok;
    }, 'Asset URL must respond with HTTP 2xx'),
});

// Must use parseAsync / safeParseAsync — calling .parse() throws an error!
const asset = await ReachableAssetSchema.parseAsync(payload);
```

---

## Hands-on Exercise

Write a Vitest test suite for a `PaginatedResponseSchema` and a `DiscountCouponSchema`:
1. `DiscountCouponSchema` has:
   - `code`: string trimmed and uppercased via `.transform()` (must be at least 4 chars **after** trimming — use `.pipe()`!).
   - `type`: `'percent' | 'fixed'`
   - `value`: positive number
   - `startsAt`: `z.coerce.date()`
   - `expiresAt`: `z.coerce.date()`
2. Add `.superRefine()` rules:
   - If `type === 'percent'`, `value` must be `<= 100`.
   - `expiresAt` must be strictly after `startsAt`.
3. Verify in Vitest:
   - `'  save20  '` transforms to `'SAVE20'`.
   - `'  ab  '` fails because its trimmed length is `< 4`.
   - `type: 'percent'` with `value: 150` AND `expiresAt <= startsAt` reports **both** issues in a single `.safeParse()` call.

::: details Solution
```ts
import { describe, it, expect } from 'vitest';
import { z } from 'zod';

const DiscountCouponSchema = z
  .object({
    code: z
      .string()
      .transform((s) => s.trim().toUpperCase())
      .pipe(z.string().min(4)),
    type: z.enum(['percent', 'fixed']),
    value: z.number().positive(),
    startsAt: z.coerce.date(),
    expiresAt: z.coerce.date(),
  })
  .superRefine((coupon, ctx) => {
    if (coupon.type === 'percent' && coupon.value > 100) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['value'],
        message: 'Percentage discount cannot exceed 100',
      });
    }
    if (coupon.expiresAt <= coupon.startsAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['expiresAt'],
        message: 'expiresAt must be after startsAt',
      });
    }
  });

describe('DiscountCouponSchema', () => {
  it('trims and uppercases valid coupon codes', () => {
    const parsed = DiscountCouponSchema.parse({
      code: '  save20  ',
      type: 'percent',
      value: 20,
      startsAt: '2026-03-01T00:00:00.000Z',
      expiresAt: '2026-04-01T00:00:00.000Z',
    });

    expect(parsed.code).toBe('SAVE20');
    expect(parsed.startsAt).toBeInstanceOf(Date);
  });

  it('rejects codes that are too short after trimming', () => {
    const res = DiscountCouponSchema.safeParse({
      code: '  ab  ',
      type: 'fixed',
      value: 10,
      startsAt: '2026-03-01T00:00:00.000Z',
      expiresAt: '2026-04-01T00:00:00.000Z',
    });
    expect(res.success).toBe(false);
  });

  it('reports both cross-field violations in one pass', () => {
    const res = DiscountCouponSchema.safeParse({
      code: 'MEGA150',
      type: 'percent',
      value: 150,
      startsAt: '2026-04-01T00:00:00.000Z',
      expiresAt: '2026-03-01T00:00:00.000Z',
    });

    expect(res.success).toBe(false);
    if (!res.success) {
      const paths = res.error.issues.map((i) => i.path.join('.'));
      expect(paths).toEqual(['value', 'expiresAt']);
    }
  });
});
```
:::

---

## Sources & Further Reading

- [Zod Docs — Coercion, `.transform()`, `.pipe()`, `.refine()`, `.superRefine()`](https://zod.dev/)
- [Total TypeScript — Zod Tutorial (Exercise 10: Transformations & Refinements)](https://www.totaltypescript.com/tutorials/zod)
- [Total TypeScript — Zod Tutorial GitHub Repo](https://github.com/total-typescript/zod-tutorial)
- [Playwright — API Testing Guide](https://playwright.dev/docs/api-testing)

---

[← 2.4 Complex & Composed Schemas](./04-complex-and-composed-schemas) · [Topic Tests & Q&A](./tests-and-qa) · [Back to Section 2 Capstone →](./#section-2-capstone-project-playwright-zod-api-websocket-contract-testing-suite)
