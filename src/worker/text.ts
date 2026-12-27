const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", bull: "•", eacute: "é", pound: "£", euro: "€" };
export const decode = (s: string) =>
  s.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, e: string) => {
    if (e[0] !== "#") return ENTITIES[e.toLowerCase()] ?? all;
    const n = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : +e.slice(1);
    return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
  });
export function plain(html: string): string {
  let s = html;
  if (!/<[a-z]/i.test(s) && /&lt;/i.test(s)) s = decode(s); // Greenhouse sends escaped HTML
  s = s.replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<li[^>]*>/gi, "\n- ").replace(/<br\s*\/?>|<\/(p|div|ul|ol|h\d|li)>/gi, "\n").replace(/<[^>]+>/g, "");
  return decode(s).replace(/[ \t\u00a0]+/g, " ").replace(/ ?\n ?/g, "\n").replace(/-\s*\n+/g, "- ").replace(/\n{3,}/g, "\n\n").trim();
}
const WHERE = /\b(based in|located in|reside|residen(?:t|cy)|authoriz|authoris|right to work|eligible to work|visa|sponsor|citizen|time ?zones?|overlap|anywhere|worldwide|globally|countries|country|hire in|open to candidates|must be in|only (?:in|within|from)|remote (?:in|within|from|across))\b/i;
/** Keeps the lines about where you can work from even when the posting is long. */
export function condense(text: string, max = 7000): string {
  if (text.length <= max) return text;
  const tail = text.slice(max).split(/\n|(?<=[.!?]) /).filter((l) => (WHERE.test(l) || /ChatGPT|AI[- ]generated|own words/i.test(l)) && l.length < 500).join("\n").slice(0, 1500);
  return text.slice(0, max) + (tail ? "\n\nFrom later in the posting:\n" + tail : "");
}
/** What the scorer reads: opening, then requirements, then every line on location. */
export function digest(text: string, max = 2900): string {
  if (text.length <= max) return text;
  const at = text.search(/\n[^\n]{0,60}(requirements|qualifications|you have|you bring|you are|you'll need|you’ll need|what we.{0,15}looking for|about you|who you are|must have|experience)[^\n]{0,40}\n/i);
  const where = text.split(/\n|(?<=[.!?]) /).filter((l) => WHERE.test(l) && l.length < 400).join("\n").slice(0, 700);
  const body = at > 500 ? text.slice(0, 500) + "\n[...]" + text.slice(at, at + max - 1300) : text.slice(0, max - 750);
  return body + (where ? "\n[Lines about location]\n" + where : "");
}
export const squash = (s: string) => s.toLowerCase().normalize("NFKC").replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}+#.%]+/gu, " ").replace(/\.(?=\s|$)/g, "").trim();
export const https = (u: unknown) => (typeof u === "string" && /^https:\/\/[^\s"<>]+$/i.test(u) ? u : "");
