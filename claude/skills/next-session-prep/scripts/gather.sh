#!/usr/bin/env bash
# Prints what changed recently in the current repo: worktrees, commits, PRs, and the
# previous handoff note. Ends with HANDOFF_DIR=, where the new note goes.
# Usage: gather.sh [--since WHEN]   (WHEN is any git date, default "24 hours ago")
set -uo pipefail

since="24 hours ago"
case "${1:-}" in
  "") ;;
  --since) since="${2:?--since needs a value}" ;;
  *) echo "usage: $0 [--since WHEN]" >&2; exit 2 ;;
esac

agent_dir="$(omp config path 2>/dev/null || echo "$HOME/.omp/agent")"

section() { printf '\n== %s ==\n' "$1"; }

if ! git rev-parse --git-dir >/dev/null 2>&1; then
  repo_name="$(basename "$PWD")"
  section "repo"
  echo "not a git repo: $PWD"
else
  # The main checkout's name, also when run from inside a worktree.
  common_dir="$(git rev-parse --path-format=absolute --git-common-dir)"
  repo_root="$(dirname "$common_dir")"
  repo_name="$(basename "$repo_root")"
  default_ref="$(git symbolic-ref -q --short refs/remotes/origin/HEAD || echo origin/main)"

  section "repo"
  echo "root:    $repo_root"
  echo "cwd:     $PWD"
  echo "branch:  $(git branch --show-current)"
  echo "default: $default_ref"
  echo "remote:  $(git remote get-url origin 2>/dev/null || echo none)"

  section "worktrees (dirty files, ahead/behind $default_ref, last commit)"
  git worktree list --porcelain | awk '/^worktree /{ print substr($0, 10) }' | while read -r wt; do
    [ -d "$wt" ] || { echo "$wt  (missing)"; continue; }
    branch="$(git -C "$wt" branch --show-current)"
    dirty="$(git -C "$wt" status --porcelain | wc -l | tr -d ' ')"
    counts="$(git -C "$wt" rev-list --left-right --count "HEAD...$default_ref" 2>/dev/null \
      | awk '{ print "+" $1 "/-" $2 }')"
    last="$(git -C "$wt" log -1 --format='%h %cr: %s')"
    echo "$wt [${branch:-detached}] dirty=$dirty ${counts:-} | $last"
  done

  section "commits since $since (all branches)"
  git log --branches --remotes --since="$since" --date=relative \
    --format='%h %ad %d %s' | head -40

  if command -v gh >/dev/null 2>&1 && gh repo view >/dev/null 2>&1; then
    section "my 8 most recently updated PRs"
    gh pr list --author @me --state all --limit 8 --search "sort:updated-desc" \
      --json number,state,title,headRefName,updatedAt \
      --template '{{range .}}#{{.number}} {{.state}} {{timeago .updatedAt}} [{{.headRefName}}] {{.title}}{{"\n"}}{{end}}'
  fi
fi

handoff_dir="$agent_dir/next-session/$repo_name"
section "previous handoff"
latest="$(ls -t "$handoff_dir"/*.md 2>/dev/null | head -1)"
if [ -n "$latest" ]; then
  echo "$latest"
  sed -n '1,40p' "$latest"
else
  echo "none"
fi

echo
echo "HANDOFF_DIR=$handoff_dir"
