HISTFILE="$HOME/.zsh_history"
HISTSIZE=100000
SAVEHIST=100000
setopt HIST_IGNORE_SPACE

# path
export PATH="/opt/homebrew/bin:$PATH"
export PATH="$HOME/.local/bin:$PATH"
export PYTHONPATH=".:$PYTHONPATH/Users/$USER"
export PATH="$HOME/.cargo/bin:$PATH"

# fzf for completion
export FZF_DEFAULT_OPTS='--layout=reverse --border'
export FZF_TMUX_OPTS='-p 80%,60%'
export FZF_CTRL_T_COMMAND='rg --files --hidden --glob "!.git"'
export FZF_CTRL_T_OPTS="--preview 'head -200 {}'"
export FZF_ALT_C_OPTS="--preview 'eza --tree --level=2 --color=always {}'"
export FZF_CTRL_R_OPTS="--bind 'ctrl-y:execute-silent(echo -n {2..} | pbcopy)+abort' --header 'ctrl-y: copy'"
source <(fzf --zsh)

# load compinit (must come before any plugins that use compdef)
autoload -Uz compinit && compinit -d "$HOME/.zcompdump"

# zsh-autosuggestions: https://github.com/zsh-users/zsh-autosuggestions/blob/master/INSTALL.md#homebrew
source $(brew --prefix)/share/zsh-autosuggestions/zsh-autosuggestions.zsh
# Use Shift-Tab to accept suggestions (Tab remains for normal completion)
bindkey '^[[Z' autosuggest-accept

# Word navigation with option+arrow
# These bindings work with iTerm2 when configured to send ESC sequences
bindkey '^[^[[C' forward-word      # option+right arrow
bindkey '^[^[[D' backward-word     # option+left arrow
bindkey '^[f' forward-word         # option+f (fallback)
bindkey '^[b' backward-word        # option+b (fallback)

# logging config
export LOG_LEVEL='INFO'

# zoxide https://github.com/ajeetdsouza/zoxide
eval "$(zoxide init zsh)"

# starship https://starship.rs/guide/
export STARSHIP_CONFIG="$HOME/dotfiles/starship.toml"
eval "$(starship init zsh)"

# uv
eval "$(uv generate-shell-completion zsh)"

# aliases
alias ls='eza --icons=auto'
alias ll='eza -l --icons=auto --git'
alias la='eza --icons=auto -a'
alias tree='eza --tree --icons=auto'
alias python='uv run python'
alias vim='nvim'

# agent related
# copies a template CLAUDE.md to the current project
alias new_claude_md='cp ~/dotfiles/claude/CLAUDE_TEMPLATE.md ./CLAUDE.md'
# Gmail tools for omp agents: `omp-gmail setup|login|status` (see omp/README.md)
alias omp-gmail='uv run --quiet --project ~/dotfiles/omp/gmail omp-gmail'
# omp pause/reconnect scripts (see omp/README.md)
path+=(~/dotfiles/omp/bin)
# `omp pause [reason]` and `omp reconnect` pause/resume every omp session; anything else runs omp.

# omp runs as the GitHub bot where the bot is installed (see gh-agent-team-bot/README.md); `command omp` bypasses it
omp() {
  case "${1:-}" in
    pause) shift; omp-pause "$@" ;;
    reconnect) omp-reconnect ;;
    *)
      if [ -f ~/.secrets/github_team_bot.env ]; then
        ~/.bun/bin/bun ~/dotfiles/gh-agent-team-bot/src/cli.ts run omp "$@"
      else
        command omp "$@"
      fi ;;
  esac
}

# copy last command to clipboard
cl() {
  fc -ln -1 | tr -d '\n' | pbcopy
}

# git
alias zrc='nvim ~/.zshrc'
alias commit='git commit'
alias push='git push'
alias pull='git pull'
alias checkout='git checkout'
alias cug="gwr && git checkout trunk && git pull"
alias gwl="git worktree list"
alias gwp="git worktree prune;git worktree list"
alias gwa="_wt_track_new git worktree add"
source $HOME/dotfiles/zsh/worktrees.zsh
source $HOME/dotfiles/zsh/godot.zsh
alias cleanup-git="$HOME/dotfiles/claude/skills/cleanup/scripts/cleanup-git"
alias cleanup-docker="$HOME/dotfiles/claude/skills/cleanup/scripts/cleanup-docker"
alias cleanup-processes="$HOME/dotfiles/claude/skills/cleanup/scripts/cleanup-processes"

# tmux statup
export TMUX_TMPDIR=~/.tmux-sock
alias start_tmux="$HOME/dotfiles/tmux_startup.sh"

# BigQuery scratch query: new timestamped file in ~/.bq_queries (nvim: <leader>qn new, qf find, qw grep)
function vbq() {
  mkdir -p ~/.bq_queries && cd ~/.bq_queries && nvim "$(date +%y%m%d_%H%M%S).bq"
}

# pytest
alias pyt='if command -v uv >/dev/null; then uv run pytest; else pytest; fi'
function py() {
    uv run $1
}

# secrets
function load_secrets() {
  local file
  for file in $HOME/.secrets/*.env(N.); do
    source "$file"
  done
}
alias secret_load='load_secrets'
alias secret_add='vim $HOME/.secrets/misc.env'
load_secrets

# port process commands
function pports() {
  { printf 'PORT\tPID\tUSER\tCOMMAND\n'
    lsof -nP -iTCP -sTCP:LISTEN +c0 |
      awk 'NR>1 {n=split($9,a,":"); if (!s[a[n]" "$2]++) print a[n], $2, $3}' |
      sort -n |
      while read -r port pid user; do
        printf '%s\t%s\t%s\t%s\n' "$port" "$pid" "$user" "$(ps -o command= -p "$pid")"
      done
  } | column -t -s $'\t' | cut -c1-"${COLUMNS:-160}"
}

# activate venv autmomatically on switching directories
function auto_venv_switch() {
    # 1. Check if .venv directory exists in the current folder
    if [[ -d ".venv" ]]; then
        # Only activate if it isn't already active (prevents redundant sourcing)
        if [[ "$VIRTUAL_ENV" != "$PWD/.venv" ]]; then
            # If a different venv is active, deactivate it first quietly
            if [[ -n "$VIRTUAL_ENV" ]]; then
                deactivate
            fi
            source .venv/bin/activate
        fi
    
    # 2. If no .venv exists here, but we are currently in one, deactivate it
    elif [[ -n "$VIRTUAL_ENV" ]]; then
        deactivate
    fi
}

# fzf for completion
source <(fzf --zsh)

# Load the add-zsh-hook utility
autoload -U add-zsh-hook

# Register the function to run on directory changes
add-zsh-hook chpwd auto_venv_switch

_report_cwd() { [[ -t 1 ]] && printf '\e]7;file://%s%s\e\\' "$HOST" "$PWD" }
add-zsh-hook chpwd _report_cwd
_report_cwd

# The next line updates PATH for the Google Cloud SDK.
if [ -f "$HOME/google-cloud-sdk/path.zsh.inc" ]; then . "$HOME/google-cloud-sdk/path.zsh.inc"; fi

# The next line enables shell command completion for gcloud.
if [ -f "$HOME/google-cloud-sdk/completion.zsh.inc" ]; then . "$HOME/google-cloud-sdk/completion.zsh.inc"; fi

# NVM config
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm
[ -s "$NVM_DIR/bash_completion" ] && \. "$NVM_DIR/bash_completion"  # This loads nvm bash_completion

# Machine-specific config (not in git)
[ -f ~/.zshrc.local ] && source ~/.zshrc.local

# iterm2 shell integration
test -e "${HOME}/.iterm2_shell_integration.zsh" && source "${HOME}/.iterm2_shell_integration.zsh" || true
autoload -U edit-command-line
zle -N edit-command-line
bindkey '^x^e' edit-command-line

# bun completions
[ -s "/Users/jacob/.bun/_bun" ] && source "/Users/jacob/.bun/_bun"

# bun
export BUN_INSTALL="$HOME/.bun"
export PATH="$BUN_INSTALL/bin:$PATH"

# omp: Rex draws Kitty graphics but omp doesn't auto-detect it
[[ $TERM_PROGRAM == rex ]] && export PI_FORCE_IMAGE_PROTOCOL=kitty

auto_venv_switch

[[ $TERM_PROGRAM == rex ]] && export PI_NOTIFICATIONS=off

# added since last time
