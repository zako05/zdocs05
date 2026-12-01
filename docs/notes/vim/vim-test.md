---
description: Installation, usage, strategies, and JS/TS monorepo (Playwright/Jest) configuration for vim-test.
---

# vim-test

[vim-test](https://github.com/vim-test/vim-test) is a Vim/Neovim plugin for running tests directly from inside Vim at any granularity (nearest test, file, suite, or last run). It auto-detects test runners such as **Playwright, Jest, Vitest, Cypress, Pytest, and RSpec**.

## Installation (`vim-plug`)

Add to `~/.vimrc.bundles` (or `~/.vimrc`) and run `:PlugInstall`:

```vim
Plug 'vim-test/vim-test'
```

*(Note: the repository moved from `janko/vim-test` to `vim-test/vim-test`.)*

## Usage

### Core commands

| Command | Description |
| --- | --- |
| `:TestNearest` | Run the single test (`test(...)` / `it(...)`) closest to the cursor |
| `:TestFile` | Run all tests in the current file |
| `:TestSuite` | Run the entire test suite |
| `:TestLast` | Re-run the last test command (works even after switching to source files) |
| `:TestVisit` | Jump back to the last test file you ran |

Extra runner flags can be passed inline, e.g. `:TestNearest --headed` or `:TestFile --debug`.

### Keybindings

Example mappings using `<Leader>r` ("run") to avoid conflicting with `<Leader>t` (`:BTags`):

```vim
nnoremap <silent> <Leader>rn :TestNearest<CR>
nnoremap <silent> <Leader>rf :TestFile<CR>
nnoremap <silent> <Leader>rs :TestSuite<CR>
nnoremap <silent> <Leader>rl :TestLast<CR>
nnoremap <silent> <Leader>rv :TestVisit<CR>
```

### Execution strategies

Choose where test output runs via `test#strategy`:

- **Built-in Vim terminal split** (no extra plugins):
  ```vim
  let test#strategy = 'vimterminal'
  ```
- **Auto-switch (`vimux` in tmux, `vimterminal` outside tmux)**:
  ```vim
  " In vimrc.bundles:
  Plug 'preservim/vimux'

  " In vimrc:
  let test#strategy = !empty($TMUX) ? 'vimux' : 'vimterminal'
  ```

## JS/TS Monorepo & Playwright / Jest Tips

In large Yarn/pnpm monorepos (such as Trezor Suite) where multiple test runners coexist:

1. **Disambiguate the runner** if both Jest and Playwright/Cypress are present:
   ```vim
   let test#javascript#runner = 'playwright' " or 'jest'
   ```
2. **Override the executable** when tests must run through a workspace script instead of bare `npx`:
   ```vim
   let test#javascript#playwright#executable = 'yarn playwright test'
   ```
3. **Set default options** (optional):
   ```vim
   let test#javascript#playwright#options = '--headed'
   ```
