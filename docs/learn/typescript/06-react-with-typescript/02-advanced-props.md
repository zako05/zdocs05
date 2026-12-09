---
description: Topic 6.2 — Advanced Props in React with TypeScript. Discriminated union props, destructuring, shared required props, boolean discriminators, Record<PropertyKey, never>, conditionally required props, mapped components, loose autocomplete, and single source of truth.
---

# 6.2 Advanced Props

Basic interfaces work for simple components, but real UI libraries and test dashboards constantly have **mutually exclusive props** or **conditionally required props**. Modeling these with optional `?` fields allows impossible states (like passing both `onConfirm` and `errorCode` to a modal, or passing neither). This topic covers how to make invalid prop combinations **compile-time errors**.

---

## 1. Discriminated Union Props & Destructuring

Instead of a bag of optional props, define a **discriminated union** keyed on a literal discriminant (commonly `variant`, `type`, or `mode`):

```tsx
type ModalProps =
  | {
      variant: 'no-title';
    }
  | {
      variant: 'title';
      title: string;
    };

export function Modal(props: ModalProps) {
  if (props.variant === 'no-title') {
    return <div>No title</div>;
  }
  // TypeScript narrows `props` to `{ variant: 'title'; title: string }`
  return <div>Title: {props.title}</div>;
}
```

### The Destructuring Gotcha
If you destructure `props` **before** checking the discriminant in older TypeScript versions (or when using default values), TypeScript can lose the correlation between `variant` and `title` unless you either:
1. Keep `props` intact (`if (props.variant === 'title') { const { title } = props; }`), **or**
2. Destructure only in TS 4.6+ without mutating/reassigning the discriminant:
   ```tsx
   export function Modal(props: ModalProps) {
     if (props.variant === 'title') {
       return <h1>{props.title}</h1>;
     }
     return <div>Minimal modal</div>;
   }
   ```
   > **Best Practice**: Do not destructure discriminated union props in the function parameter list (`({ variant, title }: ModalProps)` fails because `title` doesn't exist on the `'no-title'` branch!). Narrow `props` first, then destructure inside each branch.

---

## 2. Shared Required Props with Discriminated Unions

When every variant shares common props (e.g., `isOpen`, `onClose`, `testId`), intersect the shared base type with the union:

```tsx
type BaseAlertProps = {
  isOpen: boolean;
  onClose: () => void;
};

type VariantAlertProps =
  | { variant: 'info'; message: string }
  | { variant: 'error'; message: string; errorCode: number; onRetry: () => void }
  | { variant: 'confirm'; message: string; onConfirm: () => void };

export type AlertProps = BaseAlertProps & VariantAlertProps;
```

You can safely destructure the **shared** props at the top, and narrow the rest:

```tsx
export function Alert(props: AlertProps) {
  const { isOpen, onClose } = props;
  if (!isOpen) return null;

  if (props.variant === 'error') {
    return (
      <div role="alert">
        Error {props.errorCode}: {props.message}
        <button onClick={props.onRetry}>Retry</button>
        <button onClick={onClose}>Dismiss</button>
      </div>
    );
  }
  // ...
}
```

---

## 3. Boolean Discriminators & `Record<PropertyKey, never>`

Sometimes a component's API uses a boolean flag like `embedded?: boolean` or `isRemovable?: boolean` instead of a string `variant`.

### Boolean Discriminator Pattern
```tsx
type PanelProps =
  | {
      embedded: true;
      // No title allowed when embedded
      title?: never;
    }
  | {
      embedded?: false;
      title: string;
    };

// Valid:
// <Panel embedded />
// <Panel title="Test Results" />
// <Panel embedded={false} title="Test Results" />

// Compile error:
// <Panel embedded title="Nope" />
// <Panel /> (missing title when not embedded)
```

### Blocking Extra Props with `Record<PropertyKey, never>`
What if a component accepts **either** `{ label: string; onChange: (v: string) => void }` **or** no props at all? If you write `{} | { label: string; onChange: ... }`, TypeScript's `{}` means "any non-nullish value", so `<Input label="Only label" />` would **accidentally pass**!

Use `Record<PropertyKey, never>` (an explicitly empty object) or explicit `?: never` keys:

```tsx
type EmptyObject = Record<PropertyKey, never>;

// Better for JSX: explicitly forbid the paired props with `?: never`
type ControlledProps =
  | {
      value: string;
      onChange: (next: string) => void;
    }
  | {
      value?: never;
      onChange?: never;
    };
```

> **Why `?: never` beats `Record<PropertyKey, never>` in React**: When you intersect `ControlledProps` with `BaseProps` (like `placeholder?: string`), `Record<PropertyKey, never> & BaseProps` collapses every property in `BaseProps` to `never`! Using `value?: never; onChange?: never` only forbids the mutually exclusive keys while keeping all base props intact.

---

## 4. Conditionally Required Props (Paired Props)

A classic real-world case in SDET dashboards and form components: **either pass both `value` and `onChange`, or pass neither** (controlled vs uncontrolled input):

```tsx
type TextFieldProps = {
  label: string;
  placeholder?: string;
} & (
  | {
      value: string;
      onChange: React.ChangeEventHandler<HTMLInputElement>;
    }
  | {
      value?: undefined;
      onChange?: undefined;
    }
);

// Valid (uncontrolled):
// <TextField label="Username" />

// Valid (controlled):
// <TextField label="Username" value={name} onChange={(e) => setName(e.target.value)} />

// Type error (half-controlled):
// <TextField label="Username" value={name} />
```

---

## 5. Mapped Components & Single Source of Truth

When mapping an array of config objects or rendering a lookup map of components, derive your prop types from a **single source of truth** using `as const` and `keyof typeof`:

```tsx
const BADGE_VARIANTS = {
  passed: { bg: 'bg-green-100', label: 'Passed' },
  failed: { bg: 'bg-red-100', label: 'Failed' },
  skipped: { bg: 'bg-gray-100', label: 'Skipped' },
} as const;

type BadgeVariant = keyof typeof BADGE_VARIANTS; // 'passed' | 'failed' | 'skipped'

interface TestBadgeProps {
  variant: BadgeVariant;
}

export function TestBadge({ variant }: TestBadgeProps) {
  const { bg, label } = BADGE_VARIANTS[variant];
  return <span className={bg}>{label}</span>;
}
```

Adding a `'flaky'` entry to `BADGE_VARIANTS` automatically updates `BadgeVariant`, component props, and every test calling `<TestBadge variant="..." />` with zero manual type duplication.

---

## 6. Loose Autocomplete: `'sm' | 'md' | (string & {})`

Suppose you want a `size` or `icon` prop that gives IDE autocomplete for `'sm' | 'md' | 'lg'`, **while still allowing any arbitrary CSS string** like `'24px'`.

If you write:
```tsx
type Size = 'sm' | 'md' | 'lg' | string; // ❌ Simplifies to just `string`! Autocomplete is lost.
```
TypeScript eagerly widens literal unions merged with `string` into plain `string`.

The trick is intersecting `string` with `{}` (which prevents immediate union simplification while remaining assignable to any `string`):

```tsx
type LooseAutocomplete<T extends string> = T | (string & {});

type IconSize = LooseAutocomplete<'sm' | 'md' | 'lg'>;

interface IconProps {
  size: IconSize;
}

// IDE suggests 'sm' | 'md' | 'lg', AND accepts '24px' without error!
// <Icon size="sm" />
// <Icon size="24px" />
```

**SDET Use Case**: Typing `testId?: LooseAutocomplete<'login-btn' | 'submit-form' | 'error-banner'>` in shared page objects or component test helpers gives engineers instant autocomplete for standard test IDs without blocking ad-hoc IDs in new tests.

---

## Hands-on Exercise: Discriminated `<StatusBanner>` Component

Design a `<StatusBanner>` component for a CI/CD test dashboard:

1. **Shared props**: `testRunId: string` and `dismissible?: boolean`.
2. **Variants**:
   - `status: 'running'` — requires `progressPercent: number`; forbids `failedCount` and `onRetry`.
   - `status: 'passed'` — requires `durationMs: number`; forbids `progressPercent`, `failedCount`, and `onRetry`.
   - `status: 'failed'` — requires `failedCount: number` and `onRetry: () => void`; forbids `progressPercent`.
3. Add a `size?: LooseAutocomplete<'compact' | 'expanded'>` prop.
4. Write 3 valid JSX usages and 2 `@ts-expect-error` invalid usages to prove the type constraints work.

::: details Solution
```tsx
type LooseAutocomplete<T extends string> = T | (string & {});

type BaseBannerProps = {
  testRunId: string;
  dismissible?: boolean;
  size?: LooseAutocomplete<'compact' | 'expanded'>;
};

type BannerVariantProps =
  | {
      status: 'running';
      progressPercent: number;
      failedCount?: never;
      onRetry?: never;
    }
  | {
      status: 'passed';
      durationMs: number;
      progressPercent?: never;
      failedCount?: never;
      onRetry?: never;
    }
  | {
      status: 'failed';
      failedCount: number;
      onRetry: () => void;
      progressPercent?: never;
    };

export type StatusBannerProps = BaseBannerProps & BannerVariantProps;

export function StatusBanner(props: StatusBannerProps) {
  const { testRunId, size = 'expanded' } = props;

  switch (props.status) {
    case 'running':
      return (
        <div data-size={size}>
          Run {testRunId}: {props.progressPercent}% complete
        </div>
      );
    case 'passed':
      return (
        <div data-size={size}>
          Run {testRunId}: Passed in {props.durationMs}ms
        </div>
      );
    case 'failed':
      return (
        <div data-size={size} role="alert">
          Run {testRunId}: {props.failedCount} failed
          <button onClick={props.onRetry}>Retry</button>
        </div>
      );
  }
}

// --- Type Verification ---
const valid1 = <StatusBanner testRunId="r-1" status="running" progressPercent={45} size="compact" />;
const valid2 = <StatusBanner testRunId="r-2" status="passed" durationMs={1200} size="120px" />;
const valid3 = <StatusBanner testRunId="r-3" status="failed" failedCount={2} onRetry={() => {}} />;

// @ts-expect-error — 'passed' forbids onRetry
const invalid1 = <StatusBanner testRunId="r-4" status="passed" durationMs={500} onRetry={() => {}} />;

// @ts-expect-error — 'failed' requires failedCount and onRetry
const invalid2 = <StatusBanner testRunId="r-5" status="failed" progressPercent={50} />;
```
:::

---

## Sources & Further Reading

- [Total TypeScript — Loose Autocomplete Explained](https://www.totaltypescript.com/tips/create-autocomplete-helper-which-allows-for-arbitrary-values)
- [TypeScript Handbook — Narrowing & Discriminated Unions](https://www.typescriptlang.org/docs/handbook/2/narrowing.html#discriminated-unions)
- [React TypeScript Cheatsheet — Useful Patterns by Use Case](https://react-typescript-cheatsheet.netlify.app/docs/advanced/patterns_by_usecase)

---

Next: [6.3 Generics with Components](./03-generics-with-components) · Practice: [Section 6 Tests & Q&A](./tests-and-qa)
