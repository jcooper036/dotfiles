---
name: rex-multiplexing
description: Use inside a Rex terminal (REX_BLOCK is set) to open omp sessions, forks, or long-running commands in other panes or tabs, and to read their output. Not for general rex CLI syntax; `rex skill show` has that.
---

# omp in Rex

Rex is the multiplexer on Jacob's machines. omp does not know about it: its own `/fork pane|window|tab` and `ctx.ui.openTerminal` support tmux, Zellij, Herdr, CMUX and Orca, and fail in Rex with "No terminal multiplexer was detected". Run `rex skill show` first for the CLI itself. This skill covers what is specific to omp.

## `/fork pane|window|tab` works because of an extension
`omp/config/extensions/rex-fork` answers those commands before omp's built-in does, and opens `omp --fork <this session>` in a Rex pane (`pane`) or tab (`window`, `tab`). Bare `/fork` is still omp's own and switches this pane in place. If tmux or Zellij runs inside the Rex pane, the extension steps aside and omp's built-in handles it. Only the user can type a slash command, so an agent that wants a fork opens one itself with the command below.

## Children do not inherit your environment
A pane Rex opens gets Rex's environment, not yours. Variables set for this process, including the GitHub bot's credentials, are absent in the new pane, so a bare `omp` there acts as Jacob, not as the bot. On a machine with `~/.secrets/github_team_bot.env`, start the child through the launcher: `bun ~/dotfiles/gh-agent-team-bot/src/cli.ts run omp ...`. Never put a secret on a command line to work around this; process listings show it.

## Open a child omp session
Start the program directly, with absolute paths, so no shell rewrites it:

```sh
rex split -b "$REX_BLOCK" --split=right --shell=none --json -c "$PWD" -- "$(command -v omp)" --fork "$SESSION_FILE"
```

`--fork` takes the saved session file, so flush first: a session that has not been written to disk has nothing to fork. The child inherits the parent's prompt-cache key; an explicit `--model`, `--thinking` or system-prompt flag drops that and loses the cached prefix. `rex window new LABEL -- ...` opens a tab instead. Save `.block_ids[0]` from the JSON; it is the handle for everything after.

## Read and drive a child
`rex capture -b BLOCK --trim` reads its screen. `rex send` and `rex send-key enter` type into it. An omp TUI redraws constantly, so capture the end of the output and look for the footer or an error line rather than diffing.

## Close only what you opened
Close panes and tabs by the full block or window ID you saved. A user's panes look the same as yours in `rex block ls`. Never close, restart or kill Rex itself.
