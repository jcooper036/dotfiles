import { describe, expect, test } from "bun:test";
import {
	buildRexArgs,
	hasRexSession,
	launchRex,
	parseRexDirection,
	type RexCliResult,
	RexLaunchError,
	shouldLaunchInRex,
} from "./launch";

const BLOCK = "block:01a23c94-a192-7271-b860-c3384957f100";
const env = { REX_BLOCK: BLOCK };
const command = ["/opt/omp bin/omp", "--fork", "/tmp/s --x.jsonl"];

describe("detection", () => {
	test("a Rex pane is detected by REX_BLOCK, not by REX_SERVER alone", () => {
		expect(hasRexSession(env)).toBe(true);
		expect(hasRexSession({ REX_SERVER: "unix:///tmp/s.sock" })).toBe(false);
		expect(hasRexSession({ REX_BLOCK: "" })).toBe(false);
	});

	test("a multiplexer running inside the Rex pane keeps omp's built-in fork", () => {
		expect(shouldLaunchInRex(env)).toBe(true);
		expect(shouldLaunchInRex({ ...env, TMUX: "/tmp/tmux-501/default,1,0" })).toBe(false);
		expect(shouldLaunchInRex({ ...env, TERM: "tmux-256color" })).toBe(false);
		expect(shouldLaunchInRex({ ...env, ZELLIJ: "0" })).toBe(false);
		expect(shouldLaunchInRex({})).toBe(false);
	});
});

describe("buildRexArgs", () => {
	test("pane: splits the omp pane, and the command stays separate words after --", () => {
		const args = buildRexArgs({ placement: "pane", command, cwd: "/work", direction: "below" }, env);
		expect(args).toEqual([
			"split",
			`--block=${BLOCK}`,
			"--split=below",
			"--cwd=/work",
			"--shell=none",
			"--json",
			"--",
			...command,
		]);
	});

	test("pane: an explicit target and focus=false win over the defaults", () => {
		const args = buildRexArgs({ placement: "pane", command, cwd: "/work", target: "block:other", focus: false }, env);
		expect(args).toContain("--block=block:other");
		expect(args).toContain("--focus=false");
	});

	test("window: opens a tab, with the label before --", () => {
		const args = buildRexArgs({ placement: "window", command, cwd: "/work", label: "fork" }, env);
		expect(args).toEqual(["window", "new", "--cwd=/work", "--shell=none", "--json", "fork", "--", ...command]);
	});

	test("rejects options a placement cannot take, and relative cwd", () => {
		expect(() => buildRexArgs({ placement: "window", command, cwd: "/work", direction: "left" }, env)).toThrow(
			RexLaunchError,
		);
		expect(() => buildRexArgs({ placement: "pane", command, cwd: "/work", label: "x" }, env)).toThrow(RexLaunchError);
		expect(() => buildRexArgs({ placement: "pane", command, cwd: "work" }, env)).toThrow(RexLaunchError);
		expect(() => buildRexArgs({ placement: "pane", command: [], cwd: "/work" }, env)).toThrow(RexLaunchError);
		expect(() => buildRexArgs({ placement: "pane", command, cwd: "/work" }, {})).toThrow(RexLaunchError);
	});

	test("parseRexDirection only names Rex's four directions", () => {
		expect(parseRexDirection("above")).toBe("above");
		expect(parseRexDirection("up")).toBeUndefined();
		expect(parseRexDirection(undefined)).toBeUndefined();
	});
});

describe("launchRex", () => {
	const ok = (stdout: string): (() => Promise<RexCliResult>) => async () => ({ exitCode: 0, stdout, stderr: "" });

	test("reports the new block and, for a tab, its window", async () => {
		const pane = await launchRex(
			{ placement: "pane", command, cwd: "/work" },
			{ environment: env, runCli: ok(JSON.stringify({ block_ids: ["block:new"], split_ids: ["split:1"] })) },
		);
		expect(pane).toEqual({ multiplexer: "rex", placement: "pane", id: "block:new" });
		const tab = await launchRex(
			{ placement: "window", command, cwd: "/work" },
			{ environment: env, runCli: ok(JSON.stringify({ window_id: "window:w", block_ids: ["block:b"] })) },
		);
		expect(tab).toEqual({ multiplexer: "rex", placement: "window", id: "block:b", windowId: "window:w" });
	});

	test("failures name the operation and never echo argv or CLI output", async () => {
		const secret = "SECRET-SESSION-PATH";
		const failing = async (): Promise<RexCliResult> => ({ exitCode: 3, stdout: secret, stderr: secret });
		const bad = { placement: "pane", command: [secret], cwd: "/work" } as const;
		const errors = await Promise.all([
			launchRex(bad, { environment: env, runCli: failing }).catch(e => e),
			launchRex(bad, { environment: env, runCli: ok(secret) }).catch(e => e),
			launchRex(bad, { environment: env, runCli: ok("{}") }).catch(e => e),
			launchRex(bad, {
				environment: env,
				runCli: async () => {
					throw new Error(secret);
				},
			}).catch(e => e),
		]);
		expect(errors.map(e => e.message)).toEqual([
			"Rex split failed with exit status 3.",
			"Rex split returned malformed JSON.",
			"Rex split reported no block ID.",
			"Rex split could not run the rex CLI.",
		]);
		for (const error of errors) expect(error).toBeInstanceOf(RexLaunchError);
	});
});
