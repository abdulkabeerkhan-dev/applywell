import type { Cv, Job, JobCard, Match, Need, Open, Prefs, Verdict } from "../shared.ts";
import { countryName, openTo } from "../geo.ts";
import { ask, block } from "./ai.ts";
import { cvText } from "./cv.ts";
import { greenhouseDetail, queueHimalayas, searchHimalayas } from "./feeds.ts";
import { digest, squash } from "./text.ts";

const BATCH = 4, BATCHES = 3;
const FILLER = new Set("senior junior lead principal staff head mid level entry sr jr the of and a remote".split(" "));
// Too common to say what a job is about when they are the only word that matches.
const VAGUE = new Set("manager specialist assistant officer associate developer engineer consultant coordinator analyst agent executive representative services service client customer technical digital online help desk business".split(" "));
export const termsOf = (title: string) => squash(title).split(" ").filter((w) => w.length > 1 && !FILLER.has(w)).slice(0, 3);

export function rowToJob(r: any): Job {
  return { id: r.id, source: r.source, company: r.company, title: r.title, url: r.url, location: r.location, geo: r.geo, salary: r.salary, kind: r.kind, tags: r.tags ?? "", body: r.body ?? "", postedAt: r.posted_at, expiresAt: r.expires_at };
}
export const card = ({ body: _b, tags: _t, ...c }: Job): JobCard => c;

/** Points for a job before the AI looks at it. Pure, so it can be tested. */
export function presort(job: Pick<Job, "title" | "tags" | "postedAt" | "kind">, titles: string[], skills: string[], open: Open, kinds: string[]): number {
  const title = " " + squash(job.title) + " ", hay = title + squash(job.tags) + " ";
  let p = open === "yes" ? 3 : 0;
  titles.forEach((t, i) => { const w = termsOf(t); if (w.length && w.every((x) => title.includes(" " + x))) p += 5 - i * 0.4; });
  if (p < 4 && titles.some((t) => termsOf(t).some((x) => !VAGUE.has(x) && title.includes(" " + x)))) p += 1.5;
  p += Math.min(3, skills.filter((k) => hay.includes(" " + squash(k) + " ")).length);
  p -= Math.min(4, (Date.now() - job.postedAt) / 86400_000 / 10);
  if (job.kind && kinds.length && !kinds.includes(job.kind)) p -= 4;
  return p;
}

/** The score is counted, not guessed: share of requirements met, must-haves twice. */
export function scoreOf(needs: Need[], open: Open): number {
  let got = 0, all = 0;
  for (const n of needs) { const w = n.must ? 2 : 1; all += w; got += n.met === "yes" ? w : n.met === "part" ? w / 2 : 0; }
  const s = all ? Math.round((got / all) * 100) : 0;
  return open === "no" ? Math.min(s, 15) : s;
}

const DEGREE = /\b(?:bachelor[’\'s]*|master[’\']s|degree|B\.?Sc?\b|BBA|BCom|B\.?A\b|M\.?Sc?\b|MBA|undergraduate)/i;

export function readVerdict(v: any, job: Job, cv: Cv, countries: string[]): Verdict {
  const byText = openTo(job.geo, countries);
  const said: Open = v?.open === "yes" || v?.open === "no" ? v.open : "unclear";
  const quote = typeof v?.quote === "string" ? v.quote.trim().slice(0, 240) : "";
  // A claim about where you can work only counts when its quote is really in the posting.
  const backed = squash(quote).length > 5 && squash(`${job.location}\n${job.body}`).includes(squash(quote));
  // A listed place beats a general line such as "we hire around the world".
  const listed = byText === "no" && said === "yes";
  const open: Open = backed && said !== "unclear" && !listed ? said : byText;
  const src = squash(cvText(cv));
  const needs: Need[] = (Array.isArray(v?.needs) ? v.needs : []).slice(0, 8).map((n: any) => {
    const proof = typeof n?.proof === "string" ? n.proof.trim().slice(0, 200) : "";
    let met: Need["met"] = n?.met === "yes" || n?.met === "part" ? n.met : "no";
    // "Met" needs words from the CV behind it.
    const w = squash(proof).split(" ").filter((x) => x.length > 2);
    const shown = w.length > 0 && w.filter((x) => src.includes(x)).length / w.length >= 0.6;
    if (met === "yes" && !shown) met = "part";
    if (met === "part" && !w.length) met = "no";
    return { need: String(n?.need ?? "").trim().slice(0, 140), must: n?.must !== false, met, proof: met === "no" ? "" : proof };
  }).filter((n: Need) => n.need);
  // The AI sometimes leaves the degree out, which makes a job look like a better fit than it is.
  const line = needs.some((n) => /degree|bachelor|diploma|graduat/i.test(n.need)) ? undefined : job.body.split(/\n|(?<=[.!?]) /).find((l) => DEGREE.test(l) && l.length < 300 && !/equivalent|preferred|a plus|nice to have|bonus|not required|desirable|or experience/i.test(l));
  if (line) { const own = cv.education.find((e) => DEGREE.test(e.award)); needs.push({ need: "The degree they ask for", must: true, met: own ? "part" : "no", proof: own?.award ?? "" }); }
  return { open, quote: backed && open === said ? quote : "", needs, line: typeof v?.line === "string" ? v.line.trim().slice(0, 220) : "" };
}

export async function findMatches(env: Env, userId: string, cv: Cv, prefs: Prefs): Promise<{ added: number; closed: number; looked: number; matches: Match[] }> {
  const countries = [prefs.country, ...prefs.alsoWorkIn];
  const titles = prefs.titles.slice(0, 6);
  // One at a time, and no further once it says "slow down". The timer picks up what is left.
  const wanted = titles.slice(0, 4);
  for (let i = 0; i < wanted.length; i++) if (!(await searchHimalayas(env, wanted[i], prefs.country).catch(() => true))) { await queueHimalayas(env, wanted.slice(i + 1), prefs.country); break; }

  const groups = titles.map(termsOf).filter((g) => g.length);
  if (!groups.length) return { added: 0, closed: 0, looked: 0, matches: [] };
  const name = "(' '||replace(replace(replace(title,'-',' '),'/',' '),'(',' '))";
  const strict = groups.map((g) => "(" + g.map(() => `${name} LIKE ?`).join(" AND ") + ")").join(" OR ");
  const key = [...new Set(groups.flat().filter((w) => !VAGUE.has(w)))].slice(0, 10);
  const loose = key.map(() => `${name} LIKE ?`).join(" OR ") || "0";
  const like = (w: string) => `% ${w}%`;
  // Exact titles first, then jobs that share a telling word, such as "Support Engineer" for "Customer Support".
  const rows = (await env.DB.prepare(
    `SELECT id,source,company,title,url,location,geo,salary,kind,tags,posted_at,expires_at,(${strict}) AS exact FROM jobs WHERE expires_at>? AND source NOT LIKE 'mine:%' AND (exact OR ${loose})
     AND id NOT IN (SELECT job_id FROM matches WHERE user_id=?) AND id NOT IN (SELECT job_id FROM applications WHERE user_id=?) ORDER BY exact DESC, posted_at DESC LIMIT 600`,
  ).bind(...groups.flat().map(like), Date.now(), ...key.map(like), userId, userId).all()).results.map(rowToJob);

  let closed = 0;
  const seen = new Set<string>(), perCompany: Record<string, number> = {};
  const picked = rows
    .map((job) => ({ job, open: openTo(job.geo, countries) }))
    .filter(({ job, open }) => {
      if (open === "no") { closed++; return false; }
      const key = squash(job.company + " " + job.title); // the same job often sits on several boards
      return seen.has(key) ? false : (seen.add(key), true);
    })
    .map((x) => ({ ...x, p: presort(x.job, titles, cv.skills, x.open, prefs.kinds) }))
    .sort((a, b) => b.p - a.p)
    .filter(({ job }) => (perCompany[job.company] = (perCompany[job.company] ?? 0) + 1) <= 3)
    .slice(0, BATCH * BATCHES).map((x) => x.job);
  if (!picked.length) return { added: 0, closed, looked: rows.length, matches: [] };

  const marks = picked.map(() => "?").join(",");
  const bodies = new Map((await env.DB.prepare(`SELECT id,body FROM jobs WHERE id IN (${marks})`).bind(...picked.map((j) => j.id)).all<{ id: string; body: string }>()).results.map((r) => [r.id, r.body]));
  await Promise.all(picked.map(async (job) => {
    job.body = bodies.get(job.id) ?? "";
    if (!job.body && job.id.startsWith("greenhouse:")) {
      try { job.body = (await greenhouseDetail(env, job.id)).body; await env.DB.prepare("UPDATE jobs SET body=? WHERE id=?").bind(job.body, job.id).run(); } catch { /* closed since we listed it */ }
    }
  }));
  const ready = picked.filter((j) => j.body.length > 200);

  const matches = await judge(env, userId, cv, prefs, ready);
  const good = matches.filter((m) => m.verdict.open !== "no");
  return { added: good.length, closed: closed + matches.length - good.length, looked: rows.length, matches: good };
}

/** Reads each job against the CV and stores the result. */
export async function judge(env: Env, userId: string, cv: Cv, prefs: Prefs, ready: Job[]): Promise<Match[]> {
  const countries = [prefs.country, ...prefs.alsoWorkIn];
  const place = countries.map(countryName).join(", ");
  const system = `You check whether a job seeker should spend time applying for remote jobs. Be strict and literal: a recruiter will read this CV for 20 seconds.
The person may legally work in: ${place}. They want to work remotely from ${countryName(prefs.country)}.
For every job return:
- "open": "yes" if the posting says people in ${countryName(prefs.country)} can do it (or it is open worldwide), "no" if it limits hiring to places or work permits they don't have, "unclear" if it doesn't say.
  A line about how many countries the company has people in is not enough for "yes". If the location field names one place, that place decides.
- "quote": the exact words from the posting that decide "open", copied character for character, under 25 words. Empty if unclear.
- "needs": the 5 to 8 requirements that matter most. Include every degree, certificate, number of years, named tool and field of knowledge that the posting says is required, even when the CV lacks it. "need" is under 12 words. "must" is false for nice-to-haves. "met" is "yes", "part" or "no", judged only on what the CV shows. Years of experience and spoken languages count as requirements. "proof" is a short phrase copied from the CV that shows it, empty when "no".
- "line": one plain sentence to the person ("you"), under 25 words, saying the main reason to apply or to skip.
Shape: {"jobs":[{"n":1,"open":"","quote":"","needs":[{"need":"","must":true,"met":"","proof":""}],"line":""}]}`;
  const cvBlock = block("CV", cvText(cv).slice(0, 5000));
  const batches: Job[][] = [];
  for (let i = 0; i < ready.length; i += BATCH) batches.push(ready.slice(i, i + BATCH));
  const answers = await Promise.allSettled(batches.map(async (jobs) => {
    const out = await ask(env, system, cvBlock + "\n\n" + jobs.map((j, i) => block(`JOB ${i + 1}`, `${j.title} at ${j.company}\nLocation field: ${j.location || "not given"}\n${digest(j.body)}`)).join("\n\n"), 5000);
    return jobs.flatMap((job, i): Match[] => {
      const v = (Array.isArray(out?.jobs) ? out.jobs : []).find((x: any) => Number(x?.n) === i + 1);
      if (!v) return [];
      const verdict = readVerdict(v, job, cv, countries);
      return verdict.needs.length < 2 ? [] : [{ job: card(job), score: v.open === "no" && verdict.open === "unclear" ? Math.min(40, scoreOf(verdict.needs, verdict.open)) : scoreOf(verdict.needs, verdict.open), verdict, createdAt: Date.now() }];
    });
  }));
  const matches = answers.flatMap((a) => (a.status === "fulfilled" ? a.value : []));
  if (!matches.length && ready.length) { const bad = answers.find((a) => a.status === "rejected"); if (bad) throw (bad as PromiseRejectedResult).reason; }
  if (matches.length) {
    const st = env.DB.prepare("INSERT OR REPLACE INTO matches (user_id,job_id,score,verdict,job,created_at) VALUES (?,?,?,?,?,?)");
    await env.DB.batch(matches.map((m) => st.bind(userId, m.job.id, m.score, JSON.stringify(m.verdict), JSON.stringify(m.job), m.createdAt)));
  }
  return matches;
}
