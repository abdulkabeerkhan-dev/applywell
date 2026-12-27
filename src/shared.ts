export type Role = { title: string; company: string; place: string; start: string; end: string; bullets: string[] };
export type Cv = {
  name: string; email: string; phone: string; place: string; links: string[];
  headline: string; summary: string; skills: string[]; roles: Role[];
  education: { award: string; school: string; year: string }[];
  extras: string[];
};
export type Prefs = {
  country: string;          // where the person lives, ISO code
  alsoWorkIn: string[];     // other countries they may legally work in
  titles: string[];         // job titles to look for
  kinds: string[];          // full, contract, part
  pay: string;              // free text, used only on forms the person fills in
};
export type Job = {
  id: string; source: string; company: string; title: string; url: string; location: string;
  geo: string; salary: string; kind: string; tags: string; body: string; postedAt: number; expiresAt: number;
};
export type JobCard = Omit<Job, "body" | "tags">;
export type Open = "yes" | "no" | "unclear";
export type Need = { need: string; must: boolean; met: "yes" | "part" | "no"; proof: string };
export type Verdict = { open: Open; quote: string; needs: Need[]; line: string };
export type Match = { job: JobCard; score: number; verdict: Verdict; createdAt: number };
export type Answer = { label: string; required: boolean; options: string[]; text: string; yours: boolean };
export type Kit = {
  headline: string; summary: string; skills: string[]; bullets: string[][]; letter: string;
  answers: Answer[]; missing: string[]; checks: string[];
};
export type Status = "ready" | "applied" | "interview" | "offer" | "closed";
export type Application = {
  id: string; job: JobCard; status: Status; kit: Kit; notes: string;
  appliedAt: number | null; followUpAt: number | null; updatedAt: number;
};
export type Me = { cv: Cv | null; prefs: Prefs | null };
export const SOURCE_NAMES: Record<string, string> = { himalayas: "Himalayas", remoteok: "Remote OK", jobicy: "Jobicy" };
