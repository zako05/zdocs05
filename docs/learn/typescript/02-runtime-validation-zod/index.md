---
description: Section 2 study guide for Runtime Validation & API Contract Testing with Zod, covering object schemas, type inference, discriminated unions, schema composition, refinements, and a Playwright contract testing capstone.
---

# Section 2: Runtime Validation & API Contract Testing (Zod)

TypeScript protects your test code at **compile time**, but all type annotations vanish the moment your code executes. Whenever a Playwright test calls `await response.json()`, intercepts a network payload with MSW, or receives a WebSocket frame, you are crossing an untrusted runtime boundary.

**Zod** bridges that gap: you define a schema once, validate live payloads at runtime, and automatically derive static TypeScript types from that same schema.

> **Companion Notes**: [Zod & Valibot](/notes/typescript/zod-and-valibot) · [MSW Study Plan](/learn/msw)
> **Primary Tutorial**: [Total TypeScript — Free Zod Tutorial](https://www.totaltypescript.com/tutorials/zod) · [Zod Official Docs](https://zod.dev/)

---

## Learning Checklist

Work through each topic in order, complete the hands-on exercise at the end of every page, and verify your understanding in the Topic Tests & Q&A before tackling the capstone.

- [ ] [2.1 Runtime Type Checking & Object Schemas](./01-runtime-checking-and-objects) — Why TS types erase at runtime, primitives, string/number refinements, `z.object()`, `.parse()` vs `.safeParse()`, and inspecting `ZodError` issues in Playwright & Vitest.
- [ ] [2.2 Arrays, `z.infer`, Optional & Default Values](./02-arrays-infer-optional-defaults) — `z.array()`, `z.tuple()`, `z.infer<typeof Schema>`, `z.input` vs `z.output`, `.optional()`, `.nullable()`, `.nullish()`, and `.default()`.
- [ ] [2.3 Specific Allowed Types, Discriminated Unions & Strict Mode](./03-enums-discriminated-unions-strict) — `z.enum()`, `z.literal()`, `z.union()`, `z.discriminatedUnion()` for WebSocket/JSON-RPC/API events, and `.strict()` / `z.strictObject()` vs `.strip()` vs `.passthrough()`.
- [ ] [2.4 Complex & Composed Schemas](./04-complex-and-composed-schemas) — Nested objects, `.extend()`, `.pick()`, `.omit()`, `.partial()`, `.required()`, `.merge()`, and reusable generic schema factories like `createPaginatedSchema<T>`.
- [ ] [2.5 Transformations & Custom Refinements](./05-transformations-and-refinements) — `.transform()`, `z.coerce`, `.pipe()`, `.refine()`, `.superRefine()` for cross-field API invariants, and async refinements.
- [ ] [Section 2: Topic Tests & Q&A](./tests-and-qa) — 15 targeted interview-style questions and coding drills covering Topics 2.1–2.5.
- [ ] **Section 2 Capstone Project** — Build the Playwright + Zod API & WebSocket Contract Testing Suite below.

---

## Why Zod Matters for SDETs

| Without Zod | With Zod |
| :--- | :--- |
| `const user = (await res.json()) as User;` silently lies if the backend renames a field | `const user = UserSchema.parse(await res.json());` fails immediately with exact field paths |
| Separate TypeScript interfaces and manual `expect(typeof ...)` assertions drift out of sync | One schema is the single source of truth for both runtime assertions and compile-time types |
| Undocumented backend fields (PII, debug flags) slip into production responses unnoticed | `z.strictObject()` / `.strict()` catches unexpected extra keys on the spot |
| WebSocket/SSE frames require brittle `if/else` property checks | `z.discriminatedUnion('type', [...])` validates and narrows every event cleanly |

---

## Section 2 Capstone Project: Playwright + Zod API & WebSocket Contract Testing Suite

Put every skill from Topics 2.1–2.5 together by building a reusable contract testing harness in your `ts-sdet-lab` workspace.

### Project Goal

Design and implement a **Playwright + Zod Contract Testing Suite** that validates both REST API endpoints and WebSocket event streams against shared, strictly typed schemas, backed by a custom Playwright matcher and negative contract tests (using [MSW](/learn/msw) or Playwright's `page.route()` to simulate contract regressions).

### Architecture & Folder Layout

```text
contract-suite/
├── schemas/
│   ├── common.ts          # Pagination factory createPaginatedSchema<T>, ISO date helpers
│   ├── order.ts           # OrderSchema, CreateOrderPayload, OrderResponse (composed & strict)
│   └── ws-events.ts       # Discriminated union of WebSocket order book / trade events
├── matchers/
│   └── toMatchSchema.ts   # Custom Playwright `expect.extend({ toMatchSchema })` using `.safeParse()`
└── tests/
    ├── orders.contract.spec.ts   # Positive & negative REST contract tests
    └── stream.contract.spec.ts   # WebSocket frame validation tests
```

### Requirements

1. **Shared Composed Schemas (`schemas/common.ts`, `schemas/order.ts`)**:
   - Build a generic `createPaginatedSchema<T extends z.ZodTypeAny>(itemSchema: T)` factory returning `{ items: T[], page: number, pageSize: number, total: number, hasNext: boolean }`.
   - Define `OrderSchema` with strict validation (`z.strictObject()` or `.strict()`), UUID `id`, enum `status` (`'pending' | 'filled' | 'cancelled'`), positive `amount`, coerced or transformed `createdAt` (`Date`), and a `.superRefine()` rule enforcing that `cancelledAt` is required if and only if `status === 'cancelled'` and `cancelledAt >= createdAt`.
   - Derive `CreateOrderInputSchema` using `.omit()` / `.pick()` and export static types via `z.infer<typeof ...>`, `z.input<typeof ...>`, and `z.output<typeof ...>`.
2. **Discriminated Union for WebSocket Events (`schemas/ws-events.ts`)**:
   - Define `WsEventSchema = z.discriminatedUnion('type', [...])` with at least 3 event types: `order.created`, `order.filled`, and `error` (each using `z.literal(...)` and `.strict()`).
3. **Custom Playwright Matcher (`matchers/toMatchSchema.ts`)**:
   - Extend Playwright's `expect` with `toMatchSchema(schema: z.ZodTypeAny)` using `.safeParse()`.
   - Format `ZodError` issues cleanly as `path: message` lines so test failure output immediately pinpoints every broken field.
4. **Positive & Negative Contract Tests**:
   - **Positive tests**: Verify valid REST responses (single order + paginated list) and valid WebSocket frames pass `expect(payload).toMatchSchema(...)`.
   - **Negative regression tests**: Use MSW or `page.route()` to inject realistic backend regressions (missing required field, unexpected leaked field `internalDebugToken`, `status: 'cancelled'` without `cancelledAt`, unknown WebSocket event `type`) and assert that your contract matcher catches and reports each one.

### Acceptance Criteria

- [ ] `npx tsc --noEmit` passes with zero errors under `"strict": true` and `"noUncheckedIndexedAccess": true`.
- [ ] Zero `any` types or unsafe `as` casts anywhere in the suite.
- [ ] Custom `toMatchSchema` matcher supports both `expect(data).toMatchSchema(Schema)` and `expect(badData).not.toMatchSchema(Schema)`.
- [ ] All positive and negative contract tests pass in Playwright / Vitest.

---

[Start Topic 2.1: Runtime Type Checking & Object Schemas →](./01-runtime-checking-and-objects) · [Jump to Topic Tests & Q&A →](./tests-and-qa)
