---
description: "0.6 Practice Workspace (ts-sdet-lab): step-by-step setup of a local TypeScript SDET lab repo with typescript, tsx, vitest, zod, and @playwright/test, verified with npx tsc --noEmit && npx vitest run."
---

# 0.6 Practice Workspace (`ts-sdet-lab`)

Having a dedicated local sandbox repo lets you immediately type out examples, run topic exercises, test `@ts-expect-error` assertions, and build all 6 Section Capstones without touching your work repositories.

Follow the steps below to spin up **`ts-sdet-lab`** in under 3 minutes.

---

## 1. Initialize the Repo & Install Dependencies

```bash
mkdir ts-sdet-lab && cd ts-sdet-lab
git init
npm init -y
```

Install the core TypeScript + SDET stack (`typescript`, `tsx`, `vitest`, `zod`, `@playwright/test`, and `@types/node`):

```bash
npm install zod
npm install -D typescript tsx vitest @playwright/test @types/node
```

*(Optional — only needed when you run actual browser tests in Playwright capstones; you can also install it later:)*

```bash
npx playwright install chromium
```

---

## 2. Configure `package.json`

Update `package.json` to enable ES Modules (`"type": "module"`) and add your daily scripts:

```json
{
  "name": "ts-sdet-lab",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "typecheck": "tsc --noEmit",
    "typecheck:watch": "tsc --noEmit --watch",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "run:script": "tsx",
    "verify": "npm run typecheck && npm run test"
  },
  "dependencies": {
    "zod": "^3.24.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.0",
    "@types/node": "^22.10.0",
    "tsx": "^4.19.0",
    "typescript": "^5.7.0",
    "vitest": "^3.0.0"
  }
}
```

---

## 3. Add `tsconfig.json`, `vitest.config.ts`, and `playwright.config.ts`

### `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "moduleDetection": "force",
    "resolveJsonModule": true,
    "esModuleInterop": true,
    "noEmit": true,
    "isolatedModules": true,
    "verbatimModuleSyntax": true,
    "strict": true,
    "noUncheckedIndexedAccess": true,
    "noImplicitOverride": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true
  },
  "include": [
    "src/**/*.ts",
    "tests/**/*.ts",
    "e2e/**/*.ts",
    "scripts/**/*.ts",
    "*.config.ts"
  ],
  "exclude": ["node_modules", "dist", "playwright-report", "test-results"]
}
```

### `vitest.config.ts`

Keep Vitest focused on `tests/` so it never tries to run Playwright `e2e/*.spec.ts` files:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
  },
});
```

### `playwright.config.ts`

Keep Playwright focused on `e2e/` so it never collides with Vitest unit tests:

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: 'list',
  use: {
    trace: 'on-first-retry',
  },
});
```

### `.gitignore`

```text
node_modules/
dist/
playwright-report/
test-results/
.env.local
```

---

## 4. Recommended Folder Structure

Organize your lab by study track section so you can keep every exercise and capstone cleanly separated:

```text
ts-sdet-lab/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── playwright.config.ts
├── src/
│   ├── s01-essentials/       # Section 1 helpers & capstone
│   ├── s02-zod/              # Section 2 API schemas & contracts
│   ├── s03-transformations/  # Section 3 type helpers
│   ├── s04-generics/         # Section 4 generic HTTP client & retry helpers
│   └── s05-patterns/         # Section 5 branded types & builders
├── tests/
│   └── smoke.test.ts         # Vitest unit + Zod + compile-time type tests
├── e2e/
│   └── smoke.spec.ts         # Playwright E2E / API tests
└── scripts/
    └── playground.ts         # Quick experiments run via `npx tsx`
```

---

## 5. Create Smoke Tests to Verify Everything Works

### `tests/smoke.test.ts` (Verifies TypeScript + Vitest + Zod + `@ts-expect-error`)

```ts
import { describe, expect, it } from 'vitest';
import { z } from 'zod';

const UserSchema = z.object({
  id: z.string().min(1),
  email: z.string().email(),
  role: z.enum(['admin', 'member']),
});

type User = z.infer<typeof UserSchema>;

describe('ts-sdet-lab smoke check', () => {
  it('validates a user payload with Zod and infers strict types', () => {
    const parsed: User = UserSchema.parse({
      id: 'usr_1',
      email: 'sdet@example.com',
      role: 'admin',
    });

    expect(parsed.role).toBe('admin');

    // Compile-time negative test: verifies strict mode rejects invalid literals
    // @ts-expect-error 'guest' is not assignable to 'admin' | 'member'
    const invalidRole: User['role'] = 'guest';
    expect(invalidRole).toBe('guest');
  });
});
```

### `e2e/smoke.spec.ts` (Verifies `@playwright/test` types)

```ts
import { expect, test } from '@playwright/test';

test('Playwright types and runner work', async ({ page }) => {
  await page.setContent('<button data-testid="ready">Ready</button>');
  await expect(page.getByTestId('ready')).toHaveText('Ready');
});
```

---

## 6. Run the Full Verification Loop

Run the exact command you will use after every exercise and capstone:

```bash
npx tsc --noEmit && npx vitest run
```

Expected output:
- `tsc --noEmit` prints **nothing** and exits with code `0` (zero type errors, and the `@ts-expect-error` line is actively catching a real error).
- `vitest run` reports **1 passed** (`tests/smoke.test.ts`).

And if you installed Chromium, verify Playwright too:

```bash
npx playwright test
```

> **Daily Workflow Tip**: Keep `npm run typecheck:watch` running in one terminal split and `npm run test:watch` in another while working through Sections 1–6. You will get instant feedback on both compile-time types and runtime behavior on every save.

---

## Hands-on Exercise

1. Create the `ts-sdet-lab` directory following Steps 1–5 above.
2. Intentionally break `tests/smoke.test.ts` by changing `role: 'admin'` inside `UserSchema.parse(...)` to `role: 123`, or by removing the `// @ts-expect-error` comment.
3. Run `npx tsc --noEmit && npx vitest run` and confirm that `tsc --noEmit` fails **before** Vitest even starts.
4. Restore the file and confirm `npm run verify` exits cleanly with code `0`.

::: details Solution
When you remove `// @ts-expect-error`, `npx tsc --noEmit` immediately exits with:
```text
tests/smoke.test.ts:24:11 - error TS2322: Type '"guest"' is not assignable to type '"admin" | "member"'.
```
Because of the `&&` operator in `npx tsc --noEmit && npx vitest run`, Vitest is skipped until you fix the type error — mirroring a real CI fast-fail gate.
:::

---

## Sources & Further Reading

- [Vitest Getting Started](https://vitest.dev/guide/)
- [Playwright Getting Started](https://playwright.dev/docs/intro)
- [Zod Documentation](https://zod.dev/)

---

[← Previous: 0.5 Strict `tsconfig.json` Baseline](./05-strict-tsconfig-baseline) · [Section 0 Index](./) · [Start Section 1: Foundations & Pro Essentials →](../01-pro-essentials/)
