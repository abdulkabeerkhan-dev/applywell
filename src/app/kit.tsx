import { useEffect, useRef, useState } from "preact/hooks";
import type { Application, Cv, Kit, Me, Status } from "../shared.ts";
import { ago, call, fileName, go, via } from "./lib.ts";
import { Area, Busy, Chips, Copy, Err } from "./ui.tsx";
import { cvDocx, letterDocx } from "./export.ts";

export const STATUS: Record<Status, string> = { ready: "Ready to send", applied: "Applied", interview: "Interview", offer: "Offer", closed: "Closed" };
export const fullLetter = (a: Application, cv: Cv) => `Dear ${a.job.company} team,\n\n${a.kit.letter}\n\nKind regards,\n${cv.name}`;

export function KitPage({ id, me }: { id: string; me: Me }) {
  const cv = me.cv!;
  const [a, setA] = useState<Application | null>(null), [err, setErr] = useState(""), [tab, setTab] = useState<"cv" | "letter" | "answers" | "send">("cv"), [opened, setOpened] = useState(false), [busy, setBusy] = useState(false), [state, setState] = useState("");
  const timer = useRef<any>(null), waiting = useRef<Kit | null>(null);
  useEffect(() => { call<Application[]>("GET", "/applications").then((l) => { const x = l.find((y) => y.id === id); x ? setA(x) : setErr("We couldn’t find that application."); }, (e) => setErr(e.message)); }, [id]);
  const flush = async () => {
    clearTimeout(timer.current); const kit = waiting.current; if (!kit) return; waiting.current = null;
    try { await call("PUT", "/applications", { id, kit }); setState("Saved"); } catch (e) { waiting.current ??= kit; setState(""); setErr((e as Error).message); }
  };
  useEffect(() => { const f = () => { if (document.visibilityState === "hidden") flush(); }; document.addEventListener("visibilitychange", f); return () => { document.removeEventListener("visibilitychange", f); flush(); }; }, []);
  if (!a) return err ? <div class="none"><Err>{err}</Err><a class="btn" href="#/applications">All applications</a></div> : <p class="none" aria-busy="true" />;
  const kit = a.kit;
  const up = (p: Partial<Kit>) => { const k = { ...kit, ...p }; setA({ ...a, kit: k }); waiting.current = k; setState("Saving"); clearTimeout(timer.current); timer.current = setTimeout(flush, 900); };
  const status = async (s: Status) => { setErr(""); try { await flush(); setA(await call<Application>("PUT", "/applications", { id, status: s })); } catch (e) { setErr((e as Error).message); } };
  const again = async () => { setBusy(true); setErr(""); try { clearTimeout(timer.current); waiting.current = null; setA(await call<Application>("POST", "/applications", { id: a.job.id, again: true })); setTab("cv"); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const todo = kit.answers.filter((x) => x.required && !x.text).length;
  const tabs = [["cv", "CV"], ["letter", "Cover letter"], ...(kit.answers.length ? [["answers", todo ? `Form answers (${todo} for you)` : "Form answers"]] : []), ["send", "Send"]] as [typeof tab, string][];
  const print = () => { const t = document.title; document.title = fileName(cv.name, "CV", a.job.company); window.print(); document.title = t; };
  if (busy) return <Busy lines={["Reading the job post again", "Shaping your CV for this job", "Writing your cover letter", "Checking every fact against your CV"]} />;
  return <div class="kit">
    <div class="screen">
      <a class="back always" href="#/applications">All applications</a>
      <h1>{a.job.title}</h1><p class="sub">{a.job.company}. {a.appliedAt ? `Applied ${ago(a.appliedAt).toLowerCase()}` : "Not sent yet"}. <a href={a.job.url} target="_blank" rel="noopener">See the job</a></p>
      <div class="tabs" role="tablist">{tabs.map(([k, l]) => <button role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>)}<span class="state" role="status">{state}</span></div>
      <Err>{err}</Err>
      {tab === "cv" && <>
        {(kit.missing.length > 0 || kit.checks.length > 0) && <aside class="flags">
          {kit.missing.length > 0 && <p><b>We left these out because your CV doesn’t show them:</b> {kit.missing.join(", ")}. If you do have one, add it to your <a href="#/profile">profile</a> and write this again.</p>}
          {kit.checks.length > 0 && <details open={kit.checks.length < 3 || !kit.letter}><summary>{kit.checks.length} {kit.checks.length === 1 ? "thing" : "things"} to know about this draft</summary><ul>{kit.checks.map((c) => <li>{c}</li>)}</ul></details>}</aside>}
        <div class="paper">
          <h2 class="name">{cv.name}</h2><Area label="Job title on your CV" class="title" value={kit.headline} set={(headline) => up({ headline })} />
          <p class="contact">{[cv.place, cv.phone, cv.email, ...cv.links].filter(Boolean).join("  |  ")}</p>
          <h3>Profile</h3><Area label="Profile" value={kit.summary} set={(summary) => up({ summary })} />{kit.summary !== cv.summary && cv.summary && <Was text={cv.summary} back={() => up({ summary: cv.summary })} />}
          <h3>Skills</h3><Chips id="kskills" value={kit.skills} set={(skills) => up({ skills })} max={50} placeholder="Add" />
          <h3>Experience</h3>{cv.roles.map((r, i) => <div class="job"><p><b>{[r.title, r.company].filter(Boolean).join(", ")}</b><span>{[r.start, r.end].filter(Boolean).join(" to ")}</span></p>
            <ul>{(kit.bullets[i] ?? r.bullets).map((b, k) => { const put = (v: string) => up({ bullets: cv.roles.map((x, n) => { const row = [...(kit.bullets[n] ?? x.bullets)]; if (n === i) row[k] = v; return row; }) }); return <li class={b !== r.bullets[k] ? "new" : ""}><Area label={`Point ${k + 1} for ${r.company}`} value={b} set={put} />{b !== r.bullets[k] && r.bullets[k] && <Was text={r.bullets[k]} back={() => put(r.bullets[k])} />}</li>; })}</ul></div>)}
          {cv.education.length > 0 && <><h3>Education</h3>{cv.education.map((e) => <p>{[e.award, e.school, e.year].filter(Boolean).join(", ")}</p>)}</>}
          {cv.extras.length > 0 && <><h3>More</h3>{cv.extras.map((e) => <p>{e}</p>)}</>}
        </div>
        <div class="row stick"><button class="btn" onClick={() => setTab("letter")}>CV looks right</button><button class="link" onClick={again}>Write it again</button></div></>}
      {tab === "letter" && <><div class="paper letter"><p>Dear {a.job.company} team,</p><Area label="Cover letter" placeholder="Write your letter here" value={kit.letter} set={(letter) => up({ letter })} /><p>Kind regards,<br />{cv.name}</p></div>
        <div class="row stick"><button class="btn" onClick={() => setTab(kit.answers.length ? "answers" : "send")}>Letter looks right</button><Copy text={kit.letter.trim() && fullLetter(a, cv)} label="Copy letter" /></div></>}
      {tab === "answers" && <><p class="intro">These are the questions on {a.job.company}’s own form. {kit.answers.some((q) => !q.yours && q.text) ? "We filled in what your CV can answer, so check it says what you’d say." : "We left the writing to you."} Personal, legal, multiple choice and “tell us about a time” questions are yours.</p>
        <ol class="answers">{kit.answers.map((q, i) => { const put = (text: string) => up({ answers: kit.answers.map((x, k) => (k === i ? { ...x, text } : x)) }); return <li class={!q.text && q.required ? "todo" : ""}><div class="spread"><b>{q.label}{!q.required && <em> (optional)</em>}</b><Copy text={q.text} /></div>
          {q.options.length ? <select aria-label={q.label} value={q.text} onChange={(e) => put(e.currentTarget.value)}><option value="">You choose</option>{q.options.map((o) => <option>{o}</option>)}</select> : <Area label={q.label} class="boxed" value={q.text} set={put} />}</li>; })}</ol>
        <div class="row stick"><button class="btn" onClick={() => setTab("send")}>Answers look right</button></div></>}
      {tab === "send" && <div class="send">
        <div class="step"><h2>1. Download your files</h2><div class="row"><button class="btn small" onClick={() => cvDocx(cv, kit, a.job.company).catch(() => setErr("The Word file didn’t download. Try again."))}>CV as Word</button><button class="btn small alt" onClick={print}>CV as PDF</button><button class="btn small alt" disabled={!kit.letter.trim()} onClick={() => letterDocx(cv, fullLetter(a, cv), a.job.company).catch(() => setErr("The Word file didn’t download. Try again."))}>Letter as Word</button></div><p class="hint">For the PDF, choose “Save as PDF” in the print window.</p></div>
        <div class="step"><h2>2. Fill in their form</h2><p>{via(a.job).startsWith("Company") ? "This opens the company’s own form." : `This opens the job on ${via(a.job) === "Added by you" ? "the link you added" : via(a.job)}. Follow it to the company’s form.`}</p>
          <div class="copies">{([["Name", cv.name], ["Email", cv.email], ["Phone", cv.phone], ["Cover letter", kit.letter.trim() && fullLetter(a, cv)], ...cv.links.map((l) => [l, l])] as [string, string][]).filter(([, v]) => v).map(([l, v]) => <Copy text={v} label={`Copy ${l.length > 34 ? l.slice(0, 32) + "…" : l === l.toLowerCase() || /\./.test(l) ? l : l.toLowerCase()}`} />)}</div>
          <a class="btn" href={a.job.url} target="_blank" rel="noopener" onClick={() => setOpened(true)}>Open the application</a></div>
        <div class={"step" + (opened ? " now" : "")}><h2>3. Tell us it’s sent</h2>{a.status === "ready" ? <><p>We’ll remind you here to follow up after a week.</p><button class={"btn small" + (opened ? "" : " alt")} onClick={() => status("applied")}>I’ve sent it</button></> : <><p>{STATUS[a.status]}. {a.followUpAt && a.status === "applied" ? `Follow up on ${new Date(a.followUpAt).toLocaleDateString(undefined, { day: "numeric", month: "long" })} if you haven’t heard back.` : ""}</p><button class="btn small" onClick={() => go("/")}>Next job</button></>}</div>
      </div>}
    </div>
    <PrintCv cv={cv} kit={kit} />
  </div>;
}
const Was = ({ text, back }: { text: string; back: () => void }) => <div class="was"><span>Yours: {text}</span><button class="link" onClick={back}>Use mine</button></div>;
const PrintCv = ({ cv, kit }: { cv: Cv; kit: Kit }) => <div class="print" aria-hidden="true">
  <h1>{cv.name}</h1><p class="t">{kit.headline}</p><p>{[cv.place, cv.phone, cv.email, ...cv.links].filter(Boolean).join("  |  ")}</p>
  {kit.summary && <><h2>Profile</h2><p>{kit.summary}</p></>}{kit.skills.length > 0 && <><h2>Skills</h2><p>{kit.skills.join(", ")}</p></>}
  <h2>Experience</h2>{cv.roles.map((r, i) => <div class="r"><p class="rt"><b>{[r.title, r.company].filter(Boolean).join(", ")}</b><span>{[r.start, r.end].filter(Boolean).join(" to ")}</span></p><ul>{(kit.bullets[i] ?? r.bullets).filter(Boolean).map((b) => <li>{b}</li>)}</ul></div>)}
  {cv.education.length > 0 && <><h2>Education</h2>{cv.education.map((e) => <p>{[e.award, e.school, e.year].filter(Boolean).join(", ")}</p>)}</>}
  {cv.extras.length > 0 && <><h2>More</h2>{cv.extras.map((e) => <p>{e}</p>)}</>}
</div>;
