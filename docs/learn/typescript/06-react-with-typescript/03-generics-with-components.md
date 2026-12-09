---
description: Topic 6.3 — Generics with Components in React and TypeScript. Generic type helpers, generic components like DataTable<T>, TSX <T,> syntax gotcha, explicit JSX type arguments, generic hooks like useMutation, and generics vs discriminated unions.
---

# 6.3 Generics with Components

Whenever a component operates on arbitrary data shapes — such as a `<DataTable<T>>`, `<Select<T>>`, `<List<T>>`, or `<Form<T>>` — you want the type of the data passed in (`items: T[]`) to flow automatically into callbacks (`renderRow: (item: T) => React.ReactNode`, `onSelect: (item: T) => void`). Generics let you build these reusable components with zero `any` casts.

---

## 1. Generic Type Helpers for React

Before making whole components generic, you can build small generic type helpers to eliminate boilerplate across components and tests:

```tsx
// Reusable prop helper for any list-rendering component
type ListRenderProps<TItem> = {
  items: readonly TItem[];
  getKey: (item: TItem) => string;
  renderItem: (item: TItem) => React.ReactNode;
};

// Reusable async state type helper
type AsyncState<TData, TError = Error> =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'success'; data: TData }
  | { status: 'error'; error: TError };
```

---

## 2. Building a Generic Component: `<DataTable<T>>`

With a regular `function` declaration, adding a generic type parameter works identically to any TypeScript function:

```tsx
interface Column<TRow> {
  key: keyof TRow;
  header: string;
  render?: (value: TRow[keyof TRow], row: TRow) => React.ReactNode;
}

interface DataTableProps<TRow extends { id: string }> {
  rows: readonly TRow[];
  columns: readonly Column<TRow>[];
  onRowSelect?: (row: TRow) => void;
}

export function DataTable<TRow extends { id: string }>({
  rows,
  columns,
  onRowSelect,
}: DataTableProps<TRow>) {
  return (
    <table>
      <thead>
        <tr>
          {columns.map((col) => (
            <th key={String(col.key)}>{col.header}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} onClick={() => onRowSelect?.(row)}>
            {columns.map((col) => (
              <td key={String(col.key)}>
                {col.render ? col.render(row[col.key], row) : String(row[col.key])}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
```

When you use `<DataTable>` in JSX, TypeScript infers `TRow` from `rows` and automatically validates `columns` and `onRowSelect`:

```tsx
interface TestCase {
  id: string;
  title: string;
  status: 'passed' | 'failed';
}

const cases: TestCase[] = [
  { id: 'tc-1', title: 'Login succeeds', status: 'passed' },
];

// TRow is inferred as TestCase!
<DataTable
  rows={cases}
  columns={[
    { key: 'title', header: 'Test Case' },
    { key: 'status', header: 'Result' },
  ]}
  onRowSelect={(tc) => {
    // `tc` is automatically typed as `TestCase`!
    console.log(tc.title);
  }}
/>;
```

---

## 3. The TSX `<T,>` Syntax Gotcha

In `.tsx` files, the TypeScript parser treats `<T>` before an arrow function as a **JSX opening tag**, causing a syntax error!

```tsx
// ❌ Syntax error in .tsx — parser thinks `<T>` is a JSX element!
const List = <T>(props: { items: T[] }) => { ... };

// ✅ Fix 1: Trailing comma inside `<T,>`
const List = <T,>(props: { items: T[] }) => { ... };

// ✅ Fix 2: Add a constraint `<T extends unknown>` (or `<T extends { id: string }>`)
const List = <T extends unknown>(props: { items: T[] }) => { ... };

// ✅ Fix 3 (Recommended): Use a `function` declaration — no comma hack needed!
export function List<T>(props: { items: T[] }) { ... }
```

> **Also remember**: Avoid `React.FC` for generic components! `const Table: React.FC<TableProps<T>>` cannot declare a generic `<T>` parameter on the component itself. Plain `function` declarations handle generics effortlessly.

---

## 4. Passing Explicit Type Arguments in JSX

Sometimes TypeScript cannot infer `T` accurately (for example, when passing an empty array `rows={[]}` in a test, or when `T` is a union wider than the initial literal array). You can pass explicit type arguments directly in JSX:

```tsx
interface TestRun {
  id: string;
  env: 'staging' | 'prod';
}

// Explicit type argument in JSX:
<DataTable<TestRun>
  rows={[]}
  columns={[{ key: 'env', header: 'Environment' }]}
  onRowSelect={(run) => {
    // `run` is `TestRun`, NOT `never`!
    console.log(run.env);
  }}
/>;
```

**SDET / RTL Use Case**: When testing empty states (`rows={[]}`), passing `<DataTable<TestRun> rows={[]} ... />` keeps your column definitions and mock callback assertions strictly typed instead of collapsing to `never`.

---

## 5. Generic Custom Hooks (`useMutation`)

Generic hooks work just like generic utility functions. A common pattern in apps and test harnesses is a typed `useMutation` hook where `TVariables` and `TData` flow from the `mutationFn`:

```tsx
import { useState, useCallback } from 'react';

interface UseMutationOptions<TData, TVariables> {
  mutationFn: (variables: TVariables) => Promise<TData>;
  onSuccess?: (data: TData) => void;
}

export function useMutation<TData, TVariables = void>({
  mutationFn,
  onSuccess,
}: UseMutationOptions<TData, TVariables>) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const mutate = useCallback(
    async (variables: TVariables): Promise<TData> => {
      setIsLoading(true);
      setError(null);
      try {
        const result = await mutationFn(variables);
        onSuccess?.(result);
        return result;
      } catch (err) {
        setError(err);
        throw err;
      } finally {
        setIsLoading(false);
      }
    },
    [mutationFn, onSuccess]
  );

  return { mutate, isLoading, error };
}

// Usage: TVariables inferred as `{ suiteId: string }`, TData inferred as `{ runId: string }`
const triggerRun = useMutation({
  mutationFn: async (input: { suiteId: string }) => {
    const res = await fetch(`/api/suites/${input.suiteId}/run`, { method: 'POST' });
    return (await res.json()) as { runId: string };
  },
  onSuccess: (data) => {
    console.log('Started run:', data.runId);
  },
});
```

---

## 6. Generics vs. Discriminated Unions — When to Use Which?

A common pitfall is reaching for generics when a discriminated union is simpler (or vice versa):

| Use a **Discriminated Union** when... | Use a **Generic Component** when... |
| :--- | :--- |
| The set of variants is **closed & known** (e.g., `'info' \| 'error' \| 'confirm'` modal). | The consumer supplies **arbitrary data types** (`User`, `TestRun`, `Order`). |
| Each variant renders **different UI structure** and has different prop names. | The UI structure is **identical**; only the data payload type varies. |
| Example: `<StatusModal>`, `<Alert>`, `<Button variant="link" \| "action">`. | Example: `<DataTable<T>>`, `<Select<T>>`, `<Combobox<T>>`, `useMutation<TData, TVars>`. |

---

## Hands-on Exercise: Generic `<FilterableSelect<T>>` Component

Build a generic `<FilterableSelect<T>>` component and test it with RTL:

1. Accept:
   - `options: readonly T[]`
   - `getOptionLabel: (option: T) => string`
   - `getOptionValue: (option: T) => string`
   - `selectedValue?: string`
   - `onChange: (option: T) => void`
2. Render a `<select>` element whose `<option>` elements use `getOptionValue` and `getOptionLabel`.
3. When the user selects an option, find the matching `T` from `options` and call `onChange(matchedOption)`.
4. Write a Vitest + RTL test rendering `<FilterableSelect>` with an array of `{ id: string; browser: 'chromium' | 'firefox' | 'webkit' }` objects, verifying that `onChange` receives the full strongly typed object (not just a string).

::: details Solution
```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

interface FilterableSelectProps<T> {
  label: string;
  options: readonly T[];
  getOptionLabel: (option: T) => string;
  getOptionValue: (option: T) => string;
  selectedValue?: string;
  onChange: (option: T) => void;
}

export function FilterableSelect<T>({
  label,
  options,
  getOptionLabel,
  getOptionValue,
  selectedValue,
  onChange,
}: FilterableSelectProps<T>) {
  return (
    <label>
      {label}
      <select
        value={selectedValue}
        onChange={(e) => {
          const matched = options.find(
            (opt) => getOptionValue(opt) === e.currentTarget.value
          );
          if (matched) onChange(matched);
        }}
      >
        {options.map((opt) => {
          const val = getOptionValue(opt);
          return (
            <option key={val} value={val}>
              {getOptionLabel(opt)}
            </option>
          );
        })}
      </select>
    </label>
  );
}

// --- RTL Test ---
interface BrowserTarget {
  id: string;
  browser: 'chromium' | 'firefox' | 'webkit';
}

test('calls onChange with the full typed BrowserTarget object', async () => {
  const user = userEvent.setup();
  const targets: BrowserTarget[] = [
    { id: 'b1', browser: 'chromium' },
    { id: 'b2', browser: 'firefox' },
  ];
  const handleChange = vi.fn<(target: BrowserTarget) => void>();

  render(
    <FilterableSelect
      label="Target Browser"
      options={targets}
      getOptionValue={(t) => t.id}
      getOptionLabel={(t) => t.browser}
      onChange={handleChange}
    />
  );

  await user.selectOptions(screen.getByLabelText('Target Browser'), 'b2');
  expect(handleChange).toHaveBeenCalledWith({ id: 'b2', browser: 'firefox' });
});
```
:::

---

## Sources & Further Reading

- [React TypeScript Cheatsheet — Generic Components](https://react-typescript-cheatsheet.netlify.app/docs/advanced/types_react_api/#generic-components)
- [TypeScript Handbook — Generics](https://www.typescriptlang.org/docs/handbook/2/generics.html)
- [Total TypeScript — Passing Type Arguments to JSX Components](https://www.totaltypescript.com/tutorials/react-with-typescript)

---

Next: [6.4 Advanced Hooks](./04-advanced-hooks) · Practice: [Section 6 Tests & Q&A](./tests-and-qa)
