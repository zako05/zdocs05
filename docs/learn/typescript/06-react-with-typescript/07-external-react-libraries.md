---
description: Topic 6.7 — External React Libraries with TypeScript. Wrapping React Hook Form useForm, React-Select generics, TanStack Query useQuery overloads and domain wrapper hooks, and typing React Testing Library custom renderWithProviders.
---

# 6.7 External React Libraries

Real React apps rarely use only built-in hooks — they wrap **React Hook Form**, **React-Select**, **TanStack Query**, and **React Testing Library**. Knowing how to inspect third-party generic signatures and build thin, strongly typed domain wrappers around them is one of the highest-leverage skills for senior frontend engineers and SDETs.

---

## 1. Wrapping React Hook Form (`useForm`)

When creating reusable form inputs (`<FormField>`) or custom form wrappers around `react-hook-form`, use `FieldValues`, `Path<TFieldValues>`, and `UseFormRegister<TFieldValues>` so field names autocomplete and typos fail at compile time:

```tsx
import {
  useForm,
  type FieldValues,
  type Path,
  type UseFormRegister,
} from 'react-hook-form';

interface FormInputProps<TFields extends FieldValues> {
  name: Path<TFields>;
  label: string;
  register: UseFormRegister<TFields>;
  error?: string;
}

export function FormInput<TFields extends FieldValues>({
  name,
  label,
  register,
  error,
}: FormInputProps<TFields>) {
  return (
    <div>
      <label htmlFor={name}>{label}</label>
      <input id={name} {...register(name)} />
      {error && <span role="alert">{error}</span>}
    </div>
  );
}

// Usage:
interface CreateSuiteForm {
  suiteName: string;
  retries: number;
}

function SuiteForm() {
  const { register, handleSubmit, formState: { errors } } = useForm<CreateSuiteForm>({
    defaultValues: { suiteName: '', retries: 2 },
  });

  return (
    <form onSubmit={handleSubmit((data) => console.log(data.suiteName))}>
      {/* `name` autocompletes strictly to 'suiteName' | 'retries' */}
      <FormInput
        name="suiteName"
        label="Suite Name"
        register={register}
        error={errors.suiteName?.message}
      />
    </form>
  );
}
```

---

## 2. Wrapping `react-select` Generics

`react-select`'s `<Select>` component has **three** generic type parameters:
`Select<Option, IsMulti extends boolean = false, Group extends GroupBase<Option> = GroupBase<Option>>`.

If you wrap `<Select>` without forwarding those generics, `onChange` loses its narrowing between single-select (`SingleValue<Option>`) and multi-select (`MultiValue<Option>`):

```tsx
import Select, { type GroupBase, type Props as SelectProps } from 'react-select';

export function AppSelect<
  Option,
  IsMulti extends boolean = false,
  Group extends GroupBase<Option> = GroupBase<Option>
>(props: SelectProps<Option, IsMulti, Group>) {
  return <Select {...props} classNamePrefix="app-select" />;
}

// Single-select: `selected` is `{ value: string; label: string } | null`
// <AppSelect options={envs} onChange={(selected) => console.log(selected?.value)} />

// Multi-select: `selected` is `readonly { value: string; label: string }[]`
// <AppSelect isMulti options={envs} onChange={(selected) => console.log(selected.length)} />
```

---

## 3. TanStack Query (`useQuery`) Overloads & Domain Wrapper Hooks

`useQuery` has multiple overloads and complex generics (`TQueryFnData`, `TError`, `TData`, `TQueryKey`). A very common mistake when wrapping `useQuery` is over-parameterizing your wrapper or losing `initialData` / `select` type narrowing.

### Pattern A: Domain-Specific Wrapper Hook (Recommended)
Use `queryOptions(...)` (TanStack Query v5) as a single source of truth for `queryKey` + `queryFn`, and let callers override safe options with `Omit<UseQueryOptions<...>, 'queryKey' | 'queryFn'>`:

```tsx
import { queryOptions, useQuery, type UseQueryOptions } from '@tanstack/react-query';

export interface TestRun {
  id: string;
  suite: string;
  status: 'passed' | 'failed';
}

export const testRunQueryOptions = (runId: string) =>
  queryOptions({
    queryKey: ['test-run', runId] as const,
    queryFn: async (): Promise<TestRun> => {
      const res = await fetch(`/api/runs/${runId}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json() as Promise<TestRun>;
    },
  });

export function useTestRun<TSelect = TestRun>(
  runId: string,
  options?: Omit<
    UseQueryOptions<TestRun, Error, TSelect, readonly ['test-run', string]>,
    'queryKey' | 'queryFn'
  >
) {
  return useQuery({
    ...testRunQueryOptions(runId),
    ...options,
  });
}

// Usage 1: data is `TestRun | undefined`
const { data: run } = useTestRun('run-42');

// Usage 2: `select` transforms data -> `status` is `'passed' | 'failed' | undefined`!
const { data: status } = useTestRun('run-42', {
  select: (r) => r.status,
});
```

---

## 4. Typing React Testing Library's `renderWithProviders`

This is the single most valuable React + TS pattern for SDETs. Instead of repeating `<QueryClientProvider>`, `<AuthProvider>`, and `<ThemeProvider>` in every test, create a strictly typed `renderWithProviders` wrapper that extends RTL's `RenderOptions`:

```tsx
import type { ReactElement, ReactNode } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

interface TestUser {
  id: string;
  role: 'admin' | 'qa';
}

export interface ExtendedRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  initialUser?: TestUser | null;
  theme?: 'light' | 'dark';
  queryClient?: QueryClient;
}

export function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });
}

export function renderWithProviders(
  ui: ReactElement,
  {
    initialUser = { id: 'u-1', role: 'qa' },
    theme = 'light',
    queryClient = createTestQueryClient(),
    ...renderOptions
  }: ExtendedRenderOptions = {}
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={{ theme }}>
          <AuthProvider value={{ user: initialUser, logout: vi.fn() }}>
            {children}
          </AuthProvider>
        </ThemeProvider>
      </QueryClientProvider>
    );
  }

  return {
    user: userEvent.setup(),
    queryClient,
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
  };
}
```

### Why This Pattern Shines in Test Suites
- **Fresh `QueryClient` per test** with `retry: false` prevents cache leakage and flaky timeouts.
- **Returns `user: userEvent.setup()`** and `queryClient` alongside all RTL queries (`rerender`, `unmount`, `container`).
- **Full type safety**: `Omit<RenderOptions, 'wrapper'>` prevents tests from accidentally overriding the provider wrapper while keeping all native RTL options (`container`, `baseElement`, `hydrate`, etc.).

---

## Hands-on Exercise: Typed `renderWithProviders` + `useTestRun` Test

1. Write a `createTestQueryClient()` helper and a `renderWithProviders(ui, options)` helper that wraps components in `QueryClientProvider` and a custom `TestEnvProvider` (`{ env: 'local' | 'staging' }`).
2. Create a small `<RunStatusView runId={string} />` component using `useTestRun(runId)` that displays `"Loading..."`, `"Error: ..."`, or `"Status: <status>"`.
3. Write a Vitest + RTL test that pre-populates the `queryClient` cache (`queryClient.setQueryData(['test-run', 'r-99'], { id: 'r-99', suite: 'API', status: 'passed' })`) via `renderWithProviders` and asserts `"Status: passed"` renders immediately.

::: details Solution
```tsx
import type { ReactElement, ReactNode } from 'react';
import { render, screen, type RenderOptions } from '@testing-library/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { createContext, useContext } from 'react';

interface TestRun {
  id: string;
  suite: string;
  status: 'passed' | 'failed';
}

const EnvContext = createContext<{ env: 'local' | 'staging' }>({ env: 'local' });

function createTestQueryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
}

interface CustomRenderOptions extends Omit<RenderOptions, 'wrapper'> {
  env?: 'local' | 'staging';
  queryClient?: QueryClient;
}

function renderWithProviders(
  ui: ReactElement,
  {
    env = 'local',
    queryClient = createTestQueryClient(),
    ...renderOptions
  }: CustomRenderOptions = {}
) {
  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={queryClient}>
        <EnvContext.Provider value={{ env }}>{children}</EnvContext.Provider>
      </QueryClientProvider>
    );
  }

  return {
    queryClient,
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
  };
}

function RunStatusView({ runId }: { runId: string }) {
  const { env } = useContext(EnvContext);
  const { data, isLoading, error } = useQuery<TestRun, Error>({
    queryKey: ['test-run', runId],
    queryFn: async () => {
      const res = await fetch(`/api/runs/${runId}`);
      return res.json() as Promise<TestRun>;
    },
  });

  if (isLoading) return <p>Loading...</p>;
  if (error) return <p role="alert">Error: {error.message}</p>;
  return (
    <p>
      [{env}] Status: {data?.status}
    </p>
  );
}

test('renders cached TestRun status from QueryClient', () => {
  const queryClient = createTestQueryClient();
  queryClient.setQueryData<TestRun>(['test-run', 'r-99'], {
    id: 'r-99',
    suite: 'API',
    status: 'passed',
  });

  renderWithProviders(<RunStatusView runId="r-99" />, {
    env: 'staging',
    queryClient,
  });

  expect(screen.getByText('[staging] Status: passed')).toBeInTheDocument();
});
```
:::

---

## Sources & Further Reading

- [Testing Library — Custom Render Setup](https://testing-library.com/docs/react-testing-library/setup/#custom-render)
- [TanStack Query — TypeScript Guide](https://tanstack.com/query/latest/docs/framework/react/typescript)
- [React Hook Form — TypeScript Support](https://react-hook-form.com/ts)
- [React TypeScript Cheatsheet — Recommended Libraries](https://react-typescript-cheatsheet.netlify.app/docs/basic/recommended/codebases)

---

Next: [Section 6: Topic Tests & Q&A](./tests-and-qa) · Back to [Section 6 Overview](./index)
