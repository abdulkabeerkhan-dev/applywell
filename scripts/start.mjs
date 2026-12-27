// Runs Applywell on this computer. Your CV and applications stay in the .wrangler folder here.
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

Object.assign(process.env, { WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false" });
const PORT = process.env.PORT || "8787", home = `http://localhost:${PORT}`, conf = "wrangler.local.jsonc";
const wrangler = (args, opts) => [process.execPath, ["node_modules/wrangler/bin/wrangler.js", ...args, "-c", conf], opts];
const stop = (text) => { console.error("\n" + text + "\n"); process.exit(1); };
if (Number(process.versions.node.split(".")[0]) < 22) stop("Applywell needs Node 22 or newer. Get it from https://nodejs.org");
if (!existsSync("node_modules/wrangler")) stop("Run this first: npm install");

const settings = existsSync(".dev.vars") ? readFileSync(".dev.vars", "utf8") : "";
const has = (name) => new RegExp(`^\\s*${name}\\s*=\\s*["']?[^"'\\s#]`, "m").test(settings);
const ownAi = has("ANTHROPIC_API_KEY") || has("AI_BASE_URL");
if (has("AI_BASE_URL") && !has("ANTHROPIC_API_KEY") && !has("AI_MODEL")) stop("Add AI_MODEL to .dev.vars, so we know which model to ask for.");

const c = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
delete c.triggers; // we run the timer below
c.d1_databases[0].database_id = "local";
if (ownAi) delete c.ai; else c.ai.remote = true;
writeFileSync(conf, JSON.stringify(c, null, 2));
console.log(ownAi ? "Using the AI service from .dev.vars." : "Using Cloudflare’s free AI allowance. If a browser window opens, sign in to Cloudflare or make a free account.");

const run = (cmd, args, opts) => { const r = spawnSync(cmd, args, { stdio: "inherit", ...opts }); if (r.status) stop("That step didn’t work. The lines above say why."); };
run(process.execPath, ["build.mjs"]);
run(...wrangler(["d1", "migrations", "apply", "DB", "--local"], { env: { ...process.env, CI: "true" }, stdio: ["ignore", "ignore", "inherit"] }));

// Only this computer can open it.
const app = spawn(...wrangler(["dev", "--ip", "127.0.0.1", "--port", PORT, "--test-scheduled", "--show-interactive-dev-session=false", "--log-level", "warn"], { stdio: "inherit" }));
app.on("exit", (code) => process.exit(code ?? 0));
for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => app.kill(s));

const wait = (s) => new Promise((r) => setTimeout(r, s * 1000));
const ok = async (path) => { try { return (await fetch(`http://127.0.0.1:${PORT}${path}`, { signal: AbortSignal.timeout(120_000) })).ok; } catch { return false; } };
while (!(await ok("/api/me"))) await wait(1);
console.log(`\nApplywell is ready: ${home}\nWe’re filling the job list now, which takes about ten minutes the first time. You can start with your CV.\nKeep this window open. Press Ctrl+C to stop.\n`);
// Quick at first, to fill the list. Sources that aren't due are skipped.
for (let n = 0; ; n++) { await ok("/cdn-cgi/local/scheduled?cron=*+*+*+*+*"); await wait(n < 25 ? 15 : 300); }
