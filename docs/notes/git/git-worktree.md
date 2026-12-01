---
description: Git worktree overview, common commands, and gotchas for working on multiple branches simultaneously.
---

# Git Worktree

Normally a Git repo has **one** working directory, so switching branches means stashing/committing unfinished work, rebuilding dependencies, or interrupting running tests.

**`git worktree`** lets you check out **multiple branches simultaneously in separate directories**, all sharing the same underlying `.git` repository (history, remotes, stashes, commits).

## Great for

- Reviewing a PR or doing a quick hotfix without touching your current branch
- Running a long E2E/Playwright test suite in one folder while coding in another
- Running multiple AI coding agents on separate branches of the same repo in parallel

## Cheatsheet

### Create a worktree

```bash
# New branch from current HEAD (or a base branch like main)
git worktree add -b feat/my-feature ../repo-my-feature main

# Checkout an existing local or remote branch
git worktree add ../repo-hotfix hotfix/login-bug

# Detached HEAD (e.g., quick PR/commit inspection)
git worktree add --detach ../repo-review origin/main
```

### Inspect worktrees

```bash
# List all active worktrees, their paths, commits, and branches
git worktree list
```

### Remove & clean up

```bash
# Safely remove a worktree (fails if there are uncommitted changes)
git worktree remove ../repo-my-feature

# Force remove even with uncommitted changes
git worktree remove --force ../repo-my-feature

# Clean up stale metadata if you manually deleted a worktree folder with rm -rf
git worktree prune
```

### Move or protect a worktree

```bash
# Move a worktree to a new path (updates Git's internal links)
git worktree move ../repo-my-feature ../worktrees/my-feature

# Prevent a worktree from being pruned (e.g., on an external drive)
git worktree lock ../repo-my-feature --reason "WIP"
git worktree unlock ../repo-my-feature
```

## Gotchas to remember

- **One branch per worktree**: Git won't let you check out the same branch in two worktrees at the same time (use `--detach` if you just want to inspect it).
- **Ignored files aren't shared**: Things like `node_modules/` and `.env` won't exist in a newly added worktree—you'll need to copy `.env` and run `npm ci` / `yarn` there.
- **Keep paths outside the repo**: Put worktrees in a sibling directory (e.g. `../my-repo-wt`) rather than inside the repo, so Git doesn't treat them as untracked files.
- **Removing a worktree doesn't delete the branch**: After `git worktree remove`, delete the branch separately with `git branch -d feat/my-feature` if you're done with it.
