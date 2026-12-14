---
description: "0.1 Modern JavaScript (ES2022+): async/await, Promise combinators (all, allSettled, race, any), destructuring, spread/rest, Map/Set, ES Modules, classes, optional chaining, nullish coalescing, and structuredClone."
---

# 0.1 Modern JavaScript (ES2022+)

TypeScript is a **superset of modern JavaScript** — every valid ES2022+ runtime feature works identically in TypeScript. If you are fluent with these core JavaScript patterns, learning TypeScript becomes purely about adding types on top rather than fighting runtime syntax at the same time.

*(Want coding drills on these patterns? Pair this guide with the [HackerRank JS Intermediate Study Plan](/learn/hackerrank).)*

---

## 1. `async` / `await` & Error Handling

Every `async` function **always returns a `Promise`**. Inside an `async` function, `await` pauses execution of *that function* until the awaited Promise settles (resolves or rejects).

```js
async function fetchOrder(orderId) {
  const response = await fetch(`https://api.example.com/orders/${orderId}`);

  // Gotcha: fetch() ONLY rejects on network failures, NOT on HTTP 404 or 500!
  if (!response.ok) {
    throw new Error(`GET /orders/${orderId} failed with HTTP ${response.status}`);
  }

  return response.json(); // returning a Promise inside async automatically unwraps it
}

// Handling errors with try / catch / finally
async function loadOrderSafely(orderId) {
  try {
    const order = await fetchOrder(orderId);
    console.log('Loaded order:', order.id);
    return order;
  } catch (error) {
    console.error('Failed to load order:', error.message);
    return null;
  } finally {
    // Always runs whether try succeeded or catch ran (great for test cleanup)
    console.log('Finished order lookup');
  }
}
```

### Common Pitfall: Sequential vs. Parallel `await`

```js
// SLOW (Sequential): waits for user (300ms), THEN waits for orders (300ms) = 600ms
const user = await fetchUser(id);
const orders = await fetchOrders(id);

// FAST (Parallel): starts both requests immediately = ~300ms
const [user, orders] = await Promise.all([
  fetchUser(id),
  fetchOrders(id),
]);
```

---

## 2. Promise Combinators (`all`, `allSettled`, `race`, `any`)

When seeding test data, firing concurrent API requests, or waiting for multiple Playwright actions, pick the right combinator:

| Method | Resolves When | Rejects When | SDET Use Case |
| :--- | :--- | :--- | :--- |
| **`Promise.all([...])`** | **All** promises resolve (returns array of values in input order) | **Any single** promise rejects (fail-fast) | Seeding 5 required users before a test; fetching independent resources in parallel |
| **`Promise.allSettled([...])`** | **All** promises finish (never rejects; returns `{ status: 'fulfilled', value }` or `{ status: 'rejected', reason }`) | Never rejects | Teardown/cleanup of 10 test resources where one 404 shouldn't abort deleting the other 9 |
| **`Promise.race([...])`** | The **first** promise settles (either resolves **or** rejects) | The **first** promise rejects | Adding a custom timeout to an async operation |
| **`Promise.any([...])`** | The **first** promise **resolves** | **All** promises reject (`AggregateError`) | Polling multiple redundant health-check endpoints and taking the first healthy one |

### SDET Examples

```js
// 1. Promise.allSettled — resilient test teardown (delete all created users even if one fails)
const createdUserIds = ['u-1', 'u-2', 'u-3'];

const results = await Promise.allSettled(
  createdUserIds.map((id) => fetch(`https://api.example.com/users/${id}`, { method: 'DELETE' }))
);

const failures = results.filter((r) => r.status === 'rejected');
if (failures.length > 0) {
  console.warn(`${failures.length} cleanup calls failed:`, failures);
}
```

```js
// 2. Promise.race — enforcing a hard timeout on a slow call
function withTimeout(promise, ms) {
  const timeout = new Promise((_, reject) => {
    setTimeout(() => reject(new Error(`Timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]);
}

const data = await withTimeout(fetch('https://api.example.com/slow-report'), 3000);
```

---

## 3. Destructuring (Objects, Arrays, Defaults, Renaming)

Destructuring unpacks properties from objects or elements from arrays cleanly — you see it constantly in Playwright fixtures (`async ({ page, request }) => ...`).

```js
const response = {
  status: 200,
  data: {
    id: 'ord_42',
    total: 99.5,
    customer: { email: 'qa@example.com' },
  },
};

// Object destructuring: basic, renaming (:), default values (=), and nested
const {
  status: httpStatus,                          // rename status -> httpStatus
  headers = {},                                // default if undefined
  data: { id, customer: { email } },           // nested destructuring
} = response;

console.log(httpStatus, id, email, headers);
// 200 'ord_42' 'qa@example.com' {}
```

```js
// Array destructuring (order matters)
const endpoints = ['/health', '/users', '/orders'];
const [healthUrl, , ordersUrl] = endpoints; // skip second item with empty slot
const [first, ...restEndpoints] = endpoints; // rest element collects the remainder
// first = '/health', restEndpoints = ['/users', '/orders']
```

```js
// Function parameter destructuring with defaults (standard options-object pattern)
function createTestUser({ role = 'member', verified = true, email } = {}) {
  return { email: email ?? `user-${Date.now()}@test.local`, role, verified };
}

createTestUser({ role: 'admin' }); // { email: 'user-...@test.local', role: 'admin', verified: true }
createTestUser();                  // works because of `= {}` default!
```

---

## 4. Spread (`...`) & Rest (`...`)

Same `...` syntax, opposite directions:
- **Spread** expands an iterable/object into individual elements or properties.
- **Rest** collects remaining elements or properties into a new array or object.

```js
// Object spread — immutable updates (shallow copy!)
const baseConfig = {
  baseURL: 'https://staging.example.com',
  retries: 1,
  headers: { 'x-env': 'staging' },
};

const ciConfig = {
  ...baseConfig,
  retries: 2, // later keys overwrite earlier keys
};

// Object rest — omit a property without mutating the original object
const { retries, ...configWithoutRetries } = ciConfig;
```

```js
// Array spread — combine or clone without mutating
const smokeTags = ['@smoke', '@auth'];
const allTags = [...smokeTags, '@checkout'];

// Function rest parameters — accept variable number of arguments
function logSteps(testName, ...steps) {
  console.log(`[${testName}]`, steps.join(' -> '));
}
logSteps('Checkout', 'Login', 'Add to cart', 'Pay');
```

> **Shallow Copy Warning**: `{ ...obj }` and `[...arr]` only copy one level deep. Nested objects like `baseConfig.headers` still share the same reference! For a true deep copy in ES2022+, use **`structuredClone(baseConfig)`**.

---

## 5. `Map` and `Set`

Plain objects (`{}`) and arrays (`[]`) are great, but `Map` and `Set` solve specific problems much more cleanly and performantly:

### `Set` — Unique Collections & $O(1)$ Lookups

```js
// Deduplicate an array in one line
const rawTags = ['@smoke', '@api', '@smoke', '@e2e'];
const uniqueTags = [...new Set(rawTags)]; // ['@smoke', '@api', '@e2e']

// Fast membership checks (O(1) vs Array.includes O(n))
const allowedStatuses = new Set([200, 201, 204]);
allowedStatuses.has(201); // true
allowedStatuses.add(202);
allowedStatuses.delete(204);
console.log(allowedStatuses.size); // 3
```

### `Map` — Key-Value Store for Dynamic Keys

Prefer `Map` over plain `{}` when keys are dynamic (user IDs, URLs, objects), added/deleted frequently, or you need `.size` without `Object.keys(obj).length`:

```js
const responseTimes = new Map();

responseTimes.set('/api/login', 142);
responseTimes.set('/api/orders', 310);

responseTimes.get('/api/login'); // 142
responseTimes.has('/api/cart');  // false
responseTimes.size;              // 2

// Iterate cleanly with for...of
for (const [endpoint, ms] of responseTimes) {
  console.log(`${endpoint}: ${ms}ms`);
}
```

---

## 6. ES Modules (`import` / `export`)

Modern Node.js (v22+) and TypeScript use **ES Modules (ESM)** rather than legacy CommonJS (`require` / `module.exports`).

### Named Exports (Preferred in TypeScript/SDET repos)

```js
// src/helpers/auth.js
export const DEFAULT_TIMEOUT = 5000;

export function buildBearerHeader(token) {
  return { Authorization: `Bearer ${token}` };
}
```

```js
// src/tests/login.spec.js
import { DEFAULT_TIMEOUT, buildBearerHeader } from '../helpers/auth.js';
import { buildBearerHeader as makeAuth } from '../helpers/auth.js'; // aliasing
import * as auth from '../helpers/auth.js';                           // namespace import
```

### Default Exports

```js
// src/pages/LoginPage.js
export default class LoginPage {
  // ...
}

// Consumer (can name the import anything — harder to refactor automatically!)
import LoginPage from '../pages/LoginPage.js';
```

> **SDET Best Practice**: Prefer **named exports** over default exports. Named exports give you consistent symbol names across the entire repo, better IDE auto-imports, and reliable Rename Symbol refactoring.

### Barrel Re-exports (`index.js`)

```js
// src/pages/index.js
export { LoginPage } from './LoginPage.js';
export { CartPage } from './CartPage.js';
```

---

## 7. Modern Classes (ES2022+)

Page Object Models and API clients rely heavily on ES2022+ class features: public class fields, native `#private` fields, `static` helpers, and `extends`/`super`.

```js
export class BasePage {
  // Public class field (initialized before constructor body)
  timeoutMs = 10_000;

  // True runtime private field (ES2022 `#` prefix — inaccessible outside this class)
  #baseUrl;

  constructor(page, baseUrl) {
    this.page = page;
    this.#baseUrl = baseUrl;
  }

  get baseUrl() {
    return this.#baseUrl;
  }

  async goto(path = '/') {
    await this.page.goto(`${this.#baseUrl}${path}`);
  }

  // Static factory / helper attached to the class itself, not instances
  static normalizePath(path) {
    return path.startsWith('/') ? path : `/${path}`;
  }
}

export class LoginPage extends BasePage {
  constructor(page, baseUrl) {
    super(page, baseUrl); // MUST call super() before accessing `this`
  }

  async login(email, password) {
    await this.goto('/login');
    await this.page.getByLabel('Email').fill(email);
    await this.page.getByLabel('Password').fill(password);
    await this.page.getByRole('button', { name: 'Sign in' }).click();
  }
}
```

---

## 8. Everyday ES2020–ES2023 Quality-of-Life Operators & Methods

| Feature | Syntax | What It Does | Why SDETs Love It |
| :--- | :--- | :--- | :--- |
| **Optional Chaining** | `res?.data?.user?.email` | Returns `undefined` instead of throwing `TypeError` if any link is `null`/`undefined` | Safely inspecting partial API payloads |
| **Nullish Coalescing** | `retries ?? 2` | Falls back ONLY for `null` or `undefined` (unlike `\|\|`, preserves `0`, `false`, `""`) | Avoiding bugs when `retries: 0` is intentionally set! |
| **`Array.prototype.at()`** | `items.at(-1)` | Negative indexing (last element = `-1`) | Grabbing the last log entry or latest breadcrumb without `items[items.length - 1]` |
| **`Object.hasOwn()`** | `Object.hasOwn(obj, 'id')` | Safe replacement for `obj.hasOwnProperty('id')` | Works even on `Object.create(null)` objects |
| **`structuredClone()`** | `structuredClone(fixture)` | Native deep clone for objects, arrays, `Date`, `Map`, `Set` | Cloning shared test fixtures without cross-test mutation |
| **Numeric Separators** | `30_000` | Visual grouping in numbers | Readable timeouts (`30_000` ms instead of `30000`) |

```js
// Classic bug with || vs ??
const configRetries = 0;
console.log(configRetries || 2); // 2  <-- BUG! 0 is falsy
console.log(configRetries ?? 2); // 0  <-- CORRECT! ?? only triggers on null/undefined
```

---

## Hands-on Exercise

**Scenario**: You are writing a helper to clean up test accounts after a Playwright suite.

Write a plain ES2022+ function `cleanupAccounts(accounts, deleteFn)` that:
1. Deduplicates `accounts` by `id` using a `Map` (keeping the first occurrence of each `id`).
2. Calls `deleteFn(account.id)` for all unique accounts **in parallel** using `Promise.allSettled`, so a failure on one account does not stop the others.
3. Returns `{ deleted: number, failedIds: string[] }`.

::: details Solution
```js
export async function cleanupAccounts(accounts, deleteFn) {
  // 1. Deduplicate by id while preserving order
  const uniqueById = new Map();
  for (const account of accounts) {
    if (!uniqueById.has(account.id)) {
      uniqueById.set(account.id, account);
    }
  }

  const ids = [...uniqueById.keys()];

  // 2. Delete all in parallel without failing fast
  const results = await Promise.allSettled(ids.map((id) => deleteFn(id)));

  // 3. Summarize outcomes
  let deleted = 0;
  const failedIds = [];

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      deleted++;
    } else {
      failedIds.push(ids[index]);
    }
  });

  return { deleted, failedIds };
}
```
:::

---

## Sources & Further Reading

- [MDN: Using Promises](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises)
- [MDN: JavaScript Modules (ESM)](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Modules)
- [MDN: Destructuring Assignment](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Destructuring_assignment)
- [ZDocs05: HackerRank JS Intermediate Study Plan](/learn/hackerrank)

---

[Section 0 Index](./) · [Next: 0.2 Node.js (v22+ LTS) & Package Managers →](./02-nodejs-and-package-managers)
