---
description: What Shadow DOM is, open vs closed shadow roots, slots, and how Playwright pierces Shadow DOM during E2E testing.
---

# Shadow DOM

## What is Shadow DOM?

**Shadow DOM** is a browser standard (part of **Web Components**) that lets an HTML element attach a **hidden, encapsulated DOM subtree** (a *shadow tree*) to a regular DOM element (the *shadow host*).

Its main purpose is **encapsulation**:
- **Scoped CSS**: Styles inside a shadow tree don't leak out to the main document, and global page styles don't accidentally bleed in (except inherited CSS properties like `color`, `font-family`, and CSS custom properties `--var`).
- **Scoped DOM**: `document.querySelector()` from the main page **cannot** see elements inside a shadow root.

```
Document (Light DOM)
└── <user-card>                  ← Shadow Host
    └── #shadow-root (open)      ← Shadow Root
        ├── <style>...</style>   ← Scoped styles
        ├── <div class="card">
        │   └── <slot></slot>    ← Projects Light DOM children here
        └── <button>Follow</button>
```

Common places you'll encounter Shadow DOM:
- Design systems & Web Components (Lit, Stencil, Shoelace, Salesforce LWC)
- Native browser widgets (`<video>`, `<audio>`, `<input type="date">`, `<details>`)
- Embedded third-party widgets (chat bubbles, cookie banners, payment iframes/components)

## Open vs. Closed Shadow DOM

When a component creates a shadow root via `element.attachShadow({ mode })`, it chooses one of two modes:

| Mode | `element.shadowRoot` from JS | Playwright auto-piercing |
| --- | --- | --- |
| **`open`** | Returns the `ShadowRoot` object | **Yes** — pierced automatically by CSS & role/text locators |
| **`closed`** | Returns `null` (inaccessible from outside JS) | **No** — cannot be pierced by standard selectors |

## Slots (Light DOM vs. Shadow DOM)

A `<slot>` inside a shadow tree projects children placed inside the host element in the **Light DOM**:

```html
<my-modal>
  <!-- This lives in the Light DOM, projected into <slot> -->
  <p>Are you sure?</p>
</my-modal>
```

Keep this in mind when debugging selectors: the `<p>` is technically a child of `<my-modal>` in the Light DOM, even though it renders visually inside the shadow tree's layout.

## Playwright & SDET Gotchas

- **Playwright pierces `open` Shadow DOM by default**:
  Modern locators (`getByRole`, `getByText`, `getByLabel`, `getByTestId`) and standard CSS locators (`page.locator('my-card button')`) automatically traverse open shadow roots—no special `>>>` syntax needed.

  ```ts
  // Works automatically through open shadow roots
  await page.getByRole('button', { name: 'Follow' }).click();
  await page.locator('user-card button.primary').click();
  ```

- **XPath does NOT pierce Shadow DOM**:
  `locator('xpath=//button')` stops at shadow boundaries. Stick to Playwright's user-facing locators or CSS selectors.
- **`closed` Shadow DOM is a testing blocker**:
  Neither Playwright nor `document.querySelector` can inspect a `closed` shadow root. If a team ships `mode: 'closed'`, advocate for `mode: 'open'` (closed mode is not a real security boundary anyway) or expose accessible ARIA/Light DOM hooks.
- **Don't confuse Shadow DOM with `<iframe>`**:
  An `<iframe>` is a separate browsing context/document and requires `page.frameLocator('iframe')`. Shadow DOM lives in the **same** document and browsing context.
- **Deep dive**: See [Open Shadow DOM Piercing in Playwright](/notes/playwright/shadow-dom-piercing) for nested shadow roots, `css` vs `css:light`, and `evaluate()` caveats.

## Resources

- [MDN — Using Shadow DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM)
- [MDN — Using templates and slots](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_templates_and_slots)
- [Playwright — Locate in Shadow DOM](https://playwright.dev/docs/locators#locate-in-shadow-dom)
