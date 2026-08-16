window.__ModuleLoader__.load({
	id: "dsh-custom-ui",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
		Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
		//#region requires
		let react = require("react");
		let react_jsx_runtime = require("react/jsx-runtime");
		//#endregion

		//#region CSS
		const CSS_ID = "dsh-custom-ui/styles";
		const css = `
.dsh-cui-stats{text-align:center;max-width:var(--dsh-chat-content-width);box-sizing:border-box;width:100%;padding:4px calc(var(--dsh-composer-side-clearance) + 16px) 0px;color:var(--dsw-alias-label-tertiary);white-space:nowrap;text-overflow:ellipsis;margin:0 auto;font-size:12px;line-height:20px;display:block;overflow:hidden}
.dsh-cui-stats .dsh-cui-sep{color:var(--dsw-alias-separator-primary);margin:0 10px}
.dsh-cui-stats .dsh-cui-balance{color:var(--dsw-alias-accent, #4c8dff);cursor:default}
.dsh-cui-stats .dsh-cui-balance-error{color:var(--dsw-alias-danger, #e5484d)}
.dsh-cui-filetree{position:fixed;top:0;right:0;bottom:0;width:280px;z-index:50;display:flex;flex-direction:column;background:var(--dsw-specific-sidebar-fill);border-left:1px solid var(--dsw-alias-border-l2, #333);box-sizing:border-box;font-size:13px;color:var(--dsw-alias-label-primary);pointer-events:auto}
.dsh-cui-filetree.collapsed{width:0;border-left:none;box-shadow:none}
.dsh-cui-ft-head{display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid var(--dsw-alias-border-l1, #2a2a2c);flex:0 0 auto}
.dsh-cui-ft-title{font-weight:600;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dsh-cui-ft-toggle{border:0;background:transparent;color:inherit;cursor:pointer;font-size:14px;padding:2px 6px;border-radius:6px}
.dsh-cui-ft-toggle:hover{background:var(--dsw-alias-surface-hover, #ffffff14)}
.dsh-cui-ft-body{flex:1;overflow:auto;padding:4px 0}
.dsh-cui-ft-row{display:flex;align-items:center;gap:6px;padding:3px 10px;cursor:pointer;white-space:nowrap;border-radius:6px;margin:0 4px;user-select:none}
.dsh-cui-ft-row:hover{background:var(--dsw-alias-surface-hover, #ffffff14)}
.dsh-cui-ft-row .dsh-cui-ft-name{overflow:hidden;text-overflow:ellipsis}
.dsh-cui-ft-row .dsh-cui-ft-chevron{width:14px;flex:0 0 14px;text-align:center;color:var(--dsw-alias-label-tertiary, #888);font-size:10px}
.dsh-cui-ft-row .dsh-cui-ft-icon{width:18px;flex:0 0 18px;text-align:center;font-size:14px}
.dsh-cui-ft-children{padding-left:14px}
.dsh-cui-ft-status{padding:8px 12px;color:var(--dsw-alias-label-tertiary, #888);font-size:12px}
.dsh-cui-ft-error{padding:8px 12px;color:var(--dsw-alias-danger, #e5484d);font-size:12px}
.dsh-cui-ft-float-btn{position:fixed;top:50%;right:0;transform:translateY(-50%);z-index:49;border:1px solid var(--dsw-alias-border-l2, #333);background:var(--dsw-specific-sidebar-fill);color:var(--dsw-alias-label-primary);width:28px;height:56px;border-radius:8px 0 0 8px;cursor:pointer;font-size:14px;pointer-events:auto;opacity:.7}
.dsh-cui-ft-float-btn:hover{opacity:1}
`;
		if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(CSS_ID) + "]") === null) {
			const tag = document.createElement("style");
			tag.dataset.plugin = "dsh-custom-ui";
			tag.dataset.pluginCss = CSS_ID;
			tag.textContent = css;
			document.head.appendChild(tag);
		}
		//#endregion

		//#region StatsLine replacement (drops TTFT / tok/s, adds balance)
		/** Compact token count: 517 / 12.2K / 517K / 1.2M. */
		function formatTokens(n) {
			const scaled = (v) => v >= 100 ? String(Math.round(v)) : String(Math.round(v * 10) / 10);
			if (n < 1e3) return String(n);
			if (n < 1e6) return `${scaled(n / 1e3)}K`;
			return `${scaled(n / 1e6)}M`;
		}
		/** Compact duration: 45.2s under a minute, 2m42s from there on. */
		function formatDuration(ms) {
			const s = ms / 1e3;
			if (s < 60) return `${Math.round(s * 10) / 10}s`;
			const whole = Math.round(s);
			return `${Math.floor(whole / 60)}m${whole % 60}s`;
		}
		/** Cache-hit share of prompt-side input over the whole durable log. */
		function cacheHitPercent(usage) {
			const denominator = billedInputTokens(usage);
			return denominator === 0 ? null : Math.round(usage.cacheReadTokens / denominator * 100);
		}
		/** Sum the three disjoint prompt-side billing buckets. */
		function billedInputTokens(usage) {
			return usage.uncachedInputTokens + usage.cacheReadTokens + usage.cacheWriteTokens;
		}
		/** Read one assistant node's TTFT, decode wall time, and output tokens. */
		function assistantStepReading(node) {
			const timing = node.timing;
			return {
				ttftMs: timing !== void 0 && timing.stepStartTime !== null && timing.firstTokenTime !== null ? Math.max(0, timing.firstTokenTime - timing.stepStartTime) : null,
				decodeMs: timing !== void 0 && timing.firstTokenTime !== null ? Math.max(0, timing.completedTime - timing.firstTokenTime) : null,
				outputTokens: typeof node.usage === "object" && node.usage !== null && typeof node.usage.outputTokens === "number" && Number.isFinite(node.usage.outputTokens) && node.usage.outputTokens >= 0 ? node.usage.outputTokens : null
			};
		}
		/** Fold assistant and tool-result nodes into window-scoped display totals (fallback). */
		function deriveStats(nodes) {
			const turns = new Set();
			let steps = 0, llmMs = 0, toolMs = 0, ttftMs = 0, ttftSteps = 0, decodeMs = 0, decodeTokens = 0;
			for (const node of nodes) {
				if (node.kind === "tool-result") {
					if (node.callTime !== null) toolMs += Math.max(0, node.time - node.callTime);
					continue;
				}
				if (node.kind !== "assistant") continue;
				turns.add(node.turn);
				steps += 1;
				if (node.timing !== void 0 && node.timing.stepStartTime !== null) llmMs += Math.max(0, node.timing.completedTime - node.timing.stepStartTime);
				const reading = assistantStepReading(node);
				if (reading.ttftMs !== null) { ttftMs += reading.ttftMs; ttftSteps += 1; }
				if (reading.decodeMs !== null && reading.outputTokens !== null) { decodeMs += reading.decodeMs; decodeTokens += reading.outputTokens; }
			}
			return { turns: turns.size, steps, llmMs, toolMs, ttftMs, ttftSteps, decodeMs, decodeTokens };
		}
		/** DeepSeek balance fetch with a short cache window. */
		let balanceCache = null;
		function fetchBalance() {
			if (balanceCache !== null && Date.now() - balanceCache.at < 30000) return Promise.resolve(balanceCache.value);
			return fetch("/api/custom-ui/balance", { signal: AbortSignal.timeout(8000) })
				.then((r) => r.json())
				.then((body) => {
					const value = { ok: body.ok === true, error: body.error, data: body.data };
					balanceCache = { at: Date.now(), value };
					return value;
				})
				.catch((error) => {
					const value = { ok: false, error: String((error && error.message) || error), data: void 0 };
					balanceCache = { at: Date.now(), value };
					return value;
				});
		}
		/** Format the DeepSeek balance payload into a short display string. */
		function formatBalance(body) {
			if (body === void 0 || body.ok !== true || body.data === void 0) return null;
			const infos = body.data.balance_infos;
			if (!Array.isArray(infos) || infos.length === 0) return null;
			const info = infos[0];
			const total = Number.parseFloat(String(info.total_balance));
			if (!Number.isFinite(total)) return null;
			const symbol = info.currency === "CNY" ? "¥" : info.currency === "USD" ? "$" : `${info.currency} `;
			return `${symbol}${total.toFixed(2)}`;
		}

		/** Replace the shipped StatsLine: counts + durations + cache/tokens + balance, no TTFT/tok/s. */
		const CustomStatsLine = (0, react.memo)(function CustomStatsLine({ useSession, useProjection }) {
			const settledNodes = useSession((s) => s.chat.legacy.nodes);
			const usage = useProjection("tokenUsage");
			const projected = useProjection("sessionStats");
			const stats = (0, react.useMemo)(() => projected ?? deriveStats(settledNodes), [projected, settledNodes]);
			const [balance, setBalance] = (0, react.useState)(null);
			(0, react.useEffect)(() => {
				let alive = true;
				const tick = () => fetchBalance().then((value) => { if (alive) setBalance(value); });
				tick();
				const timer = setInterval(tick, 30000);
				return () => { alive = false; clearInterval(timer); };
			}, []);
			const groups = [];
			if (stats.steps > 0) {
				groups.push(`${stats.turns} 轮 · ${stats.steps} 步`);
				const durations = [];
				if (stats.llmMs > 0) durations.push(`LLM ${formatDuration(stats.llmMs)}`);
				if (stats.toolMs > 0) durations.push(`工具调用 ${formatDuration(stats.toolMs)}`);
				if (durations.length > 0) groups.push(durations.join(" · "));
			}
			if (usage !== void 0 && (billedInputTokens(usage) > 0 || usage.outputTokens > 0)) {
				const cacheHit = cacheHitPercent(usage);
				if (cacheHit !== null) groups.push(`缓存命中 ${cacheHit}%`);
				groups.push(`输入 ${formatTokens(billedInputTokens(usage))} tok · 输出 ${formatTokens(usage.outputTokens)} tok`);
			}
			if (balance !== null) {
				const label = formatBalance(balance);
				if (label !== null) groups.push((0, react_jsx_runtime.jsx)("span", { className: "dsh-cui-balance", title: balance.error || "DeepSeek 余额", children: `余额 ${label}` }));
				else if (balance.error !== void 0) groups.push((0, react_jsx_runtime.jsx)("span", { className: "dsh-cui-balance-error", title: balance.error, children: "余额不可用" }));
			}
			const line = groups.map((group, i) => (0, react_jsx_runtime.jsxs)(react.Fragment, { children: [i > 0 && (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, { children: [(0, react_jsx_runtime.jsx)("span", { className: "dsh-cui-sep", "aria-hidden": true, children: "|" }), " "] }), (0, react_jsx_runtime.jsx)("span", { children: group })] }, i));
			if (groups.length === 0) return null;
			return (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-stats", children: line });
		});
		//#endregion

		//#region Right file-tree sidebar
		const ICONS = {
			dir: "📁", dirOpen: "📂",
			img: "🖼️", pdf: "📕", zip: "📦", audio: "🎵", video: "🎬",
			code: "📄", json: "🧾", md: "📝", sql: "🗄️", exe: "⚙️", xlsx: "📊", docx: "📃", pptx: "📽️", default: "📄"
		};
		function fileIcon(name) {
			const lower = String(name || "").toLowerCase();
			if (/\.(png|jpe?g|gif|webp|ico|bmp|avif|svg)$/.test(lower)) return ICONS.img;
			if (/\.pdf$/.test(lower)) return ICONS.pdf;
			if (/\.(zip|gz|tgz|tar|7z|rar)$/.test(lower)) return ICONS.zip;
			if (/\.(mp3|wav|flac|ogg|m4a)$/.test(lower)) return ICONS.audio;
			if (/\.(mp4|mov|avi|mkv|webm)$/.test(lower)) return ICONS.video;
			if (/\.(js|mjs|cjs|jsx|ts|tsx|py|go|rs|java|c|cpp|h|hpp|cs|rb|php|sh|ps1|bat|cmd|html|css|scss|less)$/.test(lower)) return ICONS.code;
			if (/\.json$/.test(lower)) return ICONS.json;
			if (/\.(md|markdown|txt|rst)$/.test(lower)) return ICONS.md;
			if (/\.sql$/.test(lower)) return ICONS.sql;
			if (/\.(exe|dll|msi|bat|cmd)$/.test(lower)) return ICONS.exe;
			if (/\.(xlsx?|csv|tsv)$/.test(lower)) return ICONS.xlsx;
			if (/\.docx?$/.test(lower)) return ICONS.docx;
			if (/\.pptx?$/.test(lower)) return ICONS.pptx;
			return ICONS.default;
		}

		function TreeNode({ node, depth, root, onRefresh }) {
			const [expanded, setExpanded] = (0, react.useState)(false);
			const [children, setChildren] = (0, react.useState)(null);
			const [loading, setLoading] = (0, react.useState)(false);
			const [error, setError] = (0, react.useState)(null);
			const isDir = node.type === "dir";

			const load = () => {
				setLoading(true);
				setError(null);
				fetch(`/api/custom-ui/fs/list?root=${encodeURIComponent(root)}&path=${encodeURIComponent(node.path)}`, { signal: AbortSignal.timeout(8000) })
					.then((r) => r.json())
					.then((body) => {
						if (body.ok !== true) throw new Error(body.error || "list failed");
						const dirs = (body.dirs || []).map((d) => ({ ...d, type: "dir" }));
						const files = (body.files || []).map((f) => ({ ...f, type: "file" }));
						setChildren([...dirs, ...files]);
					})
					.catch((e) => setError(String((e && e.message) || e)))
					.finally(() => setLoading(false));
			};

			const onOpen = () => {
				if (isDir && children === null && !loading) {
					setExpanded(true);
					load();
					return;
				}
				fetch(`/api/custom-ui/fs/open?root=${encodeURIComponent(root)}&path=${encodeURIComponent(node.path)}`, { signal: AbortSignal.timeout(5000) }).catch(() => {});
			};

			const toggle = () => {
				if (!isDir) return;
				if (expanded) { setExpanded(false); return; }
				setExpanded(true);
				if (children === null && !loading) load();
			};

			const icon = isDir ? (expanded ? ICONS.dirOpen : ICONS.dir) : fileIcon(node.name);
			const row = (0, react_jsx_runtime.jsxs)("div", {
				className: "dsh-cui-ft-row",
				style: { paddingLeft: `${8 + depth * 14}px` },
				onClick: toggle,
				onDoubleClick: onOpen,
				title: isDir ? "单击展开 / 双击打开文件夹" : "双击打开文件",
				children: [
					(0, react_jsx_runtime.jsx)("span", { className: "dsh-cui-ft-chevron", children: isDir ? (expanded ? "▾" : "▸") : "" }),
					(0, react_jsx_runtime.jsx)("span", { className: "dsh-cui-ft-icon", children: icon }),
					(0, react_jsx_runtime.jsx)("span", { className: "dsh-cui-ft-name", children: node.name })
				]
			});
			let body = null;
			if (isDir && expanded) {
				if (loading) body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-status", children: "加载中…" });
				else if (error !== null) body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-error", children: error });
				else if (children !== null && children.length === 0) body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-status", children: "(空)" });
				else if (children !== null) body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-children", children: children.map((child) => (0, react_jsx_runtime.jsx)(TreeNode, { node: child, depth: depth + 1, root, onRefresh }, child.path)) });
			}
			return (0, react_jsx_runtime.jsxs)(react.Fragment, { children: [row, body] });
		}

		const FileTreeSidebar = (0, react.memo)(function FileTreeSidebar({ useSessions }) {
			const [collapsed, setCollapsed] = (0, react.useState)(false);
			const [root, setRoot] = (0, react.useState)(null);
			const [entries, setEntries] = (0, react.useState)(null);
			const [error, setError] = (0, react.useState)(null);
			const [loading, setLoading] = (0, react.useState)(false);
			const cwd = useSessions((s) => {
				const current = s.current;
				return current !== void 0 && s.byId[current] !== void 0 ? s.byId[current].cwd : void 0;
			});
			const [rootInput, setRootInput] = (0, react.useState)(null);

			(0, react.useEffect)(() => {
				if (cwd !== void 0) setRootInput(cwd);
			}, [cwd]);

			const loadRoot = (target) => {
				setLoading(true);
				setError(null);
				fetch(`/api/custom-ui/fs/list?root=${encodeURIComponent(target)}&path=`, { signal: AbortSignal.timeout(8000) })
					.then((r) => r.json())
					.then((body) => {
						if (body.ok !== true) throw new Error(body.error || "list failed");
						setRoot(target);
						const dirs = (body.dirs || []).map((d) => ({ ...d, type: "dir" }));
						const files = (body.files || []).map((f) => ({ ...f, type: "file" }));
						setEntries([...dirs, ...files]);
					})
					.catch((e) => setError(String((e && e.message) || e)))
					.finally(() => setLoading(false));
			};

			(0, react.useEffect)(() => {
				if (rootInput !== null && (root === null || root !== rootInput)) loadRoot(rootInput);
			}, [rootInput]);

			if (collapsed) {
				return (0, react_jsx_runtime.jsx)("button", {
					className: "dsh-cui-ft-float-btn",
					"aria-label": "展开文件树",
					title: "展开文件树",
					onClick: () => setCollapsed(false),
					children: "◀"
				});
			}
			const head = (0, react_jsx_runtime.jsxs)("div", { className: "dsh-cui-ft-head", children: [
				(0, react_jsx_runtime.jsx)("span", { className: "dsh-cui-ft-title", title: root || "", children: root === null ? "文件树" : root }),
				(0, react_jsx_runtime.jsx)("button", { className: "dsh-cui-ft-toggle", "aria-label": "刷新", title: "刷新", onClick: () => { if (root !== null) loadRoot(root); }, children: "⟳" }),
				(0, react_jsx_runtime.jsx)("button", { className: "dsh-cui-ft-toggle", "aria-label": "收起", title: "收起", onClick: () => setCollapsed(true), children: "▶" })
			] });
			let body;
			if (loading && entries === null) body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-status", children: "加载中…" });
			else if (error !== null && entries === null) body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-error", children: error });
			else if (entries === null || entries.length === 0) body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-status", children: entries === null ? "等待工作区…" : "(空目录)" });
			else body = (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-children", children: entries.map((node) => (0, react_jsx_runtime.jsx)(TreeNode, { node, depth: 0, root, onRefresh: () => { if (root !== null) loadRoot(root); } }, node.path)) });
			return (0, react_jsx_runtime.jsxs)("div", { className: "dsh-cui-filetree", children: [head, (0, react_jsx_runtime.jsx)("div", { className: "dsh-cui-ft-body", children: body })] });
		});
		//#endregion

		//#region plugin body
		/** Required services (cordis fiber inject). */
		const inject = ["slots"];

		function apply(ctx) {
			ctx.effect(() => {
				const disposers = [];
				// Wait for the composer.dock declaration, then shadow the shipped
				// StatsLine cell (priority -1 sorts ahead of the official priority 0).
				disposers.push(ctx.slots.inject("conversation.composer.dock", () => ctx.slots.register({
					name: "conversation.composer.dock",
					id: "stats",
					priority: -1
				}, CustomStatsLine)));
				// Wait for the frame's shell.overlay declaration, then add the
				// right-side file-tree sidebar.
				disposers.push(ctx.slots.inject("shell.overlay", () => ctx.slots.register({
					name: "shell.overlay",
					id: "dsh-custom-filetree",
					order: 100
				}, FileTreeSidebar)));
				return () => { for (const dispose of disposers) dispose(); };
			}, "dsh-custom-ui: stats + filetree");
		}
		//#endregion

		exports.apply = apply;
		exports.inject = inject;
		return module.exports;
	}
});
