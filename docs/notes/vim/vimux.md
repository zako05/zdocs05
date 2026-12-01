---
description: Installation, core commands, configuration, and vim-test integration for preservim/vimux.
---

# vimux

[Vimux](https://github.com/preservim/vimux) (`preservim/vimux`) is a Vim/Neovim plugin that lets you run shell commands from Vim inside a dedicated **tmux** runner pane—keeping Vim responsive while tests, builds, or scripts run right beside your code.

## Installation (`vim-plug`)

Add to `~/.vimrc.bundles` (or `~/.vimrc`) and run `:PlugInstall`:

```vim
Plug 'preservim/vimux'
```

*(Requires running Vim inside a `tmux` session.)*

## Core commands

| Command | Description |
| --- | --- |
| `:VimuxPromptCommand` | Prompt for a shell command and run it in the tmux runner pane |
| `:VimuxRunLastCommand` | Re-run the last command executed via Vimux |
| `:VimuxInspectRunner` | Enter tmux copy/scroll mode in the runner pane to inspect output |
| `:VimuxZoomRunner` | Zoom the runner pane to full screen (toggle with tmux zoom) |
| `:VimuxInterruptRunner` | Send `Ctrl-C` to stop a running command in the runner pane |
| `:VimuxClearTerminalScreen` | Clear the runner pane screen |
| `:VimuxCloseRunner` | Close the runner pane |
| `:VimuxTogglePane` | Hide or restore the runner pane |

You can also invoke arbitrary commands from mappings or Vimscript:

```vim
:call VimuxRunCommand("yarn test")
```

## Useful configuration

```vim
" Runner pane orientation: "v" (bottom split, default) or "h" (side split)
let g:VimuxOrientation = "v"

" Runner pane size percentage (default: 20)
let g:VimuxHeight = "30"

" Reuse an existing nearby tmux pane instead of opening a new one
let g:VimuxUseNearest = 1

" Automatically close the Vimux runner pane when exiting Vim
let g:VimuxCloseOnExit = 1
```

## Using with `vim-test`

Current `~/.vimrc` setup pairing Vimux with [vim-test](/notes/vim/vim-test) so tests automatically run in a tmux pane when inside `tmux`, and fall back to Vim's built-in terminal otherwise:

```vim
" vim-test (use vimux inside tmux, fall back to built-in terminal outside tmux)
let test#strategy = !empty($TMUX) ? 'vimux' : 'vimterminal'
nnoremap <silent> <Leader>rn :TestNearest<CR>
nnoremap <silent> <Leader>rf :TestFile<CR>
nnoremap <silent> <Leader>rs :TestSuite<CR>
nnoremap <silent> <Leader>rl :TestLast<CR>
nnoremap <silent> <Leader>rv :TestVisit<CR>
```

## Optional Vimux pane keybindings

Not enabled in `~/.vimrc`, but if added later, use the `<Leader>r` prefix rather than `<Leader>v` (since `<Leader>v` is mapped to `:Vexplore`):

```vim
nnoremap <silent> <Leader>rq :VimuxCloseRunner<CR>
nnoremap <silent> <Leader>rx :VimuxInterruptRunner<CR>
nnoremap <silent> <Leader>ri :VimuxInspectRunner<CR>
nnoremap <silent> <Leader>rz :VimuxZoomRunner<CR>
nnoremap <silent> <Leader>rp :VimuxPromptCommand<CR>
```
