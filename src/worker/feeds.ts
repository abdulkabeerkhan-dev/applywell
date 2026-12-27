import type { Job } from "../shared.ts";
import { placeOf, readGeo } from "../geo.ts";
import { condense, https, plain } from "./text.ts";

const HOUR = 3600_000, DAY = 24 * HOUR;
// Company boards that hire remotely. A board that stops answering is retried less and less often.
const BOARDS: Record<string, string> = {
  greenhouse: "gitlab remotecom canonical grafanalabs mozilla wikimedia elastic cloudflare consensys okx binance coinbase kraken twilio airtable figma stripe hubspot dropbox reddit discord webflow duolingo affirm instacart samsara mongodb databricks datadog newrelic fastly planetscale cockroachlabs chainlinklabs gemini fivetran dbtlabsinc sourcegraph91 calendly gusto brave turing toptal scaleai axiomzen life360 honeycomb mercury xapo circleci clickhouse temporaltechnologies tailscale oneapp andela bitfinex invisibletech safetywing",
  lever: "spotify binance aircall kraken veeva palantir wealthsimple shippo voodoo crypto pipedrive mistral superside hopper jobgether lemon.io toggl fullscript sword-health 15five coderpad",
  ashby: "supabase posthog zapier deel linear n8n ramp notion openai langchain replit cursor vercel railway resend clerk buffer oyster kraken.com elevenlabs cohere sentry plain ashby camunda runway perplexity lovable hackerone doist 1password superhuman float sanity docker duck-duck-go multiverse writer attio modal render airwallex wander remote-people",
};
export const SOURCES = ["jobicy", "remoteok", ...Object.entries(BOARDS).flatMap(([k, v]) => v.split(" ").map((t) => `${k}:${t}`))];

const get = async (url: string, env: Env) => {
  const target = env.FEED_PROXY ? env.FEED_PROXY + "u=" + encodeURIComponent(url) : url;
  const r = await fetch(target, { headers: { accept: "application/json", "user-agent": "Applywell/1.0 (job search tool)", ...(env.HIMALAYAS_KEY && url.startsWith("https://himalayas.app/") ? { authorization: `Bearer ${env.HIMALAYAS_KEY}` } : {}) }, signal: AbortSignal.timeout(20_000) });
  if (!r.ok) throw new Error(`answered ${r.status}`);
  return r.json() as Promise<any>;
};
const str = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const list = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x) || str(x?.name) || str(x?.label)).filter(Boolean) : str(v) ? [str(v)] : []);
const kindOf = (s: string) => (/part/i.test(s) ? "part" : /contract|freelance|temp/i.test(s) ? "contract" : /intern/i.test(s) ? "intern" : s ? "full" : "");
const money = (min: any, max: any, cur?: string, per?: string) => {
  const f = (n: number) => (n >= 10000 ? Math.round(n / 1000) + "k" : String(Math.round(n * 100) / 100));
  const a = Number(min) || 0, b = Number(max) || 0;
  if (!a && !b) return "";
  const p = str(per).toLowerCase().replace(/ly$/, "").replace("annual", "year").replace(/^per-|-salary$|-wage$/g, "");
  return `${str(cur) || "USD"} ${a && b && a !== b ? `${f(a)} to ${f(b)}` : f(a || b)}${p ? ` a ${p}` : ""}`;
};
const when = (v: any) => { const n = typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : Date.parse(str(v)); return Number.isFinite(n) ? Math.min(n, Date.now()) : Date.now(); };
type Draft = Partial<Job> & { id: string; title: string; company: string; url: string };
const make = (d: Draft): Job | null => {
  const url = https(d.url);
  if (!url || !d.title || !d.company) return null;
  const location = (d.location ?? "").slice(0, 200);
  return {
    source: "", salary: "", kind: "", tags: "", postedAt: Date.now(), expiresAt: Date.now() + 21 * DAY, ...d, url, location,
    title: plain(d.title).slice(0, 200), company: plain(d.company).slice(0, 120), body: condense(d.body ?? ""), geo: d.geo ?? placeOf(location, d.title),
  };
};
const tidy = (jobs: (Job | null)[]) => jobs.filter((j): j is Job => !!j);
const REMOTE = /remote|anywhere|distributed|worldwide|global|home[- ]based/i;

export function fromHimalayas(data: any): Job[] {
  return tidy((data?.jobs ?? []).map((j: any) => {
    const where = list(j.locationRestrictions);
    const id = str(j.guid) || str(j.applicationLink);
    return make({
      id: "himalayas:" + id.replace(/^https?:\/\/(www\.)?himalayas\.app\//, ""), source: "himalayas", title: str(j.title), company: str(j.companyName),
      url: str(j.applicationLink) || str(j.guid), location: where.length ? where.join(", ") : "Worldwide", geo: where.length ? undefined : "*",
      salary: money(j.minSalary, j.maxSalary, j.currency, j.salaryPeriod), kind: kindOf(str(j.employmentType)),
      tags: list(j.categories).join(", ").replace(/-/g, " ").slice(0, 300), body: plain(str(j.description) || str(j.excerpt)),
      postedAt: when(j.pubDate), expiresAt: j.expiryDate ? Math.min(when2(j.expiryDate), Date.now() + 45 * DAY) : Date.now() + 21 * DAY,
    });
  }));
}
const when2 = (v: any) => { const n = typeof v === "number" ? (v < 1e12 ? v * 1000 : v) : Date.parse(v); return Number.isFinite(n) ? n : Date.now() + 21 * DAY; };
export const fromRemoteOk = (data: any): Job[] => tidy((Array.isArray(data) ? data : []).filter((j) => j?.position).map((j: any) => {
  const where = str(j.location);
  return make({ id: "remoteok:" + str(j.id), source: "remoteok", title: str(j.position), company: str(j.company), url: str(j.url), location: where || "Remote", salary: money(j.salary_min, j.salary_max, "USD", Number(j.salary_max) > 0 && Number(j.salary_max) < 500 ? "hour" : "year"), tags: list(j.tags).join(", ").slice(0, 300), body: plain(str(j.description)), postedAt: when(j.date) });
}));
export const fromJobicy = (data: any): Job[] => tidy((data?.jobs ?? []).map((j: any) => {
  const where = list(j.jobGeo).join(", ");
  return make({ id: "jobicy:" + str(j.id), source: "jobicy", title: str(j.jobTitle), company: str(j.companyName), url: str(j.url), location: /^anywhere$/i.test(where) ? "Worldwide" : where, salary: money(j.salaryMin ?? j.annualSalaryMin, j.salaryMax ?? j.annualSalaryMax, j.salaryCurrency, j.salaryPeriod ?? "year"), kind: kindOf(list(j.jobType).join(" ")), tags: list(j.jobIndustry).map((s) => plain(s)).join(", "), body: plain(str(j.jobDescription) || str(j.jobExcerpt)), postedAt: when(j.pubDate) });
}));
const nice = (t: string) => t.replace(/\.(com|io)$/, "").replace(/(labs|careers)$/i, "").replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
export const fromGreenhouse = (data: any, board: string): Job[] => tidy((data?.jobs ?? []).filter((j: any) => REMOTE.test(str(j.location?.name))).map((j: any) =>
  make({ id: `greenhouse:${board}:${j.id}`, source: "greenhouse:" + board, title: str(j.title), company: str(j.company_name) || nice(board), url: str(j.absolute_url), location: str(j.location?.name), postedAt: when(j.first_published ?? j.updated_at) })));
export const fromLever = (data: any, board: string): Job[] => tidy((Array.isArray(data) ? data : []).filter((j) => j.workplaceType === "remote" || (!j.workplaceType && REMOTE.test(str(j.categories?.location)))).map((j: any) => {
  const where = [...new Set([str(j.categories?.location), ...list(j.categories?.allLocations)])].filter(Boolean).join(", ");
  const parts = [str(j.descriptionPlain) || plain(str(j.description)), ...(j.lists ?? []).map((l: any) => `${str(l.text)}\n${plain(str(l.content))}`), str(j.additionalPlain)];
  return make({ id: `lever:${board}:${j.id}`, source: "lever:" + board, title: str(j.text), company: nice(board), url: str(j.hostedUrl), location: where, salary: money(j.salaryRange?.min, j.salaryRange?.max, j.salaryRange?.currency, str(j.salaryRange?.interval)), kind: kindOf(str(j.categories?.commitment)), tags: [str(j.categories?.team), str(j.categories?.department)].filter(Boolean).join(", "), body: parts.join("\n\n"), postedAt: when(j.createdAt) });
}));
export const fromAshby = (data: any, board: string): Job[] => tidy((data?.jobs ?? []).filter((j: any) => j.isListed !== false && (j.workplaceType ? j.workplaceType === "Remote" : j.isRemote)).map((j: any) => {
  const where = [str(j.location), ...(j.secondaryLocations ?? []).map((l: any) => str(l.location))].filter(Boolean).join(", ");
  // The posting's own country counts too: "Remote" with a US address is a US job.
  const country = str(j.address?.postalAddress?.addressCountry);
  return make({ id: `ashby:${board}:${str(j.jobUrl).split("/").pop()}`, source: "ashby:" + board, title: str(j.title), company: nice(board), url: str(j.jobUrl), location: where, geo: readGeo(where) || readGeo(country), salary: str(j.compensation?.scrapeableCompensationSalarySummary).slice(0, 80), kind: kindOf(str(j.employmentType)), tags: [str(j.department), str(j.team)].filter(Boolean).join(", "), body: str(j.descriptionPlain) || plain(str(j.descriptionHtml)), postedAt: when(j.publishedAt) });
}));

async function pull(id: string, env: Env): Promise<Job[]> {
  const [kind, board] = id.split(/:(.+)/);
  const b = encodeURIComponent(board ?? "");
  switch (kind) {
    case "jobicy": {
      const first = await get("https://jobicy.com/api/jobs?count=100", env);
      const jobs = fromJobicy(first);
      if (first.nextCursor) jobs.push(...fromJobicy(await get("https://jobicy.com/api/jobs?count=100&cursor=" + encodeURIComponent(first.nextCursor), env)));
      return jobs;
    }
    case "remoteok": return fromRemoteOk(await get("https://remoteok.com/api", env));
    // The list comes without descriptions; they are fetched one at a time when a job is about to be scored.
    case "greenhouse": return fromGreenhouse(await get(`https://boards-api.greenhouse.io/v1/boards/${b}/jobs`, env), board);
    case "lever": return fromLever(await get(`https://api.lever.co/v0/postings/${b}?mode=json`, env), board);
    case "ashby": return fromAshby(await get(`https://api.ashbyhq.com/posting-api/job-board/${b}?includeCompensation=true`, env), board);
  }
  throw new Error("unknown source");
}

export async function save(env: Env, jobs: Job[]) {
  const now = Date.now();
  const sql = `INSERT INTO jobs (id,source,company,title,url,location,geo,salary,kind,tags,body,posted_at,seen_at,expires_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title,url=excluded.url,location=excluded.location,geo=excluded.geo,salary=excluded.salary,seen_at=excluded.seen_at,expires_at=excluded.expires_at,
    body=CASE WHEN excluded.body='' THEN jobs.body ELSE excluded.body END`;
  const st = env.DB.prepare(sql);
  for (let i = 0; i < jobs.length; i += 40)
    await env.DB.batch(jobs.slice(i, i + 40).map((j) => st.bind(j.id, j.source, j.company, j.title, j.url, j.location, j.geo, j.salary, j.kind, j.tags, j.body, j.postedAt, now, j.expiresAt)));
}

/** Refreshes the sources that are most overdue. Runs from the timer. */
export async function refresh(env: Env, howMany: number) {
  const now = Date.now();
  const rows = (await env.DB.prepare("SELECT id, next_at, fails FROM sources").all<{ id: string; next_at: number; fails: number }>()).results;
  const known = new Map(rows.map((r) => [r.id, r]));
  const due = SOURCES.filter((s) => (known.get(s)?.next_at ?? 0) <= now).sort((a, b) => (known.get(a)?.next_at ?? 0) - (known.get(b)?.next_at ?? 0)).slice(0, howMany);
  for (const id of due) {
    const board = id.includes(":");
    const note = env.DB.prepare("INSERT INTO sources (id,ran_at,next_at,jobs,fails,note) VALUES (?1,?2,?3,?4,?5,?6) ON CONFLICT(id) DO UPDATE SET ran_at=?2,next_at=?3,jobs=?4,fails=?5,note=?6");
    // Written first, so a source that crashes the run is not picked again at once.
    const fails = (known.get(id)?.fails ?? 0) + 1;
    const wait = Math.min(12 * HOUR * 2 ** (fails - 1), 14 * DAY);
    await note.bind(id, now, now + wait, 0, fails, "did not finish").run();
    try {
      const jobs = await pull(id, env);
      await save(env, jobs);
      // A company board lists every open job, so one that is no longer there has closed.
      if (board) await env.DB.prepare("DELETE FROM jobs WHERE source=? AND seen_at<?").bind(id, now).run();
      await note.bind(id, now, now + (board ? 12 : 6) * HOUR, jobs.length, 0, "").run();
    } catch (e) {
      await note.bind(id, now, now + wait, 0, fails, String((e as Error).message).slice(0, 200)).run();
    }
  }
  await env.DB.prepare("DELETE FROM jobs WHERE expires_at<?").bind(now).run();
  await env.DB.prepare("DELETE FROM usage WHERE day<?").bind(new Date(now - 3 * DAY).toISOString().slice(0, 10)).run();
}

/** Searches that Himalayas turned away wait here, and the timer retries one per run. */
export async function retryHimalayas(env: Env) {
  const r = await env.DB.prepare("SELECT id FROM sources WHERE id LIKE 'himalayas?%' AND fails BETWEEN 1 AND 11 AND next_at<=? ORDER BY next_at LIMIT 1").bind(Date.now()).first<{ id: string }>();
  const at = r?.id.lastIndexOf("|") ?? -1;
  if (r && at > 0) await searchHimalayas(env, r.id.slice("himalayas?".length, at), r.id.slice(at + 1));
}

/** Leaves searches we didn't get to for the timer. */
export async function queueHimalayas(env: Env, titles: string[], country: string) {
  for (const t of titles) await env.DB.prepare("INSERT INTO sources (id,ran_at,next_at,fails,note) VALUES (?1,?2,?3,1,'waiting') ON CONFLICT(id) DO UPDATE SET fails=max(fails,1) WHERE next_at<=?2").bind(himalayasKey(t, country), Date.now(), Date.now() + HOUR / 6).run();
}
const himalayasKey = (title: string, country: string) => `himalayas?${title.toLowerCase()}|${country}`;

/** Asks Himalayas for jobs that accept people in this country. Answers are kept for six hours. False means it told us to slow down. */
export async function searchHimalayas(env: Env, title: string, country: string): Promise<boolean> {
  const key = himalayasKey(title, country);
  const seen = await env.DB.prepare("SELECT next_at FROM sources WHERE id=?").bind(key).first<{ next_at: number }>();
  if (seen && seen.next_at > Date.now()) return true;
  let jobs: Job[];
  try { jobs = fromHimalayas(await get(`https://himalayas.app/jobs/api/search?q=${encodeURIComponent(title)}&country=${country}&sort=recent`, env)); }
  catch (e) {
    // Kept where we can see it. Tried again after ten minutes.
    await env.DB.prepare("INSERT INTO sources (id,ran_at,next_at,fails,note) VALUES (?1,?2,?3,1,?4) ON CONFLICT(id) DO UPDATE SET ran_at=?2,next_at=?3,fails=fails+1,note=?4").bind(key, Date.now(), Date.now() + HOUR / 6, String((e as Error).message).slice(0, 200)).run();
    return !/answered 429/.test(String(e));
  }
  await save(env, jobs);
  await env.DB.prepare("INSERT INTO sources (id,ran_at,next_at,jobs) VALUES (?1,?2,?3,?4) ON CONFLICT(id) DO UPDATE SET ran_at=?2,next_at=?3,jobs=?4,fails=0,note=''").bind(key, Date.now(), Date.now() + 6 * HOUR, jobs.length).run();
  return true;
}

export type Question = { label: string; required: boolean; options: string[]; type: string };
/** Description and, where the company publishes them, the questions on its real form. */
export async function greenhouseDetail(env: Env, id: string): Promise<{ body: string; questions: Question[] }> {
  const [, board, job] = id.split(":");
  const d = await get(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${encodeURIComponent(job)}?questions=true`, env);
  const questions = (d.questions ?? []).map((q: any) => ({ label: plain(str(q.label)).slice(0, 400), required: !!q.required, type: str(q.fields?.[0]?.type), options: (q.fields?.[0]?.values ?? []).map((v: any) => str(v.label)).filter(Boolean).slice(0, 300) }));
  return { body: condense(plain(str(d.content))), questions: questions.filter((q: Question) => q.label && !/hidden|file/.test(q.type)) };
}
