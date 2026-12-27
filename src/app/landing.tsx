import { useEffect, useState } from "preact/hooks";
import { countryName, COUNTRY_CODES } from "../geo.ts";
import type { JobCard } from "../shared.ts";
import { ago, call, go, via } from "./lib.ts";
import { Country, Err, OpenTag } from "./ui.tsx";
import { Mark } from "./main.tsx";

type Peek = { count: { yes: number; no: number; unclear: number }; jobs: JobCard[] };
const ZONES: Record<string, string> = { "Asia/Karachi": "PK", "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Europe/London": "GB", "Africa/Lagos": "NG", "Africa/Nairobi": "KE", "Asia/Dhaka": "BD", "Asia/Manila": "PH", "Asia/Dubai": "AE", "Africa/Cairo": "EG", "Africa/Johannesburg": "ZA", "America/Sao_Paulo": "BR", "Europe/Berlin": "DE", "Asia/Riyadh": "SA" };
export const guessCountry = () => {
  const kept = localStorage.getItem("country");
  if (kept && COUNTRY_CODES.includes(kept)) return kept;
  const zone = ZONES[Intl.DateTimeFormat().resolvedOptions().timeZone]; if (zone) return zone;
  const c = navigator.language.split("-")[1]; return COUNTRY_CODES.includes(c) ? c : "PK";
};

export function Landing({ signedIn }: { signedIn: boolean }) {
  const [country, setC] = useState(guessCountry);
  const [peek, setPeek] = useState<Peek | null>(null);
  const [err, setErr] = useState("");
  const set = (c: string) => { if (c) { localStorage.setItem("country", c); setC(c); } };
  useEffect(() => { let live = true; setErr(""); call<Peek>("GET", "/peek?country=" + country).then((p) => live && setPeek(p), (e) => live && setErr(e.message)); return () => { live = false; }; }, [country]);
  const name = countryName(country);
  return <div class="landing">
    <header class="bar"><Mark /><nav aria-label="Main">{signedIn ? <a href="#/start">Continue setup</a> : <a href="#/signin">Sign in</a>}</nav></header>
    <main>
      <section class="hero">
        <h1>Remote jobs that hire where you live</h1>
        <p>Most “remote” jobs only take people from a few countries. We check that first, compare the rest with your CV, and prepare each application for you to approve and send.</p>
        <div class="cta"><a class="btn" href="#/start">{signedIn ? "Continue setup" : "Start with your CV"}</a><span>Free. No email needed.</span></div>
      </section>
      <section class="board" aria-label="Latest remote jobs">
        <div class="board-top"><label for="where">I live in</label><Country id="where" value={country} set={set} />
          {peek && peek.count.yes + peek.count.no > 0 && <p><b class="y">{peek.count.yes.toLocaleString()}</b> hire in {name}, <b class="n">{peek.count.no.toLocaleString()}</b> don’t</p>}</div>
        <Err>{err}</Err>
        {peek && (peek.jobs.length ? <ul>{peek.jobs.map((j) => <li><a href={j.url} target="_blank" rel="noopener"><b>{j.title}</b><span>{j.company}</span></a><span class="pay">{j.salary}</span><span class="src">{ago(j.postedAt)}, {via(j)}</span><OpenTag open="yes" country={name} /></li>)}</ul>
          : !err && <p class="none">No listed jobs name {name} right now. Start with your CV and we’ll search for your job titles.</p>)}
      </section>
      <section class="how">
        <div><h2>We find and check</h2><p>Jobs come from company careers pages and remote job boards. You see what each one asks for and which parts your CV already proves.</p></div>
        <div><h2>We write, you approve</h2><p>You get a CV, cover letter and form answers shaped for that job. If a rewrite adds a number or skill you don’t have, we put your own words back in the CV and flag it.</p></div>
        <div><h2>You send and track</h2><p>You open the company’s real form and submit it yourself. We remind you when it’s time to follow up.</p></div>
      </section>
    </main>
    <footer><p>Job listings from <a href="https://himalayas.app">Himalayas</a>, <a href="https://remoteok.com">Remote OK</a>, <a href="https://jobicy.com">Jobicy</a> and company careers pages.</p></footer>
  </div>;
}

export function SignIn({ done }: { done: () => void }) {
  const [code, set] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  return <main class="solo"><Mark />
    <h1>Sign in with your access code</h1>
    <p>You’ll find it on the Profile page of the device you already use.</p>
    <form onSubmit={async (e) => { e.preventDefault(); setBusy(true); setErr(""); try { await call("POST", "/signin", { code }); done(); } catch (x) { setErr((x as Error).message); } setBusy(false); }}>
      <label for="code">Access code</label>
      <input id="code" class="code" autocomplete="off" autocapitalize="characters" spellcheck={false} placeholder="ABCD-EFGH-JKLM-NPQR-STUV-WXYZ" value={code} onInput={(e) => set(e.currentTarget.value)} />
      <Err>{err}</Err>
      <div class="row"><button class="btn" disabled={busy || code.length < 24}>Sign in</button><button type="button" class="link" onClick={() => go("/")}>Back</button></div>
    </form></main>;
}
