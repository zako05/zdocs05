---
description: "1.8 Deriving Types from Values: keyof, type-level typeof, deriving from classes/enums, ReturnType, Parameters, Awaited, indexed access on as const objects & arrays, and why types cannot create runtime values."
---

# 1.8 Deriving Types from Values

A golden rule of maintainable TypeScript is **Single Source of Truth**: never maintain a runtime object/array AND a duplicate hand-written union type that can drift out of sync. Instead, define the runtime value once and **derive the types from it**.

---

## 1. Type-Level `typeof` and `keyof`

In JavaScript, `typeof x` returns a runtime string (`'string'`, `'object'`, etc.).
In **type space** (after `type X = ...` or `: ...`), `typeof` extracts the **TypeScript type** of a runtime variable or function!

Combine it with `keyof` (which extracts a union of an object type's keys) to eliminate duplication:

```ts
const ENVIRONMENTS = {
  local: 'http://localhost:3000',
  staging: 'https://staging.example.com',
  prod: 'https://example.com',
} as const;

type EnvironmentsMap = typeof ENVIRONMENTS;
// { readonly local: 'http://localhost:3000'; readonly staging: ...; readonly prod: ... }

type EnvironmentName = keyof typeof ENVIRONMENTS;
// 'local' | 'staging' | 'prod'
```

Now if someone adds `qa: 'https://qa.example.com'` to `ENVIRONMENTS`, `EnvironmentName` updates automatically across the entire test suite!

---

## 2. Indexed Access Types on `as const` Objects & Arrays

### Extracting a Union of Object Values
Use `ObjType[keyof ObjType]` to get a union of all property values:

```ts
const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  NOT_FOUND: 404,
} as const;

type HttpStatusCode = (typeof HTTP_STATUS)[keyof typeof HTTP_STATUS];
// 200 | 201 | 400 | 401 | 404
```

### Extracting a Union from an `as const` Array (`[number]`)
Indexing a readonly tuple with `[number]` produces a union of all its elements:

```ts
const BROWSERS = ['chromium', 'firefox', 'webkit'] as const;

type BrowserName = (typeof BROWSERS)[number];
// 'chromium' | 'firefox' | 'webkit'
```

This pattern is unbeatable for test matrices, Playwright projects, and parameterized Vitest `test.each(BROWSERS)` suites because you can iterate over `BROWSERS` at runtime **and** type-check against `BrowserName` at compile time.

---

## 3. Deriving Types from Functions: `ReturnType`, `Parameters` & `Awaited`

When you call a helper function (or a third-party library function whose return type isn't exported), you can extract its input and output types directly:

```ts
async function fetchTestSession(userId: string, includeRoles = false) {
  return {
    token: `tok_${userId}`,
    roles: includeRoles ? ['admin'] : [],
    expiresAt: Date.now() + 3600_000,
  };
}

// 1. Parameters<typeof fn> -> tuple of parameter types
type FetchSessionParams = Parameters<typeof fetchTestSession>;
// [userId: string, includeRoles?: boolean | undefined]

// 2. ReturnType<typeof fn> -> exact return type (still wrapped in Promise!)
type FetchSessionPromise = ReturnType<typeof fetchTestSession>;
// Promise<{ token: string; roles: string[]; expiresAt: number }>

// 3. Awaited<T> -> unwraps Promise<T> (recursively!)
type TestSession = Awaited<ReturnType<typeof fetchTestSession>>;
// { token: string; roles: string[]; expiresAt: number }
```

`Awaited<ReturnType<typeof myAsyncFn>>` is one of the most useful idioms in SDET codebases — especially when writing Playwright fixtures or mocking async helpers in Vitest.

---

## 4. Deriving from Classes & Enums

### Classes: Instance Type vs. Constructor Type
A class name in TypeScript exists in **both** value space (the constructor function) and type space (the instance shape):

```ts
class AuthClient {
  constructor(public baseUrl: string) {}
  getToken(): string {
    return 'abc';
  }
}

// Using the class name as a type refers to an INSTANCE of AuthClient:
const client: AuthClient = new AuthClient('https://api.test');

// Using `typeof AuthClient` refers to the CONSTRUCTOR itself:
function createClient(ClientCtor: typeof AuthClient, url: string): AuthClient {
  return new ClientCtor(url);
}

// Built-in helpers for classes:
type ClientInstance = InstanceType<typeof AuthClient>;        // AuthClient
type ClientCtorArgs = ConstructorParameters<typeof AuthClient>; // [baseUrl: string]
```

### Enums
If you encounter a legacy `enum` in a codebase:
- `keyof typeof MyEnum` gives a union of the **enum member names** (keys).
- `${MyEnum}` (template literal) or `MyEnum` itself represents the **values**.

---

## 5. The One-Way Street: Values → Types (Never Types → Values)

You can always derive a **type** from a **runtime value** (`typeof`, `keyof`, `ReturnType`), because TypeScript sees your values at compile time.

You can **NEVER** derive a runtime value from a TypeScript type:

```ts
type Role = 'admin' | 'editor' | 'viewer';

// IMPOSSIBLE! `Role` is erased before JavaScript runs:
// const allRoles = Object.values(Role); // Error: 'Role' only refers to a type, but is being used as a value here.
```

If you need *both* a runtime list (e.g., to loop over in a test or validate an API response) *and* a static union type, **start with the runtime value** (`const ROLES = ['admin', 'editor', 'viewer'] as const`) and derive the type (`type Role = (typeof ROLES)[number]`).

---

## Hands-on Exercise

Given the following runtime definitions, derive the requested types **without manually repeating any string literals or object shapes**:

```ts
const TEST_SUITES = ['smoke', 'regression', 'contract', 'a11y'] as const;

const API_ROUTES = {
  users: '/api/v1/users',
  orders: '/api/v1/orders',
  health: '/api/v1/health',
} as const;

async function createOrderFixture(userId: string, itemCount: number) {
  return {
    orderId: `ord_${userId}_${itemCount}`,
    itemCount,
    createdAt: new Date().toISOString(),
  };
}
```

Derive:
1. `TestSuiteName` — union `'smoke' | 'regression' | 'contract' | 'a11y'`
2. `ApiRouteKey` — union `'users' | 'orders' | 'health'`
3. `ApiRoutePath` — union `'/api/v1/users' | '/api/v1/orders' | '/api/v1/health'`
4. `OrderFixture` — the resolved (unwrapped) return type of `createOrderFixture`
5. `CreateOrderArgs` — the parameter tuple of `createOrderFixture`

::: details Solution
```ts
type TestSuiteName = (typeof TEST_SUITES)[number];
type ApiRouteKey = keyof typeof API_ROUTES;
type ApiRoutePath = (typeof API_ROUTES)[ApiRouteKey];
type OrderFixture = Awaited<ReturnType<typeof createOrderFixture>>;
type CreateOrderArgs = Parameters<typeof createOrderFixture>;
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: `keyof` Type Operator](https://www.typescriptlang.org/docs/handbook/2/keyof-types.html)
- [TypeScript Handbook: `typeof` Type Operator](https://www.typescriptlang.org/docs/handbook/2/typeof-types.html)
- [TypeScript Handbook: Indexed Access Types](https://www.typescriptlang.org/docs/handbook/2/indexed-access-types.html)
- [TypeScript Reference: `Awaited`, `ReturnType`, `Parameters`](https://www.typescriptlang.org/docs/handbook/utility-types.html)

---

[← 1.7 Classes & TS-Only Features](./07-classes-and-ts-features) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.9 Annotations, Assertions & `satisfies` →](./09-annotations-and-satisfies)
