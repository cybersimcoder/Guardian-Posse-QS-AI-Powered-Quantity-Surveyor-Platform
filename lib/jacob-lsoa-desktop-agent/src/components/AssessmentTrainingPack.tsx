import { assessmentCurriculumStatus, buildLevel1GapWorksheet, REQUIRED_ASSESSMENT_MODULES } from "@/lib/subject-grounding";

export default function AssessmentTrainingPack() {
  const pack = assessmentCurriculumStatus();
  const download = () => {
    const url = URL.createObjectURL(new Blob([JSON.stringify(buildLevel1GapWorksheet(), null, 2)], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url; anchor.download = "jacob-level1-gap-worksheet.json"; anchor.click();
    URL.revokeObjectURL(url);
  };
  return <section aria-label="Required Jacob assessment training" className="relative z-10 shrink-0 max-h-[35vh] overflow-y-auto border-b border-border bg-card/60 p-4 space-y-3" data-testid="assessment-training-pack">
    <h2 className="text-sm font-semibold">Required: CMMC Level 1 &amp; AI governance</h2>
    <p className="text-xs text-muted-foreground">
      {pack.version} · {pack.safeguards} safeguards · {pack.nistMappings} NIST mappings · {pack.objectives} objective statements.
      Mandatory guidance is included automatically for relevant questions.
    </p>
    <p className="text-xs text-amber-300" role="status">Preparation only—not model training or a qualified full-assessment capability.</p>
    <details className="text-xs">
      <summary className="cursor-pointer font-medium">Read the eight required lessons</summary>
      <ol className="mt-3 space-y-3">{REQUIRED_ASSESSMENT_MODULES.map(m => <li key={m.id}><h3 className="font-semibold">{m.title}</h3><p className="mt-1 text-muted-foreground">{m.lesson}</p></li>)}</ol>
    </details>
    <p className="text-xs">Qualification still requires: {pack.blockers.join("; ")}.</p>
    <p className="text-xs">Level 1 does not permit assessment POA&amp;Ms. Internal remediation tracking does not grant conditional status.</p>
    <button type="button" onClick={download} className="text-xs underline underline-offset-4">Download blank Level 1 gap worksheet</button>
    <p className="text-xs text-muted-foreground">No customer records are included. Objective text is a publisher-text study transcription pending qualified review, not original-PDF custody.</p>
  </section>;
}
