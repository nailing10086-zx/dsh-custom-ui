// dsh-custom-ui — path traversal guard test (run: node scripts/self-check.mjs)
//
// Verifies that the workspace-rooted path resolution rejects attempts to
// escape the workspace root. This mirrors the guard used by the fs routes.

import { resolve, sep } from "node:path";

const WORKSPACE = resolve(process.cwd());

/** Returns true when the resolved path stays inside the workspace root. */
export function insideWorkspace(target) {
	const resolved = resolve(WORKSPACE, target);
	const prefix = WORKSPACE.endsWith(sep) ? WORKSPACE : WORKSPACE + sep;
	return resolved === WORKSPACE || resolved.startsWith(prefix);
}

let failures = 0;

const cases = [
	["README.md", true],
	["lib/index.js", true],
	["..", false],
	["../secret.txt", false],
	["..\\..\\etc\\passwd", false],
	["/etc/passwd", false],
	["C:\\Windows\\System32", false],
	["sub/../../escape", false],
];

for (const [target, expected] of cases) {
	const actual = insideWorkspace(target);
	const ok = actual === expected;
	if (!ok) {
		failures += 1;
		console.error(`FAIL  ${JSON.stringify(target)}: expected ${expected}, got ${actual}`);
	} else {
		console.log(`ok    ${JSON.stringify(target)} -> ${actual}`);
	}
}

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log("\nAll path-traversal checks passed.");
