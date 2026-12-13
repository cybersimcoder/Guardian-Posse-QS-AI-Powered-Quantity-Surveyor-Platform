// Off-target tests for the Pi 1 managed encoder promotion. A fake host stands in
// for systemd, node and HTTP; real files, permissions and signatures are used.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { sha256 } from "./common.mjs";
import * as pi from "./pi1-encoder-service.mjs";

const uid = process.getuid();
const user = os.userInfo().username;
const pem = (k, type) => k.export({ type, format: "pem" });
const ed = () => crypto.generateKeyPairSync("ed25519");

function fixture({ activeAdmissionHashes = [], envExtra = "", originalUser = user } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "pi1svc-")));
  const mk = (p, mode = 0o700) => { fs.mkdirSync(p, { recursive: true, mode }); fs.chmodSync(p, mode); return p; };
  const put = (p, data, mode = 0o600) => { fs.writeFileSync(p, data, { mode }); fs.chmodSync(p, mode); return p; };
  // Candidate with signed manifest.
  const cand = mk(path.join(root, "candidate"), 0o755);
  mk(path.join(cand, "runtime/bin"), 0o755);
  const files = {
    "verify-candidate.mjs": "// verifier\n",
    "runtime/bin/nucleus-field.js": "// field\n",
    "runtime/nc2Binary.js": "// nc2\n",
  };
  for (const [name, body] of Object.entries(files)) put(path.join(cand, name), body, 0o644);
  const manifest = Buffer.from(JSON.stringify({
    runtimeEntry: "runtime/bin/nucleus-field.js", nc2Runtime: { path: "runtime/nc2Binary.js", sha256: sha256(Buffer.from(files["runtime/nc2Binary.js"])) },
    files: Object.entries(files).map(([p, b]) => ({ path: p, bytes: b.length, sha256: sha256(Buffer.from(b)) })),
  }));
  put(path.join(cand, "candidate.json"), manifest, 0o644);
  const publisher = ed();
  const sigFile = put(path.join(root, "candidate.sig"), crypto.sign(null, manifest, publisher.privateKey), 0o644);
  const pubFile = put(path.join(root, "publisher.pub.pem"), pem(publisher.publicKey, "spki"), 0o644);
  const keyId = sha256(publisher.publicKey.export({ type: "spki", format: "der" }));
  // Private configuration.
  const priv = mk(path.join(root, "private"));
  const keyFile = put(path.join(priv, "encoder.pem"), "k");
  const stateFile = put(path.join(priv, "state.json"), "{}");
  const ca = put(path.join(root, "ca.pem"), "-----BEGIN CERTIFICATE-----\nAA\n-----END CERTIFICATE-----\n", 0o644);
  const env = put(path.join(priv, "encoder.env"), [
    "NUCLEUS_MODE=encoder", "NUCLEUS_NODE_ID=pi1-nucleus-encoder", "NUCLEUS_CREDENTIAL_ID=cred-1",
    "NUCLEUS_CREDENTIAL_BACKEND=file", `NUCLEUS_ED25519_PRIVATE_KEY_FILE=${keyFile}`,
    `NUCLEUS_CREDENTIAL_STATE_FILE=${stateFile}`, `NUCLEUS_FIELD_API_TOKEN=${"t".repeat(40)}`,
    "PORT=7350", "NUCLEUS_BIND_HOST=127.0.0.1", `NODE_EXTRA_CA_CERTS=${ca}`, envExtra,
  ].join("\n"));
  const [s, r, o] = [ed(), ed(), ed()];
  const policy = put(path.join(priv, "path-c-policy.json"), JSON.stringify({
    owner: "GUARDIAN POSSE", workspace: "Pi1-Sovereign", sourceNode: "pi1-nucleus-encoder", receiverNode: "hub-path-c-receiver",
    sourcePublicKey: pem(s.publicKey, "spki"), receiverPublicKey: pem(r.publicKey, "spki"), operatorPublicKey: pem(o.publicKey, "spki"),
    stateDirectory: path.join(priv, "path-c-state"), receiverUrl: "https://mac-hub.lan:8443/path-c/receive", activeAdmissionHashes,
  }));
  const work = mk(path.join(root, "work"), 0o755);
  const original = `[Unit]\nDescription=legacy\n[Service]\n${originalUser ? `User=${originalUser}\n` : ""}WorkingDirectory=/opt/guardian-posse\nExecStart=/usr/bin/node /opt/guardian-posse/.nucleus/encoder-server.js\nRestart=always\n[Install]\nWantedBy=multi-user.target\n`;
  const unitDir = mk(path.join(root, "systemd"), 0o755);
  const unitPath = put(path.join(unitDir, "gp-nucleus-encoder.service"), original, 0o644);
  const machine = sha256(Buffer.from("pi1-machine-id"));
  const config = {
    schema: pi.CONFIG_SCHEMA, allowNonstandardUnitPathForTests: true,
    target: { hostname: "sovereign-pi1", machineIdentitySha256: machine },
    serviceName: "gp-nucleus-encoder.service", unitPath, expectedOriginalUnitSha256: sha256(Buffer.from(original)),
    serviceUser: user, serviceGroup: "", nodeExecutable: "/usr/bin/node",
    candidate: { directory: cand, manifestSha256: sha256(manifest), signatureFile: sigFile, publisherPublicKeyFile: pubFile, publisherKeyId: keyId },
    environmentFile: env, pathCPolicyFile: policy, workingDirectory: work, backupRoot: path.join(root, "backups"),
    stabilizationSeconds: 3,
  };
  const configFile = put(path.join(root, "config.json"), JSON.stringify(config));
  return { root, config, configFile, original, approval: `sovereign-pi1:${machine.slice(0, 12)}` };
}

function fakeHost({ startOk = true, crashLoop = false } = {}) {
  const state = { ActiveState: "activating", SubState: "auto-restart", MainPID: "0", NRestarts: "40", UnitFileState: "enabled", calls: [] };
  let pid = 100;
  let unitPath;
  const run = (command, args) => {
    if (command === "/usr/bin/id") return { status: 0, stdout: `${uid}\n`, stderr: "" };
    if (command === "/usr/bin/node" && args[0] === "--version") return { status: 0, stdout: "v24.19.0\n", stderr: "" };
    if (command === "/usr/bin/node") return { status: 0, stdout: '{"status":"CANDIDATE_BYTES_MATCH_NOT_RELEASE_ACCEPTANCE"}', stderr: "" };
    if (command === "/usr/bin/systemctl") {
      state.calls.push(args.join(" "));
      if (args[0] === "show") {
        if (crashLoop && state.ActiveState === "active") { state.MainPID = String(++pid); state.NRestarts = String(Number(state.NRestarts) + 1); }
        return { status: 0, stdout: Object.entries({ ...state, FragmentPath: unitPath, DropInPaths: "", LoadState: "loaded" })
          .filter(([k]) => k !== "calls").map(([k, v]) => `${k}=${v}`).join("\n"), stderr: "" };
      }
      if (args[0] === "restart" || args[0] === "start") {
        if (startOk) Object.assign(state, { ActiveState: "active", SubState: "running", MainPID: String(++pid) });
        else Object.assign(state, { ActiveState: "activating", SubState: "auto-restart", MainPID: "0" });
      }
      if (args[0] === "stop") Object.assign(state, { ActiveState: "inactive", SubState: "dead", MainPID: "0" });
      if (args[0] === "disable") state.UnitFileState = "disabled";
      if (args[0] === "enable") state.UnitFileState = "enabled";
      return { status: 0, stdout: "", stderr: "" };
    }
    return { status: 127, stdout: "", stderr: "unexpected" };
  };
  return {
    state, setUnitPath: p => { unitPath = p; },
    platform: "linux", arch: "arm64", euid: 0, uid: 0, rootUid: uid,
    hostname: () => "sovereign-pi1", machineIdentitySha256: () => sha256(Buffer.from("pi1-machine-id")),
    now: (() => { let t = Date.parse("2026-12-11T22:00:00Z"); return () => new Date(t += 1000); })(), sleep: async () => {}, run,
    request: async ({ url, method }) => {
      if (method === "POST") return { status: 401, body: JSON.stringify({ ok: false, error: "field API authentication required" }) };
      return state.ActiveState === "active"
        ? { status: 200, body: JSON.stringify({ ok: true, mode: "encoder", nodeId: "pi1-nucleus-encoder" }) }
        : { status: 0, error: "ECONNREFUSED", body: "" };
    },
  };
}

const setup = (opts, hostOpts) => {
  const f = fixture(opts);
  const host = fakeHost(hostOpts);
  host.setUnitPath(f.config.unitPath);
  return { f, host };
};

test("plan makes no changes and renders a unit that preserves the service account", async () => {
  const { f, host } = setup();
  const result = await pi.main(["plan", "--config", f.configFile], host);
  assert.equal(result.status, "PLAN_ONLY_NO_CHANGES");
  assert.equal(result.originalMatchesExpected, true);
  assert.equal(result.serviceAccountPreserved, true);
  assert.equal(result.configuration.policy.activeAdmissionCount, 0);
  assert.match(result.managedUnit, new RegExp(`User=${user}`));
  assert.match(result.managedUnit, /--path-c-config .*path-c-policy\.json/);
  assert.match(result.managedUnit, /ExecStartPre=.*verify-candidate\.mjs/);
  assert.equal(fs.readFileSync(f.config.unitPath, "utf8"), f.original);
  assert.ok(!JSON.stringify(result).includes("t".repeat(40)), "token never reported");
  assert.deepEqual(host.state.calls.filter(c => !c.startsWith("show")), []);
});

test("apply requires the exact-target approval string", async () => {
  const { f, host } = setup();
  await assert.rejects(pi.main(["apply", "--config", f.configFile], host), /EXACT_TARGET_APPROVAL/);
  await assert.rejects(pi.main(["apply", "--config", f.configFile, "--approve-target", "sovereign-pi1:000000000000"], host), /EXACT_TARGET_APPROVAL/);
  const other = { ...host, machineIdentitySha256: () => sha256(Buffer.from("other")) };
  await assert.rejects(pi.main(["apply", "--config", f.configFile, "--approve-target", f.approval], other), /MACHINE_IDENTITY_MISMATCH/);
  assert.equal(fs.readFileSync(f.config.unitPath, "utf8"), f.original);
});

test("apply, verify, restart-check and rollback complete a full verified cycle", async () => {
  const { f, host } = setup();
  const applied = await pi.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host);
  assert.equal(applied.status, "MANAGED_SERVICE_CLEAN_START_VERIFIED", JSON.stringify(applied.verification));
  assert.equal(applied.receiverRoute.reachedFieldProcess, true);
  assert.equal(applied.receiverRoute.affectsStatus, false);
  assert.equal(applied.automaticRollback, false);
  assert.equal(sha256(fs.readFileSync(f.config.unitPath)), applied.record.managedUnitSha256);
  const backup = applied.backupDirectory;
  assert.equal(fs.statSync(backup).mode & 0o777, 0o700);
  assert.equal(fs.readFileSync(path.join(backup, "original.service"), "utf8"), f.original);
  assert.ok(host.state.calls.includes("daemon-reload"));

  const verified = await pi.main(["verify", "--config", f.configFile, "--backup", backup], host);
  assert.equal(verified.status, "MANAGED_SERVICE_VERIFIED");

  const restarted = await pi.main(["restart-check", "--config", f.configFile, "--approve-target", f.approval, "--backup", backup], host);
  assert.equal(restarted.status, "MANAGED_SERVICE_RESTART_VERIFIED");
  assert.notEqual(restarted.newMainPid, restarted.previousMainPid);

  const rolled = await pi.main(["rollback", "--config", f.configFile, "--approve-target", f.approval, "--backup", backup], host);
  assert.equal(rolled.status, "ROLLED_BACK_TO_RECORDED_ORIGINAL_UNIT");
  assert.equal(fs.readFileSync(f.config.unitPath, "utf8"), f.original);
  assert.equal(rolled.baselineRestarted, true, "original auto-restarting baseline is restored, not hidden");
  assert.ok(fs.existsSync(path.join(f.config.workingDirectory)), "state untouched");
  assert.equal(fs.readdirSync(path.join(backup, "receipts")).length, 4);
});

test("apply stops on original unit drift, drop-ins or a service-account change", async () => {
  let { f, host } = setup();
  fs.appendFileSync(f.config.unitPath, "# drift\n");
  await assert.rejects(pi.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host), /ORIGINAL_UNIT_DRIFT_STOP/);

  ({ f, host } = setup());
  fs.mkdirSync(`${f.config.unitPath}.d`);
  fs.writeFileSync(`${f.config.unitPath}.d/override.conf`, "[Service]\n");
  await assert.rejects(pi.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host), /DROP_INS/);

  ({ f, host } = setup({ originalUser: "" }));
  await assert.rejects(pi.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host), /SERVICE_ACCOUNT_CHANGE/);
});

test("refuses active admissions, insecure env and tampered or unsigned candidates", async () => {
  let { f, host } = setup({ activeAdmissionHashes: ["a".repeat(64)] });
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /POLICY_ACTIVE_ADMISSIONS_NOT_EMPTY/);

  ({ f, host } = setup({ envExtra: "NODE_TLS_REJECT_UNAUTHORIZED=0" }));
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /ENV_FORBIDDEN_NODE_TLS/);

  ({ f, host } = setup({ envExtra: "NUCLEUS_BIND_HOST=0.0.0.0" }));
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /DUPLICATE_KEY/);

  ({ f, host } = setup());
  fs.chmodSync(f.config.environmentFile, 0o644);
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /ENVIRONMENT_FILE_NOT_OWNER_ONLY/);

  ({ f, host } = setup());
  fs.appendFileSync(path.join(f.config.candidate.directory, "candidate.json"), " ");
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /MANIFEST_HASH_MISMATCH/);

  ({ f, host } = setup());
  const sig = fs.readFileSync(f.config.candidate.signatureFile); sig[0] ^= 1;
  fs.writeFileSync(f.config.candidate.signatureFile, sig);
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /PUBLISHER_SIGNATURE_INVALID/);

  ({ f, host } = setup());
  fs.appendFileSync(path.join(f.config.candidate.directory, "verify-candidate.mjs"), "//x");
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /VERIFIER_BYTES_MISMATCH/);

  ({ f, host } = setup());
  fs.writeFileSync(path.join(f.config.workingDirectory, ".env"), "X=1");
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /IMPLICIT_DOTENV/);

  ({ f, host } = setup());
  fs.rmSync(f.config.workingDirectory, { recursive: true });
  await assert.rejects(pi.main(["plan", "--config", f.configFile], host), /WORKING_DIRECTORY_MISSING/);

  ({ f, host } = setup());
  await assert.rejects(pi.main(["plan", "--config", f.configFile], { ...host, euid: 1000 }), /ROOT_REQUIRED/);
});

test("a failing start is reported, not auto-rolled-back, and rollback refuses unit drift", async () => {
  let { f, host } = setup({}, { startOk: false });
  const applied = await pi.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host);
  assert.equal(applied.status, "MANAGED_SERVICE_START_FAILED_ROLLBACK_AVAILABLE");
  assert.equal(sha256(fs.readFileSync(f.config.unitPath)), applied.record.managedUnitSha256, "no automatic rollback");

  ({ f, host } = setup({}, { crashLoop: true }));
  const looping = await pi.main(["apply", "--config", f.configFile, "--approve-target", f.approval], host);
  assert.equal(looping.verification.checks.noAutomaticRestarts, false);
  assert.notEqual(looping.status, "MANAGED_SERVICE_CLEAN_START_VERIFIED");

  fs.appendFileSync(f.config.unitPath, "# edited\n");
  await assert.rejects(pi.main(["rollback", "--config", f.configFile, "--approve-target", f.approval, "--backup", looping.backupDirectory], host),
    /CURRENT_UNIT_DRIFT_STOP/);
});
