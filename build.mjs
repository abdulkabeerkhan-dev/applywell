import { build } from "esbuild";
import { cpSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
rmSync("public", { recursive: true, force: true });
cpSync("static", "public", { recursive: true });
const out = await build({
  entryPoints: { app: "src/app/main.tsx", style: "src/app/style.css", "pdf.worker": "node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs" },
  outdir: "public/a", bundle: true, splitting: true, format: "esm", minify: true, target: "es2022", jsx: "automatic", jsxImportSource: "preact",
  loader: { ".woff2": "file" }, chunkNames: "[name]-[hash]", assetNames: "[name]-[hash]", define: { global: "globalThis" }, metafile: true, logLevel: "warning",
});
// A version on the two fixed names, so a new release is picked up at once.
const v = createHash("sha256").update(readFileSync("public/a/app.js")).update(readFileSync("public/a/style.css")).digest("hex").slice(0, 10);
writeFileSync("public/index.html", readFileSync("static/index.html", "utf8").replaceAll("__V__", v));
console.log("built", v, Math.round(out.metafile.outputs["public/a/app.js"].bytes / 1024) + " KB");
