import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { test, after } from "node:test";
import { runProbe, renderOperatorCommand, PIN } from "./pi2-cloud-origin-probe.mjs";

const temp = fs.mkdtempSync(path.join(os.tmpdir(), "pi2-cloud-probe-"));
after(() => fs.rmSync(temp, { recursive: true, force: true }));
const pair = crypto.generateKeyPairSync("ed25519");
const digest = value => crypto.createHash("sha256").update(value).digest("hex");
const canon = v => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(canon).join(",")}]`
    : `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}`;
function fixture({ pending = false, mode = "ok" } = {}) {
  fs.rmSync(temp, { recursive: true, force: true }); fs.mkdirSync(temp, { mode: 0o700 });
  const files = { config: path.join(temp, "agent.json"), root: path.join(temp, "state"),
    runtime: path.join(temp, "runtime"), agent: path.join(temp, "installed-agent") };
  for (const d of [files.root, files.runtime, path.join(files.root, "spool")]) fs.mkdirSync(d, { mode: 0o700 });
  const put = (file, data) => fs.writeFileSync(file, data, { mode: 0o600 });
  put(files.agent, "fixture installed module");
  put(files.config, JSON.stringify({ apiBaseUrl: PIN.from, nodeId: PIN.node, keyId: PIN.key,
    role: "pentest", label: "Fixture", enrolled: true }));
  put(path.join(files.root, "identity-ed25519.pem"), pair.privateKey.export({ type: "pkcs8", format: "pem" }));
  const chain = path.join(files.root, "chain.json");
  put(chain, JSON.stringify({ epochSeq: 3, receiptHash: "a".repeat(64) }));
  if (pending) put(path.join(files.root, "spool", "00000000000000000004.json"), "existing bytes\n");
  const pin = { ...PIN, agent: digest(fs.readFileSync(files.agent)),
    fingerprint: digest(pair.publicKey.export({ type: "spki", format: "der" })) };
  let active = true;
  const operations = [], requests = [];
  const options = { test: true, owner: process.getuid(), files, pin,
    systemctl(verb, unit) {
      operations.push([verb, unit]);
      if (unit === "gp-pi2-domain-probe.service") return { Transient: "yes", MainPID: String(process.pid) };
      assert.equal(unit, "pi-fleet-agent.service");
      if (verb === "stop") { if (mode !== "stop-fails") active = false; return {}; }
      return { ActiveState: active ? "active" : "inactive", MainPID: active ? "123" : "0" };
    },
    async request(url, init) {
      requests.push([url, init]);
      assert.equal(init.redirect, "error"); assert.equal(init.credentials, "omit");
      if (init.method === "GET") return new Response("", { status: mode === "bad-health" ? 503 : 200 });
      assert.equal(active, false);
      if (mode === "timeout") throw Error("sensitive-peer-text");
      const receipt = JSON.parse(init.body), { signature, ...unsigned } = receipt;
      const receiptHash = digest("GP-PI-RECEIPT-v1\0" + canon(unsigned));
      return new Response(JSON.stringify({ ok: true, receipt: { accepted: true,
        nodeId: PIN.node, epochSeq: receipt.epochSeq, verification: {
          status: "verified", method: "Ed25519", keyId: PIN.key,
          receiptHash: mode === "bad-ack" ? "b".repeat(64) : receiptHash,
          verifiedAt: new Date().toISOString(),
        } } }), { status: 200 });
    },
    async load() {
      return { async sendOnce() {
        const state = JSON.parse(fs.readFileSync(chain));
        const receipt = { algorithm: "Ed25519", epochSeq: state.epochSeq + 1, formatVersion: 1,
          issuedAt: new Date().toISOString(), keyId: PIN.key, nodeId: PIN.node,
          payload: { role: "pentest", label: "Fixture", health: "ok" }, prevReceiptHash: state.receiptHash };
        receipt.signature = crypto.sign(null, Buffer.from(canon(receipt)), pair.privateKey).toString("base64");
        const queue = path.join(files.root, "spool", "00000000000000000004.json");
        put(queue, JSON.stringify(receipt) + "\n");
        const response = await globalThis.fetch(PIN.to + "/api/telemetry/ingest", { method: "POST", body: JSON.stringify(receipt) });
        const result = await response.json();
        if (mode !== "bad-ack") {
          put(chain, JSON.stringify({ epochSeq: receipt.epochSeq, receiptHash: result.receipt.verification.receiptHash }));
          fs.unlinkSync(queue);
        }
        return result;
      } };
    },
  };
  return { options, requests, operations, files, chain };
}

test("one signed receipt uses the new host while retained config/key stay unchanged", async () => {
  const f = fixture(), config = fs.readFileSync(f.files.config), key = fs.readFileSync(path.join(f.files.root, "identity-ed25519.pem"));
  const result = await runProbe(f.options);
  assert.equal(result.status, "ACKNOWLEDGED_AWAITING_RECEIVER_READBACK");
  assert.equal(result.savedConfigUnchanged, true);
  assert.equal(result.ownerBindingEstablished, false);
  assert.equal(f.requests.length, 2);
  assert.equal(f.requests[1][0], PIN.to + "/api/telemetry/ingest");
  assert.deepEqual(fs.readFileSync(f.files.config), config);
  assert.deepEqual(fs.readFileSync(path.join(f.files.root, "identity-ed25519.pem")), key);
  assert.deepEqual(f.operations.filter(x => x[0] === "stop"), [["stop", "pi-fleet-agent.service"]]);
});
test("TLS/routing failure, hash mismatch and supervision failure do not pause the reporter", async () => {
  for (const mode of ["bad-health", "wrong-hash", "wrong-supervisor"]) {
    const f = fixture({ mode });
    if (mode === "wrong-hash") f.options.pin.agent = "0".repeat(64);
    if (mode === "wrong-supervisor") f.options.systemctl = () => ({ Transient: "no", MainPID: "0" });
    const result = await runProbe(f.options);
    assert.equal(result.signedPostAttempted, false);
    assert.equal(f.operations.some(x => x[0] === "stop"), false);
  }
});
test("nonempty queue and failure to stop block signing without touching queued bytes", async () => {
  for (const mode of ["queue", "stop-fails"]) {
    const f = fixture({ pending: mode === "queue", mode }), original = fs.readFileSync(f.chain);
    const result = await runProbe(f.options);
    assert.equal(result.signedPostAttempted, false);
    assert.deepEqual(fs.readFileSync(f.chain), original);
    if (mode === "queue") assert.equal(fs.readFileSync(path.join(f.files.root, "spool", "00000000000000000004.json"), "utf8"), "existing bytes\n");
  }
});
test("ambiguous network result and wrong acknowledgement retain pending receipt", async () => {
  for (const mode of ["timeout", "bad-ack"]) {
    const f = fixture({ mode }), original = fs.readFileSync(f.chain);
    const result = await runProbe(f.options);
    assert.equal(result.status, "UNCONFIRMED_RETAIN_EVIDENCE");
    assert.deepEqual(fs.readFileSync(f.chain), original);
    assert.equal(fs.readdirSync(path.join(f.files.root, "spool")).length, 1);
    assert.ok(!JSON.stringify(result).includes("sensitive-peer-text"));
    assert.equal(result.fleetResume, "HANDLED_BY_TRANSIENT_UNIT_STOP_POST");
  }
});
test("operator command has bounded process-group teardown and unconditional fleet restoration", () => {
  const command = renderOperatorCommand();
  for (const flag of ["RuntimeMaxSec=60s", "KillMode=control-group", "TimeoutStopSec=5s",
    "RuntimeDirectoryMode=0700", "ExecStopPost=/usr/bin/systemctl start pi-fleet-agent.service",
    "ProtectSystem=strict", "NoNewPrivileges=yes", "PrivateTmp=yes"]) assert.ok(command.includes(flag));
  assert.equal(spawnSync("/bin/bash", ["-n"], { input: command, encoding: "utf8" }).status, 0);
  assert.equal(command.match(/ExecStopPost=/g).length, 2); // source renderer plus actual wrapper
});
