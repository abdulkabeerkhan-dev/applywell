import type { Application, Cv, Kit } from "../shared.ts";
import { download, fileName } from "./lib.ts";

/** One column, real headings, no tables: what applicant tracking systems read reliably. */
export async function cvDocx(cv: Cv, kit: Kit, company: string) {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, TabStopType } = await import("docx");
  const p = (text: string, o: any = {}) => new Paragraph({ spacing: { after: 80 }, ...o, children: [new TextRun({ text, ...(o.run ?? {}) })] });
  const h = (text: string) => new Paragraph({ text, heading: HeadingLevel.HEADING_2, spacing: { before: 240, after: 80 } });
  const doc = new Document({
    creator: cv.name, title: `${cv.name} CV`,
    styles: { default: { document: { run: { font: "Calibri", size: 21 } }, heading1: { run: { font: "Calibri", size: 36, bold: true, color: "000000" } }, heading2: { run: { font: "Calibri", size: 24, bold: true, color: "000000" } } } },
    sections: [{ properties: { page: { size: { width: 11906, height: 16838 }, margin: { top: 1000, bottom: 1000, left: 1080, right: 1080 } } }, children: [
      new Paragraph({ text: cv.name, heading: HeadingLevel.HEADING_1, spacing: { after: 40 } }), p(kit.headline, { run: { size: 24 } }),
      p([cv.place, cv.phone, cv.email, ...cv.links].filter(Boolean).join("  |  ")),
      ...(kit.summary ? [h("Profile"), p(kit.summary)] : []), ...(kit.skills.length ? [h("Skills"), p(kit.skills.join(", "))] : []),
      ...(cv.roles.length ? [h("Experience")] : []),
      ...cv.roles.flatMap((r, i) => [
        new Paragraph({ keepNext: true, spacing: { before: 140, after: 40 }, tabStops: [{ type: TabStopType.RIGHT, position: 9740 }], children: [new TextRun({ text: [r.title, r.company].filter(Boolean).join(", "), bold: true }), new TextRun({ text: "\t" + [r.start, r.end].filter(Boolean).join(" to ") })] }),
        ...(kit.bullets[i] ?? r.bullets).filter(Boolean).map((b) => p(b, { bullet: { level: 0 }, spacing: { after: 40 } })),
      ]),
      ...(cv.education.length ? [h("Education"), ...cv.education.map((e) => p([e.award, e.school, e.year].filter(Boolean).join(", ")))] : []),
      ...(cv.extras.length ? [h("More"), ...cv.extras.map((e) => p(e))] : []),
    ] }],
  });
  download(await Packer.toBlob(doc), fileName(cv.name, "CV", company) + ".docx");
}
export async function letterDocx(cv: Cv, letter: string, company: string) {
  const { Document, Packer, Paragraph, TextRun } = await import("docx");
  const doc = new Document({ creator: cv.name, styles: { default: { document: { run: { font: "Calibri", size: 22 } } } }, sections: [{ children: letter.split(/\n+/).map((t) => new Paragraph({ spacing: { after: 200 }, children: [new TextRun(t)] })) }] });
  download(await Packer.toBlob(doc), fileName(cv.name, "Cover letter", company) + ".docx");
}
export function csv(apps: Application[]) {
  // A leading = + - @ would run as a formula in Excel.
  const q = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
  const d = (t: number | null) => (t ? new Date(t).toISOString().slice(0, 10) : "");
  const rows = [["Role", "Company", "Status", "Applied", "Follow up", "Pay", "Location", "Link", "Notes"], ...apps.map((a) => [a.job.title, a.job.company, a.status, d(a.appliedAt), d(a.followUpAt), a.job.salary, a.job.location, a.job.url, a.notes])];
  download(new Blob(["\ufeff" + rows.map((r) => r.map(q).join(",")).join("\r\n")], { type: "text/csv" }), "Applywell applications.csv");
}
