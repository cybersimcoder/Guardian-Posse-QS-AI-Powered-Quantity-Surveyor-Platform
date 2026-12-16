type Artifact = {
  id: string | number;
  projectId: string | number | null;
  filename: string;
  sha256: string;
  sourceType: string;
  collectedAt: string;
  links: { controlId: string; state: string; reviewedAt: string | null }[];
};

const text = (value: unknown) => String(value ?? "unknown").replace(/[\r\n\t<>`|]/g, " ");

/** A readable inventory of retained records, not an SSP or control assessment. */
export function cmmcInventoryDraft(projectId: string, projectName: string, artifacts: Artifact[], generatedAt: string) {
  if (!/^[1-9][0-9]*$/.test(projectId)) throw new Error("Select an authorized project first.");
  if (artifacts.some(a => String(a.projectId) !== projectId)) {
    throw new Error("Cross-project evidence returned; document generation blocked.");
  }
  const mapped = new Set(artifacts.flatMap(a => a.links.filter(l => l.state !== "rejected").map(l => l.controlId)));
  return [
    "# CMMC evidence inventory — DRAFT",
    "Schema: gp.cmmc.collection-inventory.v1",
    `Project: ${text(projectName)} (${projectId})`,
    `Generated: ${text(generatedAt)}`,
    "",
    "Assessment status: NOT ASSESSED. This document makes no MET, certification or readiness determination.",
    "Baseline: CMMC Level 2 / NIST SP 800-171 Revision 2, 110 requirements.",
    `Retained artifacts returned for this project: ${artifacts.length}. Practices with candidate/reviewed mappings: ${mapped.size}.`,
    "Accepted mappings are reviewed associations, not proof that a whole requirement is satisfied.",
    "Hashes below are retained metadata; this export does not re-read artifact bytes or verify device signatures.",
    "API-host observations do not establish the state of a remote Mac, Pi, encoder or decoder.",
    "",
    ...(artifacts.length ? artifacts.map(a => [
      `## ${text(a.filename)}`, `Artifact: ${text(a.id)}`, `Source: ${text(a.sourceType)}`,
      `Collected: ${text(a.collectedAt)}`, `Retained SHA-256: ${text(a.sha256)}`,
      ...a.links.map(l => `- ${text(l.controlId)}: mapping ${text(l.state)}; reviewed at ${text(l.reviewedAt)}`),
      "",
    ].join("\n")) : ["No retained evidence records were returned. No implementation or assessment conclusion can be drawn."]),
    "## Required next work",
    "Review source authenticity, exact system boundary, freshness and sufficiency for each objective.",
    "Collect missing operating evidence and obtain independent review. Do not use a generated narrative as a substitute.",
    "",
  ].join("\n");
}
