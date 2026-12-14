import { defineConfig } from 'vitepress'
import { taskListsPlugin } from './markdown/taskLists'

export default defineConfig({
  title: "ZDocs05",
  description: "Things worth remembering",
  cleanUrls: true,
  base: '/docs/',
  markdown: {
    config: (md) => {
      md.use(taskListsPlugin)
    },
  },
  themeConfig: {
    search: { provider: 'local' },

    nav: [
      {
        text: 'Docs',
        items: [
          { text: 'Notes', link: '/notes/' },
          { text: 'Cheatsheets', link: '/cheatsheets/' },
          { text: 'Learn', link: '/learn/' },
          { text: 'Projects', link: '/projects/' },
        ],
      },
      // { text: 'Blog', link: '/blog/' },
      { text: 'Resume', link: 'https://zako05.dev/online-cv', target: '_self' },
    ],

    sidebar: {
      '/notes/': [
        {
          text: 'Git',
          collapsed: true,
          items: [
            { text: 'GitHub Merge Queue', link: '/notes/git/github-merge-queue' },
            { text: 'Git Worktree', link: '/notes/git/git-worktree' },
          ],
        },
        { text: 'CI: GitHub Actions', collapsed: true, items: [] },
        {
          text: 'JavaScript',
          collapsed: true,
          items: [
            { text: 'Hydration & Race Conditions', link: '/notes/javascript/hydration' },
            { text: 'Shadow DOM', link: '/notes/javascript/shadow-dom' },
            { text: 'Vite 8 & Rolldown', link: '/notes/javascript/vite-rolldown' },
            { text: 'esbuild vs SWC', link: '/notes/javascript/esbuild-vs-swc' },
            { text: 'Biome', link: '/notes/javascript/biome' },
            { text: 'TanStack Ecosystem', link: '/notes/javascript/tanstack' },
            { text: 'React Fundamentals Refresher', link: '/notes/javascript/react-fundamentals' },
          ],
        },
        {
          text: 'TypeScript',
          collapsed: true,
          items: [
            { text: 'tsc CLI (tsc --noEmit)', link: '/notes/typescript/tsc-cli' },
            { text: 'Zod & Valibot', link: '/notes/typescript/zod-and-valibot' },
          ],
        },
        { text: 'Python', collapsed: true, items: [] },
        {
          text: 'Playwright',
          collapsed: true,
          items: [
            { text: 'Open Shadow DOM Piercing', link: '/notes/playwright/shadow-dom-piercing' },
            { text: 'Class Fields vs Parameter Properties', link: '/notes/playwright/page-object-constructors' },
          ],
        },
        {
          text: 'Vim',
          collapsed: true,
          items: [
            { text: 'vim-test', link: '/notes/vim/vim-test' },
            { text: 'vimux', link: '/notes/vim/vimux' },
          ],
        },
        { text: 'AI', collapsed: true, items: [] },
      ],
      '/cheatsheets/': [
        {
          text: 'Cheatsheets',
          items: [{ text: 'Overview', link: '/cheatsheets/' }],
        }
      ],
      '/learn/': [
        {
          text: "Learn",
          items: [
            { text: 'Overview', link: '/learn/' },
            { text: 'Mock Service Worker (MSW)', link: '/learn/msw' },
            { text: 'HackerRank: JS Intermediate', link: '/learn/hackerrank' },
            { text: 'Epic React (React 19)', link: '/learn/epic-react' },
            { text: 'HKR Algorithms Viewer', link: 'https://zako05.github.io/hkr-algorithms/' },
          ],
        },
        {
          text: 'TypeScript (SDET Track)',
          collapsed: false,
          items: [
            { text: 'Overview & Study Plan', link: '/learn/typescript/' },
            {
              text: '0. Prerequisites & Setup',
              collapsed: true,
              link: '/learn/typescript/00-prerequisites/',
              items: [
                { text: '0.1 Modern JavaScript (ES2022+)', link: '/learn/typescript/00-prerequisites/01-modern-javascript' },
                { text: '0.2 Node.js & Package Managers', link: '/learn/typescript/00-prerequisites/02-nodejs-and-package-managers' },
                { text: '0.3 IDE Setup (VS Code / Neovim)', link: '/learn/typescript/00-prerequisites/03-ide-setup' },
                { text: '0.4 Compiler Basics (tsc --noEmit)', link: '/learn/typescript/00-prerequisites/04-compiler-basics' },
                { text: '0.5 Strict tsconfig.json Baseline', link: '/learn/typescript/00-prerequisites/05-strict-tsconfig-baseline' },
                { text: '0.6 Practice Workspace (ts-sdet-lab)', link: '/learn/typescript/00-prerequisites/06-practice-workspace' },
              ],
            },
            {
              text: '1. Foundations & Pro Essentials',
              collapsed: true,
              link: '/learn/typescript/01-pro-essentials/',
              items: [
                { text: '1.1 Setup & Build Process', link: '/learn/typescript/01-pro-essentials/01-setup-and-build' },
                { text: '1.2 Essential Types & Notations', link: '/learn/typescript/01-pro-essentials/02-essential-types' },
                { text: '1.3 IDE Superpowers', link: '/learn/typescript/01-pro-essentials/03-ide-superpowers' },
                { text: '1.4 Unions, Literals & Narrowing', link: '/learn/typescript/01-pro-essentials/04-unions-and-narrowing' },
                { text: '1.5 Objects & Utility Types', link: '/learn/typescript/01-pro-essentials/05-objects-and-utilities' },
                { text: '1.6 Mutability & as const', link: '/learn/typescript/01-pro-essentials/06-mutability-and-as-const' },
                { text: '1.7 Classes & TS-Only Features', link: '/learn/typescript/01-pro-essentials/07-classes-and-ts-features' },
                { text: '1.8 Deriving Types from Values', link: '/learn/typescript/01-pro-essentials/08-deriving-types' },
                { text: '1.9 Annotations & satisfies', link: '/learn/typescript/01-pro-essentials/09-annotations-and-satisfies' },
                { text: '1.10 Solving TS Errors', link: '/learn/typescript/01-pro-essentials/10-solving-ts-errors' },
                { text: '1.11 Weird Parts & tsconfig', link: '/learn/typescript/01-pro-essentials/11-weird-parts-and-tsconfig' },
                { text: 'Topic Tests & Q&A', link: '/learn/typescript/01-pro-essentials/tests-and-qa' },
              ],
            },
            {
              text: '2. Runtime Validation (Zod)',
              collapsed: true,
              link: '/learn/typescript/02-runtime-validation-zod/',
              items: [
                { text: '2.1 Runtime Checking & Objects', link: '/learn/typescript/02-runtime-validation-zod/01-runtime-checking-and-objects' },
                { text: '2.2 Arrays, z.infer & Defaults', link: '/learn/typescript/02-runtime-validation-zod/02-arrays-infer-optional-defaults' },
                { text: '2.3 Enums, Unions & Strict Mode', link: '/learn/typescript/02-runtime-validation-zod/03-enums-discriminated-unions-strict' },
                { text: '2.4 Complex & Composed Schemas', link: '/learn/typescript/02-runtime-validation-zod/04-complex-and-composed-schemas' },
                { text: '2.5 Transforms & Refinements', link: '/learn/typescript/02-runtime-validation-zod/05-transformations-and-refinements' },
                { text: 'Topic Tests & Q&A', link: '/learn/typescript/02-runtime-validation-zod/tests-and-qa' },
              ],
            },
            {
              text: '3. Type Transformations',
              collapsed: true,
              link: '/learn/typescript/03-type-transformations/',
              items: [
                { text: '3.1 Inference Basics', link: '/learn/typescript/03-type-transformations/01-inference-basics' },
                { text: '3.2 Unions & Indexing', link: '/learn/typescript/03-type-transformations/02-unions-and-indexing' },
                { text: '3.3 Template Literal Types', link: '/learn/typescript/03-type-transformations/03-template-literals' },
                { text: '3.4 Type Helpers', link: '/learn/typescript/03-type-transformations/04-type-helpers' },
                { text: '3.5 Conditional Types & infer', link: '/learn/typescript/03-type-transformations/05-conditional-types-and-infer' },
                { text: '3.6 Mapped Types', link: '/learn/typescript/03-type-transformations/06-mapped-types' },
                { text: '3.7 Transformation Challenges', link: '/learn/typescript/03-type-transformations/07-challenges' },
                { text: 'Topic Tests & Q&A', link: '/learn/typescript/03-type-transformations/tests-and-qa' },
              ],
            },
            {
              text: '4. TypeScript Generics',
              collapsed: true,
              link: '/learn/typescript/04-generics/',
              items: [
                { text: '4.1 Intro to Generics', link: '/learn/typescript/04-generics/01-intro-to-generics' },
                { text: '4.2 Passing Type Arguments', link: '/learn/typescript/04-generics/02-passing-type-arguments' },
                { text: '4.3 The Art of Type Arguments', link: '/learn/typescript/04-generics/03-art-of-type-arguments' },
                { text: '4.4 Advanced Generics', link: '/learn/typescript/04-generics/04-advanced-generics' },
                { text: '4.5 Function Overloads', link: '/learn/typescript/04-generics/05-function-overloads' },
                { text: '4.6 Generics Challenges', link: '/learn/typescript/04-generics/06-challenges' },
                { text: 'Topic Tests & Q&A', link: '/learn/typescript/04-generics/tests-and-qa' },
              ],
            },
            {
              text: '5. Advanced TS Patterns',
              collapsed: true,
              link: '/learn/typescript/05-advanced-patterns/',
              items: [
                { text: '5.1 Branded Types', link: '/learn/typescript/05-advanced-patterns/01-branded-types' },
                { text: '5.2 Globals & Declaration Merging', link: '/learn/typescript/05-advanced-patterns/02-globals-and-declaration-merging' },
                { text: '5.3 Type Predicates & Assertions', link: '/learn/typescript/05-advanced-patterns/03-type-predicates-and-assertions' },
                { text: '5.4 Classes & Builder Pattern', link: '/learn/typescript/05-advanced-patterns/04-classes-and-builder-pattern' },
                { text: '5.5 External Libraries', link: '/learn/typescript/05-advanced-patterns/05-external-libraries' },
                { text: '5.6 Identity Functions & NoInfer', link: '/learn/typescript/05-advanced-patterns/06-identity-functions-and-noinfer' },
                { text: '5.7 Advanced Patterns Challenges', link: '/learn/typescript/05-advanced-patterns/07-challenges' },
                { text: 'Topic Tests & Q&A', link: '/learn/typescript/05-advanced-patterns/tests-and-qa' },
              ],
            },
            {
              text: '6. React with TypeScript',
              collapsed: true,
              link: '/learn/typescript/06-react-with-typescript/',
              items: [
                { text: '6.1 React + TS Fundamentals', link: '/learn/typescript/06-react-with-typescript/01-react-ts-fundamentals' },
                { text: '6.2 Advanced Props', link: '/learn/typescript/06-react-with-typescript/02-advanced-props' },
                { text: '6.3 Generics with Components', link: '/learn/typescript/06-react-with-typescript/03-generics-with-components' },
                { text: '6.4 Advanced Hooks', link: '/learn/typescript/06-react-with-typescript/04-advanced-hooks' },
                { text: '6.5 React Types Deep Dive', link: '/learn/typescript/06-react-with-typescript/05-react-types-deep-dive' },
                { text: '6.6 Advanced React Patterns', link: '/learn/typescript/06-react-with-typescript/06-advanced-react-patterns' },
                { text: '6.7 External React Libraries', link: '/learn/typescript/06-react-with-typescript/07-external-react-libraries' },
                { text: 'Topic Tests & Q&A', link: '/learn/typescript/06-react-with-typescript/tests-and-qa' },
              ],
            },
          ],
        },
        {
          text: 'Playwright (SDET Track)',
          collapsed: false,
          items: [
            { text: 'Overview & Study Plan', link: '/learn/playwright/' },
            {
              text: '1. OOP & Custom Fixtures',
              collapsed: true,
              link: '/learn/playwright/01-oop-and-fixtures/',
              items: [
                { text: '1.1 OOP Page & Component Objects', link: '/learn/playwright/01-oop-and-fixtures/01-oop-page-objects' },
                { text: '1.2 Custom Fixtures & DI', link: '/learn/playwright/01-oop-and-fixtures/02-custom-fixtures-di' },
                { text: '1.3 Locators, Shadow DOM & Matchers', link: '/learn/playwright/01-oop-and-fixtures/03-locators-shadow-dom-and-assertions' },
                { text: '1.4 Test Structure, Steps & Tags', link: '/learn/playwright/01-oop-and-fixtures/04-test-structure-and-hooks' },
                { text: 'Topic Tests & Q&A', link: '/learn/playwright/01-oop-and-fixtures/tests-and-qa' },
              ],
            },
            {
              text: '2. Contexts, Auth & State',
              collapsed: true,
              link: '/learn/playwright/02-contexts-auth-and-state/',
              items: [
                { text: '2.1 BrowserContext & Isolation', link: '/learn/playwright/02-contexts-auth-and-state/01-browser-context-and-isolation' },
                { text: '2.2 Auth, storageState & IndexedDB', link: '/learn/playwright/02-contexts-auth-and-state/02-auth-and-storage-state' },
                { text: '2.3 Multi-Tab, Popups & Credentials', link: '/learn/playwright/02-contexts-auth-and-state/03-multi-window-tabs-and-popups' },
                { text: '2.4 Electron, Emulation & CDP', link: '/learn/playwright/02-contexts-auth-and-state/04-desktop-electron-and-emulation' },
                { text: 'Topic Tests & Q&A', link: '/learn/playwright/02-contexts-auth-and-state/tests-and-qa' },
              ],
            },
            {
              text: '3. Parallelism & Reporting',
              collapsed: true,
              link: '/learn/playwright/03-parallelism-performance-reporting/',
              items: [
                { text: '3.1 Workers & Data Isolation', link: '/learn/playwright/03-parallelism-performance-reporting/01-workers-and-parallelism' },
                { text: '3.2 Performance & Speed Engineering', link: '/learn/playwright/03-parallelism-performance-reporting/02-performance-and-speed' },
                { text: '3.3 Reporters & Trace Artifacts', link: '/learn/playwright/03-parallelism-performance-reporting/03-reporters-and-artifacts' },
                { text: 'Topic Tests & Q&A', link: '/learn/playwright/03-parallelism-performance-reporting/tests-and-qa' },
              ],
            },
            {
              text: '4. REST, GraphQL & WebSockets',
              collapsed: true,
              link: '/learn/playwright/04-apis-rest-graphql-websockets/',
              items: [
                { text: '4.1 REST API Testing & HAR Replay', link: '/learn/playwright/04-apis-rest-graphql-websockets/01-rest-api-testing-and-mocking' },
                { text: '4.2 GraphQL Testing & Mocking', link: '/learn/playwright/04-apis-rest-graphql-websockets/02-graphql-testing-and-mocking' },
                { text: '4.3 WebSocket Testing & Mocking', link: '/learn/playwright/04-apis-rest-graphql-websockets/03-websocket-testing-and-mocking' },
                { text: 'Topic Tests & Q&A', link: '/learn/playwright/04-apis-rest-graphql-websockets/tests-and-qa' },
              ],
            },
            {
              text: '5. GitHub Actions & Currents',
              collapsed: true,
              link: '/learn/playwright/05-ci-cd-github-actions-currents/',
              items: [
                { text: '5.1 GitHub Actions & Sharding', link: '/learn/playwright/05-ci-cd-github-actions-currents/01-github-actions-and-sharding' },
                { text: '5.2 Currents.dev Orchestration', link: '/learn/playwright/05-ci-cd-github-actions-currents/02-currents-dev-and-orchestration' },
                { text: '5.3 Alternatives & Checkly MaC', link: '/learn/playwright/05-ci-cd-github-actions-currents/03-orchestration-alternatives-and-checkly' },
                { text: 'Topic Tests & Q&A', link: '/learn/playwright/05-ci-cd-github-actions-currents/tests-and-qa' },
              ],
            },
            {
              text: '6. Replay.io Debugging',
              collapsed: true,
              link: '/learn/playwright/06-replay-io-debugging/',
              items: [
                { text: '6.1 Architecture & Playwright Setup', link: '/learn/playwright/06-replay-io-debugging/01-replay-io-architecture-and-setup' },
                { text: '6.2 Time-Travel Debugging & MCP', link: '/learn/playwright/06-replay-io-debugging/02-time-travel-debugging-and-mcp' },
                { text: 'Topic Tests & Q&A', link: '/learn/playwright/06-replay-io-debugging/tests-and-qa' },
              ],
            },
            {
              text: '7. AI, MCP & CI/CD',
              collapsed: true,
              link: '/learn/playwright/07-ai-mcp-and-cicd/',
              items: [
                { text: '7.1 Playwright Agent CLI', link: '/learn/playwright/07-ai-mcp-and-cicd/01-playwright-agent-cli' },
                { text: '7.2 Playwright MCP Server', link: '/learn/playwright/07-ai-mcp-and-cicd/02-playwright-mcp' },
                { text: '7.3 AI & MCP in CI/CD Pipelines', link: '/learn/playwright/07-ai-mcp-and-cicd/03-ai-in-playwright-cicd' },
                { text: 'Topic Tests & Q&A', link: '/learn/playwright/07-ai-mcp-and-cicd/tests-and-qa' },
              ],
            },
          ],
        },
      ],
      '/projects/': [
        {
          text: "Projects",
          items: [{ text: 'Overview', link: '/projects/' }],
        }
      ],
    },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/zako05' }
    ]
  }
})
