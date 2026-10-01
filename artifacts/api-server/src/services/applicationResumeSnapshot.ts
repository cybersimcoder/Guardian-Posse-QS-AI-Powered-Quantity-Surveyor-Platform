import { createHash } from "node:crypto";

export type ApplicationResumeSnapshot = {
  version: 1;
  filename: string;
  parsed: Record<string, unknown>;
  extractedText: string | null;
  source: { type: "scout" | "primary"; id: string };
  retainedAt: string;
  sha256: string;
};

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map(key =>
      `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`
    ).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

function digest(value: unknown): string {
  return createHash("sha256").update(canonical(value)).digest("hex");
}

export function retainApplicationResume(
  application: { candidateEmail: string | null; candidateName: string | null },
  resume: { filename: string; parsed: unknown; extractedText: string | null },
  source: ApplicationResumeSnapshot["source"],
): ApplicationResumeSnapshot {
  if (!resume.parsed || typeof resume.parsed !== "object" || Array.isArray(resume.parsed)) {
    throw new Error("resume_not_parsed");
  }
  const parsed = resume.parsed as Record<string, unknown>;
  const email = (value: unknown) => typeof value === "string" ? value.trim().toLowerCase() : "";
  const name = (value: unknown) => email(value).replace(/\s+/g, " ");
  // Ownership is not candidate identity. A recruiter can own documents for
  // many people; require matching application identity before retaining one.
  if (application.candidateEmail) {
    if (!email(parsed.email) || email(application.candidateEmail) !== email(parsed.email)) {
      throw new Error("candidate_identity_mismatch");
    }
  } else if (!name(application.candidateName) || name(application.candidateName) !== name(parsed.fullName)) {
    throw new Error("candidate_identity_mismatch");
  }
  const payload = {
    version: 1 as const, filename: resume.filename, parsed,
    extractedText: resume.extractedText, source, retainedAt: new Date().toISOString(),
  };
  return { ...payload, sha256: digest(payload) };
}

export function readApplicationResume(value: unknown): ApplicationResumeSnapshot | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { sha256, ...payload } = value as ApplicationResumeSnapshot;
  if (payload.version !== 1 || !payload.parsed || typeof payload.parsed !== "object"
    || Array.isArray(payload.parsed) || typeof payload.filename !== "string"
    || !(payload.extractedText === null || typeof payload.extractedText === "string")
    || !payload.source || !["scout", "primary"].includes(payload.source.type)
    || typeof payload.source.id !== "string"
    || typeof payload.retainedAt !== "string" || !Number.isFinite(Date.parse(payload.retainedAt))
    || typeof sha256 !== "string" || sha256 !== digest(payload)) return null;
  return value as ApplicationResumeSnapshot;
}