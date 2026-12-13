// Off-target tests for the Mac Path C receiver launchd promotion. launchctl,
// lsof, TCP probes and HTTP are faked; files, permissions and pins are real.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { sha256 } from "./common.mjs";
import * as mac from "./mac-path-c-receiver-service.mjs";

const uid = process.getuid();
const pem = k => k.export({ type: "spki", format: "pem" });
const ed = () => crypto.generateKeyPairSync("ed25519").publicKey;
const LABEL = "com.guardianposse.nucleus-path-c-receiver";

function fixture({ envExtra = "", activeAdmissionHashes = [] } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "macsvc-")));
  const mk = (p, mode = 0o700) => { fs.mkdirSync(p, { recursive: true, mode }); fs.chmodSync(p, mode); return p; };
  const put = (p, data, mode = 0o600) => { fs.writeFileSync(p, data, { mode }); fs.chmodSync(p, mode); return p; };
  const home = mk(path.join(root, "home"), 0o755);
  const runtime = mk(path.join(root, "runtime"), 0o755);
  const entry = put(path.join(runtime, "nucleus-field.js"), "// field\n", 0o644);
  const nc2 = put(path.join(runtime, "nc2Binary.js"), "// nc2\n", 0o644);
  const work = mk(path.join(root, "receiver"));
  const logs = mk(path.join(root, "logs"));
  const state = put(path.join(work, "state.json"), "{}");
  put(path.join(work, ".env"), [
    "NUCLEUS_CREDENTIAL_BACKEND=keychain", "NUCLEUS_NODE_ID=hub-path-c-receiver", "NUCLEUS_CREDENTIAL_ID=cred-r",
    `NUCLEUS_ED25519_PRIVATE_KEY_FILE=${path.join(work, "unused-fallback.pem")}`, `NUCLEUS_CREDENTIAL_STATE_FILE=${state}`,
    `NUCLEUS_FIELD_API_TOKEN=${"m".repeat(40)}`, envExtra,
  ].join("\n"));
  const policy = put(path.join(work, "policy.json"), JSON.stringify({
    owner: "GUARDIAN POSSE", workspace: "Pi1-Sovereign", sourceNode: "pi1-nucleus-encoder", receiverNode: "hub-path-c-receiver",
    sourcePublicKey: pem(ed()), receiverPublicKey: pem(ed()), operatorPublicKey: pem(ed()),
    stateDirectory: path.join(work, "path-c-state"), activeAdmissionHashes,
  }));
  const ca = put(path.join(root, "ca.pem"), "-----BEGIN CERTIFICATE-----\nAA\n-----END CERTIFICATE-----\n", 0o644);
  const machine = sha256(Buffer.from("mac-uuid"));
  const config = {
    schema: mac.CONFIG_SCHEMA, target: { hostname: "gp-mac-hub", machineIdentitySha256: machine }, label: LABEL,
    plistPath: path.join(home, "Library/LaunchAgents", `${LABEL}.plist`), nodeExecutable: "/opt/homebrew/bin/node",
    runtime: { entry, entrySha256: sha256(fs.readFileSync(entry)), nc2Path: nc2, nc2Sha256: sha256(fs.readFileSync(nc2)) },
    workingDirectory: work, pathCPolicyFile: policy, logDirectory: logs, port: 7342,
    gateway: { url: "https://gp-mac-hub.lan:8443/path-c/receive", caFile: ca }, backupRoot: path.join(root, "backups"),
    stabilizationSeconds: 3,
  };
  const configFile = put(path.join(root, "config.json"), JSON.stringify(config));
  return { root, home, config, configFile, approval: `gp-mac-hub:${machine.slice(0, 12)}` };
}

function fakeHost(home, { occupied7342 = false, startOk = true, disturbHub = false } = {}) {
  const s = { loaded: false, pid: 0, runs: 0, calls: [], manual7342: occupied7342 };
  const listeners = () => ({ 8080: [501], 7340: [610], 7341: [611], 7342: s.manual7342 ? [999] : (s.pid ? [s.pid] : []) });
  let next = 700;
  // launchd behaves asynchronously: bootstrap returns with pid 0, kickstart -k
  // returns while the old process is still draining, and bootout releases the
  // port a moment later. Pending transitions complete on the next sleep.
  let pending = null;
  const start = () => { if (startOk) { s.pid = ++next; s.runs += 1; } };
  return {
    s, home, platform: "darwin", arch: "arm64", euid: uid === 0 ? 501 : uid, uid,
    hostname: () => "gp-mac-hub", machineIdentitySha256: () => sha256(Buffer.from("mac-uuid")),
    now: (() => { let t = Date.parse("2026-12-11T22:00:00Z"); return () => new Date(t += 1000); })(),
    sleep: async () => { if (pending) { const p = pending; pending = null; p(); } },
    run(command, args) {
      if (command === "/opt/homebrew/bin/node") return { status: 0, stdout: "v22.23.5\n", stderr: "" };
      if (command === "/usr/sbin/lsof") {
        const port = Number(/-iTCP:(\d+)/.exec(args.join(" "))[1]);
        if (disturbHub && port === 7341 && s.loaded) return { status: 0, stdout: "p612\n", stderr: "" };
        return { status: 0, stdout: (listeners()[port] ?? []).map(p => `p${p}`).join("\n"), stderr: "" };
      }
      if (command === "/bin/launchctl") {
        s.calls.push(args[0]);
        if (args[0] === "print") return s.loaded
          ? { status: 0, stdout: `\tstate = ${s.pid ? "running" : "waiting"}\n\tpid = ${s.pid}\n\truns = ${s.runs}\n`, stderr: "" }
          : { status: 113, stdout: "", stderr: "not found" };
        if (args[0] === "bootstrap") { s.loaded = true; s.pid = 0; pending = start; }
        if (args[0] === "kickstart") pending = start; // old pid keeps serving while it drains
        if (args[0] === "bootout") { s.loaded = false; s.runs = 0; pending = () => { s.pid = 0; }; }
        return { status: 0, stdout: "", stderr: "" };
      }
      return { status: 127, stdout: "", stderr: "" };
    },
    tcpConnect: async port => (listeners()[port] ?? []).length > 0,
    request: async ({ method }) => {
      const up = s.pid > 0;
      if (method === "POST") return up ? { status: 401, body: JSON.stringify({ ok: false, error: "field API authentication required" }) }
        : { status: 502, body: "<html>Bad Gateway</html>" };
      return up ? { status: 200, body: JSON.stringify({ ok: true, mode: "decoder", nodeId: "hub-path-c-receiver" }) }
        : { status: 0, error: "ECONNREFUSED", body: "" };
    },
  };
}

const setup = (opts, hostOpts) => { const f = fixture(opts); return { f, host: fakeHost(f.home, hostOpts) }; };

test("plan is read-only and the plist carries no secrets and fixes loopback 7342", async () => {
  const { f, host } = setup();
  const result = await mac.main(["plan", "--config", f.configFile], host);
  assert.equal(result.status, "PLAN_ONLY_NO_CHANGES");
  assert.match(result.managedPlist, /<key>PORT<\/key>\s*<string>7342<\/string>/);
  assert.match(result.managedPlist, /<key>NUCLEUS_BIND_HOST<\/key>\s*<string>127\.0\.0\.1<\/string>/);
  assert.ok(!result.managedPlist.includes("m".repeat(40)));
  assert.ok(!JSON.stringify(result).includes("m".repeat(40)));
  assert.equal(fs.existsSync(f.config.plistPath), false);
  assert.deepEqual(host.s.calls, ["print"]);
});

test("full cycle: apply, verify, restart-check, rollback, then re-apply", async () => {
  const { f, host } = setup();
  const applied = await mac.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host);
  assert.equal(applied.status, "MANAGED_RECEIVER_CLEAN_START_VERIFIED", JSON.stringify(applied.verification.checks));
  assert.equal(applied.verification.checks.preservedPortsUnchanged, true);
  assert.equal(applied.verification.checks.newProcessObserved, true, "waited for launchd to spawn after bootstrap");
  assert.equal(applied.verification.runs, 1);
  assert.equal(applied.verification.gateway.reachedFieldProcess, true);
  const backup = applied.backupDirectory;
  const verified = await mac.main(["verify", "--config", f.configFile, "--backup", backup], host);
  assert.equal(verified.status, "MANAGED_RECEIVER_VERIFIED");
  const restarted = await mac.main(["restart-check", "--config", f.configFile, "--approve-target", f.approval, "--backup", backup], host);
  assert.equal(restarted.status, "MANAGED_RECEIVER_RESTART_VERIFIED", JSON.stringify(restarted.verification.checks));
  assert.notEqual(restarted.newPid, restarted.previousPid);
  const rolled = await mac.main(["rollback", "--config", f.configFile, "--approve-target", f.approval, "--backup", backup], host);
  assert.equal(rolled.status, "ROLLED_BACK_TO_RECORDED_PRE_PROMOTION_STATE", JSON.stringify(rolled.checks));
  assert.equal(fs.existsSync(f.config.plistPath), false);
  const retained = fs.readdirSync(backup).find(n => n.startsWith("rolled-back-"));
  assert.ok(retained, "managed plist retained in backup");
  assert.equal(fs.statSync(path.join(backup, retained)).mode & 0o777, 0o600);
  const again = await mac.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host);
  assert.equal(again.status, "MANAGED_RECEIVER_CLEAN_START_VERIFIED");
});

test("apply refuses an occupied 7342 instead of stopping the isolated receiver", async () => {
  const { f, host } = setup({}, { occupied7342: true });
  await assert.rejects(mac.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host), /PORT_7342_OCCUPIED/);
  assert.equal(fs.existsSync(f.config.plistPath), false);
  assert.ok(!host.s.calls.includes("bootout") && !host.s.calls.includes("bootstrap"));
});

test("a changed Hub listener on 7341 fails verification", async () => {
  const { f, host } = setup({}, { disturbHub: true });
  const applied = await mac.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host);
  assert.equal(applied.verification.checks.preservedPortsUnchanged, false);
  assert.equal(applied.status, "MANAGED_RECEIVER_START_FAILED_ROLLBACK_AVAILABLE");
});

test("refusals: root, approval, env conflicts, active admissions and runtime pins", async () => {
  let { f, host } = setup();
  await assert.rejects(mac.main(["apply", "--config", f.configFile], host), /EXACT_TARGET_APPROVAL/);
  await assert.rejects(mac.main(["plan", "--config", f.configFile], { ...host, euid: 0 }), /NOT_ROOT/);

  ({ f, host } = setup({ envExtra: "PORT=7341" }));
  await assert.rejects(mac.main(["plan", "--config", f.configFile], host), /ENV_PORT_CONFLICT/);

  ({ f, host } = setup({ envExtra: "NUCLEUS_MODE=encoder" }));
  await assert.rejects(mac.main(["plan", "--config", f.configFile], host), /ENV_MODE_CONFLICT/);

  ({ f, host } = setup({ activeAdmissionHashes: ["b".repeat(64)] }));
  await assert.rejects(mac.main(["plan", "--config", f.configFile], host), /ACTIVE_ADMISSIONS_NOT_EMPTY/);

  ({ f, host } = setup());
  fs.appendFileSync(f.config.runtime.entry, "//x");
  await assert.rejects(mac.main(["plan", "--config", f.configFile], host), /RUNTIME_ENTRY_HASH_MISMATCH/);

  ({ f, host } = setup());
  const cfg = JSON.parse(fs.readFileSync(f.configFile, "utf8"));
  cfg.port = 7341;
  fs.writeFileSync(f.configFile, JSON.stringify(cfg));
  await assert.rejects(mac.main(["plan", "--config", f.configFile], host), /RECEIVER_PORT_MUST_BE_7342/);
});

test("a receiver that crashes and relaunches before health is not reported as a clean start", async () => {
  const { f, host } = setup();
  const realRun = host.run.bind(host);
  host.run = (command, args) => {
    const r = realRun(command, args);
    if (command === "/bin/launchctl" && args[0] === "bootstrap") host.s.runs = 1; // first launch already crashed once
    return r;
  };
  const applied = await mac.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host);
  assert.equal(applied.verification.runs, 2);
  assert.equal(applied.verification.checks.noRelaunches, false);
  assert.equal(applied.status, "MANAGED_RECEIVER_START_FAILED_ROLLBACK_AVAILABLE");
});
