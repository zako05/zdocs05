---
description: "Section 1 Topic Tests & Q&A: targeted self-check questions and short coding drills with collapsible answers for Topics 1.1 through 1.11."
---

# Section 1: Topic Tests & Q&A

Use these targeted drills to test your recall after reading each topic guide in [Section 1](./). Try answering each question or writing the code **before** expanding the collapsible answer.

---

## 1.1 Setup & Build Process

**Q1.** Your Playwright test calls `await page.clik('#submit')` (a typo). Why does `npx playwright test` still launch a browser and only fail at runtime instead of refusing to start?

::: details Answer
Playwright uses a fast transpiler (Babel/SWC) that **strips TypeScript types without running the TypeScript type checker**. To catch type errors before launching browsers, you must run `tsc --noEmit` as a separate step locally and in CI.
:::

**Q2.** You write a database seeding script `scripts/seed.ts` and run it with `npx tsx scripts/seed.ts`. What two things should you do to ensure `scripts/seed.ts` is also statically type-checked?

::: details Answer
1. Include `"scripts"` in your `tsconfig.json`'s `"include"` array.
2. Run `tsc --noEmit` (e.g., via `npm run typecheck`) in CI and before commits, because `tsx` uses `esbuild` and does not type-check.
:::

---

## 1.2 Essential Types & Notations

**Q1.** What is the inferred type of `timeout` and `env` below, and why do they differ?

```ts
let timeout = 5000;
const env = 'staging';
```

::: details Answer
- `timeout` is inferred as `number` because `let` allows reassignment.
- `env` is inferred as the literal type `'staging'` because `const` cannot be reassigned.
:::

**Q2 (Drill).** Fix the return type and unsafe `JSON.parse` usage in this async helper:

```ts
interface User { id: number; email: string }

async function parseUser(rawJson: string): User {
  const data = JSON.parse(rawJson);
  return data;
}
```

::: details Solution
An `async` function must return `Promise<User>` (not `User`), and `JSON.parse` returns `any` by default, so you should type the intermediate result as `unknown` (or validate it before returning):

```ts
interface User { id: number; email: string }

async function parseUser(rawJson: string): Promise<User> {
  const data: unknown = JSON.parse(rawJson);
  if (
    typeof data === 'object' &&
    data !== null &&
    'id' in data &&
    typeof (data as Record<string, unknown>).id === 'number' &&
    'email' in data &&
    typeof (data as Record<string, unknown>).email === 'string'
  ) {
    return data as User;
  }
  throw new Error('Invalid User JSON');
}
```
:::

---

## 1.3 IDE Superpowers

**Q1.** You just ran `npm install` and switched git branches, and VS Code shows red squiggles on valid Playwright imports that pass `npx tsc --noEmit` in the terminal. What is the fastest fix?

::: details Answer
Open the Command Palette (`Cmd+Shift+P` / `Ctrl+Shift+P`) and run **`TypeScript: Restart TS Server`**. This reloads `tsserver` with the updated `node_modules` and `tsconfig.json`.
:::

**Q2.** Why should you use **Rename Symbol (`F2`)** instead of global Find-and-Replace when renaming a `submit()` method on `LoginPage`?

::: details Answer
Rename Symbol uses TypeScript's AST and type information, so it updates only references to `LoginPage.submit` across all files without accidentally renaming `CheckoutPage.submit`, comments, or string literals.
:::

---

## 1.4 Unions, Literals & Narrowing

**Q1.** Why does this code produce a TypeScript error even though `tokens.has('staging')` was checked?

```ts
const tokens = new Map<string, string>();
if (tokens.has('staging')) {
  const tok = tokens.get('staging');
  console.log(tok.length); // Error!
}
```

::: details Answer
TypeScript does not link `Map.has(key)` to `Map.get(key)` in control-flow narrowing, so `tokens.get('staging')` is still typed as `string | undefined`. Fix it by storing the result first and narrowing the variable:

```ts
const tok = tokens.get('staging');
if (tok !== undefined) {
  console.log(tok.length); // OK
}
```
:::

**Q2 (Drill).** Add an exhaustiveness check using `never` to this discriminated union handler so adding a new `status` variant causes a compile-time error:

```ts
type JobState =
  | { status: 'queued' }
  | { status: 'running'; progress: number }
  | { status: 'done'; url: string };

function describeJob(job: JobState): string {
  switch (job.status) {
    case 'queued': return 'Waiting...';
    case 'running': return `${job.progress}%`;
    case 'done': return `Artifact: ${job.url}`;
  }
}
```

::: details Solution
```ts
function assertNever(x: never): never {
  throw new Error(`Unhandled JobState: ${JSON.stringify(x)}`);
}

function describeJob(job: JobState): string {
  switch (job.status) {
    case 'queued':
      return 'Waiting...';
    case 'running':
      return `${job.progress}%`;
    case 'done':
      return `Artifact: ${job.url}`;
    default:
      return assertNever(job);
  }
}
```
:::

**Q3.** In `catch (err)`, why is `err` typed as `unknown` under `strict: true` instead of `Error`?

::: details Answer
Because JavaScript allows throwing *any* value (`throw 'oops'`, `throw 404`, `throw null`). Typing `err` as `unknown` forces you to narrow it (e.g., `err instanceof Error`) before reading `err.message`.
:::

---

## 1.5 Objects & Utility Types

**Q1.** What happens when two types with conflicting property types (`{ id: string }` and `{ id: number }`) are combined with `interface extends` vs. `&`?

::: details Answer
- `interface B extends A` **errors immediately** at the interface declaration.
- `A & B` **does not error at declaration** — instead, the conflicting property `id` silently becomes `string & number`, which collapses to `never`.
:::

**Q2.** Why does `Omit<User, 'emial'>` (with a typo) compile without an error, and how do you fix it?

::: details Answer
TypeScript's built-in `Omit<T, K extends keyof any>` constrains `K` to `string | number | symbol`, not `keyof T`. Define a strict wrapper: `type StrictOmit<T, K extends keyof T> = Omit<T, K>;`.
:::

**Q3 (Drill).** Why does `Omit<Event, 'timestamp'>` lose `orderId` and `reason` below, and how do you preserve them?

```ts
type Event =
  | { timestamp: number; type: 'paid'; orderId: string }
  | { timestamp: number; type: 'failed'; reason: string };

type EventWithoutTime = Omit<Event, 'timestamp'>;
```

::: details Solution
`Omit` uses `keyof Event`, which only evaluates to keys shared by *all* members (`'timestamp' | 'type'`), collapsing the union. Use a distributive helper:

```ts
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type EventWithoutTime = DistributiveOmit<Event, 'timestamp'>;
```
:::

---

## 1.6 Mutability & `as const`

**Q1.** What are the two biggest differences between `Object.freeze(obj)` and `obj as const`?

::: details Answer
1. `Object.freeze` runs at **runtime** and is **shallow** (nested objects/arrays remain mutable).
2. `as const` is **compile-time only** (erased in JS), is **deeply readonly**, and narrows all nested values to literal types and readonly tuples.
:::

**Q2.** Is `string[]` assignable to `readonly string[]`, or is `readonly string[]` assignable to `string[]`? Why?

::: details Answer
`string[]` **is assignable** to `readonly string[]` (a function promising not to mutate an array can safely accept a mutable array). The reverse is **not allowed** because a function expecting `string[]` might call `.push()` on a read-only array.
:::

**Q3.** Name two standard-library type improvements provided by `@total-typescript/ts-reset`.

::: details Answer
Any two of:
- `JSON.parse()` returns `unknown` instead of `any`.
- `response.json()` returns `Promise<unknown>` instead of `Promise<any>`.
- `.filter(Boolean)` strips falsy/nullish types from the resulting array.
- `readonlyArray.includes(str)` accepts wider `string` arguments without type errors.
:::

---

## 1.7 Classes & TypeScript-Only Features

**Q1.** Why do modern TypeScript teams prefer `as const` objects over `enum` (and completely avoid `const enum`)?

::: details Answer
`as const` objects are plain JavaScript with zero TS-specific runtime emit, work with `erasableSyntaxOnly` and Node's native type-stripping, and allow passing string literals directly. `const enum` breaks under `isolatedModules: true` (required by Vite, Vitest, esbuild, SWC, and Playwright).
:::

**Q2.** What bug does enabling `"noImplicitOverride": true` catch in Playwright Page Object inheritance hierarchies?

::: details Answer
It requires subclasses to mark overridden methods with `override`. If a parent class like `BasePage` renames or deletes a method, TypeScript immediately flags the subclass's `override` method as broken instead of silently turning it into an unrelated method.
:::

---

## 1.8 Deriving Types from Values

**Q1 (Drill).** Derive `EnvName` (`'local' | 'staging'`), `EnvUrl` (`'http://localhost:3000' | 'https://staging.test'`), and `SessionData` (unwrapped return type of `loadSession`) without repeating any literals:

```ts
const ENVS = {
  local: 'http://localhost:3000',
  staging: 'https://staging.test',
} as const;

async function loadSession() {
  return { token: 'xyz', isAdmin: false };
}
```

::: details Solution
```ts
type EnvName = keyof typeof ENVS;
type EnvUrl = (typeof ENVS)[EnvName];
type SessionData = Awaited<ReturnType<typeof loadSession>>;
```
:::

**Q2.** Why can't you write `Object.values(MyUnionType)` to loop over all members of a TypeScript union at runtime?

::: details Answer
TypeScript types are **erased** during compilation and do not exist at runtime. To have both a runtime array and a static union type, define an `as const` array first and derive the union with `(typeof MY_ARRAY)[number]`.
:::

---

## 1.9 Annotations, Assertions & `satisfies`

**Q1.** Compare `: RouteMap`, `as RouteMap`, and `satisfies RouteMap` when defining a configuration object.

::: details Answer
- `: RouteMap` validates the shape, **but widens the type** to `RouteMap`, losing specific keys and literal values.
- `as RouteMap` **bypasses safety** (can hide missing fields) and also widens the type.
- `satisfies RouteMap` **validates the shape** while **preserving the exact narrowed inferred type**.
:::

**Q2.** Why is `// @ts-expect-error` strictly better than `// @ts-ignore` for negative type tests?

::: details Answer
`@ts-expect-error` **fails compilation** if the next line does *not* produce a type error. If a refactor accidentally weakens a type constraint, your negative type test immediately turns red in CI, whereas `@ts-ignore` would silently pass forever.
:::

---

## 1.10 Solving the 10 Most Common TS Errors

**Q1.** When TypeScript prints a 6-line nested assignability error, which line should you read first and why?

::: details Answer
**Read the bottom-most line first.** TypeScript drills down from the outermost container to the exact leaf property mismatch at the bottom.
:::

**Q2 (Drill).** Why does this cast fail with `Conversion of type 'string' to type 'number' may be a mistake`, and how should it be fixed?

```ts
const retries = (process.env.RETRIES ?? '2') as number;
```

::: details Solution
`as` only performs a compile-time assertion (no runtime conversion), and `string` and `number` do not overlap. Convert the value at runtime instead:

```ts
const retries = Number(process.env.RETRIES ?? '2');
```
:::

---

## 1.11 The Weird Parts, Modules & `tsconfig.json`

**Q1.** Why does `login({ email: 'a@b.com', typo: 1 })` fail to compile, while `const p = { email: 'a@b.com', typo: 1 }; login(p);` compiles?

::: details Answer
TypeScript applies **excess property checks** only to **fresh object literals** passed directly where an interface is expected. Once assigned to a variable (`p`), normal structural typing applies — `p` contains `email: string`, so it satisfies the interface.
:::

**Q2.** What does the type `{}` actually match in TypeScript, and what type should you use for an empty object?

::: details Answer
`{}` matches **any non-nullish value** (strings, numbers, booleans, arrays, objects — everything except `null` and `undefined`). Use `Record<PropertyKey, never>` for a genuinely empty object.
:::

**Q3.** Name three `tsconfig.json` flags essential for a strict Playwright/Vitest repo and what each prevents.

::: details Answer
1. `"noEmit": true` — prevents `tsc` from writing stray `.js` files alongside `.spec.ts` files.
2. `"noUncheckedIndexedAccess": true` — types `arr[i]` and `record[k]` as `T | undefined`, preventing runtime `undefined` crashes.
3. `"isolatedModules": true` (or `"moduleDetection": "force"`) — ensures every file is safe for single-file transpilers (esbuild/SWC/Playwright) and treated as an isolated module.
:::

---

[← Back to Section 1 Index & Capstone Project](./)
