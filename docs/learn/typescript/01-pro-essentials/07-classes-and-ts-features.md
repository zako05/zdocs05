---
description: "1.7 Classes & TypeScript-Only Features: constructors, getters/setters, access modifiers, extends, override, implements, parameter properties, enums vs as const, const enum, namespace, and erasableSyntaxOnly."
---

# 1.7 Classes & TypeScript-Only Features

Classes are central to Playwright Page Object Models (POMs), custom API clients, and custom test reporters. At the same time, TypeScript introduced several **TS-only runtime features** (like `enum`, `namespace`, and parameter properties) back in 2012–2014 before modern JavaScript had ES modules and private fields. Understanding both classes and modern erasable TypeScript will keep your test framework clean and future-proof.

---

## 1. Classes: Constructors, Methods, Getters/Setters & Modifiers

Here is a realistic Playwright Page Object demonstrating core class features:

```ts
import type { Locator, Page } from '@playwright/test';

export class LoginPage {
  // Public by default; `readonly` prevents accidental reassignment
  readonly page: Page;
  private readonly emailInput: Locator;
  private readonly passwordInput: Locator;
  protected readonly submitButton: Locator;
  private _lastAttemptEmail: string | null = null;

  constructor(page: Page) {
    this.page = page;
    this.emailInput = page.getByLabel('Email');
    this.passwordInput = page.getByLabel('Password');
    this.submitButton = page.getByRole('button', { name: 'Sign in' });
  }

  // Getter & Setter
  get lastAttemptEmail(): string | null {
    return this._lastAttemptEmail;
  }

  set lastAttemptEmail(value: string | null) {
    this._lastAttemptEmail = value ? value.trim().toLowerCase() : null;
  }

  async goto(): Promise<void> {
    await this.page.goto('/login');
  }

  async login(email: string, password: string): Promise<void> {
    this.lastAttemptEmail = email;
    await this.emailInput.fill(email);
    await this.passwordInput.fill(password);
    await this.submitButton.click();
  }
}
```

### Visibility Modifiers
- **`public`** (default): accessible anywhere.
- **`protected`**: accessible inside the class and its subclasses (`extends`).
- **`private`**: compile-time only! TypeScript blocks external access, *but* it is erased in JS. For true runtime privacy, JavaScript offers `#field` (ES private fields).

---

## 2. Inheritance (`extends`, `override`) & Contracts (`implements`)

- **`extends`** inherits fields and methods from a parent class.
- **`override`** explicitly marks a method as overriding a parent method. Enable `"noImplicitOverride": true` in `tsconfig.json` so if someone renames a method in `BasePage`, TypeScript immediately flags orphaned overrides in subclasses!
- **`implements`** checks that a class conforms to an `interface` (a compile-time contract only — it does not inherit any code).

```ts
interface Navigable {
  readonly path: string;
  goto(): Promise<void>;
}

abstract class BasePage implements Navigable {
  abstract readonly path: string;
  protected readonly page: Page;

  constructor(page: Page) {
    this.page = page;
  }

  async goto(): Promise<void> {
    await this.page.goto(this.path);
  }
}

class CheckoutPage extends BasePage {
  readonly path = '/checkout';

  override async goto(): Promise<void> {
    await super.goto();
    await this.page.waitForLoadState('networkidle');
  }
}
```

---

## 3. Parameter Properties

TypeScript lets you declare and initialize a class field right inside the `constructor` parameter list by prefixing it with `public`, `private`, `protected`, or `readonly`:

```ts
class ApiClient {
  // Parameter property: declares `this.baseUrl` AND assigns it automatically
  constructor(private readonly baseUrl: string) {}

  getEndpoint(path: string): string {
    return `${this.baseUrl}${path}`;
  }
}
```

> For a detailed comparison of explicit class fields vs. parameter properties in Playwright POMs (including `useDefineForClassFields` gotchas), read the companion note: [Class Fields vs Parameter Properties](/notes/playwright/page-object-constructors).

---

## 4. TypeScript-Only Runtime Features: `enum`, `const enum` & `namespace`

Unlike `interface` or `type`, these three features **emit JavaScript code** (they are NOT erasable). Most modern TypeScript teams avoid them in favor of standard ES features.

### `enum` vs. `as const` Objects
Numeric enums have notorious quirks (reverse mappings, and *any* `number` is assignable to a numeric enum in older TS versions). String enums are safer, but still generate runtime IIFE objects and are nominally typed (so `'admin'` isn't assignable to `Role.Admin`!).

```ts
// Traditional TS enum (emits an IIFE at runtime, nominally typed)
enum HttpMethodEnum {
  GET = 'GET',
  POST = 'POST',
}

// MODERN PREFERRED PATTERN: plain `as const` object + derived union type
export const HttpMethod = {
  GET: 'GET',
  POST: 'POST',
  PUT: 'PUT',
  DELETE: 'DELETE',
} as const;

export type HttpMethod = (typeof HttpMethod)[keyof typeof HttpMethod];
// Type: 'GET' | 'POST' | 'PUT' | 'DELETE'
```

Why SDETs prefer `as const` objects over `enum`:
1. Zero TypeScript-specific runtime emit — it's just a plain JS object.
2. You can pass either `HttpMethod.GET` **or** the literal `'GET'` directly.
3. Works seamlessly with `Object.values(HttpMethod)` and Zod (`z.enum`).

### `const enum` — Avoid!
`const enum` tries to inline values at compile time, which breaks when using `isolatedModules: true` (required by Vite, Vitest, esbuild, SWC, and Playwright) or publishing libraries. **Never use `const enum` in modern repos.**

### `namespace` — Legacy
`namespace` was TypeScript's pre-ES2015 way of grouping code before `import`/`export` existed. Today, **ES Modules (`import`/`export`) completely replace `namespace`**. The only place you still see `namespace` is in older `.d.ts` ambient declaration files.

---

## 5. `erasableSyntaxOnly` (TypeScript 5.8+) & Node.js Native TS

Starting with **Node.js 22.6+ / 23.6+**, Node can run `.ts` files natively by stripping types without any build step — **provided your code only uses erasable TypeScript syntax**.

TypeScript 5.8 introduced the `tsconfig.json` compiler flag:

```json
{
  "compilerOptions": {
    "erasableSyntaxOnly": true
  }
}
```

When enabled, TypeScript flags non-erasable constructs (`enum`, `namespace` with runtime code, and `constructor(private x: string)` parameter properties), steering your codebase toward 100% standard JavaScript + erasable types. Even if you use Playwright/Vitest today, preferring `as const` objects over `enum` and ES Modules over `namespace` keeps your repo aligned with the future of JS/TS.

---

## Hands-on Exercise

1. Refactor the `enum TestPriority { Low = 'low', Medium = 'medium', High = 'high' }` below into an erasable `as const` object + derived `TestPriority` union type.
2. Create an `interface Reporter { report(testName: string, passed: boolean): void }`.
3. Implement a `BaseReporter` class and a `JsonReporter extends BaseReporter` subclass using `implements`, `protected`, and `override`.

::: details Solution
```ts
export const TestPriority = {
  Low: 'low',
  Medium: 'medium',
  High: 'high',
} as const;

export type TestPriority = (typeof TestPriority)[keyof typeof TestPriority];

interface Reporter {
  report(testName: string, passed: boolean): void;
}

class BaseReporter implements Reporter {
  protected readonly suiteName: string;

  constructor(suiteName: string) {
    this.suiteName = suiteName;
  }

  report(testName: string, passed: boolean): void {
    console.log(`[${this.suiteName}] ${testName}: ${passed ? 'PASS' : 'FAIL'}`);
  }
}

class JsonReporter extends BaseReporter {
  override report(testName: string, passed: boolean): void {
    console.log(
      JSON.stringify({ suite: this.suiteName, testName, passed }),
    );
  }
}
```
:::

---

## Sources & Further Reading

- [TypeScript Handbook: Classes](https://www.typescriptlang.org/docs/handbook/2/classes.html)
- [TypeScript 5.8 Release Notes: `--erasableSyntaxOnly`](https://www.typescriptlang.org/docs/handbook/release-notes/typescript-5-8.html#the---erasablesyntaxonly-option)
- [Total TypeScript: Why I Don't Use Enums](https://www.totaltypescript.com/why-i-dont-use-typescript-enums)
- [Companion Note: Class Fields vs Parameter Properties](/notes/playwright/page-object-constructors)

---

[← 1.6 Mutability & `as const`](./06-mutability-and-as-const) · [Section 1 Index](./) · [Topic Tests & Q&A](./tests-and-qa) · [Next: 1.8 Deriving Types from Values →](./08-deriving-types)
