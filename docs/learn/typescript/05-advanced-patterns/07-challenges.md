---
description: Section 5 Advanced TypeScript Patterns Challenges — deep walkthroughs and coding exercises covering dynamic global merging, narrowing with arrays, Zod-validated request handlers, dynamic reducers, and fluent scenario runners.
---

# 5.7 Advanced Patterns Challenges

This lesson brings together **every pattern from Section 5** — branded types, declaration merging, type predicates, assertion functions, fluent class builders, external library wrappers, and `NoInfer<T>` — through five classic framework-level challenges.

Try solving each challenge mentally (or in your `ts-sdet-lab` repo) before opening the walkthrough!

---

## Challenge 1: Merging Dynamic Objects with Globals

### The Problem
Your Playwright test harness attaches a strongly typed `testHooks` registry onto `window` (or `globalThis`) dynamically at runtime, and you want a helper `registerGlobalHooks(hooks)` that:
1. Merges a typed map of hooks onto `globalThis` at runtime.
2. Reflects those exact hook signatures on `globalThis` via `declare global`.

### Walkthrough

```ts
// 1. Define the hook registry contract
export interface TestHookRegistry {
  resetDatabase: () => Promise<void>;
  seedUser: (email: string) => Promise<{ id: string }>;
  setFeatureFlag: (flag: string, enabled: boolean) => void;
}

// 2. Augment the global scope so `globalThis.__TEST_HOOKS__` is known everywhere
declare global {
  // Using `var` inside `declare global` adds the property to `globalThis`!
  var __TEST_HOOKS__: Partial<TestHookRegistry> | undefined;
}

// 3. Strongly typed merge helper
export function registerGlobalHooks<T extends Partial<TestHookRegistry>>(
  hooks: T,
): void {
  globalThis.__TEST_HOOKS__ = {
    ...globalThis.__TEST_HOOKS__,
    ...hooks,
  };
}

// 4. Assertion helper to guarantee a specific hook is registered before calling it
export function assertHook<K extends keyof TestHookRegistry>(
  name: K,
): TestHookRegistry[K] {
  const hook = globalThis.__TEST_HOOKS__?.[name];
  if (!hook) {
    throw new Error(`Global test hook "${name}" has not been registered.`);
  }
  return hook;
}

// Usage:
registerGlobalHooks({
  setFeatureFlag: (flag, enabled) => console.log(flag, enabled),
});

const setFlag = assertHook('setFeatureFlag');
setFlag('dark-mode', true); // ✅ (flag: string, enabled: boolean) => void
```

> **Key Takeaway**: Inside `declare global`, use `var` (not `const` or `let`) if you want the variable to appear as a property on `globalThis` in TypeScript!

---

## Challenge 2: Narrowing with an Array (`includes` Done Right)

### The Problem
In TypeScript, `readonlyArray.includes(value)` famously fails when `value` has a wider type like `string`:

```ts
const ALLOWED_ROLES = ['admin', 'editor', 'viewer'] as const;
type Role = (typeof ALLOWED_ROLES)[number];

function checkRole(input: string) {
  // ❌ TS2345: Argument of type 'string' is not assignable to parameter of type 'Role'
  if (ALLOWED_ROLES.includes(input)) {
    // ...
  }
}
```

### Walkthrough
Write a generic **type predicate** `isOneOf` that accepts any `readonly T[]` and a wider `unknown` (or `string`) value, and narrows the value to `T`:

```ts
export function isOneOf<const T>(
  allowed: readonly T[],
  value: unknown,
): value is T {
  return (allowed as readonly unknown[]).includes(value);
}

const ALLOWED_ROLES = ['admin', 'editor', 'viewer'] as const;

function handleRole(input: string) {
  if (isOneOf(ALLOWED_ROLES, input)) {
    // ✅ `input` is narrowed from `string` to `'admin' | 'editor' | 'viewer'`!
    console.log('Valid role:', input);
  }
}
```

---

## Challenge 3: Zod-Validated Type-Safe Request Handler

### The Problem
Build a `createApiHandler` factory (similar to tRPC / Next.js route wrappers / MSW typed handlers) that accepts:
- Optional `params` Zod schema
- Optional `body` Zod schema
- A `handler` callback whose `req.params` and `req.body` are **automatically typed** from the Zod schemas (and default to `undefined` when omitted).

### Walkthrough

```ts
import { z, type ZodType } from 'zod';

interface HandlerConfig<
  TParams extends ZodType | undefined = undefined,
  TBody extends ZodType | undefined = undefined,
> {
  params?: TParams;
  body?: TBody;
  handler: (input: {
    params: TParams extends ZodType ? z.infer<TParams> : undefined;
    body: TBody extends ZodType ? z.infer<TBody> : undefined;
  }) => Promise<unknown>;
}

export function createApiHandler<
  TParams extends ZodType | undefined = undefined,
  TBody extends ZodType | undefined = undefined,
>(config: HandlerConfig<TParams, TBody>) {
  return async (rawReq: { params?: unknown; body?: unknown }) => {
    const parsedParams = config.params ? config.params.parse(rawReq.params) : undefined;
    const parsedBody = config.body ? config.body.parse(rawReq.body) : undefined;

    return config.handler({
      params: parsedParams as any,
      body: parsedBody as any,
    });
  };
}

// Usage:
const updateOrder = createApiHandler({
  params: z.object({ orderId: z.string() }),
  body: z.object({ status: z.enum(['paid', 'cancelled']) }),
  handler: async ({ params, body }) => {
    // params: { orderId: string } ✅
    // body: { status: 'paid' | 'cancelled' } ✅
    return { updated: params.orderId, nextStatus: body.status };
  },
});
```

---

## Challenge 4: Type-Safe Dynamic Reducer Builder

### The Problem
Standard Redux/React `useReducer` switches require manually maintaining giant discriminated union types for every action. Build a `DynamicReducer<TState, THandlers>` class using the **Builder Pattern** where calling `.addHandler(type, fn)` registers a handler and automatically narrows `.dispatch(action)` to only the registered action types and their exact payloads!

### Walkthrough

```ts
type HandlerFn<TState, TPayload> = (state: TState, payload: TPayload) => TState;

type ActionFromHandlers<THandlers extends Record<string, HandlerFn<any, any>>> = {
  [K in keyof THandlers]: Parameters<THandlers[K]>[1] extends undefined
    ? { type: K }
    : { type: K; payload: Parameters<THandlers[K]>[1] };
}[keyof THandlers];

export class DynamicReducer<
  TState,
  THandlers extends Record<string, HandlerFn<TState, any>> = {},
> {
  private handlers: Record<string, HandlerFn<TState, any>>;

  constructor(handlers: Record<string, HandlerFn<TState, any>> = {}) {
    this.handlers = handlers;
  }

  addHandler<const TType extends string, TPayload = undefined>(
    type: TType,
    handler: HandlerFn<TState, TPayload>,
  ): DynamicReducer<TState, THandlers & Record<TType, HandlerFn<TState, TPayload>>> {
    return new DynamicReducer({
      ...this.handlers,
      [type]: handler,
    });
  }

  reduce(state: TState, action: ActionFromHandlers<THandlers>): TState {
    const handler = this.handlers[action.type as string];
    if (!handler) return state;
    return handler(state, 'payload' in action ? action.payload : undefined);
  }
}

// Usage:
interface TestRunState {
  passed: number;
  failed: number;
  errors: string[];
}

const reducer = new DynamicReducer<TestRunState>()
  .addHandler('PASS', (state) => ({ ...state, passed: state.passed + 1 }))
  .addHandler('FAIL', (state, message: string) => ({
    ...state,
    failed: state.failed + 1,
    errors: [...state.errors, message],
  }));

let state: TestRunState = { passed: 0, failed: 0, errors: [] };
state = reducer.reduce(state, { type: 'PASS' }); // ✅ No payload required
state = reducer.reduce(state, { type: 'FAIL', payload: 'Timeout 5000ms' }); // ✅ string payload required

// @ts-expect-error — 'UNKNOWN' is not a registered action
reducer.reduce(state, { type: 'UNKNOWN' });
```

---

## Challenge 5: Fluent Scenario Runner with Cleanup & Branded IDs

### Hands-on Exercise

Combine **Branded Types** (5.1), **Assertion Functions** (5.3), and the **Fluent Builder Pattern** (5.4) into a single `TestScenario<TContext>` runner:

**Task**:
1. Define a branded `ScenarioId = Brand<string, 'ScenarioId'>` and a `createScenarioId(raw: string): ScenarioId` validator (must match `/^[a-z0-9-]+$/`).
2. Implement `TestScenario<TContext>` with:
   - `static create(id: ScenarioId)` returning `new TestScenario<{ scenarioId: ScenarioId }>(...)`
   - `.step<TAdded extends Record<string, unknown>>(setup: (ctx: TContext) => Promise<TAdded>, teardown?: (added: TAdded) => Promise<void>)` that returns `TestScenario<TContext & TAdded>`
   - `.execute(testFn: (ctx: TContext) => Promise<void>)` that runs all `setup` steps in order, runs `testFn`, and executes all `teardown` hooks in **LIFO (reverse) order** inside a `finally` block so cleanup always runs even when `testFn` throws!

::: details Solution
```ts
declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };
export type ScenarioId = Brand<string, 'ScenarioId'>;

export function createScenarioId(raw: string): ScenarioId {
  if (!/^[a-z0-9-]+$/.test(raw)) {
    throw new Error(`Invalid ScenarioId "${raw}": use lowercase alphanumeric and hyphens only.`);
  }
  return raw as ScenarioId;
}

type Prettify<T> = { [K in keyof T]: T[K] } & {};

interface StepEntry {
  setup: (ctx: any) => Promise<Record<string, unknown>>;
  teardown?: (added: any) => Promise<void>;
}

export class TestScenario<TContext extends Record<string, unknown>> {
  private readonly initial: TContext;
  private readonly steps: StepEntry[];

  private constructor(initial: TContext, steps: StepEntry[] = []) {
    this.initial = initial;
    this.steps = steps;
  }

  static create(id: ScenarioId): TestScenario<{ scenarioId: ScenarioId }> {
    return new TestScenario({ scenarioId: id });
  }

  step<TAdded extends Record<string, unknown>>(
    setup: (ctx: TContext) => Promise<TAdded>,
    teardown?: (added: TAdded) => Promise<void>,
  ): TestScenario<Prettify<TContext & TAdded>> {
    return new TestScenario(this.initial as any, [
      ...this.steps,
      { setup, teardown },
    ]);
  }

  async execute(testFn: (ctx: TContext) => Promise<void>): Promise<void> {
    let ctx: Record<string, unknown> = { ...this.initial };
    const cleanups: Array<() => Promise<void>> = [];

    try {
      for (const entry of this.steps) {
        const added = await entry.setup(ctx);
        if (entry.teardown) {
          const teardown = entry.teardown;
          cleanups.push(() => teardown(added));
        }
        ctx = { ...ctx, ...added };
      }

      await testFn(ctx as TContext);
    } finally {
      // Run teardowns in reverse (LIFO) order
      for (const cleanup of cleanups.reverse()) {
        await cleanup();
      }
    }
  }
}

// --- Verification ---
const scenario = TestScenario.create(createScenarioId('checkout-happy-path'))
  .step(
    async (ctx) => ({ userId: `usr_${ctx.scenarioId}` }),
    async ({ userId }) => {
      console.log(`Cleaning up user ${userId}`);
    },
  )
  .step(
    async (ctx) => ({ orderId: `ord_for_${ctx.userId}` }),
    async ({ orderId }) => {
      console.log(`Cleaning up order ${orderId}`);
    },
  );

await scenario.execute(async (ctx) => {
  // ctx is { scenarioId: ScenarioId; userId: string; orderId: string } ✅
  console.log(ctx.scenarioId, ctx.userId, ctx.orderId);
});
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Narrowing & Type Predicates](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#using-type-predicates)
- [TypeScript Handbook — Declaration Merging](https://www.typescriptlang.org/docs/handbook/declaration-merging.html)
- [TypeScript Handbook — Conditional Types](https://www.typescriptlang.org/docs/handbook/2/conditional-types.html)
- [Zod Documentation — Inference (`z.infer`)](https://zod.dev/?id=type-inference)

---

**Practice**: [Section 5 Topic Tests & Q&A](./tests-and-qa#57-advanced-patterns-challenges) · **Next**: [Section 5 Capstone Project](./)
