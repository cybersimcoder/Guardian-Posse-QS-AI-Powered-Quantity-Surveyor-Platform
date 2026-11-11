import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import { chmodSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { it } from "node:test";
import { openTelemetryMirror, prepareTelemetryMirror } from "./telemetryMirrorFiles.js";
import { TelemetryMirror } from "./telemetryMirror.js";

it("prepares exclusively without replacing signing identity, locks one writer and rejects insecure metadata", async () => {
  const root = mkdtempSync(join(tmpdir(), "nucleus-mirror-test-"));
  const identity = { nodeId: "test-existing-node", credentialId: "test-existing-credential",
    privateKey: generateKeyPairSync("ed25519").privateKey };
  const file = join(root, "metadata.json");
  const dir = join(root, "hosted");
  writeFileSync(file, JSON.stringify({ version: 1, ...{ nodeId: identity.nodeId, credentialId: identity.credentialId },
    destination: "https://hosted.invalid", journalDirectory: dir, maxEvents: 10 }), { mode: 0o600 });
  try {
    await prepareTelemetryMirror(file, identity);
    const keyBefore = readFileSync(join(dir, "queue.key"));
    await assert.rejects(() => prepareTelemetryMirror(file, identity), /EEXIST/);
    const handle = await openTelemetryMirror(file, identity);
    await assert.rejects(() => openTelemetryMirror(file, identity), /EEXIST/);
    const mirror = new TelemetryMirror(handle.config, identity);
    await mirror.open();
    await mirror.close();
    handle.release();
    assert.deepEqual(readFileSync(join(dir, "queue.key")), keyBefore);
    const second = await openTelemetryMirror(file, identity);
    second.release();
    chmodSync(file, 0o644);
    await assert.rejects(() => openTelemetryMirror(file, identity), /private/);
    chmodSync(file, 0o600);
    const link = join(root, "alias.json");
    symlinkSync(file, link);
    await assert.rejects(() => openTelemetryMirror(link, identity), /private/);
    await assert.rejects(() => openTelemetryMirror(file, { ...identity, credentialId: "different" }), /existing node/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
