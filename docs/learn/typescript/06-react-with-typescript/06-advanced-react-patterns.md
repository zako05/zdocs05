---
description: Topic 6.6 — Advanced React Patterns with TypeScript. Typed React.lazy, render props, records of components with uniform props, forwardRef with generics (plus React 19 direct ref prop), typing HOCs, and polymorphic `as` components with defaults and refs.
---

# 6.6 Advanced React Patterns

Design systems, routing layers, and test harnesses rely on higher-level React composition patterns: lazy loading, render props, component registries, ref forwarding, HOCs, and polymorphic `as` components. These are the hardest patterns to type in React — and mastering them makes reading any production frontend codebase effortless.

---

## 1. Typed `React.lazy` (Default & Named Exports)

`React.lazy` expects a loader returning `Promise<{ default: React.ComponentType<P> }>`. It automatically preserves the lazy component's prop types `P`:

```tsx
import { lazy, Suspense } from 'react';

// Default export: prop types are inferred automatically
const TraceViewer = lazy(() => import('./TraceViewer'));

// Named export helper: preserves exact props of any named export!
function lazyNamed<
  TModule extends Record<string, React.ComponentType<any>>,
  TKey extends keyof TModule
>(loader: () => Promise<TModule>, exportName: TKey) {
  return lazy(() =>
    loader().then((mod) => ({ default: mod[exportName] }))
  );
}

// Usage:
const DiffPanel = lazyNamed(() => import('./DiffPanel'), 'DiffPanel');
```

---

## 2. Render Props

A render prop passes internal state back to the caller as a function argument (`children` or a named prop like `renderRow`). Combine it with generics so the caller gets full autocomplete on the yielded data:

```tsx
interface AsyncBoundaryProps<T> {
  data: T | undefined;
  isLoading: boolean;
  error: Error | null;
  children: (data: T) => React.ReactNode;
}

export function AsyncBoundary<T>({
  data,
  isLoading,
  error,
  children,
}: AsyncBoundaryProps<T>) {
  if (isLoading) return <div role="status">Loading...</div>;
  if (error) return <div role="alert">{error.message}</div>;
  if (data === undefined) return null;
  return <>{children(data)}</>;
}

// Usage: `runs` inside children is narrowed to `TestRun[]` (never undefined!)
<AsyncBoundary data={runs} isLoading={isLoading} error={error}>
  {(loadedRuns) => <span>Total runs: {loadedRuns.length}</span>}
</AsyncBoundary>;
```

---

## 3. Records of Components with Uniform Props

When mapping a union of keys (like `'table' | 'grid' | 'timeline'`) to a lookup object of components that all share the same props, use `Record<Key, React.ComponentType<SharedProps>>` (or `satisfies`):

```tsx
interface ViewProps {
  runs: readonly { id: string; passed: boolean }[];
}

const VIEW_COMPONENTS = {
  table: ({ runs }: ViewProps) => <table>{/* ... */}</table>,
  summary: ({ runs }: ViewProps) => <p>{runs.length} runs</p>,
} satisfies Record<string, React.ComponentType<ViewProps>>;

type ViewMode = keyof typeof VIEW_COMPONENTS; // 'table' | 'summary'

export function ReportView({ mode, runs }: { mode: ViewMode } & ViewProps) {
  const ActiveView = VIEW_COMPONENTS[mode];
  return <ActiveView runs={runs} />;
}
```

---

## 4. `forwardRef` with Generics (and the React 19 Direct `ref` Prop)

### The React 18 `forwardRef` Generic Limitation
In React 18, `React.forwardRef` strips generic type parameters from the component function — making `<DataTable<T>>` lose its generic inference when wrapped in `forwardRef`.

**Workaround 1 (Cleanest in React 18)**: Wrap `forwardRef` in a tiny typed helper (`fixedForwardRef`):

```tsx
import { forwardRef } from 'react';

function fixedForwardRef<T, P = {}>(
  render: (props: P, ref: React.Ref<T>) => React.ReactNode
): (props: P & React.RefAttributes<T>) => React.ReactNode {
  return forwardRef(render as any) as any;
}

// Now generic components keep full inference AND accept `ref`!
interface ListProps<T> {
  items: readonly T[];
  renderItem: (item: T) => React.ReactNode;
}

function ListInner<T>(
  { items, renderItem }: ListProps<T>,
  ref: React.ForwardedRef<HTMLUListElement>
) {
  return (
    <ul ref={ref}>
      {items.map((item, i) => (
        <li key={i}>{renderItem(item)}</li>
      ))}
    </ul>
  );
}

export const List = fixedForwardRef(ListInner);
```

### React 19 Update: `ref` Is Just a Regular Prop!
In **React 19**, `forwardRef` is no longer needed — function components accept `ref?: React.Ref<HTMLUListElement>` directly in `props`! Generics work naturally without any `fixedForwardRef` workaround:

```tsx
// React 19 — zero forwardRef boilerplate, generics work out of the box!
interface ListProps<T> {
  items: readonly T[];
  renderItem: (item: T) => React.ReactNode;
  ref?: React.Ref<HTMLUListElement>;
}

export function List<T>({ items, renderItem, ref }: ListProps<T>) {
  return (
    <ul ref={ref}>
      {items.map((item, i) => (
        <li key={i}>{renderItem(item)}</li>
      ))}
    </ul>
  );
}
```

---

## 5. Typing Higher-Order Components (HOCs)

An HOC takes a component `ComponentType<TProps>` and returns a new component with injected props removed (`Omit<TProps, keyof InjectedProps>`):

```tsx
interface WithTestEnvProps {
  env: 'local' | 'staging' | 'prod';
}

export function withTestEnv<TProps extends WithTestEnvProps>(
  WrappedComponent: React.ComponentType<TProps>
) {
  return function ComponentWithEnv(props: Omit<TProps, keyof WithTestEnvProps>) {
    const env = 'staging' as const; // e.g., read from context
    // Cast is standard at the HOC boundary because TS can't prove `Omit<T, K> & K` === `T` generically
    return <WrappedComponent {...(props as TProps)} env={env} />;
  };
}
```

---

## 6. Polymorphic `as` Components (with Defaults & Refs)

A polymorphic component like `<Button as="a" href="/docs">` changes its allowed HTML attributes based on the `as` prop — defaulting to `'button'` when `as` is omitted:

```tsx
type PolymorphicProps<
  E extends React.ElementType,
  OwnProps = {}
> = OwnProps & {
  as?: E;
} & Omit<React.ComponentPropsWithoutRef<E>, keyof OwnProps | 'as'>;

interface ButtonOwnProps {
  variant?: 'primary' | 'secondary';
}

export function Button<E extends React.ElementType = 'button'>({
  as,
  variant = 'primary',
  ...rest
}: PolymorphicProps<E, ButtonOwnProps>) {
  const Component = as ?? 'button';
  return <Component data-variant={variant} {...rest} />;
}

// ✅ Defaults to 'button': `type="submit"` is valid, `href` is rejected
// <Button type="submit">Run</Button>

// ✅ With `as="a"`: `href` is valid, `disabled` is rejected!
// <Button as="a" href="/reports">View Report</Button>
```

Adding ref forwarding to a polymorphic component uses `React.ComponentPropsWithRef<E>` (or `ref?: React.ComponentPropsWithRef<E>['ref']` in React 19).

---

## Hands-on Exercise: Polymorphic `<ActionLink>` Component

Build a polymorphic `<ActionLink>` component:

1. Default element is `'a'` (`E extends React.ElementType = 'a'`).
2. Own prop: `trackingId: string` (rendered as `data-tracking-id={trackingId}`).
3. Forwards all remaining props of `E` safely using `Omit<React.ComponentPropsWithoutRef<E>, 'trackingId' | 'as'>`.
4. Verify with JSX usages (and `@ts-expect-error`):
   - `<ActionLink trackingId="nav-home" href="/home">Home</ActionLink>` passes.
   - `<ActionLink as="button" trackingId="run-all" type="button" onClick={() => {}}>Run</ActionLink>` passes.
   - `<ActionLink as="button" trackingId="bad" href="/nope">Oops</ActionLink>` fails type-checking (`href` does not exist on `<button>`).

::: details Solution
```tsx
type PolymorphicProps<E extends React.ElementType, OwnProps = {}> = OwnProps & {
  as?: E;
} & Omit<React.ComponentPropsWithoutRef<E>, keyof OwnProps | 'as'>;

interface ActionLinkOwnProps {
  trackingId: string;
}

export function ActionLink<E extends React.ElementType = 'a'>({
  as,
  trackingId,
  ...rest
}: PolymorphicProps<E, ActionLinkOwnProps>) {
  const Component = as ?? 'a';
  return <Component data-tracking-id={trackingId} {...rest} />;
}

// --- Type Verification ---
const okLink = (
  <ActionLink trackingId="nav-home" href="/home">
    Home
  </ActionLink>
);

const okButton = (
  <ActionLink as="button" trackingId="run-all" type="button" onClick={() => {}}>
    Run
  </ActionLink>
);

// @ts-expect-error — `href` is not a valid prop on `<button>`
const badButton = (
  <ActionLink as="button" trackingId="bad" href="/nope">
    Oops
  </ActionLink>
);
```
:::

---

## Sources & Further Reading

- [Total TypeScript — Fixing `forwardRef` with Generics](https://www.totaltypescript.com/forwardref-with-generic-components)
- [React 19 Blog — `ref` as a Prop](https://react.dev/blog/2024/12/05/react-19#ref-as-a-prop)
- [React TypeScript Cheatsheet — Higher-Order Components](https://react-typescript-cheatsheet.netlify.app/docs/hoc/intro)

---

Next: [6.7 External React Libraries](./07-external-react-libraries) · Practice: [Section 6 Tests & Q&A](./tests-and-qa)
