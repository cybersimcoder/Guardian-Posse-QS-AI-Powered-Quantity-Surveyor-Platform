import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const MEZA2629_HONESTY =
  "Technical, bounded, process-local synthetic host evidence only; not physical camera evidence, hardware-rooted provenance, a latency guarantee, certification, legal conclusion, compliance conclusion, or patentability determination." as const;
export const MEZA2629_GENESIS = "0".repeat(64);

export function canonicalJson(value: unknown): string {
  const normalise = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(normalise)
      : v && typeof v === "object"
        ? Object.fromEntries(
            Object.entries(v as Record<string, unknown>)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([key, item]) => [key, normalise(item)]),
          )
        : v;
  return JSON.stringify(normalise(value));
}

export const sha256 = (value: unknown): string =>
  createHash("sha256")
    .update(typeof value === "string" ? value : canonicalJson(value))
    .digest("hex");

export const MEZA2629_FILING_INPUTS = {
  "GP-MEZA-26": {
    applicationSourcePath: "patent-filing/applications/gp-meza-26-frame-window-integrity.md",
    applicationSha256: "9bec6a6d99c07517a8da1c05a9e57dc67879174d284e8834ae3175da21d76c9c",
    drawingSourcePath: "patent-filing/drawings/specs/gp-meza-26-frame-window-integrity.mjs",
    drawingSha256: "f7d2d36089cc747a7d8c088bbe15914cfebbb01a741d97fc2e8b4f76e19aa821",
    mechanismRevision: "frame-window-integrity/v1",
  },
  "GP-MEZA-27": {
    applicationSourcePath: "patent-filing/applications/gp-meza-27-low-latency-keyframe-recovery.md",
    applicationSha256: "f5aaac77c52f30151286e82671367d9e9c637b0ab85fd7db6f4b4cf858b62f9a",
    drawingSourcePath: "patent-filing/drawings/specs/gp-meza-27-low-latency-keyframe-recovery.mjs",
    drawingSha256: "a3dcabb54fbf75779f0d0f06e1efa420b369e9ecb1cb67e5a0e3ee75c42662e2",
    mechanismRevision: "latency-bounded-keyframe-recovery/v1",
  },
  "GP-MEZA-28": {
    applicationSourcePath: "patent-filing/applications/gp-meza-28-codec-evidence-decoder.md",
    applicationSha256: "4d22439d4ee6aa33ea7d1e261fa584a493d7c4da27529725d1f61b0d0f36a5ae",
    drawingSourcePath: "patent-filing/drawings/specs/gp-meza-28-codec-evidence-decoder.mjs",
    drawingSha256: "b09e56291efc692ed1c592c2cc24d46f29996f5056e56adc3568bdaff592069d",
    mechanismRevision: "resource-constrained-evidence-decoder/v1",
  },
  "GP-MEZA-29": {
    applicationSourcePath: "patent-filing/applications/gp-meza-29-outcome-knowledge-compiler.md",
    applicationSha256: "b8a491ba150abfa0f8ba8385ee83c43961e0dde713960a3e99a153a203392b68",
    drawingSourcePath: "patent-filing/drawings/specs/gp-meza-29-outcome-knowledge-compiler.mjs",
    drawingSha256: "e2558cfe8e9edea9fc64e86fea7f57c428d633b81a6c9c49d233c94582bdf46b",
    mechanismRevision: "outcome-knowledge-compiler/v1",
  },
} as const;

export type Meza2629Docket = keyof typeof MEZA2629_FILING_INPUTS;
export type MezaDecision = "ACCEPTED" | "DENIED" | "DEFERRED" | "DEGRADED" | "UNRESOLVED";

export const candidateBindingDigest = (docket: Meza2629Docket): string =>
  sha256({ docket, ...MEZA2629_FILING_INPUTS[docket] });

export const isDigest = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

export function verifyFilingBytes(
  docket: Meza2629Docket,
  workspaceRoot = resolve(process.cwd(), "../.."),
): {
  valid: boolean;
  application: { expected: string; actual: string; valid: boolean };
  drawing: { expected: string; actual: string; valid: boolean };
} {
  const filing = MEZA2629_FILING_INPUTS[docket];
  const application = createHash("sha256")
    .update(readFileSync(resolve(workspaceRoot, filing.applicationSourcePath)))
    .digest("hex");
  const drawing = createHash("sha256")
    .update(readFileSync(resolve(workspaceRoot, filing.drawingSourcePath)))
    .digest("hex");
  return {
    valid: application === filing.applicationSha256 && drawing === filing.drawingSha256,
    application: {
      expected: filing.applicationSha256,
      actual: application,
      valid: application === filing.applicationSha256,
    },
    drawing: {
      expected: filing.drawingSha256,
      actual: drawing,
      valid: drawing === filing.drawingSha256,
    },
  };
}

export type EvidenceEvent = {
  timestampMs: number;
  sequence: number;
  docket: string;
  decision: MezaDecision;
  inputDigest: string;
  artifactDigests: Record<string, string>;
  predecessorHash: string;
  references: readonly string[];
  eventHash: string;
  authTag: string;
};

export type EvidenceBundle = {
  schema: "gp-meza-26-29-evidence/v1" | "gp-meza-30-evidence/v1";
  docket: string;
  events: readonly EvidenceEvent[];
  retainedFromSequence: number;
  firstPredecessorHash: string;
  headHash: string;
  totalEmitted: number;
  expectedCount: number;
  bounded: true;
};

const PROCESS_EVIDENCE_KEY = randomBytes(32);

export class ProcessEvidenceLog {
  private events: EvidenceEvent[] = [];
  private next = 1;

  constructor(
    private readonly docket: string,
    private readonly clock = Date.now,
    private readonly limit = 256,
    private readonly schema: EvidenceBundle["schema"] = "gp-meza-26-29-evidence/v1",
  ) {
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error("evidence log limit must be positive");
    }
  }

  append(
    decision: MezaDecision,
    input: unknown,
    artifacts: Record<string, string>,
    references: string[] = [],
  ): EvidenceEvent {
    if (!Object.values(artifacts).every(isDigest)) {
      throw new Error("evidence artifacts require SHA-256 digests");
    }
    const predecessorHash = this.events.at(-1)?.eventHash ?? MEZA2629_GENESIS;
    const base = {
      timestampMs: this.clock(),
      sequence: this.next++,
      docket: this.docket,
      decision,
      inputDigest: sha256(input),
      artifactDigests: artifacts,
      predecessorHash,
      references: [...references].sort(),
    };
    const eventHash = sha256(base);
    const authTag = createHmac("sha256", PROCESS_EVIDENCE_KEY)
      .update(eventHash)
      .digest("hex");
    const event = { ...base, eventHash, authTag };
    this.events.push(event);
    if (this.events.length > this.limit) this.events.shift();
    return event;
  }

  bundle(): EvidenceBundle {
    return {
      schema: this.schema,
      docket: this.docket,
      events: structuredClone(this.events),
      retainedFromSequence: this.events[0]?.sequence ?? this.next,
      firstPredecessorHash: this.events[0]?.predecessorHash ?? MEZA2629_GENESIS,
      headHash: this.events.at(-1)?.eventHash ?? MEZA2629_GENESIS,
      totalEmitted: this.next - 1,
      expectedCount: this.events.length,
      bounded: true,
    };
  }
}

export function verifyEvidenceBundle(
  bundle: EvidenceBundle,
  anchor?: { headHash: string; count: number },
): { valid: boolean; reason: string } {
  if (
    ![
      "gp-meza-26-29-evidence/v1",
      "gp-meza-30-evidence/v1",
    ].includes(bundle.schema) ||
    !bundle.bounded ||
    bundle.events.length !== bundle.expectedCount ||
    !isDigest(bundle.headHash) ||
    !isDigest(bundle.firstPredecessorHash) ||
    !Number.isSafeInteger(bundle.totalEmitted) ||
    bundle.totalEmitted < bundle.events.length
  ) {
    return { valid: false, reason: "malformed or partial bundle" };
  }
  let predecessor = bundle.firstPredecessorHash;
  let previous = bundle.retainedFromSequence - 1;
  for (const event of bundle.events) {
    const { eventHash, authTag, ...base } = event;
    const expectedTag = createHmac("sha256", PROCESS_EVIDENCE_KEY)
      .update(eventHash)
      .digest("hex");
    const authMatches =
      isDigest(authTag) &&
      timingSafeEqual(Buffer.from(authTag, "hex"), Buffer.from(expectedTag, "hex"));
    if (
      event.docket !== bundle.docket ||
      event.sequence !== previous + 1 ||
      event.predecessorHash !== predecessor ||
      !Object.values(event.artifactDigests).every(isDigest) ||
      sha256(base) !== eventHash ||
      !isDigest(eventHash) ||
      !authMatches
    ) {
      return {
        valid: false,
        reason: "tamper, deletion, reorder, splice, docket, predecessor, or authentication failure",
      };
    }
    predecessor = eventHash;
    previous = event.sequence;
  }
  if (predecessor !== bundle.headHash) {
    return { valid: false, reason: "head mismatch" };
  }
  if (anchor && (anchor.headHash !== bundle.headHash || anchor.count !== bundle.expectedCount)) {
    return { valid: false, reason: "truncation or anchor mismatch" };
  }
  if (
    bundle.retainedFromSequence !==
      (bundle.events[0]?.sequence ?? bundle.totalEmitted + 1) ||
    bundle.totalEmitted !== (bundle.events.at(-1)?.sequence ?? 0)
  ) {
    return { valid: false, reason: "retention boundary mismatch" };
  }
  return { valid: true, reason: "intact bounded process-local evidence" };
}