---
name: ticket_pickup
description: Use an agent team to work on tickets.
---

# Using `tk`
This project uses a CLI ticket system for task management. Run `tk help` when you need to use it.
- `tk ls --status=open` tells you all the tickets that need to be completed
- `tk ready` tells you what can be done (based on dependencies)
- there are other useful commmands to examine dependencies

**IMPORTANT** `tk ls` without filters is not good, since it shows all previous tickets it is a distraction.

## Group tickets by review decision
Use `pr-workflow` if installed. Give each review unit its own `.worktrees/` branch. Independent work targets trunk in parallel. Branch dependent changes from their prerequisite and build a native stack. Combine only tickets that implement the same change.

## Your pattern
- Use `tk ls --status=open` to get the full scope of tickets to be completed
- Use `tk ready` to find that workers can be assigned
- Whatever can be worked on in parallel must be worked on in parallel.
- When they are complete, check that ticket statuses have been handled correctly (the workers actually closed their tickets)

### Ticket worker
- Start a Sonnet agent to work on a specific ticket
- Include this pre-amble with all workers (providing the ticket ID for them):
```
Claim the ticket with `tk start <id>` in the assigned worktree. Use the base the lead gives you. Close the completed ticket with `tk close <id>` and commit its status with the change. Report the commit, checks and any blockers. The lead owns PR preparation.

IMPORTANT: `tk` modifies ticket files in whatever working directory it runs from. You MUST run all `tk` commands (tk start, tk close, etc.) from inside your worktree — never from the main repo root — so ticket status changes land on your branch, not on trunk.

Ticket ID: <ticket_id>
```

Check that each ticket's status is committed on the branch that implements it. Correct missing status changes there.

## Completion checklist
- All open tickets have been handled (`tk list --status=open` returns nothing)
- Each review unit has a PR against its immediate base.
- All ticket statuses are up to date.
- Run `cargo test` and verify that all tests pass
- Mark verified PRs ready, request review and report the proposed landing order. Leave shipping to the user.

