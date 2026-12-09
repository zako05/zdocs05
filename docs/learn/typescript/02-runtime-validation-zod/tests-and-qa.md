---
description: Topic tests, interview Q&A, and short coding drills covering all 5 topics of Section 2 (Runtime Validation & API Contract Testing with Zod).
---

# Section 2: Topic Tests & Q&A

Test your retention of every topic in [Section 2: Runtime Validation & API Contract Testing (Zod)](./) before building the Capstone Project. Try answering each question or writing the snippet on paper/in your editor before expanding the solution.

---

## 2.1 Runtime Type Checking & Object Schemas

### Q1. Why does `(await response.json()) as User` fail as an API contract test?

::: details Answer
TypeScript type assertions (`as User`) exist **only at compile time** and are completely erased when transpiled to JavaScript. No runtime validation occurs—if the backend returns `null`, renames a field, or sends a string instead of a number, the assertion silently succeeds and your test either passes falsely or crashes later with an unhelpful `TypeError`.
:::

### Q2. When should you use `.parse()` vs. `.safeParse()` in a Playwright/Vitest test suite?

::: details Answer
- Use **`.parse()`** in standard positive contract tests where a schema violation should immediately fail the test and print the `ZodError`.
- Use **`.safeParse()`** when writing negative tests (asserting malformed payloads are rejected), building custom Playwright/Vitest matchers (`expect.extend`), or formatting custom diagnostic error messages before throwing.
:::

### Drill 2.1: Extract Failing Field Paths

Write a one-line expression that takes a failed `SafeParseError` (`result.error`) and returns an array of dot-joined field paths (e.g. `['customer.email', 'items.0.price']`).

::: details Solution
```ts
const failingPaths = result.error.issues.map((issue) => issue.path.join('.'));
```
:::

---

## 2.2 Arrays, `z.infer`, Optional & Default Values

### Q1. What is the difference between `z.input<typeof Schema>` and `z.output<typeof Schema>` (and which one is `z.infer`)?

::: details Answer
- `z.input<typeof Schema>` is the type accepted **before** `.default()` values and `.transform()` functions run.
- `z.output<typeof Schema>` is the type returned **after** parsing, defaults, and transforms complete.
- `z.infer<typeof Schema>` is an alias for `z.output<typeof Schema>`.
- In SDET test data factories, you type the factory parameter with `z.input<typeof Schema>` (so optional/defaulted fields can be omitted) and the return value with `z.output<typeof Schema>`.
:::

### Q2. What happens when `z.string().default('UTC')` receives `{ timezone: null }` from a backend API?

::: details Answer
**Validation fails.** `.default()` only substitutes the fallback value when the input is `undefined` (or the key is omitted). To accept `null` as well, you need `.nullable()` or `.nullish()` (and `.transform((v) => v ?? 'UTC')` if you want `null` normalized to `'UTC'`).
:::

### Drill 2.2: Non-Empty Array + Tuple Schema

Define a Zod schema for a candlestick chart response `{ symbol: string; candles: [timestamp, open, close][] }` where `candles` must contain at least one element, and export its inferred TypeScript type.

::: details Solution
```ts
import { z } from 'zod';

const CandleSchema = z.tuple([z.number().int(), z.number().positive(), z.number().positive()]);

const ChartResponseSchema = z.object({
  symbol: z.string().min(1),
  candles: z.array(CandleSchema).nonempty(),
});

type ChartResponse = z.infer<typeof ChartResponseSchema>;
```
:::

---

## 2.3 Specific Allowed Types, Discriminated Unions & Strict Mode

### Q1. Why is `z.discriminatedUnion('type', [...])` preferred over `z.union([...])` for WebSocket and API event payloads?

::: details Answer
1. **Performance**: `z.discriminatedUnion` looks up the matching branch in O(1) time using the discriminator key instead of trying every union member sequentially.
2. **Error quality**: When a payload fails validation, `z.discriminatedUnion` reports the exact field error for the matched event type instead of dumping a noisy `invalid_union` error across all branches.
:::

### Q2. How do `.strip()`, `.strict()`, and `.passthrough()` differ when an API returns an undocumented `internalDebugId` field?

::: details Answer
- **`.strip()`** (Zod's default): Silently removes `internalDebugId` and passes validation—meaning your test misses the leaked field.
- **`.strict()` / `z.strictObject()`**: Fails validation with an `unrecognized_keys` error—ideal for catching accidental PII or internal field leaks.
- **`.passthrough()`**: Passes validation and keeps `internalDebugId` on the returned object.
:::

### Drill 2.3: Strict Discriminated Union

Create a strict discriminated union `AuthEventSchema` on `'kind'` with two variants:
- `kind: 'login_success'`, `userId: uuid`
- `kind: 'login_failed'`, `reason: 'invalid_password' | 'account_locked'`

::: details Solution
```ts
import { z } from 'zod';

const AuthEventSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('login_success'), userId: z.string().uuid() }).strict(),
  z
    .object({
      kind: z.literal('login_failed'),
      reason: z.enum(['invalid_password', 'account_locked']),
    })
    .strict(),
]);
```
:::

---

## 2.4 Complex & Composed Schemas

### Q1. How do you derive `CreateUserSchema` and `PatchUserSchema` from a single `UserSchema` without duplicating field definitions?

::: details Answer
Use `.omit()` to remove server-generated fields (`id`, `createdAt`, `updatedAt`) for `CreateUserSchema`, and chain `.partial()` onto `CreateUserSchema` to create `PatchUserSchema`:

```ts
const CreateUserSchema = UserSchema.omit({ id: true, createdAt: true });
const PatchUserSchema = CreateUserSchema.partial();
```
:::

### Q2. Why must a generic schema factory constrain its type parameter with `T extends z.ZodTypeAny`?

::: details Answer
Without `extends z.ZodTypeAny`, TypeScript does not know that `itemSchema` is a valid Zod schema, so `z.array(itemSchema)` will fail to type-check and `z.infer<ReturnType<...>>` will lose the inner item type.
:::

### Drill 2.4: Generic `createResultSchema<T>` Factory

Write a generic factory `createResultSchema<T extends z.ZodTypeAny>(dataSchema: T)` that returns a discriminated union on `ok`:
- `{ ok: true, data: T }`
- `{ ok: false, errorCode: string, message: string }`

::: details Solution
```ts
import { z } from 'zod';

function createResultSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.discriminatedUnion('ok', [
    z.object({ ok: z.literal(true), data: dataSchema }),
    z.object({
      ok: z.literal(false),
      errorCode: z.string().min(1),
      message: z.string().min(1),
    }),
  ]);
}
```
:::

---

## 2.5 Transformations & Custom Refinements

### Q1. Why is `z.coerce.boolean()` dangerous when validating `process.env.CI`?

::: details Answer
`z.coerce.boolean()` delegates to JavaScript's `Boolean(value)`. Because any non-empty string is truthy in JavaScript, `Boolean("false")` and `Boolean("0")` both evaluate to `true`. Instead, explicitly parse allowed strings: `z.enum(['true', 'false']).transform((v) => v === 'true')`.
:::

### Q2. When should you reach for `.superRefine()` instead of `.refine()`, and what changes if a refinement is `async`?

::: details Answer
- Use **`.superRefine()`** when you need to emit **multiple** validation issues from one pass, customize issue codes, or attach issues to different field `path`s conditionally.
- If any refinement is `async`, you **must** validate with `.parseAsync()` or `.safeParseAsync()`—calling synchronous `.parse()` throws an error.
:::

### Drill 2.5: Validate After Transforming with `.pipe()`

Write a schema `CommaSeparatedIdsSchema` that takes a string like `" 1, 2, 3 "`, splits it by `,`, trims each piece, converts each piece to a number, and validates that the result is a non-empty array of positive integers.

::: details Solution
```ts
import { z } from 'zod';

const CommaSeparatedIdsSchema = z
  .string()
  .transform((raw) =>
    raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .map(Number),
  )
  .pipe(z.array(z.number().int().positive()).nonempty());
```
:::

---

[← Back to Section 2 Overview & Capstone](./)
