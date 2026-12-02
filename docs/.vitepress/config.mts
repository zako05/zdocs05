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
          ],
        }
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
