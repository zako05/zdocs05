---
description: What hydration is in SSR apps, why hydration race conditions and premature interactivity cause flaky E2E tests, and how to handle them in Playwright.
---

# Hydration & Race Conditions

## What is Hydration?

In modern **SSR (Server-Side Rendering)** frameworks (Next.js, Nuxt, Remix, SvelteKit, Astro), the server sends pre-rendered **static HTML** to the browser first so the user sees content immediately (fast FCP/LCP).

At that moment, the page is **visible, but not interactive** — it is "dry" HTML with no JavaScript event listeners or state attached.

**Hydration** is the client-side step where the JavaScript bundle downloads, parses, executes, and **attaches event listeners, component state, and reactivity** onto the existing server-rendered DOM nodes without re-creating the DOM from scratch.

```
Server HTML arrives ──▶ Browser paints DOM ──▶ JS bundle loads & hydrates ──▶ Page is interactive
                        (elements visible,     (event handlers attached)
                         clicks do NOTHING!)
```

## Hydration Race Conditions & Premature Interactivity

**Premature interactivity** happens in the gap between **First Contentful Paint** (HTML is visible in the DOM) and **Time to Interactive** (hydration completes).

A **hydration race condition** occurs when a user — or a fast test runner like Playwright — interacts with an element *before* hydration finishes:

- **Swallowed clicks**: Playwright sees `<button>Submit</button>` is visible and enabled, clicks it immediately, and nothing happens because the `onClick` handler hasn't been attached yet.
- **Wiped form inputs**: Playwright types into an `<input>` before hydration finishes; when React/Vue hydrates, it reconciles the input back to its initial empty state (`value=""`), silently erasing what the test typed.
- **Hydration mismatch errors**: Server-rendered HTML differs from what the client renders (e.g., `Date.now()`, `Math.random()`, `window.innerWidth`, or locale/timezone differences), causing React/Vue to throw hydration warnings or blow away and re-render the subtree—detaching DOM nodes mid-test.

## Why Playwright Tests Hit This Constantly

Playwright's auto-waiting checks actionability (`visible`, `stable`, `receives events`, `enabled`), **not** whether a framework's JS event listener has finished attaching. To the browser, a server-rendered `<button>` looks 100% ready to click before a single byte of JS has executed.

## How to Handle It as an SDET

1. **Wait for an interactive signal, not just visibility**:
   Wait for a network response, a hydrated state attribute (e.g., `data-hydrated="true"`), or a UI transition that only exists after client JS runs.
2. **Use `toPass()` / web-first assertions for retryable flows**:
   If clicking a button should open a modal or navigate, assert the *effect* rather than assuming the click landed:

   ```ts
   await expect(async () => {
     await page.getByRole('button', { name: 'Sign in' }).click();
     await expect(page.getByRole('dialog')).toBeVisible();
   }).toPass();
   ```

3. **Avoid `waitForLoadState('networkidle')` as a crutch**:
   `networkidle` is fragile (polling, WebSockets, analytics keep the network busy) and doesn't guarantee JS execution/hydration finished. Prefer explicit UI/state readiness signals.
4. **Assert zero hydration errors in console**:
   Fail tests on `page.on('console', ...)` / `page.on('pageerror', ...)` when hydration mismatch warnings appear—they are real frontend bugs, not just test noise.
5. **Know modern framework mitigations**:
   - **Progressive / Selective Hydration** (React 18+ Suspense): hydrates prioritized/clicked subtrees first.
   - **Islands Architecture** (Astro): only hydrates interactive "islands", leaving static HTML untouched.
   - **Resumability** (Qwik): serializes listener references into HTML so no upfront hydration pass is needed.

## Resources

- [React Docs — `hydrateRoot`](https://react.dev/reference/react-dom/client/hydrateRoot)
- [web.dev — Rendering on the Web](https://web.dev/articles/rendering-on-the-web)
- [Playwright — Actionability](https://playwright.dev/docs/actionability)
- [Playwright — `expect.toPass()` Retrying Assertions](https://playwright.dev/docs/test-assertions#expecttopass)
