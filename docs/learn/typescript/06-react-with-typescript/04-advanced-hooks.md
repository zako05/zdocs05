---
description: Topic 6.4 — Advanced Hooks in React with TypeScript. Tuple returns with as const, createSafeContext<T>(), discriminated unions in useState, discriminated tuples in custom hooks, function overloads in hooks, and curried hooks.
---

# 6.4 Advanced Hooks

Custom hooks are where React's runtime state machines meet TypeScript's type inference. Getting return types, Context consumers, and overloaded hook signatures right eliminates repetitive `if (!ctx)` checks and makes both app code and RTL hook tests (`renderHook`) clean and rock-solid.

---

## 1. Returning Tuples with `as const`

When a custom hook returns an array like `[value, setValue]`, TypeScript infers a **union array** `(boolean | (() => void))[]` by default — breaking destructuring!

```tsx
// ❌ Inferred return type: (boolean | (() => void))[]
function useToggleBroken(initial = false) {
  const [on, setOn] = useState(initial);
  const toggle = () => setOn((prev) => !prev);
  return [on, toggle];
}

// ✅ `as const` locks the return type to `readonly [boolean, () => void]`
export function useToggle(initial = false) {
  const [on, setOn] = useState(initial);
  const toggle = useCallback(() => setOn((prev) => !prev), []);
  return [on, toggle] as const;
}

const [isOpen, toggleOpen] = useToggle(); // isOpen: boolean, toggleOpen: () => void
```

---

## 2. Strongly Typed `createSafeContext<T>()`

React's `createContext<T | null>(null)` forces every consumer to check `if (!ctx)` even when you know the component is wrapped in a provider. A tiny `createSafeContext<T>()` factory solves this once for your entire app and test suite:

```tsx
import { createContext, useContext } from 'react';

export function createSafeContext<T>(displayName: string) {
  const Context = createContext<T | undefined>(undefined);
  Context.displayName = displayName;

  function useSafeContext(): T {
    const value = useContext(Context);
    if (value === undefined) {
      throw new Error(
        `use${displayName} must be used within a ${displayName}Provider`
      );
    }
    return value;
  }

  return [useSafeContext, Context.Provider] as const;
}
```

### Usage in App & Tests
```tsx
interface AuthContextValue {
  user: { id: string; role: 'admin' | 'qa' } | null;
  logout: () => void;
}

export const [useAuth, AuthProvider] = createSafeContext<AuthContextValue>('Auth');

// Inside any component:
function ProfileBadge() {
  const { user } = useAuth(); // Guaranteed AuthContextValue — never undefined!
  return <span>{user?.role ?? 'guest'}</span>;
}
```

**SDET Benefit**: If a component test forgets to wrap a component in `<AuthProvider>`, `useAuth()` fails immediately with the clear error `useAuth must be used within a AuthProvider` instead of a cryptic `Cannot read properties of null`.

---

## 3. Discriminated Unions in `useState`

Avoid multiple independent booleans (`isLoading`, `isError`, `data`) that allow impossible states like `isLoading: true` AND `isError: true` simultaneously. Model the state as a discriminated union:

```tsx
type FetchState<T> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: T }
  | { status: 'error'; error: Error };

export function useFetchJson<T>(url: string) {
  const [state, setState] = useState<FetchState<T>>({ status: 'idle' });

  useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });

    fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<T>;
      })
      .then((data) => {
        if (!cancelled) setState({ status: 'success', data });
      })
      .catch((err) => {
        if (!cancelled) {
          setState({
            status: 'error',
            error: err instanceof Error ? err : new Error(String(err)),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return state;
}
```

Checking `if (state.status === 'success')` guarantees `state.data` is `T` (never `undefined`).

---

## 4. Discriminated Tuples in Custom Hooks

You can also return a **discriminated tuple** — where narrowing element `[0]` narrows element `[1]` (supported since TypeScript 4.6):

```tsx
type ResultTuple<T> =
  | readonly ['loading', undefined]
  | readonly ['error', Error]
  | readonly ['success', T];

export function useAsyncResult<T>(fn: () => Promise<T>): ResultTuple<T> {
  // ... state management ...
  return ['loading', undefined];
}

// Consumer:
const [status, value] = useAsyncResult(() => fetch('/api/runs').then((r) => r.json()));

if (status === 'error') {
  // `value` is narrowed to `Error`!
  console.error(value.message);
} else if (status === 'success') {
  // `value` is narrowed to `T`!
  console.log(value);
}
```

---

## 5. Function Overloads in Custom Hooks

Just like `useState` itself (`useState<T>(initial: T)` returns `T`, while `useState<T>()` returns `T | undefined`), you can overload custom hooks so the return type adapts to whether an initial value or option was passed:

```tsx
import { useState } from 'react';

// Overload 1: initial value provided -> guaranteed T
export function useStorageState<T>(
  key: string,
  initialValue: T
): readonly [T, React.Dispatch<React.SetStateAction<T>>];

// Overload 2: no initial value -> T | undefined
export function useStorageState<T>(
  key: string
): readonly [T | undefined, React.Dispatch<React.SetStateAction<T | undefined>>];

// Implementation signature (not directly visible to callers)
export function useStorageState<T>(key: string, initialValue?: T) {
  const [value, setValue] = useState<T | undefined>(() => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : initialValue;
  });

  return [value, setValue] as const;
}

const [theme, setTheme] = useStorageState('theme', 'dark'); // theme: string
const [token, setToken] = useStorageState<string>('token'); // token: string | undefined
```

---

## 6. Curried Hooks (Partial Type Argument Inference)

TypeScript does not allow partial type argument inference on a single function call (`useHook<TExplicit, /* infer me */>(...)` is illegal). If a hook needs one explicit type parameter (e.g., a domain model) and another inferred from arguments (e.g., a selector function), **curry the hook**:

```tsx
// Curried hook factory: caller specifies TStore once, selector return TSelected is inferred!
export function createSelectorHook<TStore>(useStore: () => TStore) {
  return function useStoreSelector<TSelected>(
    selector: (store: TStore) => TSelected
  ): TSelected {
    const store = useStore();
    return selector(store);
  };
}

// Usage:
interface TestDashboardStore {
  activeSuite: string;
  failedCount: number;
}
const [useDashboardStore, DashboardProvider] =
  createSafeContext<TestDashboardStore>('Dashboard');

const useDashboardSelector = createSelectorHook(useDashboardStore);

// `failedCount` is automatically inferred as `number` — no explicit generics needed at call sites!
const failedCount = useDashboardSelector((s) => s.failedCount);
```

---

## Hands-on Exercise: `createSafeContext` + `renderHook` Test

1. Implement `createSafeContext<T>(name: string)` and use it to create `TestEnvProvider` / `useTestEnv` storing `{ baseUrl: string; env: 'local' | 'staging' | 'prod' }`.
2. Build an overloaded `useFeatureFlag` hook:
   - `useFeatureFlag(flag: string, defaultValue: boolean): boolean`
   - `useFeatureFlag(flag: string): boolean | undefined`
3. Write two Vitest + `@testing-library/react` `renderHook` tests:
   - One verifying `useTestEnv()` throws a helpful error when rendered outside `<TestEnvProvider>`.
   - One verifying `useTestEnv()` returns the typed config when wrapped in `<TestEnvProvider>`.

::: details Solution
```tsx
import { createContext, useContext } from 'react';
import { renderHook } from '@testing-library/react';

export function createSafeContext<T>(name: string) {
  const Ctx = createContext<T | undefined>(undefined);
  Ctx.displayName = name;

  function useSafeCtx(): T {
    const val = useContext(Ctx);
    if (val === undefined) {
      throw new Error(`use${name} must be used within a ${name}Provider`);
    }
    return val;
  }

  return [useSafeCtx, Ctx.Provider] as const;
}

interface TestEnvConfig {
  baseUrl: string;
  env: 'local' | 'staging' | 'prod';
}

const [useTestEnv, TestEnvProvider] = createSafeContext<TestEnvConfig>('TestEnv');

const FLAGS: Record<string, boolean> = { darkMode: true };

export function useFeatureFlag(flag: string, defaultValue: boolean): boolean;
export function useFeatureFlag(flag: string): boolean | undefined;
export function useFeatureFlag(flag: string, defaultValue?: boolean) {
  return FLAGS[flag] ?? defaultValue;
}

// --- Tests ---
test('useTestEnv throws outside provider', () => {
  expect(() => renderHook(() => useTestEnv())).toThrow(
    'useTestEnv must be used within a TestEnvProvider'
  );
});

test('useTestEnv returns typed config inside provider', () => {
  const wrapper = ({ children }: { children: React.ReactNode }) => (
    <TestEnvProvider value={{ baseUrl: 'https://staging.app', env: 'staging' }}>
      {children}
    </TestEnvProvider>
  );

  const { result } = renderHook(() => useTestEnv(), { wrapper });
  expect(result.current.env).toBe('staging');
});
```
:::

---

## Sources & Further Reading

- [React Docs — `useContext` with TypeScript](https://react.dev/learn/typescript#typing-usecontext)
- [React TypeScript Cheatsheet — Context & Custom Hooks](https://react-typescript-cheatsheet.netlify.app/docs/basic/getting-started/context)
- [Testing Library — `renderHook` API](https://testing-library.com/docs/react-testing-library/api/#renderhook)

---

Next: [6.5 React Types Deep Dive](./05-react-types-deep-dive) · Practice: [Section 6 Tests & Q&A](./tests-and-qa)
