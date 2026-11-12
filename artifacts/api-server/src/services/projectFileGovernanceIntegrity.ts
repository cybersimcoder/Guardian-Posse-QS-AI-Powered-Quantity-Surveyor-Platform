import { createHash } from "node:crypto";
export function canonicalPf(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalPf).join(",")}]`;
  if (typeof value === "object" && value) return `{${Object.keys(value).sort().map(key =>
    `${JSON.stringify(key)}:${canonicalPf((value as Record<string, unknown>)[key])}`).join(",")}}`;
  throw new Error("non_canonical_governance_value");
}
export const pfHash = (bytes: string | Buffer) => createHash("sha256").update(bytes).digest("hex");
export const PF_LIMITATIONS = [
  "User-initiated capture only. This register does not automatically observe every Guardian Posse app, project, file change or AI action.",
  "Direct source coverage is limited to selected, owner-authorized Guardian QS project metadata. Other projects are owner-registered records.",
  "File bytes are hashed by the server in memory and discarded. The owner must retain the original and resubmit it for later comparison. File names and metadata are retained.",
  "Register capture time is observation time. GP-generated and OTComply source provenance can be traced through retained source records and exact document digests; standalone uploads need source records. Creator, creation time, and AI involvement are established only where the source records them.",
  "Owner reviews are not independent assessments. Hash chains are unsigned, unanchored consistency checks, not proof against a privileged database rewrite.",
  "No CMMC catalog is needed. Records do not establish compliance, correctness, certification, model training consent or enforced AI execution policy.",
];
export function pfIdentity(asset: {
  id: string; kind: string; title: string; purpose: string; projectId: string | null;
  sourceKind: string; sourceId: number | null; createdAt: Date;
}) {
  return pfHash(canonicalPf({ assetId: asset.id, kind: asset.kind, title: asset.title, purpose: asset.purpose,
    projectId: asset.projectId, sourceKind: asset.sourceKind, sourceId: asset.sourceId, registeredAt: asset.createdAt.toISOString() }));
}
export function verifyPfEvidence(asset: Parameters<typeof pfIdentity>[0] & { ownerId: string },
  versions: Array<{ id: string; number: number; sha256: string; byteSize: number; basis: string; projectSnapshot: Record<string, unknown> | null; capturedAt: Date }>,
  events: Array<{ id: string; sequence: number; versionId: string; type: string; capturedAt: Date; previousHash: string; hash: string; preimage: Record<string, unknown> }>,
): boolean {
  try {
    if (!versions.length || events.length < versions.length) return false;
    const captures = new Set<string>();
    let previousHash = "GENESIS";
    let currentVersionId = "";
    for (const [i, event] of events.entries()) {
      const p = event.preimage;
      if (event.sequence !== i + 1 || event.previousHash !== previousHash || event.hash !== pfHash(canonicalPf(p)) ||
          p.schema !== "gp-pf-event/v1" || p.assetId !== asset.id || p.subjectHash !== pfHash(asset.ownerId) ||
          p.identityHash !== pfIdentity(asset) || p.previousHash !== previousHash || p.sequence !== event.sequence ||
          p.eventId !== event.id || p.versionId !== event.versionId || p.type !== event.type ||
          p.capturedAt !== event.capturedAt.toISOString()) return false;
      const version = versions.find(v => v.id === event.versionId);
      if (!version) return false;
      if (event.type === "capture") {
        if (captures.has(version.id) || p.sha256 !== version.sha256 || p.byteSize !== version.byteSize ||
            p.number !== version.number || version.number !== captures.size + 1 || p.basis !== version.basis ||
            version.capturedAt.toISOString() !== event.capturedAt.toISOString()) return false;
        captures.add(version.id);
        currentVersionId = version.id;
      } else if (version.id !== currentVersionId) return false;
      if (event.type === "owner_review" && (!["reviewed", "changes_requested"].includes(String(p.decision)) ||
          p.independentReview !== false || p.explicitAttestation !== true)) return false;
      if (event.type === "file_verification" && (asset.kind !== "file" || typeof p.match !== "boolean" ||
          typeof p.observedSha256 !== "string" || !/^[a-f0-9]{64}$/.test(p.observedSha256) ||
          !Number.isSafeInteger(p.observedByteSize) || Number(p.observedByteSize) < 0 ||
          p.match !== (p.observedSha256 === version.sha256 && p.observedByteSize === version.byteSize))) return false;
      if (!["capture", "owner_review", "file_verification"].includes(event.type)) return false;
      previousHash = event.hash;
    }
    return versions.every((v, i) => v.number === i + 1 && captures.has(v.id) && /^[a-f0-9]{64}$/.test(v.sha256) &&
      Number.isSafeInteger(v.byteSize) && v.byteSize >= 0 &&
      (asset.kind === "file" ? v.basis === "file_bytes" :
        asset.sourceKind === "qs_project" ? v.basis === "qs_project_metadata" : v.basis === "registered_project_metadata") &&
      (v.basis === "file_bytes" ? v.projectSnapshot === null :
        v.projectSnapshot !== null && pfHash(canonicalPf(v.projectSnapshot)) === v.sha256 &&
        Buffer.byteLength(canonicalPf(v.projectSnapshot)) === v.byteSize));
  } catch { return false; }
}
