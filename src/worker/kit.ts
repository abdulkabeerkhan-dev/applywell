import type { Answer, Cv, Job, Kit, Prefs, Verdict } from "../shared.ts";
import { ask, block, Friendly } from "./ai.ts";
import { cvText } from "./cv.ts";
import type { Question } from "./feeds.ts";
import { digest, squash } from "./text.ts";

const COMMON = new Set("I I'm I've I'd I'll A An The My Your In On At For With By As To From And Or But Dear Hi Hello Hiring Team Regards Best Kind Sincerely Thank Thanks Yours CV Led Built".split(" "));
const numbers = (t: string) => (t.match(/\d[\d,.]*/g) ?? []).map((n) => n.replace(/[,.]+$/g, "").replace(/,/g, ""));
/** Numbers and names in `text` that appear nowhere in `source`. */
export function invented(text: string, source: string): string[] {
  const src = squash(source), have = new Set(numbers(source));
  const bad = numbers(text).filter((n) => !have.has(n));
  for (const sentence of text.split(/(?<=[.!?:;])\s+|\n+|(?<=^|\s)[-•]\s/)) {
    sentence.trim().split(/\s+/).forEach((raw, i) => {
      const w = raw.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}+#]+$/gu, "").replace(/['’]s$/, "");
      if (w.length < 2 || COMMON.has(w) || /^\d/.test(w)) return;
      const special = /\p{L}.*\p{Lu}|[+#]/u.test(w); // JavaScript, AWS, C++
      if (!(special || (i > 0 && /^\p{Lu}/u.test(w)))) return;
      if (!w.split(/[/&-]/).every((p) => !p || src.includes(squash(p)))) bad.push(w);
    });
  }
  return [...new Set(bad)];
}

/** Things the job post names, and the CV doesn't, in a sentence where the person claims something. */
export function borrowed(text: string, source: string, job: Pick<Job, "title" | "company" | "location">): string[] {
  const fine = source + "\n" + job.title + "\n" + job.company + "\n" + job.location;
  return [...new Set(text.split(/(?<=[.!?])\s+|\n+/).filter((x) => /\b(I|I’ve|I've|my)\b/i.test(x) && !/\b(not|haven['’]t|don['’]t|no|new to|learn|yet|your?)\b/i.test(x)).flatMap((x) => invented(x, fine)))];
}

// Results people like to claim. Words in one row mean the same, so a CV that says "cut" backs "reduced".
const RESULTS = [/\b(reduc\w*|cut(?:s|ting)?|lower(?:s|ed|ing)|decreas\w*|fewer|minimi[sz]\w*)\b/i, /\b(improv\w*|increas\w*|rais(?:ed|es|ing)|boost\w*|grew|enhanc\w*|strengthen\w*)\b/i, /\b(efficien\w*|quickly|swift\w*|promptly|rapid\w*|faster|streamlin\w*|optimi[sz]\w*|sped up)\b/i, /\b(first[- ](?:contact|call)[\w -]*)/i, /\b(proven|exceptional\w*|outstanding|consistently)\b/i];
const PUFF = /\b(?:proven|exceptional(?:ly)?|outstanding|consistently|efficiently|effectively|quickly|swiftly|promptly|rapidly|seamlessly) ?/gi;
/** Drops boasting words the CV doesn't use, and puts "about 55" back where a rewrite says "up to 55". */
export function plainer(text: string, source: string): string {
  const src = source.toLowerCase();
  const t = text.replace(/\beager\b/gi, "keen")
    .replace(PUFF, (w) => (src.includes(w.trim().toLowerCase()) ? w : ""))
    .replace(/\b(?:(about|around|roughly|approximately|nearly|almost|over|more than|up to|at least) )(\d[\d,.]*\d|\d)/gi, (all, _q, n) => {
      const at = [...source.matchAll(new RegExp(`(?:(about|around|roughly|approximately|nearly|almost|over|more than|up to|at least) )?(?<![\\d.,])${n.replace(/\./g, "\\.")}(?![\\d])`, "gi"))];
      return at.length === 1 ? `${at[0][1] ? at[0][1].toLowerCase() + " " : ""}${n}` : all;
    });
  return t.replace(/\ba (?!one\b|once\b|eu)(?=[aeio]\w)/g, "an ").replace(/\ban (?=[bcdfgjklmnpqrstvwxyz]\w)/g, "a ").replace(/ +([,.;!?])/g, "$1").replace(/ {2,}/g, " ").replace(/(^|(?<!\b(?:e\.g|i\.e|etc|vs))[.!?]\s+)(\p{Ll})/gu, (_m, a, b) => a + b.toUpperCase());
}

/** Results in `text` that `source` doesn't show, with the sentence each one is in. */
export function boasts(text: string, source: string, needsMe = true): Found[] {
  return text.split(SENTENCE).map((l) => l.trim()).filter(Boolean).flatMap((line) => {
    if ((needsMe && !/\b(I|my|me)\b|I[’'](?:ve|m)/i.test(line)) || GAP.test(line)) return [];
    // What they would do in the job, or hope to do, isn't a claim about the past.
    const claim = line.split(/\b(?:will|would|can|could|want|hope|plan|look forward|learn)\b/i)[0];
    return RESULTS.flatMap((re) => { const m = claim.match(re); return m && !re.test(source) ? [{ line, detail: line.slice(m.index ?? 0).split(/[,.;]/)[0].slice(0, 80) }] : []; }).slice(0, 1);
  });
}
/** Takes the clause that makes the claim out of its sentence, or "" when that leaves too little. */
export function clip(line: string, detail: string): string {
  const at = line.indexOf(detail);
  if (at < 0) return "";
  const before = line.slice(0, at), cutAt = Math.max(...[...before.matchAll(/,?\s+(?:that|which|to|and|while|by|with)\s+(?=[^,]*$)/g)].map((m) => m.index ?? -1), -1);
  let left = cutAt > 0 ? before.slice(0, cutAt).trim() : "";
  // "A, B, and C" without C reads "A, and B".
  if (/^,\s+and\s/.test(before.slice(cutAt)) && /,\s+(?!and\b)[^,]+$/.test(left)) left = left.replace(/,\s+([^,]+)$/, ", and $1");
  const rest = line.slice(at + detail.length).replace(/[.!?]+$/, "");
  const next = (left + (/^,\s/.test(rest) ? rest : "")).replace(/[,;\s]+$/, "");
  return left.split(/\s+/).length >= 7 ? next + "." : "";
}

const FACT: [RegExp, (c: Cv) => string][] = [
  [/^(legal )?first name|^given name/i, (c) => c.name.split(" ")[0] ?? ""], [/^(legal )?last name|^surname|^family name/i, (c) => c.name.split(" ").slice(1).join(" ")],
  [/^(full |your |legal )?name\b/i, (c) => c.name], [/^e-?mail/i, (c) => c.email], [/^(mobile |cell )?phone|^mobile/i, (c) => c.phone],
  [/linkedin/i, (c) => c.links.find((l) => /linkedin/i.test(l)) ?? ""], [/github/i, (c) => c.links.find((l) => /github/i.test(l)) ?? ""],
  [/^(website|portfolio|personal site)/i, (c) => c.links.find((l) => !/linkedin|github/i.test(l)) ?? ""],
];
const PERSONAL = /salary|compensation|pay expect|rate expect|visa|sponsor|authori[sz]|right to work|eligible|legally|citizen|gender|\brace\b|ethnic|veteran|disab|pronoun|orientation|religio|\bage\b|birth|criminal|convict|agree|consent|acknowledg|certif(?:y|ication that)|privacy|notice period|start date|when can you|available to start|relocat|how did you hear|referr|currently (?:live|reside|based|located)|where are you|which country|what country|time ?zone|previously (?:worked|employed)|ever (?:worked|been employed)|relative|non-?compete|prefer|pronounce|adjustment|accommodat|accessib|agreement|speak|fluent/i;

const PAY = /\b(salary|compensation|remuneration|pay|rate)\b/i;
/** True only for a question that asks what the person wants to be paid. */
export const asksPay = (label: string) => PAY.test(label) && /\b(expect\w*|desired|target|requirements?|what|preferred)\b/i.test(label) && !/\b(agree|consent|confirm|acknowledge|comfortable)\b/i.test(label);

const AI = /\b(AI|A\.I\.|artificial intelligence|ChatGPT|LLMs?|(?:AI|machine)[- ]generated|generative)\b/i;
const BAN = /\b(own words|disqualif\w*|reject\w*|not (?:be )?(?:use|using|used|accept\w*|consider\w*|permitted|allowed)|don['’]t use|never use|without (?:the )?(?:use|using|help|aid|assistance)|prohibit\w*|refrain|avoid using|not (?:AI|generated|written))\b/i;
const APPLYING = /\b(appl(?:y|ying|ication|ications|icants?)|answers?|responses?|cover letters?|resum[eé]s?|CVs?|submissions?|questions?|own words|interview\w*|candidates?)\b/i;
/** The company's own words when it bans AI-written applications, or "". */
export function noAi(texts: string[]): string {
  for (const t of texts) {
    // "We may use AI to screen applications" is about them, not a ban.
    const lines = t.split(/(?<=[.!?])\s+|\n+/).map((x) => x.trim()).filter((x) => x && !/\b(?:we|our (?:team|recruiters)|the company) (?:may |might |also |sometimes )*(?:use|rely)|human (?:judg|review|decision)|AI (?:tools? )?(?:does|do|will) not/i.test(x));
    for (let i = 0; i < lines.length; i++) {
      if (i && AI.test(lines[i]) && /own words/i.test(lines[i - 1])) return (lines[i - 1] + " " + lines[i]).slice(0, 300);
      const near = lines.slice(i, i + 2).join(" ");
      if (AI.test(lines[i]) && ((BAN.test(lines[i]) && APPLYING.test(lines[i])) || (BAN.test(near) && APPLYING.test(near) && /own words|disqualif|reject/i.test(near)))) return near.slice(0, 300);
    }
  }
  return "";
}

// Stories only the person can tell. A model asked for one makes it up.
const STORY = /\b(a time|time when|tell us about (?:a|an|the|your most)|describe (?:a|an) |example of|an example|proudest|most (?:proud|challenging|difficult)|situation (?:where|when|in which)|walk us through)/i;

export async function writeKit(env: Env, cv: Cv, prefs: Prefs, job: Job, verdict: Verdict | null, questions: Question[]): Promise<Kit> {
  const answers: Answer[] = [], open: Question[] = [];
  for (const q of questions.slice(0, 40)) {
    if (/^(resume|cv|cover letter)/i.test(q.label)) continue;
    const base = { label: q.label, required: q.required, options: q.options };
    const fact = FACT.find(([re]) => re.test(q.label));
    if (fact) { const text = fact[1](cv); answers.push({ ...base, text, yours: !text }); }
    else if (q.options.length || PERSONAL.test(q.label) || STORY.test(q.label) || open.length >= 6) answers.push({ ...base, text: !q.options.length && asksPay(q.label) ? prefs.pay : "", yours: true });
    else { open.push(q); answers.push({ ...base, text: "", yours: true }); }
  }
  const rule = noAi([...questions.map((q) => q.label), job.body]);
  if (rule) {
    // Our writing could get this person turned down, so we hand over their own words only.
    const kit = guard({}, cv, job, verdict, answers, []);
    kit.checks.unshift(`${job.company} doesn’t want AI-written applications: “${rule}” So we wrote nothing for this one. This is your own CV, unchanged. Write the letter and answers yourself.`);
    return kit;
  }
  const roles = cv.roles.map((r, i) => `ROLE ${i}: ${r.title}, ${r.company} (${r.start} to ${r.end})\n${r.bullets.map((b, k) => `  [${i}.${k}] ${b}`).join("\n")}`).join("\n");
  const out = await ask(env, `You tailor one person's CV and cover letter to one remote job. Everything you write must already be true in the CV.
Hard rules:
- Never add a skill, tool, number, employer, qualification or duty that the CV does not state. If the job wants something the CV lacks, leave it out and list it in "missing".
- You may reorder, cut, sharpen, and use the job's own word for something the CV already shows.
- Plain, specific, confident English. No "passionate", "thrilled", "leverage", "results-driven", "proven track record", no em dashes.
Return:
- "headline": the person's own job title, worded close to the job's title only if that is honest.
- "summary": 2 or 3 sentences, no "I", leading with what this job cares about most.
- "skills": skills from the CV list only, spelled as in the CV, most relevant first.
- "bullets": rewritten bullets for ones worth changing, as {"id":"0.1","text":""}. Start with a verb. Keep every number that the original has, and keep its tense: "Wrote" never becomes "Write". Skip bullets that are already right.
- "letter": the body of a cover letter, 130 to 190 words, first person, exactly 3 short paragraphs separated by \\n\\n. Open with the most relevant thing they have done, not with "I am writing to". Say what about this job fits, using a detail from the posting, and name the company. Never say or imply that they have done something only the posting mentions. If there is one important gap, be straight about it in one sentence. No greeting, no sign-off, no \"eager\" or \"excited\".
- "answers": one reply per QUESTION, as {"n":1,"text":""}, 40 to 110 words, first person, from the CV only. Never invent an event, a customer or a result. If the CV can't answer it, use an empty text.
- "missing": up to 5 things the job asks for that the CV does not show, 2 to 6 words each.
Shape: {"headline":"","summary":"","skills":[""],"bullets":[{"id":"0.0","text":""}],"letter":"","answers":[{"n":1,"text":""}],"missing":[""]}`,
    [block("CV", `Headline: ${cv.headline}\nSummary: ${cv.summary}\nSkills: ${cv.skills.join(", ")}\n${roles}\n${cv.education.map((e) => `${e.award}, ${e.school} ${e.year}`).join("\n")}\n${cv.extras.join("\n")}`.slice(0, 9000)),
      block("JOB", `${job.title} at ${job.company}\n${digest(job.body, 5000)}`), open.length ? block("QUESTIONS", open.map((q, i) => `${i + 1}. ${q.label}`).join("\n")) : ""].join("\n\n"), 6000);
  const kit = guard(out, cv, job, verdict, answers, open);
  const words = cvText(cv);
  kit.letter = plainer(kit.letter, words);
  if (kit.summary !== cv.summary) kit.summary = plainer(kit.summary, words);
  for (const a of kit.answers) if (!a.yours && open.some((q) => q.label === a.label)) a.text = plainer(a.text, words);
  try {
    const drafted = kit.answers.filter((a) => !a.yours && open.some((q) => q.label === a.label));
    const found = await factCheck(env, cv, [kit.summary !== cv.summary ? kit.summary : "", kit.letter, ...drafted.map((a) => a.text), ...kit.bullets.flatMap((r, i) => r.filter((b, k) => b !== cv.roles[i].bullets[k]))].join("\n"));
    // The model misses these, so we look for them ourselves.
    const mine = cvText(cv);
    for (const f of [...boasts(kit.letter, mine), ...drafted.flatMap((a) => boasts(a.text, mine)), ...(kit.summary !== cv.summary ? boasts(kit.summary, mine, false) : [])]) if (!found.some((x) => x.line === f.line)) found.push(f);
    const inLetter = found.filter((f) => kit.letter.includes(f.line));
    strike(kit, cv, found.filter((f) => !inLetter.includes(f)));
    if (inLetter.length) {
      const again = await ask(env, `You correct a cover letter that says things about the person their CV does not show. Write it again so that every statement about the person is in the CV. Leave the listed claims out, don't reword them. Keep it 110 to 170 words, first person, exactly 3 short paragraphs separated by \\n\\n, complete sentences, plain English. The second paragraph says why this role at this company fits that experience, and names the company. No greeting and no sign-off. Being honest about one gap is fine.
Shape: {"letter":""}`, [block("CV", cvText(cv)), block("JOB", `${job.title} at ${job.company}\n${digest(job.body, 1800)}`), block("LETTER", kit.letter), block("CLAIMS TO LEAVE OUT", inLetter.map((f) => "- " + (f.detail || f.line)).join("\n"))].join("\n\n"), 3000);
      const next = typeof again?.letter === "string" ? plainer(again.letter, words).replace(/\s*—\s*/g, ", ").replace(/[\u2010\u2011]/g, "-").trim().slice(0, 2600) : "";
      if (next.split(/\s+/).length >= 70) { kit.letter = next; const left = (await factCheck(env, cv, next)).filter((f) => next.includes(f.line)); strike(kit, cv, [...left, ...boasts(next, mine).filter((f) => !left.some((x) => x.line === f.line))]); }
      else strike(kit, cv, inLetter);
      kit.checks = kit.checks.filter((c) => !/^(Check these in|Your cover letter uses)/.test(c));
      const odd = invented(kit.letter, cvText(cv) + "\n" + cv.name + "\n" + cv.place + "\n" + job.body + "\n" + job.title + "\n" + job.company + "\n" + job.location);
      if (odd.length) kit.checks.push(`Check these in your cover letter, since they aren’t in your CV or the job post: ${odd.slice(0, 5).join(", ")}.`);
    }
    kit.letter = tidyLetter(kit.letter);
    // Always true, and it keeps the letter about this job when our checks cut the lines that said so.
    if (kit.letter && !squash(kit.letter).includes(squash(job.company))) kit.letter += `\n\nI’d like to bring that experience to the ${job.title.replace(/\s*[([].*$/, "").trim() || job.title} role at ${job.company}.`;
    if (kit.letter.split(/\s+/).length < 60) kit.checks.push("Your cover letter is short after our checks. Add a line or two in your own words.");
  } catch (e) {
    if (e instanceof Friendly && e.status === 429) throw e;
    kit.checks.push("We couldn’t finish the last fact check on this draft, so read every line before you send it.");
  }
  // A form that asks for this usually rejects a "no".
  for (const q of questions) if (q.required && /fluent|fluency|proficien|native|speak|(?:based|located|reside|live) in|right to work|authori[sz]ed to work|years of/i.test(q.label) && !/sponsor|\b(?:what|which|where|how|school|grades?|describe)\b/i.test(q.label)) kit.checks.unshift(`Their form asks: “${q.label.slice(0, 140)}”. Make sure your answer works before you spend time on this one.`);
  const lent = borrowed(kit.letter, cvText(cv) + "\n" + cv.name + "\n" + cv.place, job);
  if (lent.length) kit.checks.push(`Your cover letter ties you to ${lent.slice(0, 5).join(", ")}, which comes from the job post, not your CV. Cut it unless it’s true.`);
  return kit;
}
const GAP = /\b(lack|lacking|limited|do not|don['’]t|have not|haven['’]t|not yet|no direct|new to)\b/i;
type Found = { line: string; detail: string };
async function factCheck(env: Env, cv: Cv, text: string): Promise<Found[]> {
  const lines = text.split(SENTENCE).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return [];
  const seen = await ask(env, `You are a fact checker. Compare each numbered sentence with the CV. List only sentences that state a fact about the PERSON (what they did, know, use, or how and where they work) that the CV does not state or plainly show. Added details count, such as "remote", "led" or "global". A fair paraphrase of the CV is fine. Do not list opinions, sentences that link the person's experience to this job or company, interest in the job, willingness to learn, admissions of a gap, or facts about the company.
Shape: {"unsupported":[{"n":1,"detail":"the unsupported words, copied from the sentence"}]}`, [block("CV", cvText(cv)), block("SENTENCES", lines.map((l, i) => `${i + 1}. ${l}`).join("\n"))].join("\n\n"), 3000);
  return (Array.isArray(seen?.unsupported) ? seen.unsupported : []).flatMap((u: any) => { const line = lines[Number(u?.n) - 1]; return line && !GAP.test(line) ? [{ line, detail: String(u?.detail ?? "").trim().slice(0, 80) }] : []; });
}
const SENTENCE = /(?<=[.!?])\s+|\n+/;

/** Takes unsupported sentences out of the draft, and says so. */
export function strike(kit: Kit, cv: Cv, found: Found[]) {
  const cut = (t: string, line: string, detail = "") => t.replace(line, () => (detail ? clip(line, detail) : "")).replace(/[ \t]{2,}/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  for (const { line, detail } of found) {
    const why = detail && line.includes(detail) ? detail : line.slice(0, 70);
    if (kit.summary.includes(line) && kit.summary !== cv.summary) { kit.summary = cv.summary || cut(kit.summary, line); kit.checks.push(`We kept your own profile, because the rewrite said “${why}”.`); }
    kit.bullets.forEach((r, i) => r.forEach((b, k) => { const own = cv.roles[i].bullets[k]; if (b !== own && b.includes(line)) { r[k] = own; kit.checks.push(`We kept your wording for “${own.slice(0, 60)}”, because the rewrite said “${why}”.`); } }));
    if (kit.letter.includes(line)) { kit.letter = cut(kit.letter, line, detail); kit.checks.push(`We took “${why}” out of your cover letter, because your CV doesn’t show it.`); }
    for (const a of kit.answers) if (!a.yours && a.text.includes(line)) { a.text = cut(a.text, line, detail); if (!a.text) a.yours = true; kit.checks.push(`We took “${why}” out of your answer to “${a.label.slice(0, 50)}”, because your CV doesn’t show it.`); }
  }
}

const PAST = new Set("wrote led built ran made grew won kept taught sold set cut held oversaw took gave brought drove began sent spoke met found rebuilt rewrote chose dealt got went did was were had".split(" "));
const past = (t: string) => { const w = squash(t).split(" ").find((x) => !x.endsWith("ly")) ?? ""; return /ed$/.test(w) || PAST.has(w); };

/** "Answered 55 tickets" becomes "I answered 55 tickets", and one long block becomes two paragraphs. */
export function tidyLetter(letter: string): string {
  let t = letter.trim();
  const first = t.split(/\s/)[0] ?? "";
  if (/^\p{Lu}\p{Ll}+$/u.test(first) && past(first)) t = "I " + first.toLowerCase() + t.slice(first.length);
  const lines = t.split(/(?<=[.!?])\s+/);
  return !t.includes("\n") && lines.length >= 4 ? lines.slice(0, 2).join(" ") + "\n\n" + lines.slice(2).join(" ") : t;
}

/** Checks the draft against the CV and puts the person's own words back wherever it strayed. */
export function guard(out: any, cv: Cv, job: Job, verdict: Verdict | null, answers: Answer[], open: Question[]): Kit {
  const source = cvText(cv) + "\n" + cv.name + "\n" + cv.place;
  const checks: string[] = [];
  const text = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s*—\s*/g, ", ").replace(/[\u2010\u2011]/g, "-").replace(/\u202f/g, " ").trim().slice(0, max) : "");
  const own = (v: string, fallback: string, what: string) => {
    if (!v) return fallback;
    const bad = invented(v, source);
    if (!bad.length) return v;
    checks.push(`We kept your own ${what}, because the rewrite added “${bad[0]}”, which isn’t in your CV.`);
    return fallback;
  };
  const headline = own(text(out?.headline, 160), cv.headline, "headline");
  const summary = own(text(out?.summary, 900), cv.summary, "summary");
  const mine = new Map(cv.skills.map((k) => [squash(k), k]));
  const lead = (Array.isArray(out?.skills) ? out.skills : []).map((k: any) => mine.get(squash(String(k)))).filter(Boolean) as string[];
  const skills = [...new Set([...lead, ...cv.skills])];
  const bullets = cv.roles.map((r) => [...r.bullets]);
  for (const b of Array.isArray(out?.bullets) ? out.bullets : []) {
    const [i, k] = String(b?.id ?? "").split(".").map(Number);
    const was = bullets[i]?.[k], now = text(b?.text, 500);
    if (!was || !now || squash(was) === squash(now)) continue;
    // Figures must come from this very line, so results can't move between jobs.
    const lost = numbers(was).some((n) => !numbers(now).includes(n)), moved = numbers(now).some((n) => !numbers(was).includes(n));
    if (lost || moved || invented(now, source).length) { checks.push(`We kept your wording for “${was.slice(0, 60)}${was.length > 60 ? "…" : ""}”, because the rewrite changed the facts.`); continue; }
    if (past(was) !== past(now)) continue; // keep the tense: a finished job stays in the past, a current one in the present
    if (boasts(now, source, false).length) continue; // a new result nobody mentioned
    bullets[i][k] = now;
  }
  const known = source + "\n" + job.body + "\n" + job.title + "\n" + job.company + "\n" + job.location;
  const letter = text(out?.letter, 2600);
  const oddLetter = invented(letter, known);
  if (oddLetter.length) checks.push(`Check these in your cover letter, since they aren’t in your CV or the job post: ${oddLetter.slice(0, 5).join(", ")}.`);
  // A figure that is only in the job post must not read as the person's own result.
  const theirs = numbers(letter).filter((n) => !numbers(source).includes(n) && !oddLetter.includes(n));
  if (theirs.length) checks.push(`Your cover letter uses ${theirs.join(", ")} from the job post. Make sure it reads as theirs, not yours.`);
  for (const a of Array.isArray(out?.answers) ? out.answers : []) {
    const q = open[Number(a?.n) - 1], slot = q && answers.find((x) => x.label === q.label), t = text(a?.text, 1200);
    if (!slot || !t) continue;
    slot.text = t; slot.yours = false;
    const bad = [...new Set([...invented(t, known), ...borrowed(t, source, job)])];
    if (bad.length) checks.push(`Check your answer to “${q.label.slice(0, 50)}”: ${bad.slice(0, 3).join(", ")} isn’t in your CV.`);
  }
  const missing = (Array.isArray(out?.missing) ? out.missing : []).map((m: any) => text(m, 80)).filter(Boolean).slice(0, 5);
  return { headline, summary, skills, bullets, letter, answers, missing: missing.length ? missing : (verdict?.needs ?? []).filter((n) => n.met === "no").map((n) => n.need).slice(0, 5), checks };
}
