import type { Application, Job, Kit, Match, Me, Prefs, Status } from "../shared.ts";
import { COUNTRY_CODES, openTo, readGeo } from "../geo.ts";
import { Friendly, spend } from "./ai.ts";
import { cleanCv, readCv } from "./cv.ts";
import { greenhouseDetail, refresh, retryHimalayas, save, type Question } from "./feeds.ts";
import { writeKit } from "./kit.ts";
import { card, findMatches, judge, rowToJob } from "./match.ts";
import { condense, https, plain } from "./text.ts";

const DAY = 86400_000;
const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const hash = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
/** 24 characters, about 118 bits: too many to guess, short enough to write down. */
function newCode() {
  let s = "";
  while (s.length < 24) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && s.length < 24) s += ALPHABET[b % 31];
  return s.match(/.{4}/g)!.join("-");
}
const tidyCode = (v: unknown) => (String(v ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 24).match(/.{1,4}/g) ?? []).join("-");
const cookie = (code: string, secure: boolean, age = 31536000) => ({ "set-cookie": `aw=${code}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? "; Secure" : ""}` });
const codeFrom = (req: Request) => /(?:^|;\s*)aw=([A-Z0-9-]+)/.exec(req.headers.get("cookie") ?? "")?.[1] ?? "";
const parse = <T>(s: string | null): T | null => (s ? (JSON.parse(s) as T) : null);

export function cleanPrefs(v: any): Prefs {
  const codes = new Set(COUNTRY_CODES);
  const text = (x: unknown, n: number) => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, n) : "");
  return {
    country: codes.has(v?.country) ? v.country : "", alsoWorkIn: (Array.isArray(v?.alsoWorkIn) ? v.alsoWorkIn : []).filter((c: string) => codes.has(c)).slice(0, 30),
    titles: [...new Set<string>((Array.isArray(v?.titles) ? v.titles : []).map((t: unknown) => text(t, 50)).filter(Boolean))].slice(0, 6),
    kinds: (Array.isArray(v?.kinds) ? v.kinds : []).filter((k: string) => ["full", "contract", "part"].includes(k)), pay: text(v?.pay, 80),
  };
}
const toApp = (r: any): Application => ({ id: r.id, job: JSON.parse(r.job), status: r.status, kit: JSON.parse(r.kit), notes: r.notes, appliedAt: r.applied_at, followUpAt: r.follow_up_at, updatedAt: r.updated_at });
const toMatch = (r: any): Match => ({ job: JSON.parse(r.job), score: r.score, verdict: JSON.parse(r.verdict), createdAt: r.created_at });

async function api(req: Request, env: Env, url: URL): Promise<Response> {
  const route = `${req.method} ${url.pathname.slice(4)}`;
  if (req.method !== "GET") {
    if (req.headers.get("origin") !== url.origin) return json({ error: "Open Applywell itself and try again." }, 403);
    if (Number(req.headers.get("content-length") ?? 0) > 300_000) return json({ error: "That’s too much text. Trim it and try again." }, 413);
  }
  const body: any = req.method === "GET" ? {} : await req.json().catch(() => ({}));
  const secure = url.protocol === "https:";
  const ip = async () => "ip:" + (await hash(new Date().toISOString().slice(0, 10) + (req.headers.get("cf-connecting-ip") ?? ""))).slice(0, 16);

  if (route === "GET /peek") {
    const c = COUNTRY_CODES.includes(url.searchParams.get("country") ?? "") ? url.searchParams.get("country")! : "PK";
    const groups = (await env.DB.prepare("SELECT geo, COUNT(*) n FROM jobs WHERE expires_at>? AND source NOT LIKE 'mine:%' GROUP BY geo").bind(Date.now()).all<{ geo: string; n: number }>()).results;
    const count = { yes: 0, no: 0, unclear: 0 };
    for (const g of groups) count[openTo(g.geo, [c])] += g.n;
    const rows = (await env.DB.prepare("SELECT id,source,company,title,url,location,geo,salary,kind,posted_at,expires_at FROM jobs WHERE expires_at>? AND geo<>'' AND source NOT LIKE 'mine:%' ORDER BY posted_at DESC LIMIT 400").bind(Date.now()).all()).results.map(rowToJob);
    const jobs: Job[] = [], used = new Set<string>();
    for (const j of rows) if (jobs.length < 8 && openTo(j.geo, [c]) === "yes" && !used.has(j.company)) { used.add(j.company); jobs.push(j); }
    return json({ count, jobs: jobs.map(card) }, 200, { "cache-control": "public, max-age=300" });
  }
  if (route === "POST /start") {
    await spend(env, await ip(), "start", 8, "Too many new workspaces from this connection today. Sign in with your access code, or try tomorrow.");
    const code = newCode(), now = Date.now();
    await env.DB.prepare("INSERT INTO users (id,code_hash,created_at,last_seen) VALUES (?,?,?,?)").bind(crypto.randomUUID(), await hash(code), now, now).run();
    return json({ ok: true }, 200, cookie(code, secure));
  }
  if (route === "POST /signin") {
    await spend(env, await ip(), "signin", 30, "Too many tries today. Try again tomorrow.");
    const code = tidyCode(body.code);
    const found = await env.DB.prepare("SELECT id FROM users WHERE code_hash=?").bind(await hash(code)).first();
    return found ? json({ ok: true }, 200, cookie(code, secure)) : json({ error: "We don’t recognise that code. Check each group of four." }, 401);
  }
  if (route === "POST /signout") return json({ ok: true }, 200, cookie("", secure, 0));

  const code = codeFrom(req);
  const user = code ? await env.DB.prepare("SELECT id,cv,prefs,last_seen FROM users WHERE code_hash=?").bind(await hash(code)).first<{ id: string; cv: string | null; prefs: string | null; last_seen: number }>() : null;
  if (!user) return route === "GET /me" ? json(null) : json({ error: "You’re signed out. Sign in with your access code." }, 401);
  const me: Me = { cv: parse(user.cv), prefs: parse(user.prefs) };
  const ready = () => { if (!me.cv || !me.prefs?.country || !me.prefs.titles.length) throw new Friendly("Finish your profile first.", 400); return { cv: me.cv, prefs: me.prefs }; };
  const id = String(body.id ?? "").slice(0, 400);

  switch (route) {
    case "GET /me":
      if (Date.now() - user.last_seen > DAY) await env.DB.prepare("UPDATE users SET last_seen=? WHERE id=?").bind(Date.now(), user.id).run();
      return json(me);
    case "GET /code": return json({ code });
    case "PUT /me": {
      if (body.cv) me.cv = cleanCv(body.cv);
      if (body.prefs) me.prefs = cleanPrefs(body.prefs);
      await env.DB.prepare("UPDATE users SET cv=?,prefs=? WHERE id=?").bind(me.cv && JSON.stringify(me.cv), me.prefs && JSON.stringify(me.prefs), user.id).run();
      return json(me);
    }
    case "DELETE /me":
      await env.DB.batch([...["matches", "applications"].map((t) => env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(user.id)), env.DB.prepare("DELETE FROM jobs WHERE source=?").bind("mine:" + user.id), env.DB.prepare("DELETE FROM usage WHERE who=?").bind(user.id), env.DB.prepare("DELETE FROM users WHERE id=?").bind(user.id)]);
      return json({ ok: true }, 200, cookie("", secure, 0));
    case "POST /cv": {
      const text = String(body.text ?? "").slice(0, 24000);
      if (text.trim().length < 200) return json({ error: "We couldn’t find enough text in that CV. If it’s a scan, paste the text instead." }, 400);
      await spend(env, user.id, "cv", 6, "You’ve read 6 CVs today. You can still edit your profile by hand.");
      return json(await readCv(env, text));
    }
    case "GET /matches": {
      const rows = await env.DB.prepare("SELECT job,score,verdict,created_at FROM matches WHERE user_id=? AND hidden=0 AND job_id NOT IN (SELECT job_id FROM applications WHERE user_id=?) ORDER BY score DESC, created_at DESC LIMIT 200").bind(user.id, user.id).all();
      return json(rows.results.map(toMatch).filter((m) => m.job.expiresAt > Date.now() && (m.verdict.open !== "no" || m.job.source.startsWith("mine:"))));
    }
    case "POST /find": {
      const { cv, prefs } = ready();
      await spend(env, user.id, "find", 6, "You’ve run 6 searches today. New jobs come in overnight, so come back tomorrow.");
      return json(await findMatches(env, user.id, cv, prefs));
    }
    case "POST /add": {
      const { cv, prefs } = ready();
      const text = condense(plain(String(body.text ?? "").slice(0, 40000))), title = plain(String(body.title ?? "")).slice(0, 200), company = plain(String(body.company ?? "")).slice(0, 120), link = https(String(body.url ?? "").trim());
      if (!title || !company || text.length < 200) return json({ error: "Add the job title, the company and the full job description." }, 400);
      if (!link) return json({ error: "Add the link to the job. It should start with https://" }, 400);
      await spend(env, user.id, "add", 15, "You’ve added 15 jobs today. Try again tomorrow.");
      const now = Date.now(), where = plain(String(body.location ?? "")).slice(0, 200);
      const job: Job = { id: "mine:" + crypto.randomUUID(), source: "mine:" + user.id, title, company, url: link, location: where, geo: readGeo(where), salary: "", kind: "", tags: "", body: text, postedAt: now, expiresAt: now + 60 * DAY };
      await save(env, [job]);
      const [match] = await judge(env, user.id, cv, prefs, [job]);
      return match ? json(match) : json({ error: "We couldn’t read that job description. Paste the full text and try again." }, 502);
    }
    case "POST /hide":
      await env.DB.prepare("UPDATE matches SET hidden=? WHERE user_id=? AND job_id=?").bind(body.undo ? 0 : 1, user.id, id).run();
      return json({ ok: true });
    case "GET /job": {
      const jid = url.searchParams.get("id") ?? "";
      const r = await env.DB.prepare("SELECT body FROM jobs WHERE id=? AND (source NOT LIKE 'mine:%' OR source=?)").bind(jid, "mine:" + user.id).first<{ body: string }>();
      return json({ body: r?.body ?? "" });
    }
    case "GET /applications":
      return json((await env.DB.prepare("SELECT * FROM applications WHERE user_id=? ORDER BY updated_at DESC LIMIT 300").bind(user.id).all()).results.map(toApp));
    case "POST /applications": {
      const { cv, prefs } = ready();
      const had = await env.DB.prepare("SELECT * FROM applications WHERE user_id=? AND job_id=?").bind(user.id, id).first<any>();
      if (had && !body.again) return json(toApp(had));
      const row = await env.DB.prepare("SELECT * FROM jobs WHERE id=? AND (source NOT LIKE 'mine:%' OR source=?)").bind(id, "mine:" + user.id).first();
      if (!row) return json({ error: "This job has closed, so there’s nothing to apply to." }, 410);
      const job = rowToJob(row);
      let questions: Question[] = [];
      if (id.startsWith("greenhouse:")) {
        try { const d = await greenhouseDetail(env, id); questions = d.questions; job.body = d.body || job.body; }
        catch (e) { if (/answered 404/.test(String(e))) return json({ error: "This job has just closed, so there’s nothing to apply to." }, 410); }
      }
      await spend(env, user.id, "kit", 15, "You’ve prepared 15 applications today. Send those first, then come back tomorrow.");
      const m = await env.DB.prepare("SELECT job,score,verdict,created_at FROM matches WHERE user_id=? AND job_id=?").bind(user.id, id).first();
      const kit = await writeKit(env, cv, prefs, job, m ? toMatch(m).verdict : null, questions);
      const now = Date.now();
      await env.DB.prepare("INSERT INTO applications (id,user_id,job_id,job,status,kit,updated_at) VALUES (?1,?2,?3,?4,'ready',?5,?6) ON CONFLICT(user_id,job_id) DO UPDATE SET kit=?5,updated_at=?6").bind(crypto.randomUUID(), user.id, id, JSON.stringify(card(job)), JSON.stringify(kit), now).run();
      return json(toApp(await env.DB.prepare("SELECT * FROM applications WHERE user_id=? AND job_id=?").bind(user.id, id).first()));
    }
    case "PUT /applications": {
      const r = await env.DB.prepare("SELECT * FROM applications WHERE user_id=? AND id=?").bind(user.id, id).first();
      if (!r) return json({ error: "We couldn’t find that application." }, 404);
      const a = toApp(r), now = Date.now();
      if (body.kit && typeof body.kit === "object") a.kit = { ...a.kit, ...(body.kit as Kit) };
      if (typeof body.notes === "string") a.notes = body.notes.slice(0, 4000);
      if (["ready", "applied", "interview", "offer", "closed"].includes(body.status) && body.status !== a.status) {
        a.status = body.status as Status;
        if (a.status === "ready") { a.appliedAt = null; a.followUpAt = null; }
        else a.appliedAt ??= now;
        a.followUpAt = a.status === "applied" ? now + 7 * DAY : null;
      }
      if (body.followedUp) a.followUpAt = null;
      const kit = JSON.stringify(a.kit);
      if (kit.length > 80_000) return json({ error: "That’s too long to save." }, 413);
      await env.DB.prepare("UPDATE applications SET kit=?,notes=?,status=?,applied_at=?,follow_up_at=?,updated_at=? WHERE id=?").bind(kit, a.notes, a.status, a.appliedAt, a.followUpAt, now, a.id).run();
      return json({ ...a, updatedAt: now });
    }
    case "DELETE /applications":
      await env.DB.prepare("DELETE FROM applications WHERE user_id=? AND id=?").bind(user.id, id).run();
      return json({ ok: true });
  }
  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(req);
    try { return await api(req, env, url); }
    catch (e) {
      if (e instanceof Friendly) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: "Something broke on our side. Try again in a minute." }, 500);
    }
  },
  async scheduled(_event, env, ctx) { ctx.waitUntil(Promise.allSettled([refresh(env, 5), retryHimalayas(env)])); },
} satisfies ExportedHandler<Env>;
