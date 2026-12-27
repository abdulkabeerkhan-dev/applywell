import { useEffect, useState } from "preact/hooks";
import type { Cv, Me, Prefs } from "../shared.ts";
import { call, go } from "./lib.ts";
import { Area, Chips, Copy, Country, Err } from "./ui.tsx";
import { Also, CvDrop, Wants } from "./setup.tsx";

const move = <T,>(a: T[], i: number, v: T | null) => (v === null ? a.filter((_, k) => k !== i) : a.map((x, k) => (k === i ? v : x)));
export function CvForm({ cv, set }: { cv: Cv; set: (c: Cv) => void }) {
  const up = (p: Partial<Cv>) => set({ ...cv, ...p });
  const F = (k: "name" | "email" | "phone" | "place" | "headline", l: string, type: "text" | "email" | "tel" = "text") => <div><label for={"f" + k}>{l}</label><input id={"f" + k} {...({ type } as { type: "text" })} value={cv[k]} onInput={(e) => up({ [k]: e.currentTarget.value })} /></div>;
  return <div class="cvform">
    <div class="two">{F("name", "Full name")}{F("headline", "Your job title")}{F("email", "Email", "email")}{F("phone", "Phone", "tel")}{F("place", "City and country")}
      <div><label for="flinks">Links (LinkedIn, portfolio)</label><Area label="Links, one per line" value={cv.links.join("\n")} set={(v) => up({ links: v.split("\n") })} /></div></div>
    <label>Profile paragraph</label><Area label="Profile paragraph" value={cv.summary} set={(summary) => up({ summary })} />
    <label for="fskills">Skills and tools</label><Chips id="fskills" value={cv.skills} set={(skills) => up({ skills })} max={50} placeholder="Add a skill, then press Enter" />
    <h2>Work history</h2>
    {cv.roles.map((r, i) => { const s = (p: Partial<typeof r>) => up({ roles: move(cv.roles, i, { ...r, ...p }) }); return <fieldset class="role" key={i}><legend class="sr">Job {i + 1}</legend>
      <div class="two"><input aria-label="Job title" placeholder="Job title" value={r.title} onInput={(e) => s({ title: e.currentTarget.value })} /><input aria-label="Company" placeholder="Company" value={r.company} onInput={(e) => s({ company: e.currentTarget.value })} />
        <input aria-label="Start" placeholder="Start, like Mar 2021" value={r.start} onInput={(e) => s({ start: e.currentTarget.value })} /><input aria-label="End" placeholder="End, or Present" value={r.end} onInput={(e) => s({ end: e.currentTarget.value })} /></div>
      <Area label="What you did, one result per line" value={r.bullets.join("\n")} set={(v) => s({ bullets: v.split("\n") })} />
      <div class="spread"><span class="hint">One result per line. Numbers help most.</span><button type="button" class="link" onClick={() => up({ roles: move(cv.roles, i, null) })}>Remove this job</button></div></fieldset>; })}
    <button type="button" class="link" onClick={() => up({ roles: [...cv.roles, { title: "", company: "", place: "", start: "", end: "", bullets: [] }] })}>Add a job</button>
    <h2>Education</h2>
    {cv.education.map((e, i) => { const s = (p: Partial<typeof e>) => up({ education: move(cv.education, i, { ...e, ...p }) }); return <div class="edu" key={i}><input aria-label="Degree or award" placeholder="Degree or award" value={e.award} onInput={(x) => s({ award: x.currentTarget.value })} /><input aria-label="School" placeholder="School" value={e.school} onInput={(x) => s({ school: x.currentTarget.value })} /><input aria-label="Year" placeholder="Year" value={e.year} onInput={(x) => s({ year: x.currentTarget.value })} /><button type="button" class="link" aria-label={`Remove ${e.award || "this row"}`} onClick={() => up({ education: move(cv.education, i, null) })}>Remove</button></div>; })}
    <button type="button" class="link" onClick={() => up({ education: [...cv.education, { award: "", school: "", year: "" }] })}>Add education</button>
    <h2>Languages, certificates, projects</h2><Area label="Languages, certificates and projects, one per line" value={cv.extras.join("\n")} set={(v) => up({ extras: v.split("\n") })} />
  </div>;
}

export function Profile({ me, setMe }: { me: Me; setMe: (m: Me | null) => void }) {
  const [cv, setCv] = useState<Cv>(me.cv!), [prefs, setP] = useState<Prefs>(me.prefs!);
  const [err, setErr] = useState(""), [saved, setSaved] = useState(false), [swap, setSwap] = useState(false), [sure, setSure] = useState(false), [code, setCode] = useState("");
  useEffect(() => { call<{ code: string }>("GET", "/code").then((r) => setCode(r.code), () => {}); }, []);
  const dirty = cv !== me.cv || prefs !== me.prefs;
  const save = async () => { setErr(""); try { const m = await call<Me>("PUT", "/me", { cv, prefs }); setMe(m); setCv(m.cv!); setP(m.prefs!); setSaved(true); setTimeout(() => setSaved(false), 2500); } catch (e) { setErr((e as Error).message); } };
  return <div class="profile">
    <h1>Profile</h1>
    <section class="codebox"><div><h2>Your access code</h2><p>This is the only way back in on another phone or computer, so save it somewhere safe. Anyone who has it can see your CV.</p></div><div class="row"><code>{code || "…"}</code><Copy text={code} label="Copy code" /></div></section>
    <section><h2>What you’re looking for</h2><label for="c">I live in</label><Country id="c" value={prefs.country} set={(country) => setP({ ...prefs, country })} />
      <label for="also">I can also legally work in</label><Also value={prefs.alsoWorkIn} set={(alsoWorkIn) => setP({ ...prefs, alsoWorkIn })} /><Wants prefs={prefs} up={(p) => setP({ ...prefs, ...p })} /></section>
    <section><div class="spread"><h2>Your CV</h2><button class="link" onClick={() => setSwap(!swap)}>{swap ? "Keep this CV" : "Read a new CV"}</button></div>
      {swap ? <CvDrop onRead={(c) => { setCv(c); setSwap(false); }} /> : <CvForm cv={cv} set={setCv} />}</section>
    <Err>{err}</Err>
    {(dirty || saved) && <div class="savebar" role="status">{saved && !dirty ? <span>Saved</span> : <><span>You have changes to save</span><button class="btn" disabled={!cv.name || !cv.roles.length || !prefs.country || !prefs.titles.length} onClick={save}>Save changes</button></>}</div>}
    <section class="end"><button class="link" onClick={async () => { await call("POST", "/signout"); setMe(null); go("/"); }}>Sign out</button>
      {!sure ? <button class="link red" onClick={() => setSure(true)}>Delete my data</button> : <div class="sure"><p>This removes your CV, matches and applications for good.</p><div class="row"><button class="btn red" onClick={async () => { try { await call("DELETE", "/me"); setMe(null); go("/"); } catch (e) { setErr((e as Error).message); } }}>Delete everything</button><button class="link" onClick={() => setSure(false)}>Keep my data</button></div></div>}</section>
  </div>;
}
