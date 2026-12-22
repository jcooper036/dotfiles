import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { resolve } from "node:path";
import type { ExtensionAPI, ExtensionContext } from "@oh-my-pi/pi-coding-agent";

const STATUS_KEY = "agent-work";
const WORKTREE_RE = /(\/[^"\\\s]*?\/\.worktrees\/[^/"\\\s]+|(?<![\w/.])\.worktrees\/[^/"\\\s]+)/g;
const GIT_TIMEOUT_MS = 5_000;
const GH_TIMEOUT_MS = 15_000;
const PR_TTL_MS = 60_000;

const PR_QUERY = `query($owner: String!, $repo: String!, $branch: String!) {
	repository(owner: $owner, name: $repo) {
		pullRequests(first: 2, states: [OPEN], headRefName: $branch) {
			nodes {
				number baseRefName isCrossRepository
				closingIssuesReferences(first: 100) { nodes { number } }
				stackEntry { position stack { size baseRefName } }
				mergeQueueEntry { position }
			}
		}
	}
}`;

interface OpenPr {
	number: number;
	baseRefName: string;
	isCrossRepository: boolean;
	closingIssuesReferences: { nodes: { number: number }[] };
	stackEntry: { position: number; stack: { size: number; baseRefName: string } } | null;
	mergeQueueEntry: { position: number } | null;
}

export function prStatus(prs: OpenPr[]): string {
	const local = prs.filter(pr => !pr.isCrossRepository);
	if (local.length !== 1) return "";
	const { number, baseRefName, closingIssuesReferences, stackEntry, mergeQueueEntry } = local[0];
	const parts = [`#${number} → ${baseRefName}`];
	if (stackEntry) {
		const { position, stack } = stackEntry;
		const target = stack.baseRefName === baseRefName ? "" : ` → ${stack.baseRefName}`;
		parts.push(`(${position}/${stack.size}${target})`);
	}
	if (mergeQueueEntry) parts.push(`[Q${mergeQueueEntry.position}]`);
	for (const issue of closingIssuesReferences.nodes) parts.push(`closes #${issue.number}`);
	return parts.join(" ");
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
	let revision = 0;
	const cache = new Map<string, { expires: number; status: Promise<string> }>();

	async function branchOf(dir: string): Promise<string | undefined> {
		if (!existsSync(dir)) return undefined;
		const r = await pi.exec("git", ["branch", "--show-current"], { cwd: dir, timeout: GIT_TIMEOUT_MS });
		return r.code === 0 ? r.stdout.trim() : undefined;
	}

	async function fetchStatus(dir: string, branch: string): Promise<string> {
		try {
			const r = await pi.exec("gh", [
				"api", "graphql", "-F", "owner={owner}", "-F", "repo={repo}", "-f", `branch=${branch}`,
				"-f", `query=${PR_QUERY}`, "--jq", ".data.repository.pullRequests.nodes // []",
			], { cwd: dir, timeout: GH_TIMEOUT_MS });
			return r.code === 0 ? prStatus(JSON.parse(r.stdout)) : "";
		} catch (error) {
			if (error instanceof SyntaxError || (error as NodeJS.ErrnoException).code === "ENOENT") return "";
			throw error;
		}
	}

	function prOf(dir: string, branch: string): Promise<string> {
		const key = `${dir}\0${branch}`;
		const now = Date.now();
		const cached = cache.get(key);
		if (cached && now < cached.expires) return cached.status;
		for (const [k, entry] of cache) if (now >= entry.expires) cache.delete(k);
		const status = fetchStatus(dir, branch);
		cache.set(key, { expires: now + PR_TTL_MS, status });
		return status;
	}

	async function refresh(ctx: ExtensionContext): Promise<void> {
		const request = ++revision;
		if (root && !existsSync(root)) root = undefined;
		const dir = root ?? ctx.cwd;
		const branch = await branchOf(dir);
		if (request !== revision) return;
		const status = branch && await prOf(dir, branch);
		if (request !== revision) return;
		const text = branch ? `${tilde(dir)} ⑂ ${branch}${status ? ` ${status}` : ""}` : undefined;
		if (text === shown) return;
		shown = text;
		ctx.ui.setStatus(STATUS_KEY, text);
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
