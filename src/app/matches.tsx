import { useEffect, useState } from "preact/hooks";
import { countryName } from "../geo.ts";
import type { Application, Match, Me } from "../shared.ts";
import { ago, call, go, KINDS, useRoute, via } from "./lib.ts";
import { Busy, Err, OpenTag } from "./ui.tsx";

const FINDING = ["Searching remote jobs for your titles", "Dropping jobs that don’t hire in your country", "Reading the best 12 against your CV", "Checking each claim against the job post", "Still reading. This can take a minute"];
const fit = (s: number) => (s >= 70 ? "Strong fit" : s >= 45 ? "Possible fit" : "Weak fit");

export function Matches({ me }: { me: Me }) {
  const route = useRoute();
  const [list, setList] = useState<Match[] | null>(null), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [note, setNote] = useState(""), [adding, setAdding] = useState(false), [hidden, setHidden] = useState<Match | null>(null);
  const country = countryName(me.prefs!.country);
  const load = () => call<Match[]>("GET", "/matches").then((m) => { setList(m); return m; }, (e) => { setErr(e.message); setList([]); return []; });
  const find = async () => {
    setBusy(true); setErr(""); setNote("");
    try {
      const r = await call<{ added: number; closed: number; looked: number }>("POST", "/find");
      setNote(r.added ? `${r.added} new ${r.added === 1 ? "job" : "jobs"} checked.${r.closed ? ` We skipped ${r.closed} that don’t hire in ${country}.` : ""}` : r.closed ? `We found ${r.closed} jobs with your titles, but none that hire in ${country}. Try broader titles in your profile.` : "No new jobs for these titles yet. Try broader titles in your profile, or check back tomorrow.");
      await load();
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  useEffect(() => { const auto = route.includes("find"); if (auto) history.replaceState(null, "", "#/"); load().then((m) => { if (auto && !m.length) find(); }); }, []);
  const openId = route.startsWith("/job/") ? decodeURIComponent(route.slice(5)) : "";
  const wide = matchMedia("(min-width: 960px)").matches;
  const shown = list?.find((m) => m.job.id === openId) ?? (wide ? list?.[0] : undefined);
  const hide = async (m: Match) => { try { await call("POST", "/hide", { id: m.job.id }); setHidden(m); setList(list!.filter((x) => x !== m)); if (openId) go("/"); } catch (e) { setErr((e as Error).message); } };
  const undo = async () => { try { await call("POST", "/hide", { id: hidden!.job.id, undo: true }); setHidden(null); load(); } catch (e) { setErr((e as Error).message); } };
  return <div class={"matches" + (openId ? " one" : "")}>
    <div class="list">
      <div class="spread head"><h1>Jobs for you</h1><div class="row"><button class="link" onClick={() => setAdding(!adding)}>Add a job</button><button class="btn small" disabled={busy} onClick={find}>Find more</button></div></div>
      {adding && <AddJob done={(m) => { setAdding(false); setList([m, ...(list ?? [])]); go("/job/" + encodeURIComponent(m.job.id)); }} />}
      {busy && <Busy lines={FINDING} />}
      <Err>{err}</Err>{note && !busy && <p class="note" role="status">{note}</p>}
      {hidden && <p class="note">Hidden: {hidden.job.title}. <button class="link" onClick={undo}>Undo</button></p>}
      {list && !list.length && !busy && !note && <div class="none"><p>Nothing here yet. We’ll look for {me.prefs!.titles.slice(0, 3).join(", ")} jobs that hire in {country}.</p><button class="btn" onClick={find}>Find my jobs</button></div>}
      <ul>{list?.map((m) => <li key={m.job.id}><a href={"#/job/" + encodeURIComponent(m.job.id)} aria-current={shown === m ? "true" : undefined}>
        <span class={"score s" + (m.score >= 70 ? 3 : m.score >= 45 ? 2 : 1)}><b>{m.score}</b><small>of 100</small></span>
        <span class="what"><b>{m.job.title}</b><span>{m.job.company}{m.job.salary && `, ${m.job.salary}`}</span><OpenTag open={m.verdict.open} country={country} /></span></a></li>)}</ul>
    </div>
    <div class="detail">{shown ? <Detail key={shown.job.id} m={shown} country={country} hide={() => hide(shown)} /> : openId && list ? <div class="none"><p>This job isn’t in your list any more.</p><a class="btn" href="#/">Back to jobs</a></div> : null}</div>
  </div>;
}

function Detail({ m, country, hide }: { m: Match; country: string; hide: () => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [body, setBody] = useState<string | null>(null);
  const { job, verdict: v } = m, met = v.needs.filter((n) => n.met === "yes").length;
  const prepare = async () => { setBusy(true); setErr(""); try { const a = await call<Application>("POST", "/applications", { id: job.id }); go("/application/" + a.id); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  return <article>
    <a class="back" href="#/">All jobs</a>
    <h1>{job.title}</h1>
    <p class="sub">{[job.company, job.salary, KINDS[job.kind], job.location].filter(Boolean).join(", ")}</p>
    <p class="sub dim">Posted {ago(job.postedAt).toLowerCase()}. Source: <a href={job.url} target="_blank" rel="noopener">{via(job)}</a></p>
    <div class={"gate " + v.open}><OpenTag open={v.open} country={country} />{v.quote ? <q>{v.quote}</q> : <span>{v.open === "unclear" ? "The post doesn’t say which countries it hires in. Ask before you spend time on it." : `Based on the listed location: ${job.location || "worldwide"}.`}</span>}</div>
    <p class="line">{v.line}</p>
    {busy ? <Busy lines={["Reading the job post again", "Shaping your CV for this job", "Writing your cover letter", "Checking every fact against your CV", "Nearly there"]} /> : <div class="row"><button class="btn" onClick={prepare}>Prepare my application</button><button class="link" onClick={hide}>Not for me</button></div>}
    <Err>{err}</Err>
    <h2>{fit(m.score)}: your CV shows {met} of {v.needs.length} things they ask for</h2>
    <ul class="needs">{[...v.needs].sort((a, b) => +b.must - +a.must).map((n) => <li class={n.met}><i aria-hidden="true" /><div><b>{n.need}</b>{!n.must && <em>Nice to have</em>}<span>{n.met === "no" ? "Not in your CV" : n.met === "part" ? `Partly${n.proof ? `: ${n.proof}` : ""}` : n.proof}</span></div></li>)}</ul>
    {body === null ? <button class="link" onClick={() => call<{ body: string }>("GET", "/job?id=" + encodeURIComponent(job.id)).then((r) => setBody(r.body || "The full post is no longer stored. Open it on the source site."), (e) => setErr(e.message))}>Read the full job post</button> : <div class="post">{body}</div>}
  </article>;
}

function AddJob({ done }: { done: (m: Match) => void }) {
  const [f, set] = useState({ title: "", company: "", url: "", location: "", text: "" }), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const I = (k: "title" | "company" | "url" | "location", l: string, p = "") => <div><label for={"a" + k}>{l}</label><input id={"a" + k} placeholder={p} value={f[k]} onInput={(e) => set({ ...f, [k]: e.currentTarget.value })} /></div>;
  if (busy) return <Busy lines={["Reading this job against your CV", "Nearly there"]} />;
  return <form class="add" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(""); try { done(await call<Match>("POST", "/add", f)); } catch (x) { setErr((x as Error).message); setBusy(false); } }}>
    <p>Found a job somewhere else, like LinkedIn? Paste it here and we’ll check it the same way.</p>
    <div class="two">{I("title", "Job title")}{I("company", "Company")}{I("url", "Link", "https://")}{I("location", "Location shown (optional)")}</div>
    <label for="atext">Full job description</label><textarea id="atext" rows={6} value={f.text} onInput={(e) => set({ ...f, text: e.currentTarget.value })} />
    <Err>{err}</Err><button class="btn small">Check this job</button></form>;
}
