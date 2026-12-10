#!/usr/bin/env node
/** Operator-approved, transient, exclusive Pi 2 admission test; not a migration. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

export const PIN = {
  node: "pi2-pentesting", key: "pi2-pentesting-ed25519",
  fingerprint: "bbdd03fc7293d04c05bf478b1456a23e63c42cc4327bb975df1c125fcedc8486",
  agent: "3e4e488ba5364500bbf078c05ff6f14ca901d812a234d22e9f67f16e2450d119",
  from: "https://kojie.works", to: "https://guardianposse.com",
};
const FLEET = "pi-fleet-agent.service";
const PROBE = "gp-pi2-domain-probe.service";
const hash = bytes => crypto.createHash("sha256").update(bytes).digest("hex");
const canonical = v => v === null || typeof v !== "object" ? JSON.stringify(v)
  : Array.isArray(v) ? `[${v.map(canonical).join(",")}]`
    : `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(",")}}`;
function systemctl(verb, unit) {
  if (!["show", "stop"].includes(verb) || ![FLEET, PROBE].includes(unit)) throw Error("unit_scope");
  const args = verb === "show" ? ["show", unit, "--property=ActiveState",
    "--property=MainPID", "--property=Transient", "--no-pager"] : ["stop", unit];
  const r = spawnSync("/usr/bin/systemctl", args, { encoding: "utf8", timeout: 15_000 });
  if (r.status !== 0) throw Error("unit_operation_failed");
  return Object.fromEntries(r.stdout.trim().split("\n").map(line => {
    const i = line.indexOf("="); return [line.slice(0, i), line.slice(i + 1)];
  }));
}

/** Dependencies are injectable for isolated tests, never exposed as CLI flags. */
export async function runProbe(options = {}) {
  const owner = options.owner ?? 0, pin = options.pin ?? PIN;
  const files = options.files ?? {
    config: "/etc/pi-fleet/agent.json", root: "/var/lib/pi-fleet",
    agent: "/usr/local/sbin/pi-fleet-agent", runtime: "/run/gp-pi2-domain-probe",
  };
  const ctl = options.systemctl ?? systemctl, request = options.request ?? globalThis.fetch;
  const load = options.load ?? (file => import(pathToFileURL(file).href));
  const safe = (file, privateFile = true) => {
    const s = fs.lstatSync(file);
    if (!s.isFile() || s.isSymbolicLink() || s.uid !== owner ||
        (privateFile ? (s.mode & 0o777) !== 0o600 : !!(s.mode & 0o022)) ||
        fs.realpathSync(file) !== file || s.size > 256 * 1024) throw Error("unsafe_file");
    return fs.readFileSync(file);
  };
  const directory = file => {
    const s = fs.lstatSync(file);
    if (!s.isDirectory() || s.uid !== owner || (s.mode & 0o777) !== 0o700 ||
        fs.realpathSync(file) !== file) throw Error("unsafe_directory");
  };
  let stage, originalConfig, originalKey, attemptedHash = null, attemptedSequence = null;
  const oldRoot = process.env.PI_FLEET_ROOT, oldConfig = process.env.PI_FLEET_CONFIG;
  let phase = "preflight", networkAttempted = false, calls = 0, oldFetch;
  const report = { status: "BLOCKED_NO_TEST", testedDestination: pin.to,
    permanentDestinationChanged: false, ownerBindingEstablished: false };
  try {
    if (!options.test && (process.getuid?.() !== 0 ||
        process.platform !== "linux" || process.arch !== "arm64")) throw Error("wrong_host");
    const supervisor = ctl("show", PROBE);
    if (supervisor.Transient !== "yes" || Number(supervisor.MainPID) !== process.pid) throw Error("supervision_required");
    for (const dir of [files.root, files.runtime, path.dirname(files.config), path.join(files.root, "spool")]) directory(dir);
    const source = safe(files.agent, false);
    if (hash(source) !== pin.agent) throw Error("installed_source_changed");
    originalConfig = safe(files.config);
    const config = JSON.parse(originalConfig);
    if (config.nodeId !== pin.node || config.keyId !== pin.key || config.role !== "pentest" ||
        config.enrolled !== true || config.apiBaseUrl !== pin.from ||
        typeof config.label !== "string" || config.homeId !== undefined) throw Error("configuration_mismatch");
    const keyFile = path.join(files.root, "identity-ed25519.pem");
    originalKey = safe(keyFile);
    const publicKey = crypto.createPublicKey(originalKey);
    if (publicKey.asymmetricKeyType !== "ed25519" ||
        hash(publicKey.export({ type: "spki", format: "der" })) !== pin.fingerprint) throw Error("identity_mismatch");
    if (ctl("show", FLEET).ActiveState !== "active") throw Error("original_reporter_not_active");
    // Verify target-side TLS/routing before interrupting any heartbeat.
    phase = "target_https_preflight";
    const health = await request(pin.to + "/api/healthz", {
      method: "GET", redirect: "error", credentials: "omit", signal: AbortSignal.timeout(10_000),
    });
    await health.body?.cancel();
    if (health.status !== 200 || health.redirected) throw Error("target_not_ready");
    phase = "exclusive_window";
    ctl("stop", FLEET);
    const stopped = ctl("show", FLEET);
    if (stopped.ActiveState !== "inactive" || Number(stopped.MainPID) !== 0) throw Error("sender_not_stopped");
    // Never use this single-receipt approval to drain or alter an older queue.
    if (fs.readdirSync(path.join(files.root, "spool")).length !== 0) throw Error("pending_evidence_requires_review");
    const state = JSON.parse(safe(path.join(files.root, "chain.json")));
    if (!Number.isSafeInteger(state.epochSeq) || state.epochSeq < 1 ||
        !/^[a-f0-9]{64}$/.test(state.receiptHash)) throw Error("invalid_chain");
    if (!safe(files.config).equals(originalConfig)) throw Error("config_changed_during_preflight");
    stage = fs.mkdtempSync(path.join(files.runtime, "stage-"));
    fs.writeFileSync(path.join(stage, "agent.mjs"), source, { mode: 0o600, flag: "wx" });
    const temporaryConfig = path.join(stage, "agent.json");
    fs.writeFileSync(temporaryConfig, JSON.stringify({ ...config, apiBaseUrl: pin.to }), { mode: 0o600, flag: "wx" });
    // Only this process sees the temporary destination; live config stays intact.
    process.env.PI_FLEET_ROOT = files.root;
    process.env.PI_FLEET_CONFIG = temporaryConfig;
    oldFetch = globalThis.fetch;
    globalThis.fetch = async (url, init) => {
      if (url !== pin.to + "/api/telemetry/ingest" || init?.method !== "POST" || ++calls !== 1) throw Error("request_scope");
      const receipt = JSON.parse(init.body);
      const fields = ["algorithm", "epochSeq", "formatVersion", "issuedAt", "keyId", "nodeId", "payload", "prevReceiptHash"];
      const preimage = canonical(Object.fromEntries(fields.map(k => [k, receipt[k]])));
      if (receipt.nodeId !== pin.node || receipt.keyId !== pin.key ||
          receipt.algorithm !== "Ed25519" || receipt.formatVersion !== 1 ||
          !Number.isFinite(Date.parse(receipt.issuedAt)) ||
          Math.abs(Date.now() - Date.parse(receipt.issuedAt)) > 30_000 ||
          receipt.epochSeq !== state.epochSeq + 1 || receipt.prevReceiptHash !== state.receiptHash ||
          canonical(receipt.payload) !== canonical({ role: config.role, label: config.label, health: "ok" }) ||
          !crypto.verify(null, Buffer.from(preimage), publicKey, Buffer.from(receipt.signature, "base64"))) throw Error("receipt_scope");
      attemptedHash = hash(Buffer.concat([Buffer.from("GP-PI-RECEIPT-v1\0"), Buffer.from(preimage)]));
      attemptedSequence = receipt.epochSeq;
      networkAttempted = true;
      return request(url, { method: "POST", headers: { "content-type": "application/json" },
        body: init.body, redirect: "error", credentials: "omit", signal: AbortSignal.timeout(10_000) });
    };
    phase = "one_signed_receipt";
    const agent = await load(path.join(stage, "agent.mjs"));
    const result = await agent.sendOnce();
    const receipt = result.receipt, verification = receipt?.verification;
    if (!networkAttempted || result.ok !== true || receipt?.accepted !== true ||
        receipt.nodeId !== pin.node || receipt.epochSeq !== attemptedSequence ||
        verification?.status !== "verified" || verification.method !== "Ed25519" ||
        verification.keyId !== pin.key || verification.receiptHash !== attemptedHash) throw Error("acknowledgement_mismatch");
    const after = JSON.parse(safe(path.join(files.root, "chain.json")));
    if (after.epochSeq !== attemptedSequence || after.receiptHash !== attemptedHash ||
        !safe(files.config).equals(originalConfig) || !safe(keyFile).equals(originalKey)) throw Error("continuity_mismatch");
    Object.assign(report, { status: "ACKNOWLEDGED_AWAITING_RECEIVER_READBACK",
      epochSeq: attemptedSequence, receiptHash: attemptedHash, verifiedAt: verification.verifiedAt });
  } catch {
    // Never reflect raw peer errors, configuration, keys, signatures or payloads.
    report.status = networkAttempted ? "UNCONFIRMED_RETAIN_EVIDENCE" : "BLOCKED_NO_SIGNED_POST";
    report.failedPhase = phase;
  } finally {
    if (oldFetch) globalThis.fetch = oldFetch;
    report.signedPostAttempted = networkAttempted;
    report.attemptedReceiptHash = attemptedHash;
    if (originalConfig) {
      try { report.savedConfigUnchanged = safe(files.config).equals(originalConfig); }
      catch { report.savedConfigUnchanged = false; }
    }
    if (oldRoot === undefined) delete process.env.PI_FLEET_ROOT; else process.env.PI_FLEET_ROOT = oldRoot;
    if (oldConfig === undefined) delete process.env.PI_FLEET_CONFIG; else process.env.PI_FLEET_CONFIG = oldConfig;
    if (stage) fs.rmSync(stage, { recursive: true, force: true });
    // systemd kills remaining probe processes before ExecStopPost restores FLEET.
    report.fleetResume = "HANDLED_BY_TRANSIENT_UNIT_STOP_POST";
  }
  return report;
}

export function renderOperatorCommand() {
  const source = fs.readFileSync(fileURLToPath(import.meta.url), "utf8");
  // The embedded source contains this renderer: literal delimiters would end
  // a shell heredoc inside the renderer's own template instead of at its end.
  const suffix = hash(source).slice(0, 20).toUpperCase();
  const shellDelimiter = "GP_MAINT_" + suffix, jsDelimiter = "GP_PROBE_" + suffix;
  return `sudo /bin/bash <<'${shellDelimiter}'
set -eu
export PATH=/usr/sbin:/usr/bin:/sbin:/bin
/usr/bin/systemctl is-active --quiet pi-fleet-agent.service
test ! -e /run/gp-pi2-domain-probe
status=0
/usr/bin/systemd-run --wait --pipe --collect --unit=gp-pi2-domain-probe --property=Type=exec --property=RuntimeMaxSec=60s --property=TimeoutStopSec=5s --property=KillMode=control-group --property=ProtectSystem=strict --property=NoNewPrivileges=yes --property=PrivateTmp=yes --property='ReadWritePaths=/var/lib/pi-fleet /run/gp-pi2-domain-probe' --property=RuntimeDirectory=gp-pi2-domain-probe --property=RuntimeDirectoryMode=0700 --property='ExecStopPost=/usr/bin/systemctl start pi-fleet-agent.service' /usr/bin/node --input-type=module - <<'${jsDelimiter}' || status=$?
${source}
const probeResult = await runProbe();
process.stdout.write(JSON.stringify(probeResult, null, 2) + "\\n");
if (probeResult.status !== "ACKNOWLEDGED_AWAITING_RECEIVER_READBACK") process.exitCode = 1;
${jsDelimiter}
/usr/bin/systemctl show gp-pentest-pi.service pi-fleet-agent.service gp-pi2-agent.service --property=Id --property=ActiveState --property=SubState --property=MainPID --no-pager
/usr/local/sbin/pi-fleet-agent identity-status || status=1
exit "$status"
${shellDelimiter}
`;
}
const isMain = !!process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (process.argv[2] === "--render" && isMain) {
  process.stdout.write(renderOperatorCommand());
} else if (isMain) {
  process.stderr.write("Use --render to prepare the supervised operator command; this invocation made no changes.\n");
  process.exitCode = 2;
}
