import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

export const MEZA5358_HONESTY =
  "Technical, bounded process-local host evidence only; not durable authorization, hardware-rooted provenance, certification, legal-compliance, patentability, timing, WCET, or plaintext/secret disclosure evidence." as const;
export const MEZA5358_GENESIS = "0".repeat(64);

export function canonicalJson(value: unknown): string {
  const normalise = (v: unknown): unknown => Array.isArray(v) ? v.map(normalise) :
    v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, normalise(x)])) : v;
  return JSON.stringify(normalise(value));
}
export const sha256 = (value: unknown): string =>
  createHash("sha256").update(typeof value === "string" ? value : canonicalJson(value)).digest("hex");

export const MEZA5358_FILING_INPUTS = {
  "GP-MEZA-53": { sourcePath: "patent-filing/applications/53-pegka-puf-entropy-gated-key-admission.md", sourceSha256: "008a24688ddf898a996f8056d9d71100a45b77cfc6f655c10c1f3cfe8b4a4d57", mechanismRevision: "pegka-entropy-admission/v1" },
  "GP-MEZA-54": { sourcePath: "patent-filing/applications/54-ggev-geodesic-gated-evolution-veto.md", sourceSha256: "d64cd527c23281972595e0ebad322eb1ada83cd2ed25f9f5ac544b2318f63697", mechanismRevision: "ggev-owner-partition/v1" },
  "GP-MEZA-55": { sourcePath: "patent-filing/applications/55-pceb-pcm-compliance-evidence-binding.md", sourceSha256: "9e38cb58f38f6dc57d2ff4b6f28a60ffa052bdc22561c1e93143894bf2e76202", mechanismRevision: "pceb-evidence-receipt/v1" },
  "GP-MEZA-56": { sourcePath: "patent-filing/applications/56-sovereign-codebook-sifting-chain.md", sourceSha256: "541145137c8b4ff5c101c1f941f49a9adad4b153c87e1bda380c54a9972c287b", mechanismRevision: "cbssd-governed-codebook/v1" },
  "GP-MEZA-57": { sourcePath: "patent-filing/applications/57-codeword-encryption-session-suite.md", sourceSha256: "70c369d43afd25f83723856ce4d6549c7383ae7d46857736a6a64dd4c39b4119", mechanismRevision: "cwesd-position-bound-session/v1" },
  "GP-MEZA-58": { sourcePath: "patent-filing/applications/58-nucleus-codec-attestation.md", sourceSha256: "d23698a31462954035f7c26a47c056096e18e2640b5e200717d48642c07e4cd2", mechanismRevision: "ncasd-nucleus-attestation/v1" },
} as const;
export type Meza5358Docket = keyof typeof MEZA5358_FILING_INPUTS;
export const candidateBindingDigest = (docket: Meza5358Docket) => sha256({ docket, ...MEZA5358_FILING_INPUTS[docket] });
export const isDigest = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);

export function verifyFilingBytes(
  docket: Meza5358Docket,
  workspaceRoot = resolve(process.cwd(), "../.."),
): { valid: boolean; expected: string; actual: string } {
  const filing = MEZA5358_FILING_INPUTS[docket];
  const actual = createHash("sha256")
    .update(readFileSync(resolve(workspaceRoot, filing.sourcePath)))
    .digest("hex");
  return {
    valid: actual === filing.sourceSha256,
    expected: filing.sourceSha256,
    actual,
  };
}

export type EvidenceEvent = {
  timestampMs: number; sequence: number; docket: Meza5358Docket; decision: string;
  inputDigest: string; artifactDigests: Record<string, string>; predecessorHash: string;
  references: readonly string[]; eventHash: string; authTag: string;
};
export type EvidenceBundle = {
  schema: "gp-meza-53-58-evidence/v1"; docket: Meza5358Docket; events: readonly EvidenceEvent[];
  retainedFromSequence: number; firstPredecessorHash: string; headHash: string;
  /** Count emitted by this process before this bounded export. */
  totalEmitted: number; expectedCount: number; bounded: true;
};

/** Per-docket, deliberately bounded process-local evidence stream. */
export class ProcessEvidenceLog {
  private events: EvidenceEvent[] = []; private next = 1;
  constructor(private readonly docket: Meza5358Docket, private readonly clock = Date.now, private readonly limit = 256) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error("evidence log limit must be positive");
  }
  append(decision: string, input: unknown, artifacts: Record<string, string>, references: string[] = []): EvidenceEvent {
    if (!Object.values(artifacts).every(isDigest)) throw new Error("evidence artifacts require SHA-256 digests");
    const predecessorHash = this.events.at(-1)?.eventHash ?? MEZA5358_GENESIS;
    const base = { timestampMs: this.clock(), sequence: this.next++, docket: this.docket, decision,
      inputDigest: sha256(input), artifactDigests: artifacts, predecessorHash, references: [...references].sort() };
    const eventHash = sha256(base);
    // This key intentionally never leaves this process.  A bundle is therefore
    // verifiable only by this process's authenticated verifier, not an unsigned
    // portable assertion after restart.
    const authTag = createHmac("sha256", PROCESS_EVIDENCE_KEY).update(eventHash).digest("hex");
    const event = { ...base, eventHash, authTag };
    this.events.push(event);
    if (this.events.length > this.limit) this.events.shift();
    return event;
  }
  bundle(): EvidenceBundle {
    return { schema: "gp-meza-53-58-evidence/v1", docket: this.docket, events: this.events,
      retainedFromSequence: this.events[0]?.sequence ?? this.next,
      firstPredecessorHash: this.events[0]?.predecessorHash ?? MEZA5358_GENESIS,
      headHash: this.events.at(-1)?.eventHash ?? MEZA5358_GENESIS, totalEmitted: this.next - 1,
      expectedCount: this.events.length, bounded: true };
  }
}

const PROCESS_EVIDENCE_KEY = randomBytes(32);

export function verifyEvidenceBundle(bundle: EvidenceBundle, anchor?: { headHash: string; count: number }): { valid: boolean; reason: string } {
  if (bundle.schema !== "gp-meza-53-58-evidence/v1" || !bundle.bounded || bundle.events.length !== bundle.expectedCount ||
    !isDigest(bundle.headHash) || !isDigest(bundle.firstPredecessorHash) || !Number.isSafeInteger(bundle.totalEmitted) ||
    bundle.totalEmitted < bundle.events.length) return { valid: false, reason: "malformed or partial bundle" };
  let predecessor = bundle.firstPredecessorHash; let previous = bundle.retainedFromSequence - 1;
  for (const event of bundle.events) {
    const { eventHash, authTag, ...base } = event;
    const expectedTag = createHmac("sha256", PROCESS_EVIDENCE_KEY).update(eventHash).digest("hex");
    if (event.docket !== bundle.docket || event.sequence !== previous + 1 || event.predecessorHash !== predecessor ||
      !Object.values(event.artifactDigests).every(isDigest) || sha256(base) !== eventHash ||
      !isDigest(eventHash) || !isDigest(authTag) || !timingSafeEqual(Buffer.from(authTag, "hex"), Buffer.from(expectedTag, "hex"))) return { valid: false, reason: "tamper, deletion, reorder, splice, docket, predecessor, or authentication failure" };
    predecessor = eventHash; previous = event.sequence;
  }
  if (predecessor !== bundle.headHash) return { valid: false, reason: "head mismatch" };
  if (anchor && (anchor.headHash !== bundle.headHash || anchor.count !== bundle.expectedCount)) return { valid: false, reason: "truncation or anchor mismatch" };
  if (bundle.retainedFromSequence !== (bundle.events[0]?.sequence ?? bundle.totalEmitted + 1) ||
    bundle.totalEmitted !== (bundle.events.at(-1)?.sequence ?? 0)) return { valid: false, reason: "retention boundary mismatch" };
  return { valid: true, reason: "intact bounded process-local evidence" };
}