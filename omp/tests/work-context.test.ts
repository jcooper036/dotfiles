import { expect, test } from "bun:test";
import { prStatus } from "../config/extensions/work-context";

const change = {
	number: 42,
	baseRefName: "api",
	isCrossRepository: false,
	closingIssuesReferences: { nodes: [{ number: 7 }] },
	stackEntry: null,
	mergeQueueEntry: null,
};

test("a dependency alone is not a native stack, even in the queue", () => {
	expect(prStatus([{ ...change, mergeQueueEntry: { position: 3 } }])).toBe("#42 → api [Q3] closes #7");
});

test("the direct base and stack trunk can differ; queue position is independent", () => {
	const stack = { size: 3, baseRefName: "trunk" };
	const upper = { ...change, stackEntry: { position: 2, stack }, mergeQueueEntry: { position: 4 } };
	expect(prStatus([upper])).toBe("#42 → api (2/3 → trunk) [Q4] closes #7");
	const bottom = { ...change, baseRefName: "trunk", stackEntry: { position: 1, stack } };
	expect(prStatus([bottom])).toBe("#42 → trunk (1/3) closes #7");
});

test("a reused head name cannot attach a different PR's status", () => {
	const other = { ...change, number: 51, mergeQueueEntry: { position: 1 } };
	const fork = { ...other, isCrossRepository: true };
	expect(prStatus([fork])).toBe("");
	expect(prStatus([fork, change])).toBe("#42 → api closes #7");
	expect(prStatus([other, change])).toBe("");
});
