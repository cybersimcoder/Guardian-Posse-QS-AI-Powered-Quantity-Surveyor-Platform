import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { candidateBindingDigest, MEZA5358_FILING_INPUTS, ProcessEvidenceLog, sha256, verifyEvidenceBundle } from "./gpMeza5358Shared.js";
import { Meza53EntropyGate, Meza54OwnershipGate, Meza55EvidenceGate, createMeza56CodebookProof, createMeza57CodewordProof, createMeza58NucleusProof, runMeza56Codebook, runMeza57Session, runMeza58Nucleus } from "./gpMeza5358Proof.js";

const digest = (x: string) => sha256(x); const now = () => 1_704_067_200_000;
const allStages = { CORPUS_COMMITMENT: true, PROVENANCE: true, ENTROPY: true, SIFT: true, PREFIX_FREE: true, ROUND_TRIP: true, COLLISION: true, PACKAGE: true, GENESIS: true, DECLARATION: true };
describe("GP-MEZA-53 through GP-MEZA-58 proof plane", () => {
  it("binds exact immutable candidate bytes", () => {
    for (const filing of Object.values(MEZA5358_FILING_INPUTS)) expect(createHash("sha256").update(readFileSync(resolve(process.cwd(), "../..", filing.sourcePath))).digest("hex")).toBe(filing.sourceSha256);
  });
  it("enforces entropy floor and monotonic re-evaluation", () => {
    const gate = new Meza53EntropyGate(now); const binding = candidateBindingDigest("GP-MEZA-53");
    expect(gate.evaluate({ sampleDigest: digest("sample"), entropyBits: 128, floorBits: 128, binding }).decision).toBe("ACCEPTED");
    expect(gate.evaluate({ sampleDigest: digest("sample"), entropyBits: 127, floorBits: 128, binding }).decision).toBe("REJECTED");
    const recheck = gate.evaluate({ sampleDigest: digest("sample"), entropyBits: 128, floorBits: 127, priorFloorBits: 128, binding });
    expect(recheck.decision).toBe("ACCEPTED");
    expect(recheck.detail.derivationRerun).toBe(false);
  });
  it("preserves every owner on batch rejection and never receipts invalid evidence", () => {
    const owners = new Meza54OwnershipGate(now); const binding = candidateBindingDigest("GP-MEZA-54");
    expect(owners.partition([{ tileId: "one", ownerIds: ["a"] }, { tileId: "two", ownerIds: ["b", "c"] }], binding)).toEqual({ admitted: ["one"], rejected: [{ tileId: "two", ownerIds: ["b", "c"] }] });
    const evidence = new Meza55EvidenceGate(now); const before = evidence.log.bundle().headHash;
    expect(evidence.evaluate({ claimDigest: digest("claim"), relevant: true, authorized: true, binding: candidateBindingDigest("GP-MEZA-55") }).detail.classification).toBe("MISSING");
    expect(evidence.log.bundle().headHash).toBe(before);
  });
  it("fails closed across codebook, session, and nucleus predicate chains", () => {
    const h = digest("artifact");
    expect(runMeza56Codebook(createMeza56CodebookProof(now), { binding: candidateBindingDigest("GP-MEZA-56"), corpus: Buffer.from("aabbcc"), provenanceDigest: h }).decision).toBe("ACCEPTED");
    expect(runMeza57Session(createMeza57CodewordProof(now), { binding: candidateBindingDigest("GP-MEZA-57"), cbssdReceiptHash: h, codebookDigest: h, upstreamVerified: true, symbolId: "a", bitLength: 3, stratum: "one", position: 0, plaintext: Buffer.from("x") }).decision).toBe("REJECTED");
    expect(runMeza58Nucleus(createMeza58NucleusProof(now), { binding: candidateBindingDigest("GP-MEZA-58"), cbssdReceiptHash: h, cwesdReceiptHash: h, upstreamVerified: true, bytes: Buffer.from("nucleus"), telemetryDigest: h, telemetryKind: "synthetic", compatibleVersions: true, rotationDigest: h }).decision).toBe("ACCEPTED");
  });
  it("detects tamper, deletion, reordering, wrong docket and anchor truncation", () => {
    const log = new ProcessEvidenceLog("GP-MEZA-53", now); log.append("ACCEPTED", { a: 1 }, { a: digest("a") }); log.append("REJECTED", { a: 2 }, { a: digest("b") });
    const bundle = log.bundle(); expect(verifyEvidenceBundle(bundle, { headHash: bundle.headHash, count: 2 }).valid).toBe(true);
    expect(verifyEvidenceBundle({ ...bundle, events: [...bundle.events].reverse() }).valid).toBe(false);
    expect(verifyEvidenceBundle({ ...bundle, docket: "GP-MEZA-54" }).valid).toBe(false);
    expect(verifyEvidenceBundle(bundle, { headHash: bundle.headHash, count: 3 }).valid).toBe(false);
  });
  it("keeps PCEB operational attempts outside the immutable receipt chain", () => {
    const gate = new Meza55EvidenceGate(now); const b = candidateBindingDigest("GP-MEZA-55"); const h = digest("claim");
    expect(gate.evaluate({ claimDigest: h, evidenceDigest: h, relevance: "process-gated", authorized: true, binding: b }).detail.classification).toBe("UNAUTHORIZED");
    expect(gate.evaluate({ claimDigest: h, relevance: "evidence-demonstrating", authorized: true, binding: b }).detail.classification).toBe("MISSING");
    expect(gate.log.bundle().expectedCount).toBe(0);
    expect(gate.attempts.bundle().expectedCount).toBe(2);
    expect(gate.evaluate({ claimDigest: h, relevance: "process-gated", authorized: true, binding: b }).decision).toBe("ACCEPTED");
    expect(gate.verifyReceipts().valid).toBe(true);
  });
  it("retains the eviction predecessor anchor and rejects missing internal events", () => {
    const log = new ProcessEvidenceLog("GP-MEZA-53", now, 2); for (let i = 0; i < 3; i++) log.append("ACCEPTED", { i }, { a: digest(String(i)) });
    const b = log.bundle(); expect(b.retainedFromSequence).toBe(2); expect(b.firstPredecessorHash).not.toBe("0".repeat(64));
    expect(verifyEvidenceBundle(b).valid).toBe(true);
    expect(verifyEvidenceBundle({ ...b, events: [b.events[1]!] }).valid).toBe(false);
  });
  it("produces no plaintext or key fields in AES-GCM session evidence", () => {
    const h = digest("cbssd");
    const result = runMeza57Session(createMeza57CodewordProof(now), { binding: candidateBindingDigest("GP-MEZA-57"), cbssdReceiptHash: h, codebookDigest: h, upstreamVerified: true, symbolId: "symbol", bitLength: 8, stratum: "s", position: 7, plaintext: Buffer.from("private") });
    expect(result.decision).toBe("ACCEPTED");
    expect(result.receipt?.artifactDigests.plaintext).toBe(
      sha256(Buffer.from("private")),
    );
    expect(JSON.stringify(result)).not.toContain("private");
    expect(JSON.stringify(result)).not.toContain("key");
  });

  it("rejects codec receipts when the verified upstream chain is absent", () => {
    const h = digest("upstream");
    const codeword = runMeza57Session(createMeza57CodewordProof(now), {
      binding: candidateBindingDigest("GP-MEZA-57"),
      cbssdReceiptHash: h,
      codebookDigest: h,
      upstreamVerified: false,
      symbolId: "symbol",
      bitLength: 8,
      stratum: "s",
      position: 0,
      plaintext: Buffer.from("x"),
    });
    expect(codeword.decision).toBe("REJECTED");
    const nucleus = runMeza58Nucleus(createMeza58NucleusProof(now), {
      binding: candidateBindingDigest("GP-MEZA-58"),
      cbssdReceiptHash: h,
      cwesdReceiptHash: h,
      upstreamVerified: false,
      bytes: Buffer.from("x"),
      telemetryDigest: h,
      telemetryKind: "synthetic",
      compatibleVersions: true,
      rotationDigest: h,
    });
    expect(nucleus.decision).toBe("REJECTED");
  });
});