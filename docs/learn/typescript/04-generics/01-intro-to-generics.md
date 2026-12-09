---
description: Learn TypeScript generics from scratch — generic functions, type constraints with extends, multiple independent type parameters, object parameters, generic classes, and generic mappers for SDET test utilities.
---

# 4.1 Intro to Generics

Generics let you write functions, classes, and types that work across **any** data type while preserving exact type information from input to output. Think of a generic type parameter (`<T>`) as a **function parameter, but for types**.

---

## 1. Why Generics Exist (The Identity Function Problem)

Suppose you write a helper that logs a test payload and returns it unchanged so you can drop it into a pipeline:

```ts
// ❌ Option A: Hardcoded type — only works for strings
function tapLogString(value: string): string {
  console.log('[TEST TRACE]', value);
  return value;
}

// ❌ Option B: Using `any` — destroys type safety downstream
function tapLogAny(value: any): any {
  console.log('[TEST TRACE]', value);
  return value;
}
const user = tapLogAny({ id: 1, role: 'admin' });
user.nonExistentMethod(); // No TypeScript error! Crashes at runtime.

// ❌ Option C: Using `unknown` — safe, but forces manual type assertions at every call site
function tapLogUnknown(value: unknown): unknown {
  console.log('[TEST TRACE]', value);
  return value;
}
```

With a **generic type parameter** `<T>`, TypeScript captures the exact type passed in and flows it to the return type:

```ts
// ✅ Generic function: preserves exact input type
function tapLog<T>(value: T): T {
  console.log('[TEST TRACE]', value);
  return value;
}

const user = tapLog({ id: 1, role: 'admin' });
//    ^? { id: number; role: string }

const status = tapLog(200);
//    ^? 200 (literal type!)
```

Notice two crucial details:
1. You don't have to pass `<User>` manually when calling `tapLog(user)` — TypeScript **infers** `T` from the argument.
2. When you pass a primitive literal like `200` or `'admin'` directly into a bare type parameter `T`, TypeScript narrows `T` to the **literal type** `200` (not `number`)! For objects, properties are widened (`{ id: number; role: string }`) unless you use `const` type parameters (covered in [4.3 The Art of Type Arguments](./03-art-of-type-arguments)).

---

## 2. Constraining Generic Arguments with `extends`

An unconstrained `<T>` means `T` could be *anything* (`number`, `null`, `undefined`, a symbol). Inside the function body, TypeScript won't let you access properties like `value.id` or `value.length` because it has no guarantee they exist.

Use `extends` to set a **constraint** (an upper bound) on what `T` is allowed to be:

```ts
// Require T to be a string (or string literal)
function normalizeTestId<T extends string>(id: T): string {
  return id.trim().toLowerCase();
}

normalizeTestId('LOGIN-BUTTON'); // ✅ OK
// @ts-expect-error — number is not assignable to string
normalizeTestId(123);
```

### Real-World SDET Example: Indexing Entities by `id`

When seeding test fixtures or asserting API lists, you often convert an array of records into a `Map` or lookup dictionary keyed by `id`:

```ts
interface HasId {
  id: string;
}

function indexById<T extends HasId>(items: readonly T[]): Record<string, T> {
  const result: Record<string, T> = {};
  for (const item of items) {
    result[item.id] = item; // ✅ Safe because T is guaranteed to have `id: string`
  }
  return result;
}

const orders = [
  { id: 'ord_1', total: 49.99, status: 'PAID' },
  { id: 'ord_2', total: 19.0, status: 'PENDING' },
];

const byId = indexById(orders);
//    ^? Record<string, { id: string; total: number; status: string }>
// Notice that `total` and `status` are preserved — NOT stripped down to `HasId`!
```

> [!TIP]
> **Why not just write `items: HasId[]`?**
> If you write `function indexById(items: HasId[]): Record<string, HasId>`, TypeScript widens the return type to `HasId`, erasing `total` and `status`. Using `<T extends HasId>` enforces the minimum shape **and** preserves all extra properties on `T`.

---

## 3. Multiple Independent Type Parameters (`<T, U>`)

When two inputs can have **different** types, give them separate type parameters. Sharing a single `<T>` forces both inputs to be the same type.

```ts
// ❌ Wrong: forces `a` and `b` to have the exact same type
function makePairBad<T>(a: T, b: T) {
  return { first: a, second: b };
}
// makePairBad('status', 200); // Error: Argument of type 'number' is not assignable to 'string'

// ✅ Right: two independent type parameters
function makePair<TFirst, TSecond>(a: TFirst, b: TSecond) {
  return { first: a, second: b };
}

const header = makePair('Authorization', 200);
//    ^? { first: string; second: number }
```

> [!NOTE]
> **Naming Convention**: Single letters (`T`, `U`, `K`, `V`) are fine for tiny utilities, but descriptive `T`-prefixed names (`TInput`, `TOutput`, `TResponse`, `TKey`) make complex test helpers dramatically easier to read and debug.

---

## 4. Typing Object Parameters with Generics

You don't have to pass a whole object as `<T>` — you can place type parameters **inside** an object parameter's properties so TypeScript infers each property independently:

```ts
interface ApiAssertionInput<TActual, TExpected> {
  actual: TActual;
  expected: TExpected;
  message?: string;
}

function buildDiffReport<TActual, TExpected>(
  input: ApiAssertionInput<TActual, TExpected>
) {
  return {
    matched: Object.is(input.actual, input.expected),
    actual: input.actual,
    expected: input.expected,
    message: input.message ?? 'Assertion mismatch',
  };
}

const report = buildDiffReport({
  actual: { status: 200, ok: true },
  expected: { status: 201, ok: true },
});
// report.actual   -> { status: number; ok: boolean }
// report.expected -> { status: number; ok: boolean }
```

This pattern is the foundation of Playwright fixture configs, Vitest custom helpers, and React Hook options objects.

---

## 5. Generics in Classes

Classes can declare type parameters right after the class name. Every property and method inside the class can reference that type parameter.

### SDET Example: Generic API Response Cache / Fixture Store

```ts
export class FixtureStore<TItem extends { id: string }> {
  private readonly store = new Map<string, TItem>();

  constructor(initialItems: readonly TItem[] = []) {
    for (const item of initialItems) {
      this.store.set(item.id, item);
    }
  }

  add(item: TItem): void {
    this.store.set(item.id, item);
  }

  getById(id: string): TItem | undefined {
    return this.store.get(id);
  }

  getAll(): TItem[] {
    return Array.from(this.store.values());
  }

  clear(): void {
    this.store.clear();
  }
}

interface TestUser {
  id: string;
  email: string;
  role: 'admin' | 'member';
}

// Type parameter inferred from constructor argument:
const userStore = new FixtureStore([
  { id: 'u1', email: 'qa@example.com', role: 'admin' as const },
]);

// Or specified explicitly when starting empty:
const emptyUserStore = new FixtureStore<TestUser>();
emptyUserStore.add({ id: 'u2', email: 'dev@example.com', role: 'member' });
```

---

## 6. Generic Mapper Functions

A classic real-world use of generics is transforming an input object into a new shape while preserving all original fields via object spread:

```ts
interface WithTestMetadata {
  testRunId: string;
  createdAt: string;
}

function attachTestMetadata<T extends Record<string, unknown>>(
  payload: T,
  testRunId: string
): T & WithTestMetadata {
  return {
    ...payload,
    testRunId,
    createdAt: new Date().toISOString(),
  };
}

const orderPayload = attachTestMetadata(
  { sku: 'BOOK-01', quantity: 2 },
  'run_2026_01'
);

// orderPayload has type: { sku: string; quantity: number } & WithTestMetadata
orderPayload.sku;       // string
orderPayload.quantity;  // number
orderPayload.testRunId; // string
```

And here is a generic **array mapper** that connects two type parameters (`TInput` -> `TOutput`):

```ts
function mapEntities<TInput, TOutput>(
  items: readonly TInput[],
  mapper: (item: TInput, index: number) => TOutput
): TOutput[] {
  return items.map(mapper);
}

const emails = mapEntities(
  [
    { id: '1', email: 'a@test.com' },
    { id: '2', email: 'b@test.com' },
  ],
  (user) => user.email // `user` is inferred as { id: string; email: string }!
);
// emails is inferred as string[]
```

---

## Hands-on Exercise

### Task: Build a Generic `TestTracker<TEntity>` & `tagFixture` Utility

1. Write a generic function `tagFixture` that accepts:
   - `entity`: any object that has at least `{ name: string }`
   - `env`: a string (`'dev' | 'staging' | 'prod'`)
   - Returns the original entity with an added `taggedName: string` property formatted as `` `[${env}] ${entity.name}` ``.
   - All extra properties on `entity` must be preserved in the return type.
2. Write a generic class `CleanupQueue<TResource>` that:
   - Takes a `cleanupFn: (resource: TResource) => Promise<void> | void` in its constructor.
   - Has a `track(resource: TResource): TResource` method that stores the resource and returns it (so tests can write `const user = queue.track(await createUser())`).
   - Has a `cleanupAll(): Promise<void>` method that runs `cleanupFn` for every tracked resource in reverse order (LIFO) and empties the queue.

::: details Solution
```ts
// 1. Generic mapper with constraint
function tagFixture<T extends { name: string }>(
  entity: T,
  env: 'dev' | 'staging' | 'prod'
): T & { taggedName: string } {
  return {
    ...entity,
    taggedName: `[${env}] ${entity.name}`,
  };
}

const product = tagFixture({ name: 'Keyboard', price: 99 }, 'staging');
// product.price      -> number
// product.taggedName -> string

// 2. Generic CleanupQueue class
class CleanupQueue<TResource> {
  private readonly items: TResource[] = [];

  constructor(
    private readonly cleanupFn: (resource: TResource) => Promise<void> | void
  ) {}

  track(resource: TResource): TResource {
    this.items.push(resource);
    return resource;
  }

  async cleanupAll(): Promise<void> {
    while (this.items.length > 0) {
      const resource = this.items.pop()!;
      await this.cleanupFn(resource);
    }
  }
}

// Usage in a Playwright / Vitest test:
const userCleanup = new CleanupQueue<{ id: string; email: string }>(
  async (user) => {
    console.log(`Deleting test user ${user.id}`);
  }
);

const created = userCleanup.track({ id: 'u_101', email: 'qa@test.com' });
// `created` is inferred as { id: string; email: string }
await userCleanup.cleanupAll();
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html) — official guide covering generic functions, generic types, generic classes, and generic constraints (`extends`).
- [TypeScript Handbook: More on Functions — Generic Functions](https://www.typescriptlang.org/docs/handbook/2/functions.html#generic-functions) — inference, constraints, and guidelines for writing good generic functions.

---

[← Section 4 Overview](./index) · [Practice Q&A (4.1)](./tests-and-qa#4-1-intro-to-generics) · [Next: 4.2 Passing Type Arguments →](./02-passing-type-arguments)
