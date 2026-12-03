/**
 * Rex terminal-launch provider, written to the shape of omp's own providers
 * (`packages/coding-agent/src/subprocess/terminal-launch/<provider>.ts`) so it can move upstream as one file:
 * capabilities, a session marker for detection, a pure request-to-argv step, and a backend that takes an injected
 * CLI runner. It imports nothing from omp, which keeps it testable with plain `bun test`.
 *
 * Rex vocabulary: pane = block (`rex split`), tab = window (`rex window new`), workspace = session.
 */
import { existsSync } from "node:fs";
import { isAbsolute, join } from "node:path";

export type RexPlacement = "pane" | "window";
const DIRECTIONS = ["right", "left", "above", "below"] as const;
export type RexDirection = (typeof DIRECTIONS)[number];

/** The direction a word names, or undefined. */
export function parseRexDirection(word: string | undefined): RexDirection | undefined {
	return DIRECTIONS.find(direction => direction === word);
}

export interface RexLaunchRequest {
	placement: RexPlacement;
	/** Program and arguments. Started directly (`--shell=none`), never through a shell. */
	command: readonly string[];
	/** Absolute working directory of the new terminal. */
	cwd: string;
	/** Anchor block for a pane split. Defaults to `REX_BLOCK`, the pane omp itself runs in. */
	target?: string;
	/** Pane placement only. Rex's default is right. */
	direction?: RexDirection;
	/** Focus the new pane or tab. Rex's default is true. */
	focus?: boolean;
	/** Tab label (window placement only). */
	label?: string;
}

export interface RexLaunchResult {
	multiplexer: "rex";
	placement: RexPlacement;
	/** The new block. */
	id: string;
	/** The new window, when the launch created one. */
	windowId?: string;
}

export interface RexCliResult {
	exitCode: number;
	stdout: string;
	stderr: string;
}

export type RexCliRunner = (file: string, args: readonly string[]) => Promise<RexCliResult>;

/** Raised with a message that is safe to show: provider, operation, exit status, never argv or CLI output. */
export class RexLaunchError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "RexLaunchError";
	}
}

type Env = Readonly<Record<string, string | undefined>>;

/** Rex sets `REX_BLOCK` (a `block:<id>`) in every terminal it opens. `REX_SERVER` alone is a CLI override. */
export function hasRexSession(env: Env): boolean {
	return /^block:\S+$/.test(env.REX_BLOCK?.trim() ?? "");
}

/**
 * Whether a multiplexer other than Rex owns the screen, using omp's own markers. Rex hosts such a multiplexer
 * (tmux inside a Rex pane) as an outer application, so the inner one must win and keep omp's built-in `/fork`.
 */
export function hasInnerMultiplexer(env: Env): boolean {
	const term = env.TERM?.toLowerCase() ?? "";
	return Boolean(
		env.HERDR_ENV === "1" ||
			env.HERDR_PANE_ID ||
			env.HERDR_TAB_ID ||
			env.HERDR_WORKSPACE_ID ||
			env.TMUX ||
			env.STY ||
			env.ZELLIJ ||
			env.CMUX_WORKSPACE_ID ||
			env.CMUX_SURFACE_ID ||
			env.CMUX_REMOTE_TRANSPORT ||
			env.WMUX === "1" ||
			env.WMUX_SURFACE_ID ||
			term.startsWith("tmux") ||
			term.startsWith("screen"),
	);
}

/** Whether a launch from this process should go to Rex: in a Rex pane with no multiplexer inside it. */
export function shouldLaunchInRex(env: Env): boolean {
	return hasRexSession(env) && !hasInnerMultiplexer(env);
}

/** `rex` from PATH, else the CLI inside the app bundle that `REX_BIN_DIR` points at. */
export function resolveRexCli(env: Env): string {
	const dir = env.REX_BIN_DIR?.trim();
	if (dir) {
		const candidate = join(dir, "rex");
		if (existsSync(candidate)) return candidate;
	}
	return "rex";
}

function validate(request: RexLaunchRequest): void {
	if (request.command.length === 0) throw new RexLaunchError("Rex launch needs a command.");
	if (!isAbsolute(request.cwd)) throw new RexLaunchError("Rex launch needs an absolute cwd.");
	if (request.placement === "pane") {
		if (request.label !== undefined) throw new RexLaunchError("Rex panes take no tab label.");
	} else {
		if (request.target !== undefined) throw new RexLaunchError("Rex tabs take no target block.");
		if (request.direction !== undefined) throw new RexLaunchError("Rex tabs take no split direction.");
	}
	if (request.direction !== undefined && !DIRECTIONS.includes(request.direction)) {
		throw new RexLaunchError(`Unknown Rex split direction: ${request.direction}.`);
	}
}

/**
 * `rex` arguments for a request. Options come before `--` and the command after it; the command words are
 * separate arguments, so values starting with `-` or holding spaces stay data. `--flag=value` forms keep an
 * option value that starts with `--` from being read as a flag.
 */
export function buildRexArgs(request: RexLaunchRequest, env: Env): string[] {
	validate(request);
	const common = [
		`--cwd=${request.cwd}`,
		"--shell=none",
		"--json",
		...(request.focus === undefined ? [] : [`--focus=${request.focus}`]),
	];
	if (request.placement === "window") {
		return ["window", "new", ...common, ...(request.label === undefined ? [] : [request.label]), "--", ...request.command];
	}
	const target = request.target ?? env.REX_BLOCK?.trim();
	if (!target) throw new RexLaunchError("Rex pane launch needs a target block; REX_BLOCK is unset.");
	return [
		"split",
		`--block=${target}`,
		...(request.direction === undefined ? [] : [`--split=${request.direction}`]),
		...common,
		"--",
		...request.command,
	];
}

function parseResult(request: RexLaunchRequest, stdout: string): RexLaunchResult {
	const operation = request.placement === "pane" ? "split" : "window new";
	let payload: unknown;
	try {
		payload = JSON.parse(stdout);
	} catch {
		throw new RexLaunchError(`Rex ${operation} returned malformed JSON.`);
	}
	if (payload === null || typeof payload !== "object") throw new RexLaunchError(`Rex ${operation} returned no result.`);
	const blocks = "block_ids" in payload ? payload.block_ids : undefined;
	const id = Array.isArray(blocks) ? blocks[0] : undefined;
	if (typeof id !== "string" || id === "") throw new RexLaunchError(`Rex ${operation} reported no block ID.`);
	const windowId = "window_id" in payload ? payload.window_id : undefined;
	return {
		multiplexer: "rex",
		placement: request.placement,
		id,
		...(typeof windowId === "string" ? { windowId } : {}),
	};
}

/** Open the request in Rex. Rejects with {@link RexLaunchError}; CLI output and argv are never put in the message. */
export async function launchRex(
	request: RexLaunchRequest,
	{ environment, runCli }: { environment: Env; runCli: RexCliRunner },
): Promise<RexLaunchResult> {
	const args = buildRexArgs(request, environment);
	const operation = request.placement === "pane" ? "split" : "window new";
	let result: RexCliResult;
	try {
		result = await runCli(resolveRexCli(environment), args);
	} catch {
		throw new RexLaunchError(`Rex ${operation} could not run the rex CLI.`);
	}
	if (result.exitCode !== 0) throw new RexLaunchError(`Rex ${operation} failed with exit status ${result.exitCode}.`);
	return parseResult(request, result.stdout);
}
