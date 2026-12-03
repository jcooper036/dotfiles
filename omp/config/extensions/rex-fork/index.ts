/**
 * `/fork pane|window|tab` inside a Rex terminal. omp's built-in placement forks only know tmux, Zellij, Herdr,
 * CMUX and Orca, so in Rex they fail with "No terminal multiplexer was detected". This extension answers those
 * commands first (the `input` event runs before built-in slash dispatch) and opens `omp --fork <session>` in a
 * Rex pane or tab. Anything it does not own (another multiplexer inside the Rex pane, other arguments, bare
 * `/fork`) falls through to the built-in command untouched.
 *
 * `launch.ts` is the part meant for omp upstream. This file is the glue that stands in for omp's `/fork` handler.
 * See omp/README.md.
 */
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { basename, join } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";
import { launchRex, parseRexDirection, type RexCliResult, shouldLaunchInRex } from "./launch";

const FORK_COMMAND = /^\/fork\s+(pane|window|tab)(?:\s+(right|left|above|below))?\s*$/;
const REX_CLI_TIMEOUT_MS = 10_000;

/** The command that starts this omp. A compiled omp is its own executable; under bun it is `bun <entry>`. */
function ompCommand(): string[] {
	const entry = process.argv[1];
	if (basename(process.execPath).startsWith("bun") && entry) return [process.execPath, entry];
	return [process.execPath];
}

/**
 * The GitHub bot launcher, when this machine has one. It mirrors the `omp()` function in zshrc: the bot's git
 * identity travels in the launcher's environment, and a Rex pane does not inherit this process's environment.
 */
function botLauncher(): string[] {
	const home = homedir();
	const cli = join(home, "dotfiles", "gh-agent-team-bot", "src", "cli.ts");
	if (existsSync(join(home, ".secrets", "github_team_bot.env")) && existsSync(cli)) {
		return [join(home, ".bun", "bin", "bun"), cli, "run"];
	}
	return [];
}

/** Persist the transcript the child will read. `flush` is on the real session manager but not its read-only type. */
async function persistSession(ctx: ExtensionContext): Promise<string | undefined> {
	const manager = ctx.sessionManager;
	await manager.ensureOnDisk();
	if ("flush" in manager && typeof manager.flush === "function") await manager.flush();
	return manager.getSessionFile();
}

export default function (pi: ExtensionAPI) {
	async function runCli(file: string, args: readonly string[]): Promise<RexCliResult> {
		const result = await pi.exec(file, [...args], { timeout: REX_CLI_TIMEOUT_MS });
		return { exitCode: result.killed ? -1 : result.code, stdout: result.stdout, stderr: result.stderr };
	}

	pi.on("input", async (event, ctx) => {
		if (event.source !== "interactive") return;
		const match = FORK_COMMAND.exec(event.text.trim());
		if (!match || !shouldLaunchInRex(process.env)) return;
		const [, word, directionWord] = match;
		const placement = word === "pane" ? "pane" : "window";

		if (!ctx.isIdle()) {
			const proceed = await ctx.ui.confirm(
				"Fork while responding?",
				"The fork may omit the partial response. This session keeps running.",
			);
			if (!proceed) return { handled: true };
		}

		try {
			const sessionFile = await persistSession(ctx);
			if (!sessionFile) throw new Error("This session is not saved, so there is nothing to fork.");
			const result = await launchRex(
				{
					placement,
					command: [...botLauncher(), ...ompCommand(), "--fork", sessionFile],
					cwd: ctx.cwd,
					direction: parseRexDirection(directionWord),
				},
				{ environment: process.env, runCli },
			);
			ctx.ui.notify(`Forked into Rex ${placement === "pane" ? "pane" : "tab"} ${result.id}`, "info");
		} catch (error) {
			ctx.ui.notify(`Rex could not open the fork: ${error instanceof Error ? error.message : String(error)}`, "error");
		}
		return { handled: true };
	});
}
