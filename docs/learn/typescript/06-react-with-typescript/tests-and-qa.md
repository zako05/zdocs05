---
description: Section 6 Topic Tests & Q&A — Targeted quiz questions and short coding drills for Topics 6.1 through 6.7 (React with TypeScript), with collapsible answers and solutions.
---

# Section 6: Topic Tests & Q&A

Test your retention across all 7 topics of **Section 6: React with TypeScript**. Try answering each question or writing the type/code snippet in your head (or in your `ts-sdet-lab` scratch file) before expanding the answer.

---

## 6.1 React with TypeScript Fundamentals

### Q1. Why does `Omit<React.ComponentProps<'input'>, 'onChange'> & { onChange: (value: string) => void }` need `Omit`?
What goes wrong if you omit `Omit` and write `React.ComponentProps<'input'> & { onChange: (value: string) => void }`?

::: details Answer
Without `Omit`, TypeScript **intersects** the native `onChange?: React.ChangeEventHandler<HTMLInputElement>` with `(value: string) => void`, producing an overloaded/conflicting function type that is nearly impossible for callers to satisfy cleanly (and for non-function props like `size: number` vs `size: 'sm' | 'lg'`, intersecting produces `never`). Using `Omit` removes the original prop before replacing it.
:::

### Q2. Spot the `useRef` & `useEffect` Bugs
Why does TypeScript reject both snippets below (in `@types/react` v18)?

```tsx
const timerRef = useRef<number>(null);
timerRef.current = window.setTimeout(() => {}, 100); // Error 1

useEffect(() => setTimeout(() => console.log('done'), 100), []); // Error 2
```

::: details Solution
1. **Error 1**: `useRef<number>(null)` matches the **read-only DOM ref overload** (`RefObject<number>`, where `.current` is `readonly`). To make it mutable, include `| null` in the type argument: `useRef<number | null>(null)` → `MutableRefObject<number | null>`.
2. **Error 2**: An arrow function without `{}` implicitly returns the `Timeout` / `number` ID from `setTimeout`, but `useEffect` only allows returning `void` or a cleanup function `() => void`. Fix:
   ```tsx
   useEffect(() => {
     const id = setTimeout(() => console.log('done'), 100);
     return () => clearTimeout(id);
   }, []);
   ```
:::

### Q3. How do you extract the props type of a component that does NOT export its `Props` interface?
Write the one-liner for a component named `SuiteSummaryCard`.

::: details Answer
```tsx
type SuiteSummaryCardProps = React.ComponentProps<typeof SuiteSummaryCard>;
```
This is especially useful in React Testing Library test helpers (`renderCard(overrides?: Partial<React.ComponentProps<typeof SuiteSummaryCard>>)`).
:::

---

## 6.2 Advanced Props

### Q1. Why shouldn't you destructure discriminated union props in the component parameter list?
```tsx
type AlertProps =
  | { variant: 'info' }
  | { variant: 'error'; errorCode: number };

// Why does this fail?
function Alert({ variant, errorCode }: AlertProps) { ... }
```

::: details Answer
`errorCode` does not exist on the `{ variant: 'info' }` branch of the union, so TypeScript immediately errors when destructuring `errorCode` before narrowing `variant`. Keep `props` intact, narrow on `props.variant`, and then read `props.errorCode` inside the `'error'` branch.
:::

### Q2. Short Coding Drill: Paired Props (Controlled vs Uncontrolled)
Write a `SearchBoxProps` type where `label: string` is always required, and the caller must pass **either** both `value: string` and `onChange: (v: string) => void`, **or** neither.

::: details Solution
```tsx
type SearchBoxProps = {
  label: string;
} & (
  | { value: string; onChange: (v: string) => void }
  | { value?: never; onChange?: never }
);
```
:::

### Q3. How do you preserve IDE autocomplete for `'sm' | 'md' | 'lg'` while still accepting any arbitrary `string`?
Why doesn't `'sm' | 'md' | 'lg' | string` work?

::: details Answer
TypeScript simplifies `'sm' | 'md' | 'lg' | string` directly into `string`, discarding the literal suggestions. Instead, intersect `string` with `{}`:
```tsx
type Size = 'sm' | 'md' | 'lg' | (string & {});
```
:::

---

## 6.3 Generics with Components

### Q1. Why does `const List = <T>(props: { items: T[] }) => ...` cause a syntax error in a `.tsx` file?
Give two ways to fix it.

::: details Answer
In `.tsx` files, the parser interprets `<T>` as an opening JSX tag. Fixes:
1. Add a trailing comma: `const List = <T,>(props: { items: T[] }) => ...`
2. Add a constraint: `const List = <T extends unknown>(props: { items: T[] }) => ...`
3. *(Recommended)* Use a `function` declaration: `function List<T>(props: { items: T[] }) { ... }`
:::

### Q2. Short Coding Drill: Explicit JSX Type Arguments
You have `<DataTable<TRow>>` and in an RTL empty-state test you render `<DataTable rows={[]} columns={[{ key: 'title', header: 'Title' }]} />`. TypeScript complains that `'title'` is not assignable to `never`. How do you fix the JSX call?

::: details Solution
Pass the row type explicitly on the JSX tag so `TRow` isn't inferred as `never` from the empty array:
```tsx
<DataTable<TestCase>
  rows={[]}
  columns={[{ key: 'title', header: 'Title' }]}
/>
```
:::

### Q3. When should you prefer a discriminated union over a generic component?

::: details Answer
Use a **discriminated union** when the component has a **closed, known set of variants** with different prop shapes and rendering branches (e.g., `<Modal variant="confirm" | "error" | "info">`). Use a **generic component** when the UI structure is identical and the caller supplies **arbitrary data types** (`<DataTable<T>>`, `<Select<T>>`).
:::

---

## 6.4 Advanced Hooks

### Q1. Why does `return [value, setValue]` from a custom hook break destructuring types without `as const`?

::: details Answer
Without `as const`, TypeScript infers a **union array** `(T | Dispatch<SetStateAction<T>>)[]`, so both destructured elements get the union type instead of `[T, Dispatch<...>]`. Adding `as const` locks it to a `readonly` tuple with exact positional types.
:::

### Q2. Short Coding Drill: `createSafeContext<T>`
Write a minimal `createSafeContext<T>(name: string)` helper that returns `[useCtx, Provider]` as a tuple where `useCtx()` returns `T` (never `undefined`) and throws a clear error if used outside its provider.

::: details Solution
```tsx
import { createContext, useContext } from 'react';

export function createSafeContext<T>(name: string) {
  const Ctx = createContext<T | undefined>(undefined);
  Ctx.displayName = name;

  function useSafeContext(): T {
    const value = useContext(Ctx);
    if (value === undefined) {
      throw new Error(`use${name} must be used within a ${name}Provider`);
    }
    return value;
  }

  return [useSafeContext, Ctx.Provider] as const;
}
```
:::

### Q3. Why would you curry a custom hook?

::: details Answer
TypeScript doesn't support partial type argument inference on a single call (`useHook<TExplicit, _>(arg)`). Currying (`createHook<TExplicit>()(arg)` or `createSelectorHook(useStore)(selector)`) lets one type parameter be supplied or bound up front while the second is inferred from the call-site arguments.
:::

---

## 6.5 React Types Deep Dive

### Q1. Compare `React.ReactNode`, `React.ReactElement`, and `React.JSX.Element`. Which should you use for `children`?

::: details Answer
- `React.ReactNode` is the broadest (elements, strings, numbers, arrays, fragments, `null`, `undefined`, booleans) — **always use this for `children`**.
- `React.ReactElement<P, T>` represents only a React element object (`{ type, props, key }`), rejecting strings/null/booleans (useful before `React.cloneElement`).
- `React.JSX.Element` is a narrow alias for `React.ReactElement<any, any>`.
:::

### Q2. What is the difference between `React.ElementType` and `React.ComponentType`?

::: details Answer
`React.ComponentType<P>` accepts **only** React function/class components. `React.ElementType<P>` accepts **both** React components **and** intrinsic HTML/SVG tag strings like `'a'`, `'button'`, and `'div'`.
:::

### Q3. Short Coding Drill: Global `data-testid` Module Augmentation
Write the `.d.ts` snippet that adds `'data-testid'?: string` to every React HTML element — and explain why `import 'react'` is mandatory at the top of the file.

::: details Solution
```ts
import 'react';

declare module 'react' {
  interface HTMLAttributes<T> {
    'data-testid'?: string;
  }
}
```
`import 'react'` marks the file as an ES module so `declare module 'react'` **merges** into `@types/react` instead of treating the file as an ambient script that overwrites the entire `'react'` module declaration.
:::

---

## 6.6 Advanced React Patterns

### Q1. How does React 19 change typing `ref` on generic components compared to React 18?

::: details Answer
In React 18, `React.forwardRef` erases generic type parameters, requiring a typed wrapper like `fixedForwardRef`. In **React 19**, `ref` is passed as a regular prop (`ref?: React.Ref<HTMLUListElement>`), so generic function components accept `ref` directly with zero `forwardRef` workarounds.
:::

### Q2. Short Coding Drill: Polymorphic `as` Prop Type
Given `interface OwnProps { variant?: 'solid' | 'ghost' }`, write the generic `PolymorphicProps<E extends React.ElementType, OwnProps>` type so that `as="a"` unlocks `href` and forbids invalid props, without colliding with `OwnProps` or `as`.

::: details Solution
```tsx
type PolymorphicProps<E extends React.ElementType, OwnProps = {}> = OwnProps & {
  as?: E;
} & Omit<React.ComponentPropsWithoutRef<E>, keyof OwnProps | 'as'>;
```
:::

---

## 6.7 External React Libraries

### Q1. Why should `ExtendedRenderOptions` in a custom RTL `renderWithProviders` extend `Omit<RenderOptions, 'wrapper'>` instead of `RenderOptions`?

::: details Answer
Because `renderWithProviders` supplies its own internal `Wrapper` component containing `QueryClientProvider`, `AuthProvider`, etc. Omitting `'wrapper'` prevents individual tests from accidentally passing `wrapper:` and silently stripping out all application providers.
:::

### Q2. When wrapping `react-select`'s `<Select>` component, why must you forward all 3 generics (`Option`, `IsMulti`, `Group`)?

::: details Answer
`react-select` changes the type of `value` and `onChange` based on `IsMulti` (`SingleValue<Option>` when `false`, `MultiValue<Option>` when `true`). If you drop `IsMulti` or hardcode `boolean`, callers lose narrowing between single-select and multi-select callbacks.
:::

### Q3. In TanStack Query v5, why is `queryOptions({ queryKey, queryFn })` useful when writing typed wrapper hooks and tests?

::: details Answer
`queryOptions(...)` acts as a **single source of truth** that binds the exact `queryKey` tuple type to the `queryFn` return type. You can share the same options object across `useQuery`, `queryClient.prefetchQuery`, and `queryClient.getQueryData` in tests with full end-to-end type inference.
:::

---

Back to [Section 6 Overview & Capstone Project](./index)
