import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { COUNTRY_CODES, countryName } from "../geo.ts";
import type { Open } from "../shared.ts";

const SORTED = COUNTRY_CODES.map((c) => [c, countryName(c)] as const).sort((a, b) => a[1].localeCompare(b[1]));
export const Country = ({ value, set, id, empty = "Choose a country" }: { value: string; set: (v: string) => void; id: string; empty?: string }) => (
  <select id={id} value={value} onChange={(e) => set(e.currentTarget.value)}><option value="">{empty}</option>{SORTED.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select>
);
export const Arrow = () => <svg class="arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 13 13 3M5 3h8v8" /></svg>;
export const Err = ({ children }: { children: ComponentChildren }) => (children ? <p class="err" role="alert">{children}</p> : null);
export const OpenTag = ({ open, country }: { open: Open; country: string }) => (
  <span class={"open " + open}>{open === "yes" ? `Hires in ${country}` : open === "no" ? `Closed to ${country}` : "Location not stated"}</span>
);
export function Area({ value, set, label, class: c = "", placeholder }: { value: string; set: (v: string) => void; label: string; class?: string; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const fit = () => { const t = ref.current; if (t) { t.style.height = "0"; t.style.height = t.scrollHeight + 2 + "px"; } };
  useEffect(() => { fit(); addEventListener("resize", fit); return () => removeEventListener("resize", fit); }, [value]);
  return <textarea ref={ref} rows={1} class={"area " + c} aria-label={label} placeholder={placeholder} value={value} onInput={(e) => set(e.currentTarget.value)} />;
}
export function Chips({ value, set, id, max, placeholder }: { value: string[]; set: (v: string[]) => void; id: string; max: number; placeholder: string }) {
  const [t, setT] = useState("");
  const add = () => { const v = t.replace(/,/g, " ").trim(); if (v && value.length < max && !value.some((x) => x.toLowerCase() === v.toLowerCase())) set([...value, v]); setT(""); };
  return <div class="chips">
    {value.map((v) => <span class="chip" key={v}>{v}<button type="button" aria-label={`Remove ${v}`} onClick={() => set(value.filter((x) => x !== v))}>×</button></span>)}
    {value.length < max && <input id={id} value={t} placeholder={placeholder} onInput={(e) => setT(e.currentTarget.value)} onBlur={add} onKeyDown={(e) => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); add(); } }} />}
  </div>;
}
export function Copy({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, set] = useState(false);
  return <button type="button" class="link" disabled={!text} onClick={async () => { try { await navigator.clipboard.writeText(text); set(true); setTimeout(() => set(false), 1600); } catch { prompt("Copy this:", text); } }}>{done ? "Copied" : label}</button>;
}
export function Busy({ lines }: { lines: string[] }) {
  const [i, set] = useState(0);
  useEffect(() => { const t = setInterval(() => set((x) => Math.min(x + 1, lines.length - 1)), 6000); return () => clearInterval(t); }, []);
  return <div class="busy" role="status"><span class="belt" aria-hidden="true" /><p>{lines[i]}</p></div>;
}
