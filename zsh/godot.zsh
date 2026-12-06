GODOT_BIN=/Applications/Godot.app/Contents/MacOS/Godot

# Open the Godot editor on the project enclosing $PWD (or the given dir).
# Worktrees start without the gitignored .godot/ cache, so import headless first;
# otherwise the editor opens before the class_name cache exists and scripts fail to parse.
gde() {
  local dir=${${1:-$PWD}:A}
  while [[ $dir != / && ! -f $dir/project.godot ]]; do dir=${dir:h}; done
  if [[ ! -f $dir/project.godot ]]; then
    print -u2 "gde: no project.godot above ${1:-$PWD}"
    return 1
  fi
  if [[ ! -d $dir/.godot ]]; then
    print "gde: first open, importing $dir"
    $GODOT_BIN --headless --path "$dir" --import >/dev/null || return
  fi
  open -na ${GODOT_BIN:h:h:h} --args --path "$dir" --editor
}
