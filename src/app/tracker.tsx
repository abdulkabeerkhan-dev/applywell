import { useEffect, useState } from "preact/hooks";
import type { Application, Status } from "../shared.ts";
import { ago, call, day } from "./lib.ts";
import { Area, Copy, Err } from "./ui.tsx";
import { STATUS } from "./kit.tsx";
import { csv } from "./export.ts";

const ORDER: Status[] = ["offer", "interview", "ready", "applied", "closed"];
export function Applications() {
  const [list, setList] = useState<Application[] | null>(null), [err, setErr] = useState("");
  useEffect(() => { call<Application[]>("GET", "/applications").then(setList, (e) => { setErr(e.message); setList([]); }); }, []);
  const change = async (a: Application, body: object) => { setErr(""); try { const n = await call<Application>("PUT", "/applications", { id: a.id, ...body }); setList((l) => l!.map((x) => (x.id === a.id ? n : x))); } catch (e) { setErr((e as Error).message); } };
  const drop = async (a: Application) => { try { await call("DELETE", "/applications", { id: a.id }); setList((l) => l!.filter((x) => x.id !== a.id)); } catch (e) { setErr((e as Error).message); } };
  if (!list) return <div class="tracker" aria-busy="true"><h1>Applications</h1></div>;
  const sent = list.filter((a) => a.appliedAt), talks = sent.filter((a) => a.status === "interview" || a.status === "offer").length;
  const due = list.filter((a) => a.status === "applied" && a.followUpAt && a.followUpAt <= Date.now());
  return <div class="tracker">
    <div class="spread head"><h1>Applications</h1>{list.length > 0 && <button class="link" onClick={() => csv(list)}>Download as a spreadsheet</button>}</div>
    <Err>{err}</Err>
    {!list.length && !err && <div class="none"><p>You haven’t prepared any applications yet. Pick a strong fit from your jobs and we’ll draft it.</p><a class="btn" href="#/">See my jobs</a></div>}
    {sent.length > 0 && <p class="tally"><b>{sent.length}</b> sent, <b>{talks}</b> reached interview{sent.length >= 10 && talks === 0 ? ". Ten sent and no interviews usually means the jobs are a stretch, so try only strong fits next." : ""}</p>}
    {due.length > 0 && <section class="due"><h2>Follow up now</h2>{due.map((a) => <div key={a.id}><p><b>{a.job.title}, {a.job.company}</b> applied {ago(a.appliedAt!).toLowerCase()}</p><div class="row"><Copy label="Copy a follow-up message" text={`Hello ${a.job.company} team,\n\nI applied for the ${a.job.title} role on ${new Date(a.appliedAt!).toLocaleDateString(undefined, { day: "numeric", month: "long" })} and I’m still very interested. Is there anything else you need from me, or an update on timing?\n\nThank you,`} /><button class="link" onClick={() => change(a, { followedUp: true })}>Done</button></div></div>)}</section>}
    {ORDER.map((s) => { const g = list.filter((a) => a.status === s); return g.length ? <section key={s}><h2>{STATUS[s]} <span>{g.length}</span></h2><ul>{g.map((a) => <Row key={a.id} a={a} change={change} drop={drop} />)}</ul></section> : null; })}
  </div>;
}
function Row({ a, change, drop }: { a: Application; change: (a: Application, b: object) => void; drop: (a: Application) => void }) {
  const [notes, setNotes] = useState(a.notes), [open, setOpen] = useState(false), [sure, setSure] = useState(false);
  return <li><div class="app"><a href={"#/application/" + a.id}><b>{a.job.title}</b><span>{a.job.company}{a.appliedAt ? `, applied ${day(a.appliedAt)}` : ""}</span></a>
    <select aria-label={`Status of ${a.job.title}`} value={a.status} onChange={(e) => change(a, { status: e.currentTarget.value })}>{(Object.keys(STATUS) as Status[]).map((s) => <option value={s}>{STATUS[s]}</option>)}</select>
    <button class="link" aria-expanded={open} onClick={() => setOpen(!open)}>{a.notes ? "Notes" : "Add notes"}</button></div>
    {open && <div class="notes"><Area label="Notes" class="boxed" value={notes} set={setNotes} /><div class="row"><button class="btn small" disabled={notes === a.notes} onClick={() => change(a, { notes })}>Save notes</button>{sure ? <button class="link red" onClick={() => drop(a)}>Yes, delete this application</button> : <button class="link" onClick={() => setSure(true)}>Delete</button>}</div></div>}</li>;
}
