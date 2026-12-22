---
name: pr-workflow
description: Use when splitting work into PRs, building or refreshing a GitHub stack, preparing review, or proposing merge queue order.
---

## Split by review decision

Keep tests, CI repairs and review corrections with the change. Give independently useful changes separate `.worktrees/` branches from the current remote trunk. A new feature that needs an open PR belongs above it, not in its diff. Assign one owner per layer. Combine mechanical contributions to the same layer.

## Confirm the actual dependency

Run `git branch --show-current`, fetch and check open PRs, bases, owners and head SHAs with `gh`. `git-obs status --json` is cached. Before changing anything, check GitHub live:

```sh
git-obs stack status -R OWNER/REPO --json
git-obs queue status -R OWNER/REPO --json
```

Do not change queued work or rewrite another author's branch. Stop if state is uncertain. Branch ancestry only suggests a dependency. Never stack independent work just to order delivery.

## Register aligned PRs bottom first

Push and open a draft per layer. Target trunk at the bottom and the previous head branch above it. Verify each base is an ancestor of its head. For your own linear, same-repo PRs, register a new native stack or append to an existing one without asking:

```sh
git-obs stack create -R OWNER/REPO <bottom-pr> <next-pr>...
git-obs stack add -R OWNER/REPO <member-pr> <new-top-pr>...
```

These commands do not align branches. Confirm membership and order live. If unsupported, report the branch dependencies as such. Do not flatten forks, siblings or unrelated stacks into a chain.

## Refresh from the first changed layer up

Record old base and head SHAs before editing. After a lower change, trunk advance or merge, fetch and check what GitHub already rebased. For a stack managed by `gh stack`, use `gh stack rebase` then `gh stack push` when needed. Otherwise replay only each layer's commits with `git rebase --onto <new-base> <old-base>` in its clean worktree, bottom up. Never merge the base into a layer.

Compare old and new ranges with `git range-diff`, inspect each base-to-head diff and rerun affected checks. For rewritten heads use `git push --force-with-lease=refs/heads/<branch>:<recorded-remote-sha> origin HEAD:refs/heads/<branch>`. Stop on a moved head or unresolved conflict. Verify remote SHAs, bases, ancestry and native order again.

## Prepare review automatically

Mark each verified layer ready with `gh pr ready` and request independent review with `gh pr edit --add-reviewer`. Fix failures on the responsible PR and re-request review after corrections. Do not wait in draft for CI or approve your own work. Report links, checks, blockers and proposed order.

## The user decides what ships

A stack selection includes every unmerged layer below it. Removing a queued layer also removes layers above it. Show the affected PRs before requesting a decision. Review approval alone never authorizes shipping.

Only the human confirms `git-obs queue add -R OWNER/REPO <pr>...` or `git-obs queue remove -R OWNER/REPO <pr>...`. Respect the approval gate. Never answer the confirmation for them, improvise a local queue, enable auto-merge, merge directly or bypass protections. Recheck live queue status after a confirmed action.
