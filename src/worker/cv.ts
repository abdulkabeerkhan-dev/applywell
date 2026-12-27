import type { Cv } from "../shared.ts";
import { ask, block } from "./ai.ts";
import { squash } from "./text.ts";

const s = (v: unknown, max = 300) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : typeof v === "number" ? String(v) : "");
const arr = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const strs = (v: unknown, n: number, max = 300) => [...new Set(arr(v).map((x) => s(x, max)).filter(Boolean))].slice(0, n);

/** Forces anything (model answer or a request body) into the CV shape. */
export function cleanCv(v: any): Cv {
  return {
    name: s(v?.name, 120), email: s(v?.email, 200), phone: s(v?.phone, 60), place: s(v?.place, 120), links: strs(v?.links, 6, 200),
    headline: s(v?.headline, 160), summary: s(v?.summary, 1200), skills: strs(v?.skills, 50, 60),
    roles: arr(v?.roles).slice(0, 12).map((r) => ({ title: s(r?.title, 160), company: s(r?.company, 160), place: s(r?.place, 120), start: s(r?.start, 40), end: s(r?.end, 40), bullets: strs(r?.bullets, 12, 500) })).filter((r) => r.title || r.company),
    education: arr(v?.education).slice(0, 8).map((e) => ({ award: s(e?.award, 200), school: s(e?.school, 200), year: s(e?.year, 40) })).filter((e) => e.award || e.school),
    extras: strs(v?.extras, 12, 300),
  };
}
export const cvText = (c: Cv) => [c.headline, c.summary, "Skills: " + c.skills.join(", "), ...c.roles.map((r) => `${r.title}, ${r.company} (${r.start} to ${r.end})\n${r.bullets.map((b) => "- " + b).join("\n")}`), ...c.education.map((e) => `${e.award}, ${e.school} ${e.year}`), ...c.extras].filter(Boolean).join("\n");

export async function readCv(env: Env, text: string): Promise<{ cv: Cv; titles: string[] }> {
  const out = await ask(env, `You copy a CV into JSON. Copy the person's own wording. Do not improve, summarise, translate or add anything. Leave a field empty when the CV does not say it.
Shape: {"name":"","email":"","phone":"","place":"city, country","links":[""],"headline":"their stated job title","summary":"their profile paragraph","skills":[""],"roles":[{"title":"","company":"","place":"","start":"","end":"","bullets":["one per achievement or duty"]}],"education":[{"award":"","school":"","year":""}],"extras":["certificates, languages, projects, awards"],"titles":["6 job titles, 2 or 3 words each, that employers write in job adverts and this person could get now; closest to their recent jobs first; include the common alternative names for the same job; no seniority words"]}`, block("CV", text), 6000);
  const cv = cleanCv(out);
  // Drop anything that is not really in the CV.
  const src = squash(text), words = new Set(src.split(" "));
  const real = (t: string, need: number) => { const w = squash(t).split(" ").filter(Boolean); return w.length > 0 && w.filter((x) => words.has(x)).length / w.length >= need; };
  const flat = text.replace(/\s/g, "").toLowerCase();
  if (cv.email && !flat.includes(cv.email.toLowerCase())) cv.email = "";
  if (cv.phone && !text.replace(/\D/g, "").includes(cv.phone.replace(/\D/g, ""))) cv.phone = "";
  cv.links = cv.links.filter((l) => flat.includes(l.toLowerCase().replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")));
  cv.skills = cv.skills.filter((k) => real(k, 1));
  if (!real(cv.summary, 0.85)) cv.summary = "";
  if (!real(cv.headline, 1)) cv.headline = "";
  cv.roles = cv.roles.filter((r) => real(r.title + " " + r.company, 0.8)).map((r) => ({ ...r, bullets: r.bullets.filter((b) => real(b, 0.85)) }));
  cv.education = cv.education.filter((e) => real(e.award + " " + e.school, 0.8));
  cv.extras = cv.extras.filter((e) => real(e, 0.8));
  return { cv, titles: strs(out?.titles, 6, 50) };
}
