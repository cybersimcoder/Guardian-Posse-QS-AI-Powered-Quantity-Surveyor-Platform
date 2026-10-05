import {
  getScout, listAccomplishments, listQualifications, listQuestions,
  type Scout, type Accomplishment, type Qualification, type InterviewQuestion,
} from "./api";

export type ScoutSnapshot = {
  scout: Scout;
  accomplishments: Accomplishment[];
  qualifications: Qualification[];
  questions: { qualificationId: number; questions: InterviewQuestion[] }[];
  capturedAt: string;
};

export async function loadScoutSnapshot(id: number): Promise<ScoutSnapshot> {
  const [scout, accomplishments, qualifications] = await Promise.all([
    getScout(id), listAccomplishments(id), listQualifications(id),
  ]);
  const questions = await Promise.all(qualifications.qualifications.map(async q => ({
    qualificationId: q.id, questions: (await listQuestions(q.id)).questions,
  })));
  return { scout: scout.sequence, accomplishments: accomplishments.accomplishments,
    qualifications: qualifications.qualifications, questions, capturedAt: new Date().toISOString() };
}

export function escapePresentationText(value: unknown): string {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]!));
}

export function scoutSnapshotText(snapshot: ScoutSnapshot): string {
  const { scout, accomplishments, qualifications, questions, capturedAt } = snapshot;
  const lines = [
    `SCOUT SNAPSHOT — ${scout.name}`, `Scout ID: ${scout.id}`, `Role: ${scout.roleTitle}`,
    `Captured: ${capturedAt}`, "", "BRIEF", scout.brief || "Not recorded",
    "", "REQUIREMENTS", scout.requirements || "Not recorded", "", "PERFORMANCE DESCRIPTION",
  ];
  const pd = scout.performanceDescriptionJson;
  if (pd) {
    for (const [section, values] of Object.entries(pd)) {
      lines.push(section);
      if (values && typeof values === "object") {
        for (const [key, value] of Object.entries(values)) lines.push(`  ${key}: ${value || "Not recorded"}`);
      }
    }
  } else lines.push("Not recorded");
  lines.push("", "ACCOMPLISHMENTS");
  if (!accomplishments.length) lines.push("None recorded");
  for (const a of accomplishments) {
    lines.push(`${a.name} — time allocation: ${a.timePct == null ? "not recorded" : `${a.timePct}%`}`,
      `Criteria: ${a.criteriaCategoriesJson.join(", ") || "Not recorded"}`, a.criteriaText || "");
  }
  lines.push("", "QUALIFICATIONS AND INTERVIEW BANK");
  if (!qualifications.length) lines.push("None recorded");
  for (const q of qualifications) {
    lines.push(`${q.kind.toUpperCase()}: ${q.outputNoun} — weight ${q.weight}`,
      `Proficiency: ${q.proficiency || "Not recorded"}; BEM cell: ${q.bemCell || "Not recorded"}`,
      `Signal: ${q.signalPattern || "Not recorded"}`);
    const bank = questions.find(g => g.qualificationId === q.id)?.questions ?? [];
    if (!bank.length) lines.push("Interview questions: none recorded");
    for (const question of bank) {
      lines.push(`Question: ${question.prompt}`);
      for (const anchor of question.ratingAnchorsJson ?? []) lines.push(`  Rating ${anchor.score}: ${anchor.anchor}`);
    }
  }
  lines.push("", "Saved role-design snapshot only. Unsaved form edits, candidate resumes and contact details are not included.",
    "Criteria and weights are recruiter inputs, not a hiring decision or compliance determination.");
  return lines.join("\n");
}

export function scoutPrintHtml(snapshot: ScoutSnapshot): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapePresentationText(snapshot.scout.name)} — Scout</title>
<style>body{font:14px/1.6 system-ui,sans-serif;color:#172331;max-width:900px;margin:32px auto;padding:0 24px}
h1{font-size:24px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit}button{padding:10px 16px}
@media print{button{display:none}body{margin:0;padding:0}@page{margin:18mm}}</style></head>
<body><h1>Kojie Talent Scout</h1><button type="button" id="print">Print / Save as PDF</button>
<pre>${escapePresentationText(scoutSnapshotText(snapshot))}</pre>
<script>document.getElementById('print').onclick=function(){window.print()}</script></body></html>`;
}