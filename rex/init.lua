rex.bind("ctrl+a>ctrl+a", "pane.send_key", { key = "ctrl+a" })
rex.bind("ctrl+a>r", "client.config.reload")
rex.bind("ctrl+a>c", "client.tab.new")
rex.bind("ctrl+a>shift+\\", "pane.split", { direction = "right" })
rex.bind("ctrl+a>-", "pane.split", { direction = "down" })
rex.bind("ctrl+a>shift+j", "pane.resize", { amount = 16, direction = "down" })
rex.bind("ctrl+a>shift+k", "pane.resize", { amount = 15, direction = "up" })
rex.bind("shift+enter", "pane.send_key", { key = "ctrl+j" })
rex.bind("ctrl+a>1", "client.tab.goto", { index = 1 })
rex.bind("ctrl+a>2", "client.tab.goto", { index = 2 })
rex.bind("ctrl+a>3", "client.tab.goto", { index = 3 })
rex.bind("ctrl+a>4", "client.tab.goto", { index = 4 })
rex.bind("ctrl+a>5", "client.tab.goto", { index = 5 })
rex.bind("ctrl+a>6", "client.tab.goto", { index = 6 })
rex.bind("ctrl+a>7", "client.tab.goto", { index = 7 })
rex.bind("ctrl+a>8", "client.tab.goto", { index = 8 })
rex.bind("ctrl+a>9", "client.tab.goto", { index = 9 })
rex.bind("ctrl+a>s", "session.switch")
rex.bind("ctrl+a>,", "client.tab.rename")
rex.bind("ctrl+a>.", "session.rename")

local rex_cli = os.getenv("HOME") .. "/Library/Application Support/com.superlogical.rex/RexServer/Versions/Current/Rex Server.app/Contents/MacOS/rex"
local git_obs_env = {}
local cli = io.open(rex_cli, "r")
if cli ~= nil then
  cli:close()
  git_obs_env.GIT_OBS_REX = rex_cli
end

rex.exec.start(
  { "/bin/zsh", "-lic", "command -v git-obs >/dev/null && exec git-obs rexd" },
  { detach = true, env = git_obs_env }
)

local git_obs_focus_log = "/tmp/git-obs-focus.log"

local function git_obs_view()
  local view, err = rex.session.view({})
  if err ~= nil then error(err, 0) end
  return view
end

local function git_obs_bar(view)
  for _, window in ipairs(view.windows) do
    if window.window_id == view.active_window_id then
      for _, layer in ipairs(window.layers) do
        for _, block in ipairs(layer.blocks) do
          if block.label == "git-obs" then return block.block_id end
        end
      end
    end
  end
end

rex.action({
  name = "git_obs_focus",
  title = "Focus git-obs Bar",
  run = function(ctx)
    local view = git_obs_view()
    local bar = git_obs_bar(view)
    if bar ~= nil then
      rex.session.focus_block({ block_id = bar })
      return
    end
    local reopen = string.format(
      "git-obs focus --session '%s' --window '%s' >%s 2>&1",
      ctx.session_id, view.active_window_id, git_obs_focus_log
    )
    local made, err = rex.session.new_block({
      flavor = "com.superlogical.terminal.shell",
      label = "git-obs focus",
      options = { command = { "/bin/zsh", "-lic", reopen } },
    })
    if err ~= nil then error(err, 0) end
    for _ = 1, 25 do
      rex.exec({ "/bin/sleep", "0.2" })
      if git_obs_bar(git_obs_view()) ~= nil then return end
    end
    rex.call("block.close", { session_id = ctx.session_id, block_id = made.block_id })
    error("no git-obs bar after 5 s; on the machine that owns this session, read " .. git_obs_focus_log, 0)
  end,
})
rex.bind("ctrl+a>g", "git_obs_focus")
