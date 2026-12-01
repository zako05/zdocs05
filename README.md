# ZDocs05

Personal technical notes, cheatsheets, and interactive study plans built with [VitePress](https://vitepress.dev/) and deployed to GitHub Pages.

## Structure

```text
├── docs/
│   ├── .vitepress/
│   │   ├── config.mts              # Site config & sidebar
│   │   ├── markdown/
│   │   │   └── taskLists.ts        # Markdown-it plugin for interactive task lists
│   │   └── theme/
│   │       ├── index.ts            # Custom theme entry (mounts ChecklistSync)
│   │       ├── style.css           # Theme & checklist styles
│   │       └── components/
│   │           └── ChecklistSync.vue # Progress bar, localStorage + Cloudflare KV sync
│   ├── notes/                      # Technical notes (Git, JS, TS, Playwright, Vim, ...)
│   ├── learn/                      # Interactive study plans (e.g., MSW)
│   ├── cheatsheets/                # Quick references
│   └── projects/                   # Project docs
├── worker/                         # Cloudflare Worker + KV backend for checklist sync
└── .github/workflows/deploy.yml    # GitHub Pages CI/CD
```

## Local Development

```bash
npm install
npm run docs:dev      # Start VitePress dev server (http://localhost:5173/docs/)
npm run docs:build    # Production build (docs/.vitepress/dist)
npm run docs:preview  # Preview production build locally
```

## Interactive Checklists & Cloud Sync

Any Markdown page containing `- [ ]` / `- [x]` task lists automatically renders clickable checkboxes and a progress bar at the top of the page:

- **Local fallback**: Progress is always saved immediately to browser `localStorage`.
- **Cross-device sync (Cloudflare Worker + KV)**: When `VITE_CHECKLIST_API_URL` is configured, progress loads from Cloudflare KV on any browser/device. Click **Unlock sync** and enter your passphrase once per browser to save/reset changes to the cloud.

### Configuring Sync URL

- **Production (GitHub Pages)**: Add `VITE_CHECKLIST_API_URL` (value: your Worker URL, e.g. `https://zdocs05-checklist-sync.<subdomain>.workers.dev`) under **Repo Settings → Secrets and variables → Actions → Variables**.
- **Local dev**: Create a gitignored `.env.local` in the repo root:
  ```bash
  VITE_CHECKLIST_API_URL=https://zdocs05-checklist-sync.<subdomain>.workers.dev
  ```

See [worker/README.md](./worker/README.md) for Cloudflare Worker & KV setup and deployment commands.

## Deployment

Pushing to `main` automatically builds and deploys the site to GitHub Pages via `.github/workflows/deploy.yml`.
