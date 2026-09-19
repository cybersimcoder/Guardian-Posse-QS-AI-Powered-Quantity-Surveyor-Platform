import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFileSequenceStateStore, initializeCredentialBundle, readSequenceState, writeOwnerOnlyAtomic } from "./credentials.js";
describe("credential bundle", () => {
    it("writes private/state atomically and enrollment has public material only", () => {
        const dir = mkdtempSync(join(tmpdir(), "nucleus-"));
        try {
            const bundle = initializeCredentialBundle({ nodeId: "node", nodeLabel: "Node", mode: "encoder", privateKeyPath: join(dir, "key"), statePath: join(dir, "state"), enrollmentPath: join(dir, "enroll") });
            const enrollment = readFileSync(bundle.enrollmentPath, "utf8");
            assert.match(enrollment, /publicKeyPem/);
            assert.doesNotMatch(enrollment, /PRIVATE KEY/);
            assert.equal(readSequenceState(bundle.statePath, { nodeId: "node", credentialId: bundle.credentialId }).heartbeatSequence, 0);
            if (process.platform !== "win32")
                assert.equal(statSync(bundle.privateKeyPath).mode & 0o077, 0);
        }
        finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
    it("rejects malformed and mismatched state and persists sequence updates", () => {
        const dir = mkdtempSync(join(tmpdir(), "nucleus-"));
        const path = join(dir, "state");
        try {
            writeOwnerOnlyAtomic(path, '{"version":1,"nodeId":"n","credentialId":"c","heartbeatSequence":1,"receiptSequence":2}\n');
            const store = createFileSequenceStateStore(path, { nodeId: "n", credentialId: "c" });
            store.commit({ version: 1, nodeId: "n", credentialId: "c", heartbeatSequence: 3, receiptSequence: 2 });
            assert.equal(readSequenceState(path, { nodeId: "n", credentialId: "c" }).heartbeatSequence, 3);
            assert.throws(() => readSequenceState(path, { nodeId: "other", credentialId: "c" }), /binding/);
            writeFileSync(path, "not json");
            if (process.platform !== "win32")
                writeOwnerOnlyAtomic(path, "not json");
            assert.throws(() => readSequenceState(path, { nodeId: "n", credentialId: "c" }), /Malformed/);
        }
        finally {
            rmSync(dir, { recursive: true, force: true });
        }
    });
});
//# sourceMappingURL=credentials.test.js.map