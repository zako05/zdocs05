---
description: "1.9 Annotations, Assertions & satisfies: required vs unnecessary annotations, as, non-null assertion (!), @ts-ignore vs @ts-expect-error vs @ts-nocheck, satisfies vs : Type vs as Type, and satisfies + as const."
---

# 1.9 Annotations, Assertions & `satisfies`

TypeScript gives you multiple ways to tell the compiler about a value's type: variable annotations (`: Type`), type assertions (`as Type`), non-null assertions (`!`), compiler directives (`@ts-expect-error`), and the `satisfies` operator. Choosing the right one is the difference between **ironclad safety** and **silently hiding bugs**.

---

## 1. Required vs. Unnecessary Annotations

| Place | Annotate? | Why |
| :--- | :---: | :--- |
| **Function parameters** | **Yes** | TS cannot infer parameter types (except inline callbacks) |
| **Unassigned `let` variables** | **Yes** | Otherwise inferred as `any` (evolving `any`) |
| **Local `const` variables** | Usually **No** | Inference is cleaner and preserves literal types |
| **Exported function return types** | **Often Yes** | Prevents accidental breaking changes in shared helpers & catches missing `return` |

---

## 2. Type Assertions (`as`) & Non-Null Assertions (`!`)

### `as Type` (Tell the Compiler: "Trust Me")
`as` **overrides** TypeScript's type checker. It performs **zero runtime conversion or validation**:

```ts
// DANGEROUS: `as` silences the compiler even when required properties are missing!
interface User {
  id: string;
  email: string;
}

const broken = {} as User;
broken.email.toLowerCase(); // Compiles with NO error, crashes at runtime!
```

When is `as` acceptable?
- Narrowing a DOM element from `Element` to `HTMLInputElement` when you know the selector guarantees it (or better yet, `instanceof HTMLInputElement`).
- Inside tests when intentionally constructing a malformed mock to test error handling (though `@ts-expect-error` is often even clearer).

Double assertions (`value as unknown as Target`) are a huge code smell — treat them as a last resort and leave a comment explaining why.

### Non-Null Assertion (`!`)
Adding `!` after an expression strips `null` and `undefined` from its type without a runtime check:

```ts
const apiKey = process.env.API_KEY!; // string (dangerous if env var is missing!)
```

Prefer an explicit runtime check that throws a clear error message instead of `!`:

```ts
function requireEnv(name: string): string {
  const val = process.env[name];
  if (!val) throw new Error(`Missing required env var: ${name}`);
  return val;
}
```

---

## 3. `@ts-ignore` vs. `@ts-expect-error` vs. `@ts-nocheck`

Sometimes you genuinely need to suppress a compiler error on a specific line. Never use `@ts-ignore` when `@ts-expect-error` exists:

| Directive | Behavior | When to Use |
| :--- | :--- | :--- |
| `// @ts-expect-error` | Suppresses an error on the next line **AND fails the build if NO error occurs** | **Negative type tests** (proving invalid code is rejected!) and temporary workarounds |
| `// @ts-ignore` | Blindly suppresses any error on the next line forever (even after the bug is fixed) | Avoid — goes stale silently |
| `// @ts-nocheck` | Disables TypeScript checking for the **entire file** | Only during legacy JS-to-TS migrations, never in new code |

### Using `@ts-expect-error` for Compile-Time Type Tests
SDETs can write **negative type tests** to verify that a strictly-typed helper rejects bad arguments:

```ts
function setEnv(env: 'local' | 'staging' | 'prod') {
  return env;
}

setEnv('staging'); // OK

// @ts-expect-error - invalid environment must be rejected at compile time
setEnv('production');
```

If someone accidentally loosens `setEnv(env: string)`, the `@ts-expect-error` line will **fail `tsc --noEmit`** with `Unused '@ts-expect-error' directive`!

---

## 4. The `satisfies` Operator (vs. `: Type` and `as Type`)

Introduced in TypeScript 4.9, `satisfies` solves a classic dilemma:
- **`: Type` (annotation)** validates the value's shape, **but widens the type** to `Type` — throwing away specific literal keys and types.
- **`as Type` (assertion)** doesn't even properly validate missing fields and also widens the type.
- **`satisfies Type`** validates that the expression matches `Type` **WITHOUT changing (widening) its inferred type!**

Compare all three side by side:

```ts
type RouteConfig = Record<string, string | { path: string; requiresAuth: boolean }>;

// 1. Variable annotation (`: RouteConfig`) — validates, but LOSES specific keys and shapes!
const routesAnnotated: RouteConfig = {
  home: '/',
  dashboard: { path: '/dashboard', requiresAuth: true },
};
// routesAnnotated.home.toUpperCase(); // Error: could be string OR object!
// routesAnnotated.nonExistent;        // Allowed because key is `string`!

// 2. Type assertion (`as RouteConfig`) — unsafe AND loses specific types!
const routesAs = {
  home: '/',
} as RouteConfig;

// 3. `satisfies RouteConfig` — VALIDATES shape AND PRESERVES exact inferred types!
const routes = {
  home: '/',
  dashboard: { path: '/dashboard', requiresAuth: true },
} satisfies RouteConfig;

routes.home.toUpperCase();          // OK! TS knows `routes.home` is `string`!
routes.dashboard.requiresAuth;      // OK! TS knows `routes.dashboard` is `{ path: string; requiresAuth: boolean }`!
// routes.nonExistent;              // Error: Property 'nonExistent' does not exist!
```

---

## 5. The Power Combo: `as const satisfies Type`

Combine `as const` (deep readonly + exact literals) with `satisfies` (compile-time schema validation) for **configs, test environments, and lookup tables**:

```ts
interface EnvConfig {
  readonly baseUrl: string;
  readonly retries: number;
}

export const ENVIRONMENTS = {
  local: { baseUrl: 'http://localhost:3000', retries: 0 },
  staging: { baseUrl: 'https://staging.example.com', retries: 2 },
  prod: { baseUrl: 'https://example.com', retries: 1 },
} as const satisfies Record<string, EnvConfig>;

// Benefits all at once:
// 1. Misspelling `retires: 2` fails immediately (checked by `satisfies`).
// 2. `keyof typeof ENVIRONMENTS` is `'local' | 'staging' | 'prod'` (NOT `string`!).
// 3. `ENVIRONMENTS.local.retries` has literal type `0`, and every property is `readonly`.
```

---

## Hands-on Exercise

1. Define `interface EndpointSpec { readonly method: 'GET' | 'POST' | 'DELETE'; readonly path: string; readonly auth: boolean }`.
2. Create an `ENDPOINTS` object with at least 3 endpoints (`listUsers`, `createUser`, `deleteUser`) using `as const satisfies Record<string, EndpointSpec>`.
3. Derive `type EndpointName = keyof typeof ENDPOINTS`.
4. Write a `getEndpoint(name: EndpointName)` helper and add 2 `@ts-expect-error` negative type tests proving that:
   - calling `getEndpoint('unknown')` is rejected, and
   - mutating `ENDPOINTS.listUsers.method = 'POST'` is rejected.

::: details Solution
```ts
interface EndpointSpec {
  readonly method: 'GET' | 'POST' | 'DELETE';
  readonly path: string;
  readonly auth: boolean;
}

const ENDPOINTS = {
  listUsers: { method: 'GET', path: '/api/users', auth: true },
  createUser: { method: 'POST', path: '/api/users', auth: true },
  deleteUser: { method: 'DELETE', path: '/api/users/:id', auth: true },
} as const satisfies Record<string, EndpointSpec>;

type EndpointName = keyof typeof ENDPOINTS;

function getEndpoint(name: EndpointName) {
  return ENDPOINTS[name];
}

// Valid usage
const spec = getEndpoint('listUsers');
const method: 'GET' = spec.method; // Preserved literal type!

// @ts-expect-error - invalid endpoint name must fail
getEndpoint('unknown');

// @ts-expect-error - ENDPOINTS is deeply readonly via `as const`
ENDPOINTS.listUsers.method = 'POST';
```
:::

---

## Sources & Further Reading

- [TypeScript 4.9 Release Notes: The `satisfies` Operator](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-4-9.html#the-satisfies-operator)
- [TypeScript 3.9 Release Notes: `@ts-expect-error` Comments](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-3-9.html#-ts-expect-error-comments)
- [Total TypeScript: `satisfies` vs Type Annotations vs `as`](https://www.totaltypescript.com/how-to-use-satisfies-operator)

---

[← 1.8 Deriving Types from Values](./08-deriving-types) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.10 Solving the 10 Most Common TS Errors →](./10-solving-ts-errors)
