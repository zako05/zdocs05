---
description: "Section 4 of the Playwright for SDETs (TypeScript) study plan — mastering REST API testing, GraphQL operation-based mocking, WebSocket full-duplex interception, HAR replay, and Zod contract validation."
---

# Section 4: APIs — REST, GraphQL & WebSockets

Modern web applications are thin reactive shells over three network layers: **REST** endpoints for CRUD and auth, **GraphQL** gateways for typed data graphs, and **WebSockets** for real-time streams (live prices, blockchain/Blockbook sync, chat, notifications). Testing only through the UI is slow and brittle; testing only the backend misses how the UI handles partial errors, race conditions, and dropped sockets.

In this section, you will master Playwright's full network stack in strict TypeScript — from direct API contract testing with `APIRequestContext` + **Zod**, to hybrid `page.route()` response patching, operation-based **GraphQL** mocking, and full-duplex **WebSocket** interception with `page.routeWebSocket()`.

> **Companion Resources in ZDocs05**:
> - [Zod & Valibot Runtime Validation](/notes/typescript/zod-and-valibot) — schema-driven runtime validation for REST payloads, GraphQL envelopes, and WebSocket discriminated unions
> - [MSW (Mock Service Worker) Study Plan](/learn/msw) — when to share network mocks across unit, component, and E2E tests instead of using Playwright-only routes

---

## Study Checklist

- [ ] [4.1 REST API Testing, Interception & HAR Replay](./01-rest-api-testing-and-mocking) — `APIRequestContext`, typed REST client + Zod contract validation, `page.route()` (`fulfill`, `fetch` patching, `abort`), race-free `waitForResponse`, `routeFromHAR`, and Playwright vs MSW
- [ ] [4.2 GraphQL Testing & Operation-Based Mocking](./02-graphql-testing-and-mocking) — GraphQL fundamentals, typed `GraphQLClient` + Zod, routing `POST /graphql` by `operationName`, `route.fallback()` pass-through, partial data + `errors[]`, latency, and variable assertions
- [ ] [4.3 WebSocket Testing & Full-Duplex Mocking](./03-websocket-testing-and-mocking) — WebSocket & JSON-RPC fundamentals, `page.routeWebSocket()` pure mock vs `connectToServer()` MITM proxy, reconnect/backoff UI resilience, Zod `z.discriminatedUnion()` frame validation, and Playwright vs MSW `ws`
- [ ] [Section 4 Topic Tests & Q&A](./tests-and-qa) — 12 senior-SDET review questions and TypeScript coding drills covering REST, GraphQL, and WebSockets

---

## Choosing the Right Network Tool

| Layer / Goal | Playwright Primitive | When to Use |
| :--- | :--- | :--- |
| **Direct API & Contract Tests** | `APIRequestContext` (`request` fixture / `request.newContext()`) | Fast backend contract checks, test data seeding/cleanup, API login without launching a browser |
| **Deterministic UI Edge Cases (REST)** | `page.route()` + `route.fulfill()` / `route.abort()` | Simulating `429`, `500`, empty states, or offline failures without mutating backend state |
| **Hybrid Real-Backend Tests** | `page.route()` + `route.fetch()` | Hitting the real backend for 95% of fields while patching a feature flag, balance, or timestamp |
| **Offline Snapshot Replay** | `page.routeFromHAR()` | Freezing third-party APIs or complex read-only catalogs into versioned `.har` files |
| **GraphQL Operation Mocking** | `page.route('**/graphql', ...)` dispatching on `operationName` | Mocking one query/mutation while letting every other operation hit the real server via `route.fallback()` |
| **Real-Time Streams & Reconnects** | `page.routeWebSocket()` (`ws.send` / `ws.connectToServer()`) | Testing live tickers, JSON-RPC streams, malformed frames, and forced `1006` disconnect/reconnect UI |
| **Cross-Layer Shared Mocks** | [MSW (`/learn/msw`)](/learn/msw) | Sharing identical REST/GraphQL/WS handlers across Vitest/RTL, Storybook, and Playwright |

---

## Section 4 Capstone Project: Full-Stack API & Network Contract Suite

Build a production-grade network testing layer inside your `pw-sdet-lab` (or a dedicated Playwright TypeScript repo) that exercises **REST, GraphQL, and WebSockets** with zero `any` types and full Zod runtime validation.

### Architecture

```text
tests/
├── api/
│   ├── schemas/
│   │   ├── rest.schemas.ts          # Zod schemas for REST resources & error envelopes
│   │   ├── graphql.schemas.ts       # Generic GraphQL envelope + operation data schemas
│   │   └── ws.schemas.ts            # z.discriminatedUnion() for inbound/outbound WS frames
│   ├── clients/
│   │   ├── rest.client.ts           # Typed RestApiClient wrapping APIRequestContext + Zod
│   │   └── graphql.client.ts        # Generic GraphQLClient<TData, TVars> + Zod
│   └── mocks/
│       ├── graphql.mock.ts          # Operation-based mockGraphQL(page, handlers) helper
│       └── ws.controller.ts         # Controllable MockWebSocketController + Zod frame validator
├── fixtures/
│   └── network.fixtures.ts          # test.extend() wiring restClient, gqlClient, mockGql, wsMock
└── specs/
    ├── rest-contracts.spec.ts       # Direct API + hybrid route.fetch() + HAR replay
    ├── graphql-operations.spec.ts   # Operation mocking, partial errors, variable assertions
    └── websocket-resilience.spec.ts # Live stream ticks, MITM frame injection, 1006 reconnect UI
```

### Deliverables & Acceptance Criteria

1. **REST Layer (`rest-contracts.spec.ts`)**:
   - Seed and tear down a resource via `RestApiClient` (validating responses with Zod).
   - Patch a real `GET` response via `route.fetch()` to inject a banner or feature flag and assert the UI reflects it.
   - Verify race-free `Promise.all([page.waitForResponse(...), click])` on a form mutation and record/replay at least one endpoint with `page.routeFromHAR()`.
2. **GraphQL Layer (`graphql-operations.spec.ts`)**:
   - Execute a typed `query` and `mutation` directly through `GraphQLClient`, asserting both `data` and zero `errors`.
   - Intercept `POST /graphql` using `mockGraphQL()`: mock one `operationName` with **partial `data` + `errors[]`** (HTTP `200 OK`), while letting all other operations fall through via `route.fallback()`.
   - Assert exact outgoing GraphQL `variables` on a user-triggered mutation without brittle mocks.
3. **WebSocket Layer (`websocket-resilience.spec.ts`)**:
   - Drive a live feed (price ticker, order status, or chat) using `page.routeWebSocket()` and assert every frame against a Zod `z.discriminatedUnion()` schema.
   - Use `ws.connectToServer()` in proxy/MITM mode to inject a synthetic high-priority server event into a real stream.
   - Force an abnormal disconnect (`ws.close({ code: 1006 })`), verify the UI's "Reconnecting..." banner appears, and confirm automatic recovery on the reconnect attempt.
4. **Quality Gate**:
   - Zero TypeScript errors under `npx tsc --noEmit` with `"strict": true`.
   - Full suite passes cleanly in parallel: `npx playwright test --workers=4`.

---

**Start Section 4:** [4.1 REST API Testing, Interception & HAR Replay →](./01-rest-api-testing-and-mocking) · [Section 4 Topic Tests & Q&A →](./tests-and-qa)
