---
description: How Open Shadow DOM piercing works in Playwright — automatic piercing, nested shadow roots, css vs css:light, slots, XPath limits, and debugging tips.
---

# Open Shadow DOM Piercing in Playwright

## What Is Shadow DOM Piercing?

Normally, a Shadow Root acts as a **DOM boundary**: standard browser APIs like `document.querySelector('button')` stop at the shadow host and **cannot** see elements inside `#shadow-root`.

**Open Shadow DOM piercing** is Playwright's built-in ability to automatically traverse across any `mode: 'open'` shadow root boundaries when resolving locators—without needing special combinators (like the deprecated `>>>` or `/deep/`), manual `shadowRoot` evaluation, or extra configuration.

```
Document (Light DOM)
└── <checkout-app>                 ← Shadow Host 1
    └── #shadow-root (open)
        └── <payment-card>         ← Shadow Host 2 (nested!)
            └── #shadow-root (open)
                └── <button>Pay</button>   ← Playwright finds this directly
```

## How Playwright Pierces Open Shadow DOM

All modern Playwright locators pierce **arbitrary levels of nested open shadow roots** automatically:

```ts
// Recommended user-facing locators — all pierce open Shadow DOM automatically
await page.getByRole('button', { name: 'Pay' }).click();
await page.getByText('Order total').isVisible();
await page.getByTestId('submit-payment').click();

// Standard CSS locators also pierce open Shadow DOM automatically
await page.locator('checkout-app payment-card button').click();
await page.locator('button.pay-now').click();
```

### Controlling Piercing: `css=` vs `css:light=`

By default, Playwright's CSS engine pierces open shadow roots. If you explicitly want to match **only Light DOM** elements (ignoring anything inside shadow trees), use the `css:light=` engine prefix:

```ts
// Matches buttons anywhere, including inside open shadow roots (default)
page.locator('button');

// Matches ONLY buttons in the Light DOM (does NOT pierce shadow roots)
page.locator('css:light=button');
```

You can also target the shadow host first and chain into its shadow tree for tighter scoping:

```ts
// Scoped to a specific shadow host component
const card = page.locator('payment-card');
await card.getByRole('button', { name: 'Pay' }).click();
```

## Working with `<slot>` Elements

When a Web Component projects Light DOM children into a `<slot>`, Playwright matches the elements seamlessly whether you query from the page or from the host:

```html
<my-dialog>
  <!-- Projected into <slot> inside #shadow-root -->
  <button>Confirm</button>
</my-dialog>
```

```ts
await page.locator('my-dialog').getByRole('button', { name: 'Confirm' }).click();
```

## Limitations & Gotchas

1. **Only `open` Shadow DOM can be pierced**:
   If a component attaches its shadow root with `attachShadow({ mode: 'closed' })`, `element.shadowRoot` returns `null` to external scripts and **Playwright cannot pierce it**. If your team controls the component, use `mode: 'open'` (closed mode is not a security feature).
2. **XPath does NOT pierce Shadow DOM**:
   `page.locator('xpath=//button')` stops at shadow boundaries. Always prefer `getByRole` / `getByTestId` / CSS locators over XPath.
3. **`locator.evaluate()` runs in browser JS**:
   Inside `page.evaluate()` or `locator.evaluate()`, you are back in standard browser JavaScript—`document.querySelector()` will **not** pierce shadow roots unless you manually walk `.shadowRoot`.
4. **Shadow DOM is not an `<iframe>`**:
   Playwright pierces open Shadow DOM automatically, whereas `<iframe>` elements are separate documents and require `page.frameLocator('iframe')`.
5. **See also**: [Shadow DOM (JavaScript)](/notes/javascript/shadow-dom) for the underlying Web Components model (`open` vs `closed` roots and `<slot>`).

## Resources

- [Playwright Docs — Locate in Shadow DOM](https://playwright.dev/docs/locators#locate-in-shadow-dom)
- [Playwright Docs — CSS Selector Engine (`css` vs `css:light`)](https://playwright.dev/docs/other-locators#css-locator)
- [Playwright Docs — Locators Guide](https://playwright.dev/docs/locators)
- [MDN — Using Shadow DOM](https://developer.mozilla.org/en-US/docs/Web/API/Web_components/Using_shadow_DOM)
- [MDN — `Element.attachShadow()`](https://developer.mozilla.org/en-US/docs/Web/API/Element/attachShadow)
