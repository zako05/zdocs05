---
description: Topic 6.5 — React Types Deep Dive. The React namespace, JSX.Element vs React.ReactElement vs React.ReactNode, JSX.IntrinsicElements, React.ElementType vs React.ComponentType, and global namespace augmentation for data-testid.
---

# 6.5 React Types Deep Dive

Understanding how `@types/react` is structured turns cryptic compiler errors like `Type 'ReactNode' is not assignable to type 'ReactElement'` into obvious fixes — and lets you safely extend React's built-in HTML attributes (such as adding `data-testid` globally).

---

## 1. The `React` Namespace

`@types/react` exports both runtime-aligned types and a `React` namespace (`declare namespace React { ... }`).

- With `"jsx": "react-jsx"`, you can reference `React.ReactNode`, `React.ComponentProps<'button'>`, etc. globally without importing `React`, **or** import types explicitly (`import type { ReactNode, ComponentProps } from 'react'`).
- **Rule of thumb**: Prefer `import type { ... } from 'react'` in strict ESM / library codebases (so types don't rely on UMD global ambient namespaces), and inspect `node_modules/@types/react/index.d.ts` whenever you need to see how a type is defined.

---

## 2. `JSX.Element` vs `React.ReactElement` vs `React.ReactNode`

These three types are constantly confused. Here is the exact hierarchy from **broadest** to **narrowest**:

| Type | What it allows | When to use it |
| :--- | :--- | :--- |
| **`React.ReactNode`** *(broadest)* | `ReactElement`, `string`, `number`, `bigint`, `Iterable<ReactNode>`, `ReactPortal`, `boolean`, `null`, `undefined` | **Default choice** for `children`, slot props (`header?: React.ReactNode`), and render-prop return types. |
| **`React.ReactElement<P, T>`** | Only a React element object (`{ type, props, key }`) — **no** strings, numbers, `null`, or booleans | When you need to inspect `element.props` or pass the value to `React.cloneElement(el)`. |
| **`React.JSX.Element`** *(narrowest alias)* | Literally `interface Element extends React.ReactElement<any, any> {}` | Return type of a JSX expression (`<div />`). Rarely needed as a manual annotation. |

```tsx
// ✅ Accepts <Icon />, "Loading...", 42, null, fragments, arrays
interface CardProps {
  title: React.ReactNode;
  children: React.ReactNode;
}

// ✅ Guarantees a clonable React element (rejects plain strings/null)
interface TooltipProps {
  trigger: React.ReactElement;
}
```

> **React 18 vs 19 Note**: In `@types/react` v18+, `React.FC` returns `React.ReactNode` (fixing the old React 17 bug where returning a string or `null` from a component caused a `JSX.Element` error). Also in React 19, `JSX` lives inside `React.JSX` rather than the global `JSX` namespace.

---

## 3. `JSX.IntrinsicElements`

`React.JSX.IntrinsicElements` is the giant interface mapping every lowercase HTML/SVG tag name (`'div'`, `'button'`, `'input'`, `'svg'`, etc.) to its exact attribute type:

```tsx
// Under the hood in @types/react:
// interface IntrinsicElements {
//   button: React.DetailedHTMLProps<React.ButtonHTMLAttributes<HTMLButtonElement>, HTMLButtonElement>;
//   input: React.DetailedHTMLProps<React.InputHTMLAttributes<HTMLInputElement>, HTMLInputElement>;
//   ...
// }

// Extract all valid HTML/SVG tag names:
type HtmlTag = keyof React.JSX.IntrinsicElements;

// Extract props for any tag dynamically:
type PropsOfTag<T extends keyof React.JSX.IntrinsicElements> =
  React.JSX.IntrinsicElements[T];
```

In practice, `React.ComponentProps<'button'>` and `React.ComponentPropsWithoutRef<'button'>` wrap `JSX.IntrinsicElements` for you and also work on custom React components!

---

## 4. `React.ElementType` vs `React.ComponentType`

When accepting a **component itself** as a prop (e.g., `Icon` or `as`), choose between these two:

- **`React.ComponentType<P>`**: Accepts **only** React function components or class components (`React.FC<P> | React.ComponentClass<P>`). It does **not** accept HTML tag strings like `'a'` or `'button'`.
- **`React.ElementType<P>`**: Accepts **both** React components **and** intrinsic HTML tag strings (`'a'`, `'button'`, `'div'`, etc.).

```tsx
interface NavItemProps {
  // Only accepts a React component like <HomeIcon />
  icon: React.ComponentType<{ className?: string }>;
  // Accepts 'a', 'button', OR a custom <RouterLink> component
  as?: React.ElementType;
  label: string;
}

export function NavItem({ icon: Icon, as: Component = 'a', label }: NavItemProps) {
  return (
    <Component>
      <Icon className="h-4 w-4" />
      <span>{label}</span>
    </Component>
  );
}
```

---

## 5. Global Namespace Augmentation: Adding `data-testid` Everywhere

By default, React's `HTMLAttributes<T>` accepts arbitrary `data-*` attributes only as untyped JSX props — you don't get autocomplete for `data-testid` or strict type checking (e.g., restricting it to a `string` or a union of known IDs) when spreading props or passing `ComponentProps<'button'>`.

You can augment `React.HTMLAttributes<T>` using **module augmentation** in a `.d.ts` file (e.g., `src/types/testing.d.ts`):

```ts
// src/types/testing.d.ts
import 'react';

declare module 'react' {
  interface HTMLAttributes<T> {
    'data-testid'?: string;
  }
}
```

Now **every** HTML element (`<div>`, `<button>`, `<input>`, `<section>`) and every `React.ComponentProps<'...'>` type automatically gets autocomplete and type safety for `'data-testid'?: string`!

```tsx
// ✅ Autocompletes 'data-testid' and enforces string
<button data-testid="submit-order">Submit</button>

// ❌ Type error: Type 'number' is not assignable to type 'string | undefined'
// @ts-expect-error
<button data-testid={123}>Submit</button>
```

> **Important**: Notice `import 'react';` at the top of `testing.d.ts`. Without an `import` or `export`, TypeScript treats the file as an ambient script rather than a module augmentation, which would overwrite the `'react'` module instead of merging into it!

---

## Hands-on Exercise: Global `data-testid` + Component Slot Typing

1. Create a `testing.d.ts` module augmentation that adds `'data-testid'?: string` and `'data-qa-state'?: 'loading' | 'ready' | 'error'` to `React.HTMLAttributes<T>`.
2. Build a `<TestCard>` component that accepts:
   - `icon: React.ComponentType<{ 'aria-hidden'?: boolean }>`
   - `title: React.ReactNode`
   - `wrapperAs?: React.ElementType` (default `'article'`)
   - `testId?: string`
3. Render `<Wrapper data-testid={testId} data-qa-state="ready">` with `<Icon aria-hidden />` and `{title}`.
4. Verify with `@ts-expect-error` that passing `data-qa-state="invalid"` or `icon="div"` fails type-checking.

::: details Solution
```ts
// src/types/testing.d.ts
import 'react';

declare module 'react' {
  interface HTMLAttributes<T> {
    'data-testid'?: string;
    'data-qa-state'?: 'loading' | 'ready' | 'error';
  }
}
```

```tsx
// src/components/TestCard.tsx
import type { ComponentType, ElementType, ReactNode } from 'react';

interface TestCardProps {
  icon: ComponentType<{ 'aria-hidden'?: boolean }>;
  title: ReactNode;
  wrapperAs?: ElementType;
  testId?: string;
}

export function TestCard({
  icon: Icon,
  title,
  wrapperAs: Wrapper = 'article',
  testId,
}: TestCardProps) {
  return (
    <Wrapper data-testid={testId} data-qa-state="ready">
      <Icon aria-hidden />
      <h3>{title}</h3>
    </Wrapper>
  );
}

// --- Type checks ---
const CheckIcon = (props: { 'aria-hidden'?: boolean }) => <svg {...props} />;

const ok = <TestCard icon={CheckIcon} title="Smoke Tests" wrapperAs="section" testId="card-1" />;

// @ts-expect-error — ComponentType does not accept intrinsic tag strings
const badIcon = <TestCard icon="div" title="Oops" />;

// @ts-expect-error — invalid data-qa-state literal
const badAttr = <div data-qa-state="broken" />;
```
:::

---

## Sources & Further Reading

- [React TypeScript Cheatsheet — Useful React Prop Type Examples](https://react-typescript-cheatsheet.netlify.app/docs/basic/getting-started/basic_type_example#useful-react-prop-type-examples)
- [Total TypeScript — ReactNode vs ReactElement vs JSX.Element](https://www.totaltypescript.com/jsx-element-vs-react-reactnode)
- [TypeScript Handbook — Declaration Merging & Module Augmentation](https://www.typescriptlang.org/docs/handbook/declaration-merging.html#module-augmentation)

---

Next: [6.6 Advanced React Patterns](./06-advanced-react-patterns) · Practice: [Section 6 Tests & Q&A](./tests-and-qa)
