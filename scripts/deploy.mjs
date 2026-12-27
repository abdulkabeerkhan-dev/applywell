// Publishes Applywell to your own Cloudflare account. Your settings go in wrangler.mine.jsonc, which git ignores.
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync } from "node:fs";

Object.assign(process.env, { WRANGLER_HIDE_BANNER: "true", WRANGLER_SEND_METRICS: "false" });
const conf = "wrangler.mine.jsonc";
if (!existsSync(conf)) copyFileSync("wrangler.jsonc", conf);
const run = (...args) => { const r = spawnSync(process.execPath, args, { stdio: "inherit" }); if (r.status !== 0) process.exit(r.status ?? 1); };
const wrangler = (...args) => run("node_modules/wrangler/bin/wrangler.js", ...args, "-c", conf);
run("build.mjs");
wrangler("deploy"); // makes the database the first time
wrangler("d1", "migrations", "apply", "DB", "--remote");
