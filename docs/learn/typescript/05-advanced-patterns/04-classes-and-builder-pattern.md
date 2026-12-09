---
description: Master TypeScript Classes and the Builder Pattern — classes as types and values, this is type predicates and assertions on classes, fluent generic builders accumulating state like tRPC, type-safe Maps, and Playwright scenario builders.
---

# 5.4 Classes & The Builder Pattern

In modern TypeScript, classes are far more than OOP boilerplate for Page Objects. Combined with **type predicates on `this`** and **generics that accumulate state across method calls**, classes power the **Fluent Builder Pattern** used by libraries like tRPC, Zod, Kysely, and world-class Playwright test harnesses.

---

## 1. Classes as Both Types and Values

When you declare `class LoginPage { ... }`, TypeScript creates **two things** with the same name in two different worlds:
1. **Value space**: The constructor function (`typeof LoginPage`), which you call with `new LoginPage(page)`.
2. **Type space**: The **instance type** (`LoginPage`), representing an object created by `new LoginPage(page)`.

```ts
class ApiClient {
  constructor(public readonly baseUrl: string) {}
  get(path: string) {
    return fetch(`${this.baseUrl}${path}`);
  }
}

// `ApiClient` in type position = the INSTANCE type
function runHealthCheck(client: ApiClient) {
  return client.get('/health');
}

// `typeof ApiClient` in type position = the CONSTRUCTOR type
function createClient(ClientCtor: new (baseUrl: string) => ApiClient) {
  return new ClientCtor('https://api.example.com');
}

// Generic helper that accepts ANY class constructor (great for Page Object factories!)
type Constructor<TInstance = unknown, TArgs extends unknown[] = any[]> = new (
  ...args: TArgs
) => TInstance;

function instantiatePage<TPage>(PageClass: Constructor<TPage, [string]>, url: string): TPage {
  return new PageClass(url);
}
```

> **SDET Tip**: Whenever you write a Playwright Page Object factory or fixture helper that takes a class as an argument (e.g., `usePage(CheckoutPage)`), remember that `CheckoutPage` as a value has type `typeof CheckoutPage` (or `new (page: Page) => T`), **not** `CheckoutPage`!

---

## 2. `this is ...` Type Predicates & `asserts this is ...` on Classes

Just like standalone functions can narrow arguments with `val is T`, **class methods can narrow the `this` instance itself** using `this is ...` and `asserts this is ...`.

This is ideal for stateful test helpers (e.g., an authenticated test session, a launched browser harness, or a form wizard) where certain properties are `undefined` until a setup step completes.

```ts
interface SessionUser {
  id: string;
  role: 'admin' | 'member';
}

class TestSession {
  private user?: SessionUser;
  private token?: string;

  async login(user: SessionUser, token: string): Promise<void> {
    this.user = user;
    this.token = token;
  }

  // 1. Class-level Type Predicate: narrows `this` inside an `if` check
  isAuthenticated(): this is this & { user: SessionUser; token: string } {
    return this.user !== undefined && this.token !== undefined;
  }

  // 2. Class-level Assertion Method: throws or narrows `this` for subsequent lines
  assertAuthenticated(): asserts this is this & { user: SessionUser; token: string } {
    if (!this.isAuthenticated()) {
      throw new Error('TestSession is not authenticated. Call login() first.');
    }
  }

  getAuthHeader(): string {
    this.assertAuthenticated();
    // Inside the class, `this.token` is now `string` (not `string | undefined`)!
    return `Bearer ${this.token}`;
  }
}
```

Now look at how ergonomic it is for callers (remembering TS2775: the variable holding the instance must have an explicit type annotation or be a parameter):

```ts
function verifyAdminSession(session: TestSession) {
  // Using the `this is` predicate
  if (session.isAuthenticated()) {
    console.log(session.getAuthHeader());
  }

  // Or using the `asserts this is` assertion method
  session.assertAuthenticated();
  // `session` is now narrowed for the rest of the function!
}
```

---

## 3. The Fluent Type-Safe Builder Pattern (Accumulating Generic State)

Why is tRPC's `.input(...).use(...).query(...)` or Zod's `.extend(...)` so pleasant to use? Because **each chained method returns a NEW class instance with an updated generic type parameter** that accumulates what has been configured so far.

Let's start with the simplest possible example: a **Type-Safe `TypedMap`** that remembers every exact key and value type you `.set()` into it!

### Example A: Type-Safe Accumulating `TypedMap<TStore>`

```ts
export class TypedMap<TStore extends Record<string, unknown> = {}> {
  private store: Record<string, unknown>;

  constructor(initial: TStore = {} as TStore) {
    this.store = { ...initial };
  }

  // Returns a NEW TypedMap whose generic type includes the newly added key K -> V
  set<const K extends string, V>(
    key: K,
    value: V,
  ): TypedMap<TStore & Record<K, V>> {
    return new TypedMap({
      ...this.store,
      [key]: value,
    } as TStore & Record<K, V>);
  }

  // Only keys that have actually been set can be retrieved, with their exact value type!
  get<K extends keyof TStore>(key: K): TStore[K] {
    return this.store[key as string] as TStore[K];
  }
}

const bag = new TypedMap()
  .set('userId', 'usr_123')
  .set('retries', 3)
  .set('isAdmin', true);

const id = bag.get('userId');     // string ✅
const retries = bag.get('retries'); // number ✅
const admin = bag.get('isAdmin');   // boolean ✅

// @ts-expect-error — 'unknownKey' was never set!
bag.get('unknownKey');
```

**The secret sauce**:
1. Start with a default empty object type parameter: `TStore extends Record<string, unknown> = {}`.
2. Each mutating/chaining method returns a **new** `Builder<NextState>` (immutable chaining) whose type parameter intersects or transforms the previous state: `TStore & Record<K, V>`.
3. Downstream methods like `.get()` or `.run()` constrain their arguments against `TStore`.

---

## 4. Chainable Middleware & Playwright Scenario Builder

Now let's apply this exact tRPC-style builder pattern to a real SDET problem: **building composable Playwright test scenarios** where each step injects typed data into `ctx` (auth tokens, seeded DB records, feature flags) and `.run(async (ctx) => ...)` gives you full autocomplete for everything you chained!

```ts
type Middleware<TIn, TOut> = (ctx: TIn) => Promise<TOut> | TOut;

// Helper to flatten intersections like `{ a: 1 } & { b: 2 }` into `{ a: 1; b: 2 }` in IDE hovers
type Prettify<T> = { [K in keyof T]: T[K] } & {};

export class ScenarioBuilder<TContext extends Record<string, unknown> = {}> {
  private steps: Array<(ctx: any) => Promise<any>> = [];

  constructor(steps: Array<(ctx: any) => Promise<any>> = []) {
    this.steps = steps;
  }

  /**
   * Add a middleware step that receives the current TContext
   * and returns additional properties to merge into the next TContext.
   */
  use<TAdded extends Record<string, unknown>>(
    step: Middleware<TContext, TAdded>,
  ): ScenarioBuilder<Prettify<TContext & TAdded>> {
    return new ScenarioBuilder([
      ...this.steps,
      async (ctx) => ({
        ...ctx,
        ...(await step(ctx)),
      }),
    ]);
  }

  /**
   * Execute all setup steps in order and pass the fully accumulated TContext to the test callback.
   */
  async run(testFn: (ctx: TContext) => Promise<void>): Promise<void> {
    let ctx: Record<string, unknown> = {};
    for (const step of this.steps) {
      ctx = await step(ctx);
    }
    await testFn(ctx as TContext);
  }
}
```

Look at how clean and strictly typed this is in a Playwright test:

```ts
const checkoutScenario = new ScenarioBuilder()
  .use(async () => ({
    baseUrl: 'https://staging.example.com',
  }))
  .use(async (ctx) => {
    // `ctx.baseUrl` is already typed as `string` here!
    return {
      authToken: `tok_for_${ctx.baseUrl}`,
      userId: 'usr_99',
    };
  })
  .use(async (ctx) => {
    // Both `ctx.baseUrl` and `ctx.userId` are available!
    return {
      cartId: `cart_${ctx.userId}`,
    };
  });

await checkoutScenario.run(async (ctx) => {
  // Hovering `ctx` shows:
  // { baseUrl: string; authToken: string; userId: string; cartId: string }
  console.log(ctx.baseUrl, ctx.authToken, ctx.cartId);
});
```

Notice two huge wins for SDETs:
- **Order safety**: If a step tries to read `ctx.authToken` *before* the auth middleware is registered, TypeScript fails at compile time.
- **Immutability / Reuse**: Because `.use()` returns a *new* `ScenarioBuilder`, you can export a base `authenticatedScenario` and branch off it in multiple tests without one test's `.use()` mutating another test's steps!

---

## Hands-on Exercise

Build a fluent `ApiRequestBuilder<TConfig>` class for Playwright API tests.

**Task**:
1. Start with `TConfig = { hasUrl: false; hasBody: false }`.
2. `.url(endpoint: string)` sets the URL and flips `hasUrl` to `true` in the returned builder type.
3. `.header(name: string, value: string)` adds a header without changing `hasUrl` / `hasBody`.
4. `.json<TBody>(body: TBody)` sets the request body and flips `hasBody` to `true`.
5. `.send()` should **only be callable** when `hasUrl` is `true` (use a `this: ApiRequestBuilder<{ hasUrl: true; hasBody: boolean }>` parameter!).

::: details Solution
```ts
interface RequestState {
  hasUrl: boolean;
  hasBody: boolean;
}

export class ApiRequestBuilder<
  TState extends RequestState = { hasUrl: false; hasBody: false },
> {
  private endpoint?: string;
  private headers: Record<string, string> = {};
  private body?: unknown;

  constructor(init?: {
    endpoint?: string;
    headers?: Record<string, string>;
    body?: unknown;
  }) {
    this.endpoint = init?.endpoint;
    this.headers = { ...init?.headers };
    this.body = init?.body;
  }

  url(
    endpoint: string,
  ): ApiRequestBuilder<{ hasUrl: true; hasBody: TState['hasBody'] }> {
    return new ApiRequestBuilder({
      endpoint,
      headers: this.headers,
      body: this.body,
    });
  }

  header(name: string, value: string): ApiRequestBuilder<TState> {
    return new ApiRequestBuilder({
      endpoint: this.endpoint,
      headers: { ...this.headers, [name]: value },
      body: this.body,
    });
  }

  json<TBody>(
    body: TBody,
  ): ApiRequestBuilder<{ hasUrl: TState['hasUrl']; hasBody: true }> {
    return new ApiRequestBuilder({
      endpoint: this.endpoint,
      headers: { ...this.headers, 'Content-Type': 'application/json' },
      body,
    });
  }

  // `this` parameter enforces that `.url()` MUST be called before `.send()`!
  async send(
    this: ApiRequestBuilder<{ hasUrl: true; hasBody: boolean }>,
  ): Promise<{ endpoint: string; headers: Record<string, string>; body: unknown }> {
    return {
      endpoint: this.endpoint!,
      headers: this.headers,
      body: this.body,
    };
  }
}

// --- Verification ---
const ok = await new ApiRequestBuilder()
  .header('Authorization', 'Bearer token')
  .url('/api/orders')
  .json({ item: 'keyboard' })
  .send(); // ✅ Compiles!

const bad = new ApiRequestBuilder().header('X-Test', '1');
// @ts-expect-error — `.url()` was never called, so `hasUrl` is `false`!
bad.send();
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook — Classes (`this`-based Type Guards)](https://www.typescriptlang.org/docs/handbook/2/classes.html#this-based-type-guards)
- [TypeScript Handbook — `this` Parameters in Functions](https://www.typescriptlang.org/docs/handbook/2/functions.html#declaring-this-in-a-function)
- [TypeScript Handbook — Construct Signatures](https://www.typescriptlang.org/docs/handbook/2/functions.html#construct-signatures)

---

**Practice**: [Section 5 Topic Tests & Q&A](./tests-and-qa#54-classes-the-builder-pattern) · **Next**: [5.5 Working with External Libraries](./05-external-libraries)
