import crypto from "node:crypto";
import { CMMC_L2_CONTROLS } from "../routes/sc-cmmc-l2.js";
import type { CmmcDocumentationInput } from "@workspace/api-zod";

export type EvidenceRecord = {
  id: string; originalFilename: string; sha256: string; sizeBytes: number;
  sourceType: string; createdAt: Date; updatedAt: Date;
};
export type EvidenceMapping = {
  artifactId: string; controlId: string; state: string; reviewedBy: string | null;
  reviewedAt: Date | null; framework: string;
};
export const canonical = (value: unknown): string => {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.keys(value).sort().map(key =>
    `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
};
export const hash = (value: string) => crypto.createHash("sha256").update(value).digest("hex");
export class DocumentationError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const controls = new Set(CMMC_L2_CONTROLS.map(c => c.id));
const ensure = (condition: unknown, message: string) => {
  if (!condition) throw new DocumentationError(422, message);
};

export function documentationSources(
  input: CmmcDocumentationInput, artifacts: EvidenceRecord[], links: EvidenceMapping[], owner: string,
) {
  ensure(controls.size === 110 && new Set(CMMC_L2_CONTROLS.map(c => c.domain)).size === 14, "CMMC baseline incomplete");
  ensure([input.organization, input.system, input.boundary, input.classification].every(v => v.trim()),
    "Organization, system, boundary and classification must be supplied");
  ensure(input.evidenceArtifactIds.length === new Set(input.evidenceArtifactIds).size, "Duplicate evidence selection");
  ensure(artifacts.length === input.evidenceArtifactIds.length &&
    artifacts.every(a => input.evidenceArtifactIds.includes(a.id)), "Selected evidence is missing or outside this owner");
  ensure(artifacts.every(a => /^[a-f0-9]{64}$/.test(a.sha256) && a.sizeBytes > 0), "Retained evidence requires a SHA-256 and positive byte size");
  const selected = new Set(input.evidenceArtifactIds);
  const reviewed = links.filter(l => selected.has(l.artifactId) && l.framework === "cmmc-l2" &&
    l.state === "accepted" && l.reviewedBy?.trim() && l.reviewedAt && controls.has(l.controlId));
  for (const item of input.implementations ?? [])
    ensure(controls.has(item.controlId) && item.narrative.trim(), "Invalid implementation narrative");
  ensure(new Set((input.implementations ?? []).map(i => i.controlId)).size === (input.implementations ?? []).length,
    "Duplicate implementation narratives");
  for (const finding of input.findings ?? []) {
    ensure(input.attestFindingsReviewed === true, "Explicit human attestation required for confirmed findings");
    ensure(controls.has(finding.controlId) && finding.weakness.trim() && finding.correctiveAction.trim() &&
      finding.responsibleOwner.trim(), "Invalid confirmed finding");
    const date = new Date(finding.targetDate);
    ensure(Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === finding.targetDate, "Invalid finding target date");
    ensure(finding.evidenceArtifactIds.length && finding.evidenceArtifactIds.every(id =>
      selected.has(id) && reviewed.some(l => l.artifactId === id && l.controlId === finding.controlId)),
    "Each finding requires a reviewed mapping from selected evidence to its practice");
  }
  const ordered = [...artifacts].sort((a, b) => a.id.localeCompare(b.id));
  // No names, narratives, organization, users, paths, raw documents or credentials leave in this projection.
  const packet = {
    schema: "gp.cmmc.zo-review-packet.v1", baseline: "CMMC Level 2 / NIST SP 800-171 Rev. 2",
    ownerBinding: hash(`gp/cmmc/document-owner/v1\0${owner}`),
    evidence: ordered.map(a => ({
      artifactId: a.id, sha256: a.sha256, sizeBytes: a.sizeBytes, updatedAt: a.updatedAt.toISOString(),
      reviewedMappings: reviewed.filter(l => l.artifactId === a.id)
        .map(l => ({ controlId: l.controlId, reviewedAt: l.reviewedAt!.toISOString(),
          reviewBindingSha256: hash(canonical({ controlId: l.controlId, reviewedBy: l.reviewedBy,
            reviewedAt: l.reviewedAt!.toISOString() })) }))
        .sort((a, b) => a.controlId.localeCompare(b.controlId)),
    })),
    instructions: "Return JSON {packetSha256,recommendations:[{controlId,text}]}. Draft review questions and suggestions only. Do not assert implementation, assessment, approval, certification or device authority.",
    authority: "METADATA_ONLY_NO_ACTIONS_NO_COMPLIANCE_DETERMINATION",
  };
  const packetSha256 = hash(canonical(packet));
  if (input.zoContribution) {
    if (input.zoContribution.packetSha256 !== packetSha256)
      throw new DocumentationError(409, "Zo return does not match the current owner-bound evidence packet; prepare a fresh packet");
    ensure(input.zoContribution.recommendations.every(r => controls.has(r.controlId) && r.text.trim()),
      "Invalid Zo practice recommendation");
  }
  return { packet, packetSha256, ordered, reviewed };
}

export function compileCmmcDocuments(
  input: CmmcDocumentationInput, source: ReturnType<typeof documentationSources>, capturedAt: string,
) {
  ensure((input.implementations ?? []).some(i => source.reviewed.some(l => l.controlId === i.controlId)),
    "At least one owner-authored implementation narrative with a reviewed CMMC evidence mapping is required; this workflow does not save empty SSP templates");
  const evidenceIndex = {
    schema: "gp.cmmc.evidence-index.v1", generatedAt: capturedAt,
    packetSha256: source.packetSha256,
    verification: "Retained owner-scoped record hashes; artifact bytes were not re-read by this compiler. Mapping review is not a control determination.",
    artifacts: source.ordered.map(a => ({
      artifactId: a.id, name: a.originalFilename, sha256: a.sha256, bytes: a.sizeBytes,
      sourceType: a.sourceType, retainedAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString(),
      reviewedMappings: source.reviewed.filter(l => l.artifactId === a.id).map(l => ({
        controlId: l.controlId, reviewedBy: l.reviewedBy!, reviewedAt: l.reviewedAt!.toISOString(),
      })).sort((a, b) => a.controlId.localeCompare(b.controlId)),
    })),
  };
  const evidenceIndexJson = canonical(evidenceIndex);
  const practices = CMMC_L2_CONTROLS.map(c => ({
    controlId: c.id, family: c.domain, title: c.title, assessmentStatus: "NOT_ASSESSED",
    implementationNarrative: input.implementations?.find(i => i.controlId === c.id)?.narrative ??
      "NOT_DOCUMENTED — an owner-authored implementation narrative is still required.",
    evidenceArtifactIds: source.reviewed.filter(l => l.controlId === c.id).map(l => l.artifactId).sort(),
    zoSuggestions: input.zoContribution?.recommendations.filter(r => r.controlId === c.id).map(r => r.text) ?? [],
  }));
  const common = {
    documentLayout: "cmmc-collaboration-v1", collaborationVersion: 1,
    organization: input.organization, system: input.system, boundary: input.boundary,
    classification: input.classification, frameworks: ["CMMC L2"], generatedAt: capturedAt,
    approvalState: "DRAFT", explicitHumanAttestation: false,
    limitations: [
      "Draft documentation, not an assessment, authorization, certification or adopted policy.",
      "All 110 practices remain NOT_ASSESSED; evidence mappings and operator narratives do not establish MET.",
      "Hub-local deterministic compilation; no external model invocation or raw-evidence transfer.",
      "Retained evidence records are referenced; this compiler does not re-verify source file bytes or signatures.",
      "POA&M entries are operator-attested findings, not independently verified assessor determinations.",
    ],
    zo: {
      status: input.zoContribution ? "OPERATOR_IMPORTED_ZO_DRAFT" : "NOT_CONNECTED",
      providerIdentityVerified: false, packetSha256: source.packetSha256,
      recommendations: input.zoContribution?.recommendations ?? [],
    },
    findingsAttestation: {
      acknowledged: input.attestFindingsReviewed === true,
      source: "Owner-bound local installation-operator request; human identity is not independently verified",
      recordedAt: capturedAt,
    },
    evidenceIndexJson, evidenceIndexSha256: hash(evidenceIndexJson),
  };
  const findings = (input.findings ?? []).map((f, i) => ({
    ...f, id: `POAM-${String(i + 1).padStart(3, "0")}`, status: "OPEN",
    provenance: "Explicitly attested by the local operator; independent assessment not asserted",
  }));
  return (["SSP", "POA&M"] as const).map(reportType => {
    const snapshot = {
      ...common, reportType, title: `CMMC Level 2 ${reportType} — ${input.system}`,
      practices: reportType === "SSP" ? practices : [], findings: reportType === "POA&M" ? findings : [],
      noConfirmedFindings: findings.length === 0,
    };
    return {
      title: snapshot.title, reportType, snapshot, documentInput: snapshot,
      findings: snapshot.findings,
      evidenceReferences: evidenceIndex.artifacts,
    };
  });
}

const escape = (s: unknown) => String(s ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
export function renderCmmcDocument(snapshot: Record<string, unknown>): string {
  const list = (values: unknown[]) => `<ul>${values.map(v => `<li>${escape(v)}</li>`).join("")}</ul>`;
  const practices = (snapshot.practices ?? []) as Record<string, unknown>[];
  const findings = (snapshot.findings ?? []) as Record<string, unknown>[];
  const index = JSON.parse(String(snapshot.evidenceIndexJson)) as { artifacts: Record<string, unknown>[] };
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(snapshot.title)}</title><style>body{font:11pt Arial,sans-serif;color:#172033;line-height:1.5}main{max-width:8in;margin:auto;padding:.5in}h1,h2{color:#10243e}section{break-inside:avoid;border-top:1px solid #cbd5e1;margin-top:1rem}code{overflow-wrap:anywhere}p{white-space:pre-wrap}@media print{main{padding:0}}</style></head><body><main>
<h1>${escape(snapshot.title)}</h1><p><strong>DRAFT — HUMAN REVIEW REQUIRED</strong></p>
<p>Organization: ${escape(snapshot.organization)}<br>System: ${escape(snapshot.system)}<br>Boundary: ${escape(snapshot.boundary)}<br>Handling: ${escape(snapshot.classification)}<br>Generated: ${escape(snapshot.generatedAt)}</p>
<h2>Scope and limitations</h2>${list(snapshot.limitations as string[])}
${snapshot.reportType === "SSP" ? `<h2>110-practice implementation record</h2>${practices.map(p => `<section><h3>${escape(p.controlId)} — ${escape(p.title)}</h3><p>Status: NOT_ASSESSED</p><p>${escape(p.implementationNarrative)}</p><p>Reviewed evidence mappings: ${escape((p.evidenceArtifactIds as string[]).join(", ") || "NONE — evidence gap")}</p><h4>Zo drafting suggestions (not evidence)</h4>${list(p.zoSuggestions as string[])}</section>`).join("")}` :
`<h2>Plan of Action and Milestones</h2>${findings.length ? findings.map(f => `<section><h3>${escape(f.id)} — ${escape(f.controlId)}</h3><p>Weakness: ${escape(f.weakness)}</p><p>Corrective action: ${escape(f.correctiveAction)}</p><p>Owner: ${escape(f.responsibleOwner)}; target: ${escape(f.targetDate)}; status: OPEN</p><p>Evidence: ${escape((f.evidenceArtifactIds as string[]).join(", "))}</p><p>${escape(f.provenance)}</p></section>`).join("") : "<p>No confirmed deficiencies were supplied. Unassessed practices are not automatically weaknesses.</p>"}`}
<h2>Retained evidence index</h2><p>Index SHA-256: <code>${escape(snapshot.evidenceIndexSha256)}</code></p>
${index.artifacts.map(a => `<section><h3>${escape(a.name)}</h3><p>ID: ${escape(a.artifactId)}<br>SHA-256: <code>${escape(a.sha256)}</code><br>Bytes: ${escape(a.bytes)}; source: ${escape(a.sourceType)}; retained: ${escape(a.retainedAt)}</p></section>`).join("")}
<h2>Zo contribution provenance</h2><p>${escape((snapshot.zo as Record<string, unknown>).status)}. Provider identity is not cryptographically verified. Suggestions never grant approval or device authority.</p>
</main></body></html>`;
}
