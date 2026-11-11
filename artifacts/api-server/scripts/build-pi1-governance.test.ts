import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { buildPi1Governance } from "./build-pi1-governance.js";
import { seal, digest } from "@guardian-posse/nucleus-sdk/path-c";

const root = path.resolve(import.meta.dirname, "../../..");
let temporary: string, delivery: string;
beforeAll(async () => {
  temporary = fs.mkdtempSync(path.join(os.tmpdir(), "gp-pi1-delivery-test-"));
  delivery = path.join(temporary, "delivered");
  await buildPi1Governance(root, delivery);
}, 30_000);
afterAll(() => { if (temporary) fs.rmSync(temporary, { recursive: true, force: true }); });

function cli(...args: string[]) {
  return spawnSync(process.execPath, [path.join(delivery, "verigate.mjs"), ...args],
    { encoding: "utf8", timeout: 20_000 });
}
function signedFixture(now = Date.now()) {
  const pair = () => {
    const k = generateKeyPairSync("ed25519");
    return { private: k.privateKey, public: k.publicKey.export({ type: "spki", format: "pem" }).toString() };
  };
  const operator = pair(), source = pair(), receiver = pair();
  const admission = seal({
    schema: "gp.path-c.admission.v1", id: "delivery-fixture", owner: "fixture-owner",
    workspace: "fixture-workspace", sourceNode: "pi", receiverNode: "hub",
    sourceInterface: "fixture0", mirrorScope: "synthetic test", notBefore: now - 1000,
    expiresAt: now + 120_000, maxSeconds: 60, maxBytes: 8388608,
    profile: "nc2-lz77-v2-binary", sourceRuntime: "a".repeat(64), receiverRuntime: "b".repeat(64),
  }, operator.private);
  const encoded = seal({
    schema: "gp.path-c.source.v1", id: admission.body.id, admissionHash: digest(admission),
    node: "pi", runtime: admission.body.sourceRuntime, profile: admission.body.profile,
    strategy: "packed", codebookArtifactDigest: null, inputHash: "c".repeat(64), inputBytes: 1000,
    encodedHash: "d".repeat(64), encodedBytes: 100, startedAt: now - 500, capturedAt: now - 300,
    capture: { sourceInterface: "fixture0", stop: "time-limit", fidelity: "UNQUALIFIED" },
  }, source.private);
  const ack = seal({
    schema: "gp.path-c.ack.v1", id: admission.body.id, admissionHash: digest(admission),
    sourceHash: digest(encoded), node: "hub", runtime: admission.body.receiverRuntime,
    restoredHash: encoded.body.inputHash, restoredBytes: 1000, verifiedAt: now - 200,
    method: "sha256-and-length", disposition: "COMPLETED",
  }, receiver.private);
  const terminal = seal({
    schema: "gp.path-c.terminal.v1", id: admission.body.id, sourceHash: digest(encoded),
    acknowledgementHash: digest(ack), admissionHash: digest(admission), disposition: "COMPLETED",
    completedAt: now - 100,
    transport: { requestJsonBytes: 2000, acknowledgementJsonBytes: 600, wireBytes: null },
  }, source.private);
  return {
    bundle: { admission, source: encoded, acknowledgement: ack, terminal },
    trust: {
      operatorPublicKey: operator.public, sourcePublicKey: source.public, receiverPublicKey: receiver.public,
      owner: "fixture-owner", workspace: "fixture-workspace", sourceNode: "pi", receiverNode: "hub",
      activeAdmissionHashes: [digest(admission)],
    },
  };
}

describe("delivered Pi 1 governance runtime", () => {
  it("verifies signed evidence in a new process and rejects tampering and revoked admission", () => {
    const fixture = signedFixture();
    const bundle = path.join(temporary, "evidence.json"), trust = path.join(temporary, "trust.json");
    fs.writeFileSync(bundle, JSON.stringify(fixture.bundle), { mode: 0o600 });
    fs.writeFileSync(trust, JSON.stringify(fixture.trust), { mode: 0o600 });
    const valid = cli("path-c", bundle, trust);
    expect(valid.status, valid.stderr || valid.stdout).toBe(0);
    expect(JSON.parse(valid.stdout).verified).toBe(true);
    fs.writeFileSync(trust, JSON.stringify({ ...fixture.trust, activeAdmissionHashes: [] }));
    expect(cli("path-c", bundle, trust).status).toBe(2);
    fs.writeFileSync(trust, JSON.stringify(fixture.trust));
    fixture.bundle.source.body.inputBytes++;
    fs.writeFileSync(bundle, JSON.stringify(fixture.bundle));
    expect(cli("path-c", bundle, trust).status).toBe(2);
    const expired = signedFixture(Date.now() - 240_000);
    fs.writeFileSync(bundle, JSON.stringify(expired.bundle));
    fs.writeFileSync(trust, JSON.stringify(expired.trust));
    expect(cli("path-c", bundle, trust).status).toBe(2);
    expect(cli("path-c").status).toBe(2);
  });

  it("compiles delivered source and runs demo plus service without claiming Pi admission", () => {
    const result = spawnSync(process.execPath, [path.join(delivery, "qualify.mjs"), "--check"], {
      encoding: "utf8", timeout: 150_000,
    });
    expect(result.status, result.stderr || result.stdout).toBe(0);
    const report = JSON.parse(result.stdout);
    expect(report.harness.receipt.summary.pass).toBe(5);
    expect(report.harness.serviceResult.roundtripValid).toBe(true);
    expect(report.productionReadiness).toBe("NOT_READY");
    expect(report.targetRtosReady).toBe(false);
    expect(report.target.ownerBoundPi1IdentityVerified).toBe(false);
    if (process.arch !== "arm64") expect(report.target.raspberryPiArm64Observed).toBe(false);
    expect(fs.existsSync(path.join(delivery, "native/gp-rtos-harness/build"))).toBe(false);
  }, 160_000);

  it("fails explicitly when the compiler tools are unavailable", () => {
    const result = spawnSync(process.execPath, [path.join(delivery, "qualify.mjs"), "--check"], {
      encoding: "utf8", timeout: 30_000, env: { ...process.env, PATH: "" },
    });
    expect(result.status).toBe(2);
    expect(JSON.parse(result.stdout).error).toBe("LOCAL_CHECK_FAILED_OR_INCOMPLETE");
    expect(JSON.parse(result.stdout).productionReadiness).toBe("NOT_READY");
  });

  it("requires a rebuild after header changes and fails a missing ARM compiler check", () => {
    const harness = path.join(delivery, "native/gp-rtos-harness");
    const compiled = spawnSync("make", ["-C", harness, "all", "service"], {
      encoding: "utf8", timeout: 120_000,
    });
    expect(compiled.status, compiled.stderr).toBe(0);
    const future = new Date(Date.now() + 2000);
    fs.utimesSync(path.join(harness, "include/gp_nc2.h"), future, future);
    const dry = spawnSync("make", ["-n", "-C", harness, "all", "service"], { encoding: "utf8" });
    expect(dry.status).toBe(0);
    expect(dry.stdout).toContain(" -o build/gp_rtos_demo");
    expect(dry.stdout).toContain(" -o build/gp_rtos_service");
    const make = spawnSync("sh", ["-c", "command -v make"], { encoding: "utf8" }).stdout.trim();
    const shell = spawnSync("sh", ["-c", "command -v sh"], { encoding: "utf8" }).stdout.trim();
    const arm = spawnSync(make, ["-C", harness, `SHELL=${shell}`, "arm-check"], {
      encoding: "utf8", env: { ...process.env, PATH: "" },
    });
    expect(arm.status).toBe(2);
    expect(arm.stdout).toContain("aarch64-linux-gnu-gcc not found");
  }, 130_000);
});
