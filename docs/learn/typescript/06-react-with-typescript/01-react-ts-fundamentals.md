---
description: Topic 6.1 — React with TypeScript Fundamentals. Complete walkthrough of all 21 free Total TypeScript React exercises, with explanations, SDET/RTL examples, and a hands-on exercise.
---

# 6.1 React with TypeScript Fundamentals

This topic covers the entire free **[Total TypeScript: React with TypeScript](https://www.totaltypescript.com/tutorials/react-with-typescript)** tutorial (21 exercises) — from configuring JSX in `tsconfig.json` to typing components, props, `children`, DOM events, `ComponentProps`, and every core React hook (`useState`, `useEffect`, `useCallback`, `useMemo`, `useRef`, `useReducer`).

---

## Interactive Exercise Checklist (21 Free Exercises)

Clone [total-typescript/react-typescript-tutorial](https://github.com/total-typescript/react-typescript-tutorial) or work through each lesson online and check them off as you go:

### Introduction
- [ ] [Adding React to a TypeScript project](https://www.totaltypescript.com/tutorials/react-with-typescript/introduction/adding-react-to-a-typescript-project)
- [ ] [TypeScript in React frameworks](https://www.totaltypescript.com/tutorials/react-with-typescript/introduction/typescript-in-react-frameworks)
- [ ] [Navigating JSX types](https://www.totaltypescript.com/tutorials/react-with-typescript/introduction/navigating-jsx-types)

### Components
- [ ] [Ensure props are present and defined](https://www.totaltypescript.com/tutorials/react-with-typescript/components/ensure-props-are-present-and-defined/solution)
- [ ] [Typing a component as a function](https://www.totaltypescript.com/tutorials/react-with-typescript/components/typing-a-component-as-a-function/solution)
- [ ] [Solving the `any` problem with `children`](https://www.totaltypescript.com/tutorials/react-with-typescript/components/solving-the-any-problem-with-children/solution)
- [ ] [Typing event handlers](https://www.totaltypescript.com/tutorials/react-with-typescript/components/typing-event-handlers/solution)
- [ ] [Using HTML props in React components](https://www.totaltypescript.com/tutorials/react-with-typescript/components/using-html-props-in-react-components)
- [ ] [Overriding and removing component props](https://www.totaltypescript.com/tutorials/react-with-typescript/components/overriding-and-removing-component-props/solution)
- [ ] [Extracting props from custom components](https://www.totaltypescript.com/tutorials/react-with-typescript/components/extracting-props-from-custom-components/solution)

### Hooks
- [ ] [Properly typing `useState`](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/properly-typing-usestate/solution)
- [ ] [Typing `useState` with `undefined`](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/typing-usestate-with-undefined/solution)
- [ ] [Calling `useState` with excess properties](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/calling-usestate-with-excess-properties/solution)
- [ ] [Solving errors with `useEffect`](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/solving-errors-with-useeffect/solution)
- [ ] [Typing the `useCallback` hook](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/typing-the-usecallback-hook/solution)
- [ ] [Typing the `useMemo` hook](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/typing-the-usememo-hook/solution)
- [ ] [Basic `useRef` typing](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/basic-useref-typing/solution)
- [ ] [Refs in React](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/refs-in-react)
- [ ] [`useRef` in HTML elements](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/useref-with-html-elements/solution)
- [ ] [Making a read-only ref mutable](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/making-a-read-only-ref-mutable/solution)
- [ ] [Typing state and actions for `useReducer`](https://www.totaltypescript.com/tutorials/react-with-typescript/hooks/typing-state-and-actions-for-usereducer/solution)

---

## 1. Setup & Navigating JSX Types

To use React with TypeScript, install `@types/react` and `@types/react-dom` alongside `react` and `react-dom`, and set `"jsx": "react-jsx"` in `tsconfig.json` (which uses React's automatic JSX runtime so you don't need `import React from 'react'` in every file).

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["DOM", "DOM.Iterable", "ES2022"],
    "jsx": "react-jsx",
    "strict": true
  }
}
```

**IDE Navigation Tip (Go to Definition)**: Cmd/Ctrl-clicking any intrinsic JSX tag like `<button>` or `<input>` jumps straight into `@types/react/index.d.ts` → `JSX.IntrinsicElements`. This is the fastest way to discover exact DOM prop and event handler types (e.g., `React.MouseEventHandler<HTMLButtonElement>` or `React.ChangeEventHandler<HTMLInputElement>`).

---

## 2. Typing Components, Props & `children`

### Function Components & Props
Prefer plain function declarations or arrow functions with a typed `props` parameter rather than `React.FC` (which has subtle drawbacks with generic components and default props):

```tsx
interface StatusBadgeProps {
  status: 'passed' | 'failed' | 'flaky';
  children: React.ReactNode;
}

export function StatusBadge({ status, children }: StatusBadgeProps) {
  return <span data-status={status}>{children}</span>;
}
```

- Always type `children` as `React.ReactNode` — it accepts JSX elements, strings, numbers, arrays, fragments, `null`, `undefined`, and booleans (anything React can render).
- If you accidentally return a non-JSX value (like a plain object) from a component, TypeScript won't complain until you render `<MyComponent />` — unless you annotate the return type or keep components returning JSX.

### Event Handlers
Use React's built-in handler types instead of `any` or raw DOM `Event`:

```tsx
interface FilterBarProps {
  onSearchChange: React.ChangeEventHandler<HTMLInputElement>;
  onResetClick: React.MouseEventHandler<HTMLButtonElement>;
  onSubmitForm: React.FormEventHandler<HTMLFormElement>;
}
```

Or type the event parameter inline when passing a callback:

```tsx
const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
  setQuery(e.currentTarget.value);
};
```

> **Tip**: `e.currentTarget` is always strongly typed to the element the handler is attached to (e.g., `HTMLInputElement`), whereas `e.target` is typed as `EventTarget` (because events bubble from child elements).

### Extending, Overriding & Extracting Component Props
Use `React.ComponentProps<'element'>` (or `ComponentPropsWithoutRef<'element'>`) to inherit all native HTML attributes without manually listing `className`, `disabled`, `aria-*`, `onClick`, etc.

```tsx
// 1. Inherit all native <button> props
type TestButtonProps = React.ComponentProps<'button'> & {
  variant: 'primary' | 'danger';
};

// 2. Override a native prop using Omit (otherwise intersecting creates `never` or an awkward union)
type CustomInputProps = Omit<React.ComponentProps<'input'>, 'onChange'> & {
  onChange: (value: string) => void;
};

// 3. Extract props from an existing custom component (great in RTL tests!)
type StatusBadgePropsExtracted = React.ComponentProps<typeof StatusBadge>;
```

**SDET / RTL Use Case**: Extracting props with `React.ComponentProps<typeof MyComponent>` lets you write reusable `renderComponent(overrides?: Partial<React.ComponentProps<typeof MyComponent>>)` helpers in tests even when the component doesn't export its `Props` interface!

---

## 3. Core Hooks Deep Dive

### `useState`
- **Type inference**: `useState(0)` infers `number`. Only pass a type argument when the initial value doesn't cover all future states (e.g., empty arrays or nullable data):
  ```tsx
  interface TestRun {
    id: string;
    passed: boolean;
  }

  // Empty array needs a type argument, otherwise it's inferred as never[]
  const [runs, setRuns] = useState<TestRun[]>([]);

  // Passing no initial value automatically unions with `undefined`: TestRun | undefined
  const [selectedRun, setSelectedRun] = useState<TestRun>();
  ```
- **Excess property checking gotcha**: TypeScript checks excess properties on fresh object literals passed directly to `setState({ id: '1', passed: true, extra: 123 })`, **except** inside an updater callback `setState((prev) => ({ ...prev, extra: 123 }))` where return type widening can silently allow extra keys unless you annotate the callback return type `setState((prev): TestRun => ({ ...prev, passed: false }))`.

### `useEffect`
`useEffect`'s callback must return **either `void` or a cleanup function `() => void`**. Two classic TypeScript errors:
1. Returning a `Promise` (from `async () => { ... }`): wrap the async call inside an inner function.
2. Implicitly returning a timer ID from `useEffect(() => setTimeout(fn, 500), [])`: wrap in curly braces and return a cleanup function:
   ```tsx
   useEffect(() => {
     const id = setTimeout(() => setExpired(true), 5000);
     return () => clearTimeout(id);
   }, []);
   ```

### `useCallback` & `useMemo`
- **`useCallback`**: Do **not** pass a type argument to `useCallback<...>()`. Type the parameters of the inline function instead — TypeScript infers the full function signature:
  ```tsx
  const handleSelect = useCallback((runId: string) => {
    setSelectedId(runId);
  }, []);
  ```
- **`useMemo`**: Usually inferred from the callback's return value. If you want to enforce a specific return type, annotate the callback return or pass the type argument `useMemo<TestRun[]>(() => ..., [runs])` (do **not** pass a function type like `useMemo<() => TestRun[]>`).

### `useRef` — The Two Overloads
`useRef` has two critically different behaviors depending on whether `null` is in the type argument vs initial value (in `@types/react` v18):

1. **DOM element ref (read-only `.current` managed by React)**:
   ```tsx
   // Type arg is HTMLInputElement (no `| null`), initial value is `null` -> RefObject<HTMLInputElement>
   const inputRef = useRef<HTMLInputElement>(null);
   // <input ref={inputRef} />
   // inputRef.current?.focus();
   ```
2. **Mutable instance value ref (timers, previous values, render counts)**:
   ```tsx
   // Include `| null` in the type arg -> MutableRefObject<number | null>
   const timerIdRef = useRef<number | null>(null);
   timerIdRef.current = window.setTimeout(() => {}, 1000); // Allowed!
   ```

> **React 19 Note**: In `@types/react` v19, `useRef` always requires an initial argument (`useRef<number | null>(null)`), and `RefObject<T>` is mutable (`current: T`) — unifying both patterns.

### `useReducer`
Model actions as a **discriminated union** so every `case` narrows `action` automatically:

```tsx
interface SuiteState {
  status: 'idle' | 'running' | 'done';
  passed: number;
  failed: number;
}

type SuiteAction =
  | { type: 'START' }
  | { type: 'RECORD_PASS' }
  | { type: 'RECORD_FAIL'; reason: string }
  | { type: 'FINISH' };

function suiteReducer(state: SuiteState, action: SuiteAction): SuiteState {
  switch (action.type) {
    case 'START':
      return { status: 'running', passed: 0, failed: 0 };
    case 'RECORD_PASS':
      return { ...state, passed: state.passed + 1 };
    case 'RECORD_FAIL':
      return { ...state, failed: state.failed + 1 };
    case 'FINISH':
      return { ...state, status: 'done' };
    default: {
      const _exhaustive: never = action;
      return state;
    }
  }
}
```

---

## Hands-on Exercise: Typed Test Runner Control Panel

Build a small `TestRunnerPanel` component and a typed RTL test helper:

1. Create `TestRunnerPanel` accepting:
   - `suiteName: string`
   - `onRunStart: (suiteName: string) => void`
   - All native `<section>` HTML attributes via `React.ComponentPropsWithoutRef<'section'>`
2. Inside the component:
   - Use `useReducer` with a discriminated union action (`START`, `PASS`, `FAIL`, `RESET`) to track `{ status, passed, failed }`.
   - Use `useRef<HTMLButtonElement>(null)` to focus the "Run Suite" button on mount inside `useEffect`.
3. Write a typed RTL helper `renderRunnerPanel(overrides?: Partial<React.ComponentProps<typeof TestRunnerPanel>>)` that renders the component with default props and verifies button focus and reducer state transitions.

::: details Solution
```tsx
import { useEffect, useReducer, useRef } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

type RunnerState = {
  status: 'idle' | 'running';
  passed: number;
  failed: number;
};

type RunnerAction =
  | { type: 'START' }
  | { type: 'PASS' }
  | { type: 'FAIL' }
  | { type: 'RESET' };

function runnerReducer(state: RunnerState, action: RunnerAction): RunnerState {
  switch (action.type) {
    case 'START':
      return { status: 'running', passed: 0, failed: 0 };
    case 'PASS':
      return { ...state, passed: state.passed + 1 };
    case 'FAIL':
      return { ...state, failed: state.failed + 1 };
    case 'RESET':
      return { status: 'idle', passed: 0, failed: 0 };
  }
}

type TestRunnerPanelProps = React.ComponentPropsWithoutRef<'section'> & {
  suiteName: string;
  onRunStart: (suiteName: string) => void;
};

export function TestRunnerPanel({
  suiteName,
  onRunStart,
  ...sectionProps
}: TestRunnerPanelProps) {
  const [state, dispatch] = useReducer(runnerReducer, {
    status: 'idle',
    passed: 0,
    failed: 0,
  });
  const runBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    runBtnRef.current?.focus();
  }, []);

  const handleStart: React.MouseEventHandler<HTMLButtonElement> = () => {
    dispatch({ type: 'START' });
    onRunStart(suiteName);
  };

  return (
    <section aria-label={suiteName} {...sectionProps}>
      <h2>{suiteName}</h2>
      <p>
        Status: {state.status} | Passed: {state.passed} | Failed: {state.failed}
      </p>
      <button ref={runBtnRef} type="button" onClick={handleStart}>
        Run Suite
      </button>
      <button type="button" onClick={() => dispatch({ type: 'PASS' })}>
        Record Pass
      </button>
    </section>
  );
}

// --- RTL Test Helper ---
function renderRunnerPanel(
  overrides: Partial<React.ComponentProps<typeof TestRunnerPanel>> = {}
) {
  const props: React.ComponentProps<typeof TestRunnerPanel> = {
    suiteName: 'Smoke Suite',
    onRunStart: vi.fn(),
    ...overrides,
  };
  return {
    user: userEvent.setup(),
    props,
    ...render(<TestRunnerPanel {...props} />),
  };
}

test('focuses Run Suite button on mount and starts suite', async () => {
  const { user, props } = renderRunnerPanel({ 'data-testid': 'runner' });
  const runButton = screen.getByRole('button', { name: 'Run Suite' });
  expect(runButton).toHaveFocus();

  await user.click(runButton);
  expect(props.onRunStart).toHaveBeenCalledWith('Smoke Suite');
  expect(screen.getByText(/Status: running/)).toBeInTheDocument();
});
```
:::

---

## Sources & Further Reading

- [Total TypeScript — React with TypeScript (Free 21-Exercise Tutorial)](https://www.totaltypescript.com/tutorials/react-with-typescript)
- [React Docs — Using TypeScript](https://react.dev/learn/typescript)
- [React TypeScript Cheatsheet — Basic Setup & Hooks](https://react-typescript-cheatsheet.netlify.app/docs/basic/setup)
- [Testing Library — React Testing Library Docs](https://testing-library.com/docs/react-testing-library/intro/)

---

Next: [6.2 Advanced Props](./02-advanced-props) · Practice: [Section 6 Tests & Q&A](./tests-and-qa)
