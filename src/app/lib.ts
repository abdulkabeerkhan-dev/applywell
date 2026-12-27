import { useEffect, useState } from "preact/hooks";
import type { JobCard } from "../shared.ts";
import { SOURCE_NAMES } from "../shared.ts";

export async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let r: Response;
  try { r = await fetch("/api" + path, { method, headers: body === undefined && method === "GET" ? {} : { "content-type": "application/json" }, body: method === "GET" ? undefined : JSON.stringify(body ?? {}) }); }
  catch { throw new Error("We can’t reach Applywell. Check your connection and try again."); }
  const data = await r.json().catch(() => null) as any;
  if (!r.ok) throw new Error(data?.error ?? "Something broke on our side. Try again in a minute.");
  return data as T;
}
export const go = (to: string) => { location.hash = to; };
export function useRoute() {
  const read = () => location.hash.slice(1) || "/";
  const [r, set] = useState(read);
  useEffect(() => { const f = () => { set(read()); scrollTo(0, 0); }; addEventListener("hashchange", f); return () => removeEventListener("hashchange", f); }, []);
  return r;
}
export const ago = (t: number) => { const d = Math.floor((Date.now() - t) / 86400_000); return d < 1 ? "Today" : d === 1 ? "Yesterday" : d < 45 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }); };
export const day = (t: number) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
export const via = (j: JobCard) => { const k = j.source.split(":")[0]; return SOURCE_NAMES[k] ?? (k === "mine" ? "Added by you" : "Company’s own careers page"); };
export const KINDS: Record<string, string> = { full: "Full-time", contract: "Contract", part: "Part-time", intern: "Internship" };

export async function fileText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  if (file.size > 12_000_000) throw new Error("That file is over 12 MB. Try a smaller one, or paste the text.");
  if (name.endsWith(".pdf")) {
    const pdf = await import("pdfjs-dist/legacy/build/pdf.mjs");
    pdf.GlobalWorkerOptions.workerSrc = "/a/pdf.worker.js";
    const doc = await pdf.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false } as any).promise;
    let out = "";
    for (let i = 1; i <= Math.min(doc.numPages, 12); i++) {
      const c = await (await doc.getPage(i)).getTextContent();
      for (const it of c.items as any[]) out += (it.str ?? "") + (it.hasEOL ? "\n" : it.str?.endsWith(" ") ? "" : " ");
      out += "\n";
    }
    return out.replace(/ {2,}/g, " ");
  }
  if (name.endsWith(".docx")) {
    const m: any = await import("mammoth");
    return (await (m.default ?? m).extractRawText({ arrayBuffer: await file.arrayBuffer() })).value;
  }
  if (/\.(txt|md)$/.test(name)) return file.text();
  throw new Error("We can read PDF, Word (.docx) and text files. Save your CV as one of those, or paste the text.");
}
export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}
export const fileName = (...p: string[]) => p.join(" ").replace(/[^\p{L}\p{N} .-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 100);
