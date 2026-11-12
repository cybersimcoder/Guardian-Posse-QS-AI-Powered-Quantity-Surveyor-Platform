import { canonical, hash, DocumentationError } from "./cmmcCollaborativeDocuments.js";

type Artifact = {
  id: string; ownerEmail: string; projectId: number | null; originalFilename: string;
  sha256: string; sizeBytes: number; sourceType: string; createdAt: Date; updatedAt: Date;
};
type Mapping = {
  artifactId: string; controlId: string; framework: string; state: string;
  reviewedBy: string | null; reviewedAt: Date | null;
};
export function captureCmmcInventory(projectId: number, owner: string, artifacts: Artifact[],
  mappings: Mapping[], capturedAt: string) {
  if (!Number.isSafeInteger(projectId) || projectId <= 0 || !owner.trim())
    throw new DocumentationError(422, "A verified owner and positive project ID are required");
  if (artifacts.length > 1000 || mappings.length > 10000)
    throw new DocumentationError(422, "Inventory exceeds the bounded snapshot limit; no partial document was saved");
  if (new Set(artifacts.map(a => a.id)).size !== artifacts.length ||
      artifacts.some(a => a.ownerEmail !== owner || a.projectId !== projectId ||
        !/^[a-f0-9]{64}$/.test(a.sha256) || !Number.isSafeInteger(a.sizeBytes) || a.sizeBytes < 0))
    throw new DocumentationError(422, "Invalid or out-of-scope retained evidence");
  const ids = new Set(artifacts.map(a => a.id));
  if (mappings.some(m => !ids.has(m.artifactId) || !["accepted", "suggested", "rejected"].includes(m.state)))
    throw new DocumentationError(422, "Invalid or out-of-scope evidence mapping");
  const index = {
    schema: "gp.cmmc.retained-inventory.v1", projectId, capturedAt,
    ownerBinding: hash(`gp/cmmc/inventory-owner/v1\0${owner}`),
    baseline: "CMMC Level 2 / NIST SP 800-171 Revision 2 — 110 requirements",
    scope: "Only this local document owner's retained artifacts for this project; not all project participants",
    artifacts: [...artifacts].sort((a, b) => a.id.localeCompare(b.id)).map(a => ({
      artifactId: a.id, filename: a.originalFilename, sha256: a.sha256,
      bytes: a.sizeBytes, sourceType: a.sourceType,
      retainedAt: a.createdAt.toISOString(), updatedAt: a.updatedAt.toISOString(),
      mappings: mappings.filter(m => m.artifactId === a.id).map(m => ({
        controlId: m.controlId, framework: m.framework, state: m.state,
        reviewedBy: m.reviewedBy, reviewedAt: m.reviewedAt?.toISOString() ?? null,
      })).sort((a, b) => canonical(a).localeCompare(canonical(b))),
    })),
  };
  const inventoryJson = canonical(index);
  return {
    documentLayout: "cmmc-inventory-v1", reportType: "Evidence Inventory",
    title: `CMMC evidence inventory — Project ${projectId}`,
    approvalState: "DRAFT", assessmentStatus: "NOT_ASSESSED", explicitHumanAttestation: false,
    generatedAt: capturedAt, inventoryJson, sourceSnapshotSha256: hash(inventoryJson),
    limitations: [
      "Draft collection inventory, not an SSP, assessment result, adopted policy or certification.",
      "Mapping acceptance is an association, not satisfaction of a requirement.",
      "Exact retained record metadata and review states were captured together. File bytes and device signatures were not re-verified.",
      "The snapshot checksum is not a signature or proof of authenticated device issuance.",
      "API-host evidence does not qualify a remote Mac or Pi. Missing evidence is not a failed-control finding.",
    ],
  };
}

const escape = (value: unknown) => String(value ?? "").replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Version-frozen renderer: new layouts need a new version, never a historical rewrite. */
export function renderCmmcInventory(snapshot: Record<string, unknown>): string {
  if (typeof snapshot.inventoryJson !== "string" ||
      hash(snapshot.inventoryJson) !== snapshot.sourceSnapshotSha256)
    throw new DocumentationError(409, "Retained inventory snapshot checksum mismatch");
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${escape(snapshot.title)}</title><style>body{font:11pt Arial,sans-serif;line-height:1.5;color:#172033}main{max-width:8in;margin:auto;padding:.5in}pre{white-space:pre-wrap;overflow-wrap:anywhere}@media print{main{padding:0}}</style></head><body><main><h1>${escape(snapshot.title)}</h1><p><strong>DRAFT — NOT ASSESSED — HUMAN REVIEW REQUIRED</strong></p><p>Generated: ${escape(snapshot.generatedAt)}</p><ul>${(snapshot.limitations as string[]).map(v => `<li>${escape(v)}</li>`).join("")}</ul><p>Retained source snapshot SHA-256: ${escape(snapshot.sourceSnapshotSha256)}</p><h2>Exact captured evidence index</h2><pre>${escape(snapshot.inventoryJson)}</pre></main></body></html>`;
}
