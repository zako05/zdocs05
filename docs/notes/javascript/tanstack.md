---
description: Overview of the TanStack ecosystem (Query, Router, Start, Table, Form, Virtual, DB) for React and other frameworks — what each library solves, when to use it, and SDET/Playwright gotchas.
---

# TanStack Ecosystem

## What is TanStack?

[**TanStack**](https://tanstack.com/) (originally famous for *React Query*) is a modular suite of **headless, framework-agnostic, TypeScript-first** libraries for modern web applications.

Its core philosophy:
- **Headless**: Ships zero CSS and zero UI components—TanStack handles complex state, caching, routing, and data logic while you own 100% of the markup and design system (Tailwind, shadcn/ui, MUI, etc.).
- **Framework-agnostic**: Built around framework-independent cores with adapters for **React, Vue, Solid, Svelte, Angular, and Lit** (exact adapter support varies per library).
- **100% Type-Safe**: Designed from the ground up for deep TypeScript type inference without boilerplate.
- **Modular**: Adopt a single library (e.g., just Query or Table) or combine them into a full-stack app with TanStack Start.

## Core Libraries & What to Use Them For

| Library | What it solves | When to use it |
| --- | --- | --- |
| **TanStack Query** | Asynchronous **server-state** management (caching, deduplication, background refetching, pagination, optimistic updates) | Almost any app fetching REST/GraphQL/RPC data—replaces hand-rolled `useEffect` + Redux/Zustand boilerplate for API data |
| **TanStack Router** | 100% **type-safe routing** with typed path params, JSON-first `searchParams`, route loaders, and built-in SWR caching | SPAs or full-stack React/Solid apps where URL state (filters, pagination, tabs) and type-safe links matter |
| **TanStack Start** | **Full-stack framework** built on TanStack Router + Vite + Nitro (streaming SSR, typed server functions, flexible deploy targets) | When you want a client-first full-stack React/Solid framework as an alternative to Next.js or Remix |
| **TanStack Table** | **Headless data grid** engine (sorting, filtering, pagination, grouping, column pinning, row selection) | Dashboards, admin panels, and financial/crypto tables where you need rich table behavior with custom UI |
| **TanStack Form** | **Headless form state** with fine-grained reactivity and type-safe validation (works with [Zod & Valibot](/notes/typescript/zod-and-valibot)) | Complex or large forms where re-render performance and strict TypeScript field typing matter |
| **TanStack Virtual** | **DOM virtualization** for vertical, horizontal, and grid layouts (fixed or dynamic item sizes) | Rendering thousands of list items or table rows smoothly by mounting only the rows currently in the viewport |
| **TanStack DB** | **Reactive client-side store** & sync layer extending TanStack Query with live local queries and instant optimistic writes | Real-time, local-first, or offline-capable apps that need normalized client collections without network waterfalls |

## Quick Mental Model: How They Fit Together

```
UI Layer (React / Vue / Solid / Svelte / Angular + your CSS)
  ├── TanStack Table + Virtual   ← Render huge, interactive data grids
  ├── TanStack Form (+ Zod/Valibot) ← Type-safe forms & validation
  ├── TanStack Router            ← Type-safe URLs, search params & loaders
  ├── TanStack Query / DB        ← Server-state caching, sync & mutations
  └── TanStack Start             ← Optional full-stack SSR + server functions (Vite + Nitro)
```

## SDET & Playwright Gotchas

If you test apps built with TanStack, watch out for these behaviors:

1. **TanStack Query retries failed requests by default (`retry: 3`)**:
   In negative Playwright tests where you mock a `500` API error via `page.route()`, the error UI won't appear immediately—Query retries 3 times with exponential backoff unless retries are disabled in test/query config.
2. **TanStack Query refetches on window focus (`refetchOnWindowFocus`)**:
   Switching tabs or focusing windows during E2E tests can trigger extra background network calls, making brittle `waitForResponse` assertions match the wrong request if not filtered carefully.
3. **TanStack Virtual only mounts visible DOM nodes**:
   In a virtualized 1,000-row table, `expect(page.getByRole('row')).toHaveCount(1000)` will **fail** because only ~15–30 rows exist in the DOM at once. Scroll the virtual scroll container to reach off-screen items, or assert `aria-rowcount` / API data instead.
4. **TanStack Table is headless—check accessibility**:
   Because Table doesn't render HTML itself, proper `<table>`/`role="grid"`, `aria-sort`, and keyboard navigation depend completely on the developer's markup.

## Resources

- [TanStack Homepage](https://tanstack.com/)
- [TanStack Query Docs](https://tanstack.com/query/latest)
- [TanStack Router Docs](https://tanstack.com/router/latest)
- [TanStack Start Docs](https://tanstack.com/start/latest)
- [TanStack Table Docs](https://tanstack.com/table/latest)
- [TanStack Form Docs](https://tanstack.com/form/latest)
- [TanStack Virtual Docs](https://tanstack.com/virtual/latest)
- [TanStack DB Docs](https://tanstack.com/db/latest)
