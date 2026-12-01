---
description: Comprehensive 8-phase study plan for Mock Service Worker (MSW v2) covering REST, GraphQL, WebSockets, Vitest, and Playwright integration.
---

# Mock Service Worker (MSW) — Comprehensive Study Plan

> **Goal**: Master network-level API mocking with [MSW v2](https://mswjs.io/) across browser dev, Node.js test runners (Vitest/Jest), and Playwright E2E tests — covering HTTP/REST, GraphQL, WebSockets, and SDET best practices.
>
> **Official Example Repos to Bookmark**:
> - [mswjs/examples](https://github.com/mswjs/examples) — Official starter templates (Vite, Vitest, React, GraphQL, Remix, Playwright, etc.)
> - [mswjs/playwright (`@msw/playwright`)](https://github.com/mswjs/playwright) — Official Playwright binding for MSW

---

## Phase 1: Browser & Architecture Foundations
> **Why it matters**: Unlike `jest.mock('axios')` or `vi.spyOn(global, 'fetch')`, MSW intercepts real outgoing requests at the **network boundary**. Understanding Service Workers explains *why* MSW works regardless of your HTTP client (`fetch`, `axios`, TanStack Query, Apollo) and *why* Playwright behaves differently when a Service Worker is active.

- [ ] [MDN: Web Workers API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Workers_API) — background threads, no direct DOM access, `postMessage` communication
- [ ] [MDN: Service Worker API](https://developer.mozilla.org/en-US/docs/Web/API/Service_Worker_API) — lifecycle (`register → install → activate`), `fetch` event interception, scope, and HTTPS/`localhost` rules
- [ ] [MSW Docs: Introduction & Philosophy](https://mswjs.io/docs) — network-level interception vs. module stubbing; Fetch API standard (`Request` / `Response`)
- [ ] Understand the two runtime adapters:
  - **Browser**: `setupWorker` (`msw/browser`) registers `mockServiceWorker.js` to intercept real browser traffic
  - **Node.js**: `setupServer` (`msw/node`) uses [`@mswjs/interceptors`](https://github.com/mswjs/interceptors) to intercept `http`, `https`, `fetch`, and `XMLHttpRequest`
- [ ] [MSW Docs: Comparison with other tools](https://mswjs.io/docs/comparison) — MSW vs. `nock`, `MirageJS`, `jest.mock`, and Playwright `page.route()`

---

## Phase 2: Quick Start & Environment Integrations
> **Why it matters**: MSW's biggest superpower is **one shared `handlers.ts`** reused across local dev, Storybook, Vitest/Jest, and Playwright. Getting the startup lifecycle and cleanup right prevents flaky tests and race conditions.

- [ ] [MSW Docs: Quick Start](https://mswjs.io/docs/quick-start) — install `msw`, create `src/mocks/handlers.ts`, and verify your first mocked response
- [ ] [MSW Docs: Browser Integration (`setupWorker`)](https://mswjs.io/docs/integrations/browser)
  - [ ] Generate worker script with `npx msw init <PUBLIC_DIR> --save` (e.g., `public/` in Vite/Next.js)
  - [ ] Conditionally start `worker.start()` in dev and **`await` it before mounting the app** (prevents early requests firing before the Service Worker activates)
  - [ ] Configure `onUnhandledRequest` (`'bypass'` vs. `'warn'` vs. `'error'`)
- [ ] [MSW Docs: Node.js Integration (`setupServer`)](https://mswjs.io/docs/integrations/node)
  - [ ] Wire `beforeAll(() => server.listen())`, `afterEach(() => server.resetHandlers())`, `afterAll(() => server.close())` in your Vitest/Jest setup file
  - [ ] Understand per-test runtime overrides (`server.use(...)`) and one-time handlers (`{ once: true }`)
- [ ] [MSW Docs: TypeScript Best Practices](https://mswjs.io/docs/best-practices/typescript) — typing `http.get<Params, RequestBody, ResponseBody>` and `HttpResponse.json<T>()`

---

## Phase 3: Mocking REST / HTTP APIs
> **Course**: [Egghead (Paid): Mock REST and GraphQL APIs with Mock Service Worker](https://egghead.io/courses/mock-rest-and-graphql-apis-with-mock-service-worker-8d471ece) (by MSW creator Artem Zakharchenko)
> **Docs**: [MSW Docs: Mocking REST APIs](https://mswjs.io/docs/network-behavior/rest)

- [ ] Intercept client-side & server-side HTTP requests (`http.get`, `http.post`, `http.put`, `http.patch`, `http.delete`, `http.all`)
- [ ] Master the Fetch-standard `HttpResponse` class (`HttpResponse.json`, `.text`, `.xml`, `.arrayBuffer`, `.formData`, custom headers & `Set-Cookie`)
- [ ] Read dynamic request inputs:
  - [ ] Path parameters (`params`) — e.g., `http.get('/api/users/:id', ({ params }) => ...)`
  - [ ] Query parameters (`new URL(request.url).searchParams`)
  - [ ] Request body (`await request.json()`, `request.text()`, `request.formData()`)
  - [ ] Headers & cookies (`request.headers`, `cookies`)
- [ ] Error & edge-case simulation:
  - [ ] HTTP error status responses (`400`, `401`, `403`, `404`, `500`)
  - [ ] Network failures (`HttpResponse.error()` — simulates offline/CORS/connection drop)
  - [ ] Response timing & latency (`await delay(500)`, `delay('infinite')` for loading states, `delay('real')`)
- [ ] Streaming & binary responses:
  - [ ] Respond with a `ReadableStream` (SSE / chunked streaming responses)
  - [ ] Binary payloads (images, PDFs, file downloads)
- [ ] Hybrid / passthrough patterns:
  - [ ] [MSW Docs: `passthrough()`](https://mswjs.io/docs/api/passthrough) — let a matched request hit the real network untouched
  - [ ] [MSW Docs: `bypass()`](https://mswjs.io/docs/api/bypass) — fetch the real response inside a handler and patch/augment it before returning
- [ ] Mock authentication flows (cookies, Bearer tokens, expired sessions, `401` refresh flows)
- [ ] Build a single source of truth for fixtures / test data across dev & tests

---

## Phase 4: Mocking GraphQL APIs
> **Docs**: [MSW Docs: Mocking GraphQL APIs](https://mswjs.io/docs/network-behavior/graphql)
> **Course**: Lessons 16–21 of [Egghead: Mock REST and GraphQL APIs with MSW](https://egghead.io/courses/mock-rest-and-graphql-apis-with-mock-service-worker-8d471ece)
> **Why it matters**: All GraphQL requests hit the same `POST /graphql` URL, so URL-based mocking breaks down. MSW parses the GraphQL query AST and matches by **operation name**.

- [ ] Intercept & mock GraphQL **queries** by operation name (`graphql.query('GetUser', ...)`)
- [ ] Intercept & mock GraphQL **mutations** (`graphql.mutation('UpdateUser', ...)`) and read `variables`
- [ ] Mock GraphQL errors (`HttpResponse.json({ errors: [{ message: '...' }] })`) vs. HTTP-level errors (`500`)
- [ ] Catch-all operations (`graphql.operation(...)`)
- [ ] Endpoint-specific GraphQL mocking (`graphql.link('https://api.example.com/graphql')`) when an app talks to multiple GraphQL backends
- [ ] Resolve GraphQL requests against a mock schema

---

## Phase 5: Mocking WebSocket APIs (`ws`)
> **Course**: [Egghead: Mocking WebSocket APIs with Mock Service Worker](https://egghead.io/courses/mocking-websocket-apis-with-mock-service-worker-9933b7f5) (by Artem Zakharchenko — 22 lessons)
> **Docs**: [MSW Docs: Mocking WebSockets](https://mswjs.io/docs/network-behavior/websocket)
> **Why it matters**: Real-time apps (chat, live crypto/market tickers, notifications, RPC streams) are notoriously flaky in E2E tests. MSW's `ws` API lets you deterministically script full-duplex socket events, disconnects, and server proxying.

- [ ] **Basics & Client Events**:
  - [ ] Define a WebSocket link (`ws.link('wss://...')`) and intercept `connection` events
  - [ ] Intercept client-sent messages (`client.addEventListener('message', ...)`) and reply with `client.send(...)`
  - [ ] Broadcast mocked messages to all connected clients (`chat.broadcast(...)` / `client.broadcast(...)`)
  - [ ] Modify client events and replay scripted conversations (e.g., chat or live price feeds)
  - [ ] Validate WebSocket payloads at runtime with [Zod](/notes/typescript/zod-and-valibot) for type-safe & runtime-safe messages
- [ ] **Connection Lifecycle & Closing**:
  - [ ] Close a client connection (`client.close()`), use custom close codes (e.g., `1000`, `4001`), and close multiple clients
- [ ] **Proxying & Real Server Interception**:
  - [ ] Connect to the actual WebSocket server (`server.connect()`)
  - [ ] Intercept server-to-client events (`server.addEventListener('message', ...)`)
  - [ ] Prevent server-to-client message forwarding (`event.preventDefault()`)
  - [ ] Send mocked client messages to the real server (`server.send(...)`)
  - [ ] Prevent server close events & control event propagation between listeners
  - [ ] Read and debug MSW WebSocket logs
- [ ] **Testing WebSockets**:
  - [ ] Test WebSockets in **Vitest** with MSW
  - [ ] Test WebSockets in **Playwright** with MSW
  - [ ] Override WebSocket event handling per test (`worker.use` / `server.use`)

---

## Phase 6: MSW Best Practices & Architecture (SDET Focus)
> **Docs**: [MSW Docs: Best Practices](https://mswjs.io/docs/best-practices/structuring-handlers)

- [ ] [Structuring Handlers](https://mswjs.io/docs/best-practices/structuring-handlers) — keep happy-path defaults in `handlers.ts`; inject error/edge cases locally per test via `server.use()`
- [ ] [Avoid Request Assertions](https://mswjs.io/docs/best-practices/avoid-request-assertions) — assert user-visible outcomes instead of coupling tests to spies on exact outgoing request bodies
- [ ] [Life-Cycle Events (`server.events` / `worker.events`)](https://mswjs.io/docs/api/life-cycle-events) — observe `request:start`, `request:match`, `request:unhandled`, `response:mocked`, `response:bypass` for logging/debugging (not test assertions)
- [ ] Strict test isolation: always `resetHandlers()` in `afterEach`, set `onUnhandledRequest: 'error'` in CI tests so unexpected API calls fail fast
- [ ] [Recipes](https://mswjs.io/docs/recipes) — polling, pagination, file uploads, cookies, custom response resolvers, Storybook ([`msw-storybook-addon`](https://github.com/mswjs/msw-storybook-addon))
- [ ] Explore [`@mswjs/data`](https://github.com/mswjs/data) for stateful in-memory CRUD mock databases

---

## Phase 7: Playwright + MSW Integration
> **Why it matters**: Playwright intercepts at the browser/CDP network layer (`page.route()`), while MSW's `setupWorker` intercepts *inside* the browser via a Service Worker. Understanding how they interact prevents "missing network events" and double-mocking bugs.

- [ ] [Playwright: (Experimental) Service Worker Network Events](https://playwright.dev/docs/service-workers-experimental)
  - [ ] Understand why `page.on('request')` / `page.route()` can miss requests intercepted by a Service Worker
  - [ ] Understand `PW_EXPERIMENTAL_SERVICE_WORKER_NETWORK_EVENTS` and `context.route()` vs. `page.route()`
  - [ ] Know how `serviceWorkers: 'block'` in `playwright.config.ts` disables MSW's Service Worker
- [ ] Compare Playwright MSW packages:
  - [ ] **Official**: [`@msw/playwright`](https://www.npmjs.com/package/@msw/playwright) ([GitHub](https://github.com/mswjs/playwright)) — maintained by the MSW team
  - [ ] **Community**: [`playwright-msw`](https://www.npmjs.com/package/playwright-msw) — popular community fixture wrapper
- [ ] Choose the right mocking boundary for E2E:
  - [ ] **Playwright native `page.route()` / `page.routeWebSocket()`** — simplest when E2E tests are standalone and don't share handlers with dev/Vitest
  - [ ] **MSW via `@msw/playwright` or `setupWorker`** — best when sharing one `handlers.ts` across dev, Storybook, Vitest, and Playwright
  - [ ] **MSW `setupServer` in Node** — needed when mocking **SSR server-side fetches** (e.g., Next.js Server Components / Remix loaders) that `page.route()` cannot see
  - [ ] **Rule**: Never mock the same endpoint in both MSW and `page.route()` simultaneously
- [ ] Debugging with [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer) — verify whether requests were fulfilled by MSW's Service Worker, bypassed, or dropped

---

## Phase 8: Hands-On Practice Projects
> **How to use this phase**: Build a small throwaway sandbox repo (e.g., `~/workspace/msw-sandbox`) or clone [`mswjs/examples`](https://github.com/mswjs/examples) and complete these 5 focused exercises in order.

### Exercise 1: Vitest + MSW (`setupServer`) — REST States & Isolation
- **App / Sandbox to use**: Scaffold a quick Vite React+TS app (`npm create vite@latest msw-sandbox -- --template react-ts`) with Vitest + Testing Library, or start from a Vitest example in [mswjs/examples](https://github.com/mswjs/examples).
- **Target API**: [JSONPlaceholder](https://jsonplaceholder.typicode.com/) (`GET https://jsonplaceholder.typicode.com/users` and `POST /posts`).
- **Approach**:
  - [ ] Build a simple `<UsersList />` component that fetches `/users`, shows a `Loading...` spinner, renders user names, and displays an error banner on failure
  - [ ] Create `src/mocks/handlers.ts` (happy path) and `src/mocks/server.ts` (`setupServer(...handlers)`)
  - [ ] Configure Vitest `setupFiles` with `beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))`, `afterEach(() => server.resetHandlers())`, `afterAll(() => server.close())`
  - [ ] Write 4 tests: happy path, loading state (`delay('infinite')`), server error (`500`), and network drop (`HttpResponse.error()`)
  - [ ] **Done when**: Deleting a handler or calling an unmocked URL immediately fails the test (`onUnhandledRequest: 'error'`), and running tests in reverse order never leaks overrides.
- **Refs**: [MSW Node Integration](https://mswjs.io/docs/integrations/node) · [Testing Library Docs](https://testing-library.com/docs/react-testing-library/intro/)

### Exercise 2: Hybrid `bypass()` + Zod Runtime Contract Validation
- **App / Sandbox to use**: Reuse `msw-sandbox` (Vitest or Node script).
- **Target API**: Real live endpoint (`GET https://jsonplaceholder.typicode.com/users/1`).
- **Approach**:
  - [ ] Define a `UserSchema` with [Zod](https://zod.dev/) matching `{ id, name, username, email }`
  - [ ] Inside an `http.get` handler, call `const realRes = await fetch(bypass(request))` to fetch live JSON from JSONPlaceholder
  - [ ] Validate `await realRes.json()` with `UserSchema.parse(...)` so breaking upstream API changes fail immediately
  - [ ] Patch one field (e.g., `name: 'Patched QA User'`) and return `HttpResponse.json({ ...data, name: 'Patched QA User' })`
  - [ ] **Done when**: Your test receives live upstream fields (`email`, `username`) combined with your patched `name`, and breaks loudly if you intentionally mismatch `UserSchema`.
- **Refs**: [MSW `bypass()` Docs](https://mswjs.io/docs/api/bypass) · [Zod & Valibot Note](/notes/typescript/zod-and-valibot)

### Exercise 3: GraphQL Query, Mutation & Error Mocking
- **App / Sandbox to use**: Add a `<Characters />` component in `msw-sandbox` using plain `fetch('https://rickandmortyapi.com/graphql', { method: 'POST', ... })`.
- **Target API**: [Rick and Morty GraphQL API](https://rickandmortyapi.com/graphql).
- **Approach**:
  - [ ] Write a `graphql.query('GetCharacters', ...)` handler returning 2 mocked characters
  - [ ] Test filtering by reading `variables` (e.g., `variables.name`) inside the handler
  - [ ] Override with a GraphQL-level error (`HttpResponse.json({ errors: [{ message: 'Rate limited' }] })`) and assert your UI handles `errors` even when HTTP status is `200`
  - [ ] **Done when**: Both happy-path character rendering and GraphQL `errors` UI states pass offline without hitting `rickandmortyapi.com`.
- **Refs**: [MSW GraphQL Docs](https://mswjs.io/docs/network-behavior/graphql)

### Exercise 4: WebSocket Mocking + Playwright (`ws.link` + `@msw/playwright`)
- **App / Sandbox to use**: Add a tiny `<PriceTicker />` component in `msw-sandbox` that opens `new WebSocket('wss://stream.example.com/prices')`, renders incoming `{ symbol, price }` JSON messages, and shows a `"Disconnected — Reconnecting..."` banner on `onclose`.
- **Approach**:
  - [ ] Install Playwright (`npm init playwright@latest`) and [`@msw/playwright`](https://www.npmjs.com/package/@msw/playwright) (or `setupWorker` in dev mode)
  - [ ] Define `const stream = ws.link('wss://stream.example.com/prices')` and push mocked price ticks via `client.send(JSON.stringify({ symbol: 'BTC', price: 95000 }))`
  - [ ] Write a Playwright test that verifies live price updates appear in the DOM as ticks arrive
  - [ ] Write a second test that calls `client.close(4001, 'Session expired')` and asserts the reconnect banner appears
  - [ ] Open **Playwright Trace Viewer** (`npx playwright show-trace`) to inspect how MSW's events show up in the trace
  - [ ] **Done when**: Both live tick rendering and disconnect/reconnect UI tests pass deterministically in <2 seconds with zero real WebSocket server running.
- **Refs**: [MSW WebSocket Docs](https://mswjs.io/docs/network-behavior/websocket) · [`@msw/playwright`](https://github.com/mswjs/playwright) · [Playwright Trace Viewer](https://playwright.dev/docs/trace-viewer)

### Exercise 5: Consolidate Notes in `zdocs05`
- **Approach**:
  - [ ] Create an MSW note in `zdocs05` summarizing `setupWorker` vs. `setupServer`, `passthrough()` vs. `bypass()`, WebSocket `ws.link()`, and Playwright + MSW boundaries (with `## Resources` links)
