---
description: Section 4 of the TypeScript for SDETs study plan — mastering TypeScript Generics from scratch, from basic type parameters and constraints to advanced patterns, function overloads, and reusable test utilities.
---

# Section 4: TypeScript Generics

> **Goal**: Stop duplicating types or falling back to `any` in test utilities. Learn to build reusable, type-safe abstractions — generic HTTP clients, polling/retry helpers, test data factories, and Playwright fixture wrappers — where TypeScript infers exact types automatically at every call site.
>
> **Self-Contained Study Guide**: Every topic below is written to be mastered completely from scratch with SDET-focused code examples, hands-on coding exercises, and targeted Q&A drills.

---

## Topic Checklist

Track your progress through Section 4:

- [ ] [4.1 Intro to Generics](./01-intro-to-generics) — typing functions with `<T>`, constraining with `extends`, multiple independent type parameters `<T, U>`, object parameters, generic classes, and mappers
- [ ] [4.2 Passing Type Arguments](./02-passing-type-arguments) — explicit type arguments, default type parameters `<T = unknown>`, inferring from type arguments, strongly typing `Array.prototype.reduce`, replacing `any`
- [ ] [4.3 The Art of Type Arguments](./03-art-of-type-arguments) — generics at different levels, typed `Object.keys`, generic function wrappers, literal inference & `<const T>`, inferring array members, reading library signatures
- [ ] [4.4 Advanced Generics](./04-advanced-generics) — generics + conditional types, fixing errors inside generic bodies, generic currying, generic interfaces, spotting useless vs missing generics, inheritable generics, and solving the Partial Inference Problem
- [ ] [4.5 Function Overloads](./05-function-overloads) — overload vs implementation signatures, overloads vs conditional types vs unions, overload resolution order, generic overloads, and understanding "could be instantiated with a different subtype"
- [ ] [4.6 Generics Challenges](./06-challenges) — deep walkthroughs & exercises: generic `pick`, safe `fetchJson`, event-map dynamic argument tuples, overloaded `compose`, and a typed polling/retry helper
- [ ] [Section 4: Topic Tests & Q&A](./tests-and-qa) — 15+ targeted Q&A and short coding drills covering Topics 4.1 through 4.6
- [ ] **Section 4 Capstone Project** *(below)* — Generic Typed HTTP Client, Retry/Polling Helper & Test Data Factory

---

## Why Generics Matter for SDETs

In a real Playwright or Vitest test framework, you constantly write utilities that operate on **any** domain entity (`User`, `Order`, `Invoice`, `Product`) without caring about its internal shape:

- **HTTP / API Clients**: `api.get<User>('/users/1')` returns `Promise<ApiResult<User>>` instead of `Promise<any>`.
- **Polling & Retry Helpers**: `pollUntil(() => api.getOrder(id), (order) => order.status === 'PAID')` infers `order` as `Order` inside the predicate and returns `Promise<Order>`.
- **Test Data Factories**: `createFixture(userDefaults, { role: 'admin' })` preserves exact property types and catches typos in overrides at compile time.
- **Playwright Fixtures & Page Wrappers**: Generic table locators, typed `expect` wrappers, and strongly typed response interceptors.

Without generics, you are forced to choose between **copy-pasting the same helper per entity** or **erasing all type safety with `any`**. Generics let you write the helper once and keep 100% end-to-end type safety.

---

## Section 4 Capstone Project

### Generic Typed HTTP Client, Retry/Polling Helper & Test Data Factory

Build a mini test-framework utility module in your `ts-sdet-lab` workspace that combines every concept from Sections 4.1–4.6. Verify it with `npx tsc --noEmit && npx vitest run`.

#### Requirements

1. **Generic Typed HTTP Client (`ApiClient`)**
   - Implement a generic class or factory `createApiClient(baseUrl: string)` with methods:
     - `get<TResponse = unknown>(path: string, init?: RequestInit): Promise<ApiResponse<TResponse>>`
     - `post<TResponse = unknown, TBody extends object = Record<string, unknown>>(path: string, body: TBody, init?: RequestInit): Promise<ApiResponse<TResponse>>`
   - `ApiResponse<T>` is a discriminated union:
     - `{ ok: true; status: number; data: T }`
     - `{ ok: false; status: number; error: string }`
   - Add an optional `schema` overload (or Zod-like `{ parse(data: unknown): T }` validator): when a validator is passed, `TResponse` is **inferred automatically** from the validator without needing an explicit type argument.

2. **Typed Polling / Retry Helper (`pollUntil`)**
   - Signature:
     ```ts
     pollUntil<T>(
       fn: () => Promise<T> | T,
       predicate: (value: T) => boolean,
       options?: { timeoutMs?: number; intervalMs?: number; label?: string }
     ): Promise<T>
     ```
   - Must infer `T` from `fn`'s return type (unwrapping `Promise<T>` via `Awaited` or union return) so `predicate`'s parameter is strongly typed without manual annotations.
   - Add a **function overload** for type-guard predicates: if `predicate` is `(value: T) => value is S`, the return type narrows to `Promise<S>`!

3. **Generic Test Data Factory (`createFactory`)**
   - Uses **generic currying** (solving the Partial Inference Problem) so you define defaults once and get a strongly typed builder function:
     ```ts
     const buildUser = createFactory<User>(() => ({
       id: crypto.randomUUID(),
       email: 'sdet@example.com',
       role: 'viewer',
     }));

     const admin = buildUser({ role: 'admin' }); // Type: User
     // @ts-expect-error — invalid role must be caught!
     buildUser({ role: 'superadmin' });
     ```
   - Add a `buildMany(count: number, overrides?: Partial<T> | ((index: number) => Partial<T>)): T[]` method on the returned factory.

4. **Type-Level & Runtime Verification (Vitest)**
   - Write runtime unit tests in Vitest covering happy paths, timeouts, HTTP errors, and factory overrides.
   - Include `@ts-expect-error` negative type tests proving that invalid overrides, wrong POST bodies, and unnarrowed `ApiResponse` accesses fail compilation.

::: details Starter Architecture & Verification Checklist
```ts
// src/capstone/types.ts
export type ApiResponse<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string };

export interface Parser<T> {
  parse(input: unknown): T;
}

// Verify these compile cleanly AND negative cases fail with @ts-expect-error:
// 1. const res = await client.get<User>('/users/1');
//    if (res.ok) { const email: string = res.data.email; }
// 2. const validated = await client.get('/users/1', { parser: userParser });
//    // validated is ApiResponse<User> without passing <User>!
// 3. const paidOrder = await pollUntil(
//      () => fetchOrder('ord_1'),
//      (o): o is PaidOrder => o.status === 'PAID'
//    );
//    // paidOrder is narrowed to PaidOrder!
// 4. const users = buildUser.buildMany(3, (i) => ({ email: `user${i}@test.com` }));
```
:::

---

[← Back to Study Plan Overview](/learn/typescript/) · [Start 4.1 Intro to Generics →](./01-intro-to-generics)
