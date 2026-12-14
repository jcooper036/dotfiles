import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";

const STATUS_KEY = "agent-work";
const WORKTREE_RE = /(\/[^"\\\s]*?\/\.worktrees\/[^/"\\\s]+|(?<![\w/.])\.worktrees\/[^/"\\\s]+)/g;
const GIT_TIMEOUT_MS = 5_000;
const GH_TIMEOUT_MS = 15_000;
const PR_TTL_MS = 60_000;

interface PrInfo {
	number: number;
	issues: number[];
}

function tilde(path: string): string {
	const home = homedir();
	return path === home || path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

function worktreeIn(input: unknown, cwd: string): string | undefined {
	const matches = JSON.stringify(input ?? {}).match(WORKTREE_RE);
	const last = matches?.[matches.length - 1];
	const found = last ? resolve(cwd, last) : undefined;
	return found && existsSync(found) ? found : undefined;
}

export default function (pi: ExtensionAPI) {
	let root: string | undefined;
	let shown: string | undefined;
	let pr: { key: string; at: number; info?: PrInfo } | undefined;
	let busy = false;

	async function branchOf(dir: string): Promise<string | undefined> {
		if (!existsSync(dir)) return undefined;
		const r = await pi.exec("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: dir, timeout: GIT_TIMEOUT_MS });
		return r.code === 0 ? r.stdout.trim() : undefined;
	}

	async function prOf(dir: string, branch: string): Promise<PrInfo | undefined> {
		const key = `${dir}\0${branch}`;
		if (pr?.key === key && Date.now() - pr.at < PR_TTL_MS) return pr.info;
		const r = await pi.exec("gh", ["pr", "view", "--json", "number,closingIssuesReferences"], {
			cwd: dir,
			timeout: GH_TIMEOUT_MS,
		});
		let info: PrInfo | undefined;
		if (r.code === 0) {
			const parsed = JSON.parse(r.stdout) as { number: number; closingIssuesReferences?: { number: number }[] };
			info = { number: parsed.number, issues: (parsed.closingIssuesReferences ?? []).map(i => i.number) };
		}
		pr = { key, at: Date.now(), info };
		return info;
	}

	async function refresh(ctx: ExtensionContext): Promise<void> {
		if (busy) return;
		busy = true;
		try {
			if (root && !existsSync(root)) root = undefined;
			const dir = root ?? ctx.cwd;
			const branch = await branchOf(dir);
			if (!branch) return;
			const info = await prOf(dir, branch);
			const parts = [tilde(dir), `⑂ ${branch}`];
			if (info) parts.push(`#${info.number}`, ...info.issues.map(n => `closes #${n}`));
			const text = parts.join(" ");
			if (text === shown) return;
			shown = text;
			ctx.ui.setStatus(STATUS_KEY, text);
		} finally {
			busy = false;
		}
	}

	pi.on("session_start", async (_event, ctx) => {
		if (ctx.hasUI) void refresh(ctx);
	});

	pi.on("tool_result", async (event, ctx) => {
		if (!ctx.hasUI || ctx.agent?.kind !== "main") return;
		const input = event.input as Record<string, unknown>;
		const found = worktreeIn(input, ctx.cwd);
		if (found && found !== root) {
			root = found;
			void refresh(ctx);
		}
	});

	pi.on("agent_end", async (_event, ctx) => {
		if (ctx.hasUI) void refresh(ctx);
	});
}
