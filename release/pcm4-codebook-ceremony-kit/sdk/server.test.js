import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import { buildGcqCodebook, sourceDigest } from "./codebookBuilder.js";
import { createSession, encodeBuffer } from "./codec.js";
import { createFieldServer } from "./server.js";
describe("Nucleus field server codebook contract", () => {
    const source = Buffer.from("approved offline model context and telemetry".repeat(20));
    const request = {
        mode: "approved-local-corpus",
        sourceManifestDigest: sourceDigest(Buffer.from("manifest:context.txt")),
        sourceFileCount: 1,
        approvalId: "approval-field-test",
    };
    const codebook = buildGcqCodebook(source, request);
    const provenance = codebook.provenance;
    const apiToken = "field-test-token-with-at-least-32-characters";
    const { app, client } = createFieldServer({
        mode: "encoder",
        port: 0,
        nodeId: "test-encoder",
        nodeLabel: "Test Encoder",
        initialCodebook: codebook.entries,
        approvedCodebookArtifactDigest: codebook.artifactDigest,
        apiToken,
        codebookMetadata: {
            artifactDigest: codebook.artifactDigest,
            sourceDigest: provenance.sourceDigest,
            sourceManifestDigest: provenance.sourceManifestDigest,
            mode: provenance.mode,
            sourceFileCount: provenance.sourceFileCount,
            sourceBytes: provenance.sourceBytes,
            approvalId: provenance.approvalId,
        },
        nucleus: {
            nucleusApiUrl: "",
            nodeId: "test-encoder",
            nodeLabel: "Test Encoder",
            mode: "encoder",
            privateKey: "",
            credentialId: "test-credential",
            heartbeatIntervalMs: 30_000,
        },
    });
    const server = app.listen(0, "127.0.0.1");
    let baseUrl = "";
    before(async () => {
        if (!server.listening) {
            await new Promise(resolve => server.once("listening", resolve));
        }
        baseUrl = `http://127.0.0.1:${server.address().port}`;
    });
    after(async () => {
        client.stop();
        await new Promise((resolve, reject) => {
            server.close(error => error ? reject(error) : resolve());
        });
    });
    it("reports the approved codebook digest from health and status", async () => {
        const health = await fetch(`${baseUrl}/health`).then(response => response.json());
        const unauthorizedStatus = await fetch(`${baseUrl}/status`);
        const status = await fetch(`${baseUrl}/status`, {
            headers: { Authorization: `Bearer ${apiToken}` },
        }).then(response => response.json());
        assert.equal(unauthorizedStatus.status, 401);
        assert.equal(health.codebookArtifactDigest, codebook.artifactDigest);
        assert.equal(status.codebook?.artifactDigest, codebook.artifactDigest);
        assert.equal(status.codebook?.sourceDigest, provenance.sourceDigest);
        assert.equal(status.codebook?.approvalId, provenance.approvalId);
    });
    it("keeps the approved codebook identity after a session reset", async () => {
        const reset = await fetch(`${baseUrl}/session/reset`, {
            method: "POST",
            headers: { Authorization: `Bearer ${apiToken}` },
        });
        assert.equal(reset.ok, true);
        const status = await fetch(`${baseUrl}/status`, {
            headers: { Authorization: `Bearer ${apiToken}` },
        }).then(response => response.json());
        assert.equal(status.codebook?.artifactDigest, codebook.artifactDigest);
    });
    it("rejects a codebook whose claimed artifact digest does not match", () => {
        assert.throws(() => createFieldServer({
            mode: "encoder",
            port: 0,
            nodeId: "tampered-encoder",
            nodeLabel: "Tampered Encoder",
            initialCodebook: codebook.entries,
            approvedCodebookArtifactDigest: codebook.artifactDigest,
            codebookMetadata: {
                artifactDigest: "0".repeat(64),
                ...provenance,
            },
            nucleus: {
                nucleusApiUrl: "",
                nodeId: "tampered-encoder",
                nodeLabel: "Tampered Encoder",
                mode: "encoder",
                privateKey: "",
                credentialId: "test-credential",
                heartbeatIntervalMs: 30_000,
            },
        }), /does not match/);
    });
    it("rejects a configured codebook without an independent approved digest", () => {
        assert.throws(() => createFieldServer({
            mode: "encoder",
            port: 0,
            nodeId: "unanchored-encoder",
            nodeLabel: "Unanchored Encoder",
            initialCodebook: codebook.entries,
            codebookMetadata: {
                artifactDigest: codebook.artifactDigest,
                ...provenance,
            },
            nucleus: {
                nucleusApiUrl: "",
                nodeId: "unanchored-encoder",
                nodeLabel: "Unanchored Encoder",
                mode: "encoder",
                privateKey: "",
                credentialId: "test-credential",
                heartbeatIntervalMs: 30_000,
            },
        }), /not bound to the configured approved artifact digest/);
    });
    it("does not evolve the approved baseline used by a later reset", () => {
        const baseline = structuredClone(codebook.entries);
        const session = createSession(undefined, codebook.entries);
        encodeBuffer(session, Buffer.from("evolve the active session only".repeat(20)));
        assert.deepEqual(codebook.entries, baseline);
        assert.deepEqual(createSession(undefined, codebook.entries).codebook, baseline);
    });
});
//# sourceMappingURL=server.test.js.map