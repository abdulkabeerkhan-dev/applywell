import { useState } from "preact/hooks";
import type { Cv, Me, Prefs } from "../shared.ts";
import { call, fileText, go, KINDS } from "./lib.ts";
import { Busy, Chips, Country, Err } from "./ui.tsx";
import { guessCountry } from "./landing.tsx";
import { Mark } from "./main.tsx";
import { CvForm } from "./profile.tsx";

export function CvDrop({ onRead }: { onRead: (cv: Cv, titles: string[]) => void }) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [paste, setPaste] = useState(false), [text, setText] = useState(""), [over, setOver] = useState(false);
  const read = async (get: () => Promise<string>) => {
    setBusy(true); setErr("");
    try {
      const t = await get();
      if (!(await call<Me | null>("GET", "/me"))) await call("POST", "/start");
      const r = await call<{ cv: Cv; titles: string[] }>("POST", "/cv", { text: t });
      onRead(r.cv, r.titles);
    } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };
  if (busy) return <Busy lines={["Reading your CV", "Sorting your jobs, skills and results", "Nearly there"]} />;
  return <>
    {!paste ? <label class={"drop" + (over ? " over" : "")} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer?.files[0]; if (f) read(() => fileText(f)); }}>
      <input type="file" accept=".pdf,.docx,.txt,.md" onChange={(e) => { const f = e.currentTarget.files?.[0]; if (f) read(() => fileText(f)); }} />
      <b>Choose your CV</b><span>PDF, Word or text file</span></label>
      : <form onSubmit={(e) => { e.preventDefault(); read(async () => text); }}><label for="cvtext">Your CV as text</label><textarea id="cvtext" rows={12} value={text} onInput={(e) => setText(e.currentTarget.value)} /><button class="btn" disabled={text.trim().length < 200}>Read my CV</button></form>}
    <Err>{err}</Err>
    <button type="button" class="link" onClick={() => setPaste(!paste)}>{paste ? "Choose a file instead" : "Paste the text instead"}</button>
  </>;
}

export function Setup({ me, setMe }: { me: Me | null; setMe: (m: Me) => void }) {
  const [step, setStep] = useState(me?.cv ? 2 : 0);
  const [cv, setCv] = useState<Cv | null>(me?.cv ?? null);
  const [prefs, setP] = useState<Prefs>(me?.prefs ?? { country: guessCountry(), alsoWorkIn: [], titles: [], kinds: ["full", "contract"], pay: "" });
  const [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const up = (p: Partial<Prefs>) => setP({ ...prefs, ...p });
  const next = async (body: Partial<Me>, then: () => void) => { setErr(""); setBusy(true); try { const m = await call<Me>("PUT", "/me", body); then(); if (body.prefs) setMe(m); } catch (e) { setErr((e as Error).message); } setBusy(false); };
  const Back = ({ to }: { to: number }) => <button type="button" class="link" onClick={() => (to < 0 ? go("/") : setStep(to))}>Back</button>;
  return <main class="solo setup"><Mark />
    <p class="steps" aria-label={`Step ${step + 1} of 4`}>{[0, 1, 2, 3].map((i) => <i class={i <= step ? "on" : ""} />)}</p>
    {step === 0 && <section key="0"><h1>Start with your CV</h1><p>We pull the text out on your device, then our AI sorts it into a profile you can edit. You can delete everything at any time.</p>
      <CvDrop onRead={(c, t) => { setCv(c); up({ titles: t }); setStep(1); }} /><div><Back to={-1} /></div></section>}
    {step === 1 && cv && <section key="1"><h1>Did we read it right?</h1><p>Every application is built from this and nothing else, so fix anything that’s wrong and add what’s missing.</p>
      <CvForm cv={cv} set={setCv} /><Err>{err}</Err>
      <div class="row stick"><button class="btn" disabled={busy || !cv.name || !cv.roles.length} onClick={() => next({ cv }, () => setStep(2))}>This is right</button><Back to={0} /></div></section>}
    {step === 2 && <section key="2"><h1>Where will you work from?</h1><p>We use this to skip jobs that can’t hire you.</p>
      <label for="c">I live in</label><Country id="c" value={prefs.country} set={(country) => up({ country })} />
      <label for="also">I can also legally work in (optional)</label>
      <Also value={prefs.alsoWorkIn} set={(alsoWorkIn) => up({ alsoWorkIn })} />
      <div class="row"><button class="btn" disabled={!prefs.country} onClick={() => setStep(3)}>Next</button><Back to={cv ? 1 : 0} /></div></section>}
    {step === 3 && <section key="3"><h1>What jobs should we look for?</h1>
      <Wants prefs={prefs} up={up} /><Err>{err}</Err>
      <div class="row"><button class="btn" disabled={busy || !prefs.titles.length} onClick={() => next({ prefs }, () => go("/?find"))}>Find my jobs</button><Back to={2} /></div></section>}
  </main>;
}
import { countryName } from "../geo.ts";
export const Also = ({ value, set }: { value: string[]; set: (v: string[]) => void }) => <>
  <Country id="also" value="" empty="Add a country" set={(c) => c && !value.includes(c) && set([...value, c])} />
  {value.length > 0 && <div class="chips plain">{value.map((c) => <span class="chip">{countryName(c)}<button type="button" aria-label={`Remove ${countryName(c)}`} onClick={() => set(value.filter((x) => x !== c))}>×</button></span>)}</div>}
</>;
export const Wants = ({ prefs, up }: { prefs: Prefs; up: (p: Partial<Prefs>) => void }) => <>
  <label for="titles">Job titles, most wanted first (up to 6)</label>
  <Chips id="titles" value={prefs.titles} set={(titles) => up({ titles })} max={6} placeholder="Add a title, then press Enter" />
  <fieldset><legend>Type of work</legend>{["full", "contract", "part"].map((k) => <label class="check"><input type="checkbox" checked={prefs.kinds.includes(k)} onChange={() => up({ kinds: prefs.kinds.includes(k) ? prefs.kinds.filter((x) => x !== k) : [...prefs.kinds, k] })} />{KINDS[k]}</label>)}</fieldset>
  <label for="pay">Pay you ask for (optional)</label>
  <input id="pay" value={prefs.pay} placeholder="For example, $2,500 a month" onInput={(e) => up({ pay: e.currentTarget.value })} />
  <p class="hint">We only use this to fill in “expected salary” questions, and you check it first.</p>
</>;
