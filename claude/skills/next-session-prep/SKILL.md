---
name: next-session-prep
description: Use when the user is stepping away and says what to work on next ("prep the next session", "next up is #49", "set up a session for ..."). Summarizes what was just done, records what they want next, and opens a fresh agent session primed with both, waiting for them.
---

# Next session prep

The user decides what to do next when they get up, and won't remember it when they sit back down. Leave them a fresh session that knows what just happened but is focused on what comes next, and opens with: *here's what we just did, here's what you wanted to do next, here's where I'd start.*

Two outputs: a handoff note on disk, and a new session started from it. Do not start the next task in this session.

## 1. Get "what's next" from the user
It is required, and it is the point of the note. If the request doesn't include it, ask once: what's next (an idea, an issue, or both) and why. Keep their words verbatim; they carry intent a summary loses (e.g. "we just need the concepts working before we proceed").

If they give an issue number or URL, read it with `gh issue view <N> --comments`.

## 2. Gather what just happened
```bash
bash skill://next-session-prep/scripts/gather.sh                  # last 24 hours
bash skill://next-session-prep/scripts/gather.sh --since "3 days ago"
```
Outside omp the script is at `~/.claude/skills/next-session-prep/scripts/gather.sh`. Run it in the project directory. It prints worktrees (dirty files, ahead/behind the default branch), commits on all branches, your recent PRs, the previous handoff note, and `HANDOFF_DIR=`.

Sources, richest first:
- **This conversation**, if the work happened here: decisions, dead ends, what is half done.
- **Recent sessions**, which cover work in other panes. omp: in eval, `await archive.sessions(limit=8)` for recaps, `await archive.session(id)` for a session's prompts. Claude Code: the newest `~/.claude/projects/<cwd with / as ->/*.jsonl`.
- **gather.sh** output.

Check recaps against git: a recap saying "waiting for go-ahead" may describe work since merged. Keep what bears on the next task, plus loose ends: dirty or unmerged worktrees, open PRs, worktrees whose PR merged.

## 3. Write the handoff note
Write `$HANDOFF_DIR/<YYYY-MM-DD-HHMM>-<slug>.md`. It becomes the first message of the next session, so address it to that agent. Keep it under ~60 lines: give paths, not code. Older notes stay as history.

```markdown
# Next session: <topic>
Written <date time> by next-session-prep in <dir>, at <branch> <short sha>.

## What we just did
- 3–6 bullets: outcomes with PR/commit refs, decisions and why, approaches dropped.

## Loose ends
- Dirty worktrees, unmerged branches, known breakage. "None" if none.

## What's next
> <the user's words, verbatim>

Issue: #<N> <title> <url>
Scope: 1–3 lines on what is in and out, from the user's words and the issue.

## Start here
- Files, docs, and repo skills to read first (paths), where to work (existing worktree,
  or the repo's issue-start skill), commands that show current state.

## Instructions for you
The user wrote this before stepping away and may not remember the details.
1. Check what changed since <short sha>: `git log --oneline <sha>..<default branch>`, worktree status.
2. Read the issue and everything under "Start here". Read only: create no worktrees or
   branches and edit nothing until the user says go.
3. Reply in this shape, then wait:
   **Last time:** 2–4 bullets.
   **Next:** the goal in one line, plus scope.
   **First step I'd take:** one concrete action.
   **Changed since the handoff:** only if something did.
```

## 4. Start the fresh session
Inside Rex (`REX_BLOCK` is set), open a background tab so the session is ready when the user returns:
```bash
rex window new "next: <topic>" --focus=false --interactive -c <dir> --json -- omp @<note path>
```
`<dir>` is the repo root, or the worktree when the next task continues that branch. `--interactive` loads `~/.zshrc`, so `PATH` matches a normal tab. The new session runs the note's instructions now, so its summary is on screen when the user sits down. On a machine with `~/.secrets/github_team_bot.env`, start it through the bot launcher (see the `rex-multiplexing` skill).

Outside Rex, give the user the command: `cd <dir> && omp @<note path>` (Claude Code: `claude "$(cat <note path>)"`).

## 5. Reply
Give the user the two-line version (just did / next), the note path, and the tab name where the session is waiting.
