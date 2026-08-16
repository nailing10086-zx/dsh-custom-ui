// dsh-custom-ui — host half.
//
// Registers same-origin routes on the webServer:
//   GET /api/custom-ui/balance   -> DeepSeek account balance (via DEEPSEEK_API_KEY)
//   GET /api/custom-ui/fs/list   -> directory listing (workspace-rooted)
//   GET /api/custom-ui/fs/open   -> open a file/folder with the system default
//
// The balance route reads the credential through the credentials seam so the
// API key never crosses the wire to the browser.

import { readdir, stat } from "node:fs/promises";
import { isAbsolute, join, resolve, sep } from "node:path";
import { execFile } from "node:child_process";
import { credentialRef } from "@deepseek-ai/dsh-credentials";

export const inject = ["webServer", "credentials"];

const ROUTE_PREFIX = "/api/custom-ui";
const DEEPSEEK_BALANCE_URL = "https://api.deepseek.com/user/balance";

function sendJson(res, status, body) {
	res.writeHead(status, { "content-type": "application/json; charset=utf-8" });
	res.end(JSON.stringify(body));
}

function fail(res, error) {
	sendJson(res, 500, { ok: false, error: String((error && error.message) || error) });
}

/** Resolve the credential value for one ref (env -> file -> .env fallbacks). */
async function credentialValue(ctx, refName) {
	const credentials = ctx.get("credentials");
	if (credentials === void 0) return void 0;
	const outcome = await credentials.resolve(credentialRef(refName));
	return outcome === void 0 ? void 0 : outcome.value;
}

async function handleBalance(ctx, res) {
	const apiKey = await credentialValue(ctx, "DEEPSEEK_API_KEY");
	if (apiKey === void 0 || apiKey === "") {
		sendJson(res, 200, { ok: false, error: "DEEPSEEK_API_KEY 未配置" });
		return;
	}
	try {
		const upstream = await fetch(DEEPSEEK_BALANCE_URL, {
			headers: { Authorization: `Bearer ${apiKey}` },
			signal: AbortSignal.timeout(10000)
		});
		const text = await upstream.text();
		let data;
		try {
			data = JSON.parse(text);
		} catch {
			data = { raw: text };
		}
		sendJson(res, upstream.status, { ok: upstream.status === 200, data });
	} catch (error) {
		sendJson(res, 200, { ok: false, error: String((error && error.message) || error) });
	}
}

/** Workspace-rooted absolute path guard. */
function rootedPath(root, input) {
	const abs = isAbsolute(input) ? input : join(root, input);
	const norm = resolve(abs);
	const rootNorm = resolve(root);
	if (norm !== rootNorm && !norm.startsWith(rootNorm + sep)) {
		const error = new Error(`path outside workspace: ${input}`);
		error.code = "EACCES";
		throw error;
	}
	return norm;
}

async function handleFsList(ctx, res, query) {
	const root = query.get("root") || process.cwd();
	const path = query.get("path") || "";
	let target;
	try {
		target = rootedPath(root, path);
	} catch (error) {
		sendJson(res, 200, { ok: false, error: String((error && error.message) || error) });
		return;
	}
	try {
		const entries = await readdir(target, { withFileTypes: true });
		const dirs = [];
		const files = [];
		for (const entry of entries) {
			if (entry.name === ".git" || entry.name === "node_modules") continue;
			const item = { name: entry.name, path: join(path, entry.name) };
			if (entry.isDirectory()) dirs.push(item);
			else if (entry.isFile()) {
				let size = 0;
				try {
					const info = await stat(join(target, entry.name));
					size = info.size;
				} catch {
					/* size unknown */
				}
				files.push({ ...item, size });
			}
		}
		const cmp = (a, b) => a.name.localeCompare(b.name);
		dirs.sort(cmp);
		files.sort(cmp);
		sendJson(res, 200, { ok: true, root, path, dirs, files });
	} catch (error) {
		sendJson(res, 200, { ok: false, error: String((error && error.message) || error) });
	}
}

async function handleFsOpen(ctx, res, query) {
	const root = query.get("root") || process.cwd();
	const path = query.get("path") || "";
	let target;
	try {
		target = rootedPath(root, path);
	} catch (error) {
		sendJson(res, 200, { ok: false, error: String((error && error.message) || error) });
		return;
	}
	const platform = process.platform;
	const exec = (cmd, args) => new Promise((resolveExec) => {
		execFile(cmd, args, (error) => {
			resolveExec(error === null);
		});
	});
	let ok = false;
	try {
		if (platform === "win32") {
			// explorer.exe opens folders (and files with their default app).
			ok = await exec("explorer.exe", [target]);
		} else if (platform === "darwin") {
			ok = await exec("open", [target]);
		} else {
			ok = await exec("xdg-open", [target]);
		}
	} catch (error) {
		sendJson(res, 200, { ok: false, error: String((error && error.message) || error) });
		return;
	}
	if (!ok) {
		sendJson(res, 200, { ok: false, error: "failed to open path" });
		return;
	}
	sendJson(res, 200, { ok: true, path: target });
}

export function apply(ctx) {
	ctx.effect(() => ctx.webServer.register({
		kind: "prefix",
		path: ROUTE_PREFIX,
		handler: async (req, res) => {
			if (req.method !== "GET") {
				sendJson(res, 405, { ok: false, error: "method not allowed" });
				return;
			}
			const url = new URL(req.url ?? "/", "http://x");
			const name = url.pathname.slice(ROUTE_PREFIX.length);
			const query = url.searchParams;
			try {
				if (name === "/balance") await handleBalance(ctx, res);
				else if (name === "/fs/list") await handleFsList(ctx, res, query);
				else if (name === "/fs/open") await handleFsOpen(ctx, res, query);
				else sendJson(res, 404, { ok: false, error: "not found" });
			} catch (error) {
				fail(res, error);
			}
		}
	}), "dsh-custom-ui: routes");
}
