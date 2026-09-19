import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildGcqCodebook, codebookArtifactDigest, deterministicSyntheticBytes, isValidCodebookEntries, sourceDigest, trainingVectorsFromBytes, verifyCodebookArtifactV2, } from "./codebookBuilder.js";
import { CODEBOOK_ID } from "./codec.js";
describe("Nucleus codebook builder", () => {
    it("builds the same artifact from the same source and provenance", () => {
        const source = deterministicSyntheticBytes();
        const provenance = {
            mode: "synthetic-baseline",
            sourceManifestDigest: null,
            sourceFileCount: 0,
            approvalId: null,
        };
        const first = buildGcqCodebook(source, provenance);
        const second = buildGcqCodebook(source, provenance);
        assert.equal(first.artifactDigest, second.artifactDigest);
        assert.deepEqual(first.entries, second.entries);
        assert.equal(first.entries.length, 16);
        assert.ok(first.trainingVectorCount > 4_000);
    });
    it("binds an approved local corpus and approval ID without retaining source text", () => {
        const source = Buffer.from("approved pump telemetry and reviewed regulatory context".repeat(50));
        const result = buildGcqCodebook(source, {
            mode: "approved-local-corpus",
            sourceManifestDigest: sourceDigest(Buffer.from("manifest:a.txt")),
            sourceFileCount: 1,
            approvalId: "approval-2026-08-26",
        });
        assert.match(result.artifactDigest, /^[a-f0-9]{64}$/);
        assert.equal(JSON.stringify(result).includes("approved pump telemetry"), false);
    });
    it("fails closed when approved-corpus provenance is missing approval", () => {
        const source = Buffer.from("approved data");
        assert.throws(() => buildGcqCodebook(source, {
            mode: "approved-local-corpus",
            sourceManifestDigest: sourceDigest(Buffer.from("manifest:a.txt")),
            sourceFileCount: 1,
            approvalId: null,
        }), /approval ID/);
    });
    it("samples large input deterministically within the bounded vector budget", () => {
        const source = Buffer.alloc(100_000, 0xab);
        assert.deepEqual(trainingVectorsFromBytes(source), trainingVectorsFromBytes(source));
        assert.equal(trainingVectorsFromBytes(source).length, 16_384 + 64);
    });
    it("detects changed centroids and malformed entries", () => {
        const source = deterministicSyntheticBytes();
        const provenance = {
            mode: "synthetic-baseline",
            sourceManifestDigest: null,
            sourceFileCount: 0,
            approvalId: null,
        };
        const result = buildGcqCodebook(source, provenance);
        const changed = result.entries.map(entry => ({
            ...entry,
            centroid: [...entry.centroid],
        }));
        changed[0].centroid[0] ^= 1;
        assert.notEqual(codebookArtifactDigest(changed, result.provenance), result.artifactDigest);
        assert.equal(isValidCodebookEntries(changed), true);
        assert.equal(isValidCodebookEntries(changed.slice(1)), false);
    });
    it("computes source digest and byte count instead of trusting callers", () => {
        const source = Buffer.from("approved source");
        const request = {
            mode: "approved-local-corpus",
            sourceManifestDigest: sourceDigest(Buffer.from("manifest:a.txt")),
            sourceFileCount: 1,
            approvalId: "approval-source-check",
        };
        const result = buildGcqCodebook(source, request);
        assert.equal(result.provenance.sourceDigest, sourceDigest(source));
        assert.equal(result.provenance.sourceBytes, source.byteLength);
        assert.throws(() => buildGcqCodebook(source, { ...request, sourceFileCount: 0 }), /canonical source manifest/);
    });
    it("rejects a header-mismatched artifact even when its digest and entries are internally valid", () => {
        const source = deterministicSyntheticBytes();
        const result = buildGcqCodebook(source, {
            mode: "synthetic-baseline",
            sourceManifestDigest: null,
            sourceFileCount: 0,
            approvalId: null,
        });
        const artifact = {
            version: "1",
            codebookId: CODEBOOK_ID,
            algorithm: "LBG-GCQ-bitwise-majority-deterministic-v2",
            artifactDigest: result.artifactDigest,
            training: result.provenance,
            entries: result.entries,
        };
        assert.throws(() => verifyCodebookArtifactV2(artifact, result.artifactDigest), /strict v2 format/);
    });
    it("rejects mode-inconsistent provenance through the shared artifact verifier", () => {
        const source = deterministicSyntheticBytes();
        const result = buildGcqCodebook(source, {
            mode: "synthetic-baseline",
            sourceManifestDigest: null,
            sourceFileCount: 0,
            approvalId: null,
        });
        const baseArtifact = {
            version: "2",
            codebookId: CODEBOOK_ID,
            algorithm: "LBG-GCQ-bitwise-majority-deterministic-v2",
            artifactDigest: result.artifactDigest,
            entries: result.entries,
        };
        assert.throws(() => verifyCodebookArtifactV2({
            ...baseArtifact,
            training: {
                ...result.provenance,
                mode: "approved-local-corpus",
                sourceFileCount: 0,
                sourceManifestDigest: null,
                approvalId: "approval-invalid-corpus",
            },
        }, result.artifactDigest), /requires source bytes, files, a canonical source manifest/);
        assert.throws(() => verifyCodebookArtifactV2({
            ...baseArtifact,
            training: {
                ...result.provenance,
                sourceFileCount: 1,
                sourceManifestDigest: "a".repeat(64),
            },
        }, result.artifactDigest), /cannot claim corpus provenance/);
    });
});
//# sourceMappingURL=codebookBuilder.test.js.map