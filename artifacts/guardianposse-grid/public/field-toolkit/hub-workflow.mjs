#!/usr/bin/env node
// Guardian Posse consolidated workflow. Inspectable source; not a release signature.

// <define:HUB_INSTALLATION_CONTRACT>
var define_HUB_INSTALLATION_CONTRACT_default = {
  schema: "guardian-posse.hub-installation-workflow.v1",
  operatingIntent: {
    evidenceScope: "DECLARED_INTENT_NOT_RUNTIME_EVIDENCE",
    pi2: { startup: "prepare-for-approved-consultation", automaticScanOnBoot: false, scanRequiresApprovedEngagement: true },
    nucleus: { placement: "existing-hub", preserveExistingHubServices: true, pathCEncoder: "sovereign-pi1", pathCDecoder: "existing-hub", pi1EncoderQualified: false, pi1Connection: "requires-qualified-attachment", codebookApprovalAuthority: "unchanged", attachmentVerified: false },
    network: {
      mode: "controlled-stream-path-c",
      status: "PATH_C_SELECTED_AWAITING_APPROVED_SOURCE",
      gatewayDevice: "sovereign-pi1",
      gatewayScope: "isolated-test-path-only-not-production-default-gateway",
      reportedHardware: { ethernetInterfaces: 2, basis: "operator-report", independentlyVerified: false },
      proposedTopology: { mode: "pi1-to-hub-controlled-stream", approval: "SITE_VALIDATION_REQUIRED", previousProposal: "transparent-l2-bridge", upstreamInterface: null, downstreamInterface: null, routerKeepsDhcpAndDefaultGateway: true },
      paths: {
        production: { behavior: "unchanged", testRigInProductionForwardingPath: false },
        observation: { source: "approved-switch-mirror", receiver: "pi1-dedicated-mirror-interface", interfaceAssigned: false, captureStarted: false, rawRetentionApproved: false, governsOriginalTraffic: false },
        qualification: { selectedPath: "C", selectionBasis: "operator-selected-workflow-not-workload-execution-approval", source: "approved-workload-or-known-test-corpus", inputMode: "bounded-capture", captureLimits: { maxSeconds: 60, maxBytes: 8388608 }, sourceSelected: false, mirrorRequiredForKnownCorpus: false, admission: "owner-scoped-approval-required", encoder: "sovereign-pi1", decoder: "existing-hub", sourceEncoderQualified: false, remoteDecoderQualified: false, codebookUsageMustBeMeasured: true, countAllTransferLegs: true, receiverAcknowledgementRequired: true, verigateRequired: true, verigateReceiptBindingVerified: false, linkSavingsVerified: false },
        assessment: { node: "pi2", required: false, start: "approved-consultation-only" }
      },
      routingChangesAuthorized: false,
      allTrafficCompressionClaim: false
    }
  },
  phases: [
    { id: "preflight", title: "Preflight", description: "Bind the selected root, native host, saved ports, local identity and existing listeners before changes." },
    { id: "stage", title: "Stage an approved change", description: "Distinguish fresh installation from migration; preserve state and require an accepted recovery path." },
    { id: "activate", title: "Activate", description: "Delegate to the maintained native installer or supervisor, never create a competing startup stack." },
    { id: "verify", title: "Verify actual workflows", description: "Check services, local identity, LSOA storage, codecs and owner-bound Pi observations; preserve failures." },
    { id: "report", title: "Report and recover", description: "Emit one sanitized result with actionable blockers. Reboot, signatures and governed execution remain separate acceptance gates." }
  ],
  profiles: {
    "mac-hub": {
      label: "Apple Silicon Mac Hub",
      description: "Existing Hub, LSOA, Nucleus and integrated SpiderClaw; no new Pi role.",
      platform: "darwin",
      arch: "arm64",
      minimumNodeMajor: 22,
      installer: "scripts/offline/install-mac-hub.sh",
      starter: "scripts/offline/start.sh",
      requiredComponents: ["postgresql", "api", "local-identity", "lsoa", "ollama", "nucleus-encoder", "nucleus-decoder", "integrated-spiderclaw"],
      requiredEvidence: ["release-authenticity", "governed-execution", "native-hardware", "recovery-reboot"]
    },
    pi1: {
      label: "Existing Sovereign Pi 1",
      description: "Preserve Sovereign Pi 1 identity and its local governance connection.",
      platform: "linux",
      arch: "arm64",
      minimumNodeMajor: 20,
      installer: "scripts/spiderclaw-pi/sovereignpi-standalone.sh",
      starter: null,
      requiredComponents: ["pi1-identity", "local-governance-adapter", "native-supervision"],
      requiredEvidence: ["release-authenticity", "governed-execution", "native-hardware", "recovery-reboot", "data-center-controlled-stream"]
    },
    pi2: {
      label: "Existing pentesting Pi 2",
      description: "Scan-ready startup is the selected operating goal; scans begin only after consultation approval. This installer checker never launches a scan.",
      platform: "linux",
      arch: "arm64",
      minimumNodeMajor: 20,
      installer: "scripts/spiderclaw-pi/install-pentest-pi.sh",
      starter: null,
      requiredComponents: ["pi2-identity", "local-governance-adapter", "native-supervision"],
      requiredEvidence: ["release-authenticity", "governed-execution", "native-hardware", "recovery-reboot"]
    },
    "hub-and-pis": {
      label: "Mac Hub with existing Pi 1 and Pi 2",
      description: "Verify on the Hub; inspect only its authenticated, locally accepted signed fleet records. No SSH, discovery or remote installation.",
      platform: "darwin",
      arch: "arm64",
      minimumNodeMajor: 22,
      installer: null,
      starter: "scripts/offline/start.sh",
      requiredComponents: ["postgresql", "api", "local-identity", "lsoa", "ollama", "nucleus-encoder", "nucleus-decoder", "integrated-spiderclaw", "pi1-identity", "pi2-identity"],
      requiredEvidence: ["release-authenticity", "governed-execution", "native-hardware", "recovery-reboot", "pi-role-acceptance", "data-center-controlled-stream"]
    },
    "data-center-testbed": {
      label: "Offline data-center testbed \u2014 Hub + Pi 1",
      description: "Path C selected: Pi 1 encoder sends the admitted compressed stream to the Mac Hub decoder; VeriGate must verify both ends and the receiver acknowledgement. Pi 2 is optional. Native codec attachment and retained verification remain unqualified. A corpus run does not require a switch mirror.",
      platform: "darwin",
      arch: "arm64",
      minimumNodeMajor: 22,
      installer: null,
      starter: null,
      requiredComponents: ["api", "local-identity", "pi1-identity", "pi1-nucleus-encoder", "nucleus-decoder", "verigate-path-c-receipts"],
      optionalComponents: ["pi2-assessment"],
      requiredEvidence: ["release-authenticity", "governed-execution", "native-hardware", "recovery-reboot", "data-center-controlled-stream"]
    }
  },
  gates: [
    { id: "release-authenticity", description: "Verify independent release signatures, exact delivered bytes, architecture and applicable Mac signing/notarization. Checksums and plan approvals are not signatures." },
    { id: "governed-execution", description: "Witness an approved action, bounded policy, execution steps, tool result, terminal outcome and retained, freshly reverified receipt chain. Test denied actions separately." },
    { id: "native-hardware", description: "Qualify the selected physical equipment and each required adapter. Simulator or source tests cannot substitute." },
    { id: "recovery-reboot", description: "Witness controlled restart, reboot, unhealthy behavior and recovery without replacing retained identities or state." },
    { id: "active-campaign-authorization", description: "Active Pi 2 operations remain disabled by this workflow; a separate scoped, technique-specific, expiring authorization is mandatory." },
    { id: "pi-role-acceptance", description: "Bind two distinct public node IDs to the existing Pi roles using authenticated local Hub records; presence is not action coverage or physical-location proof." },
    { id: "inline-gateway-topology-and-recovery", description: "Before routing changes, approve the physical gateway, interfaces/VLANs, managed traffic boundary, out-of-band access, configuration backup, failure behavior and verified bypass/restore procedure. Declared intent is not approval or live enforcement." },
    { id: "data-center-mirror-and-test-path", description: "For a captured workload, qualify approved switch mirror sources, direction, dedicated receive interface, loss/duplication limits and data custody. A known-corpus Path C run does not require this observation path. Mirror observation is not production enforcement or proof of wire savings." },
    { id: "data-center-controlled-stream", description: "Path C requires bounded Pi 1 intake bound to approved workload bytes and source identity, current owner-scoped policy/admission and test approval, a qualified Pi 1 source encoder and matching Mac Hub decoder with actual codec/profile and applicable exact book identity, complete test-leg accounting, restored-byte integrity and authenticated receiver acknowledgement. VeriGate must freshly verify and retain source encoding, receiver decoding and terminal receipt bindings; source presence, labels, checksums and local Hub roundtrips cannot substitute. Captured inputs additionally require approved scope/window, loss/duplication and custody evidence. A known corpus needs no SPAN. Preserve existing Hub services; Pi 2 is optional." }
  ],
  exitCodes: { "0": "Read-only operational checks passed or a plan was produced; not production acceptance.", "1": "Invalid invocation or refused execution.", "2": "Required checks are blocked, failed or not run." },
  safety: { noImplicitSudo: true, noPortScanning: true, noRemoteExecution: true, noAutomaticEnrollment: true, noAutomaticRepair: true, noProductionClaimFromJson: true }
};

// scripts/offline/hub-workflow.mjs
import fs6 from "node:fs";
import path5 from "node:path";
import { fileURLToPath } from "node:url";

// scripts/offline/workflow/verify.mjs
import fs4 from "node:fs";
import path3 from "node:path";

// scripts/offline/workflow/config.mjs
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
var digest = (value) => crypto.createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(value)).digest("hex");
function contained(root, file) {
  const actual = fs.realpathSync(file), relative = path.relative(fs.realpathSync(root), actual);
  if (relative === ".." || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) throw Error("PATH_OUTSIDE_SELECTED_ROOT");
  return actual;
}
function regular(file, limit = 262144) {
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size > limit) throw Error("UNSUPPORTED_FILE");
  return fs.readFileSync(file, "utf8");
}
function settings(file) {
  if (!fs.existsSync(file)) return {};
  const values = {};
  const keys = ["PORT", "NUCLEUS_ENCODER_PORT", "NUCLEUS_DECODER_PORT", "GUARDIAN_PORT", "CORE_ONLY", "GP_AUTH_MODE"];
  for (let line of regular(file).split(/\r?\n/)) {
    line = line.trim();
    if (!line || line.startsWith("#")) continue;
    line = line.replace(/^export\s+/, "");
    const key = keys.find((k) => new RegExp(`^${k}(?:\\s|=|$)`).test(line));
    if (!key) {
      if (new RegExp(`(^|[^A-Za-z0-9_])(${keys.join("|")})([^A-Za-z0-9_]|$)`).test(line)) throw Error("NON_LITERAL_RESERVED_CONFIGURATION");
      continue;
    }
    if (!line.startsWith(`${key}=`) || Object.hasOwn(values, key)) throw Error("AMBIGUOUS_RUNTIME_CONFIGURATION");
    let value = line.slice(key.length + 1).replace(/\s+#.*$/, "").trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    if (key === "GP_AUTH_MODE") {
      if (!["local", "cloud"].includes(value)) throw Error("UNSUPPORTED_IDENTITY_MODE");
    } else if (!/^\d{1,5}$/.test(value) || (key === "CORE_ONLY" ? !["0", "1"].includes(value) : +value < 1 || +value > 65535)) {
      throw Error("NON_LITERAL_PORT_CONFIGURATION");
    }
    values[key] = value;
  }
  return values;
}
function apiBase(value) {
  const url = new URL(value);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) || url.username || url.password || url.search || url.hash || !["", "/", "/api", "/api/"].includes(url.pathname)) {
    throw Error("EXPLICIT_LOOPBACK_API_REQUIRED");
  }
  url.pathname = "/api";
  return url.toString().replace(/\/$/, "");
}
function runtime(root, explicit) {
  root = fs.realpathSync(root);
  const config = settings(path.join(root, ".env.offline"));
  const api = explicit ? apiBase(explicit) : config.PORT ? `http://127.0.0.1:${config.PORT}/api` : null;
  if (api && config.PORT && Number(new URL(api).port || 80) !== Number(config.PORT)) throw Error("EXPLICIT_API_CONFLICTS_WITH_SAVED_PORT");
  return {
    root,
    config,
    api,
    existing: fs.existsSync(path.join(root, ".env.offline")),
    encoderPort: +(config.NUCLEUS_ENCODER_PORT || 7340),
    decoderPort: +(config.NUCLEUS_DECODER_PORT || 7341)
  };
}
function sessionHeaders(file, uid = process.getuid?.()) {
  if (!file) return {};
  const stat = fs.lstatSync(file);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.uid !== uid || (stat.mode & 63) !== 0) throw Error("PRIVATE_OWNED_SESSION_FILE_REQUIRED");
  const token = regular(file, 16384).trim();
  if (!/^[A-Za-z0-9._~-]{16,16384}$/.test(token)) throw Error("INVALID_SESSION_FILE");
  return { Authorization: `Bearer ${token}` };
}

// scripts/offline/workflow/probes.mjs
import fs2 from "node:fs";
import path2 from "node:path";
import { spawnSync } from "node:child_process";
async function jsonRead(url, { send = fetch, headers = {}, timeout = 8e3 } = {}) {
  const controller = new AbortController();
  let timer, reader;
  const work = (async () => {
    const response = await send(url, {
      method: "GET",
      redirect: "error",
      signal: controller.signal,
      headers: { Accept: "application/json", "Cache-Control": "no-cache", ...headers }
    });
    if (!response.ok) {
      await response.body?.cancel();
      return { ok: false, httpStatus: response.status, code: response.status === 401 || response.status === 403 ? "AUTHORIZATION_REQUIRED" : response.status >= 500 ? "SERVER_ERROR" : "ROUTE_UNAVAILABLE" };
    }
    if (!response.headers.get("content-type")?.toLowerCase().includes("application/json")) throw Error();
    reader = response.body?.getReader();
    if (!reader) throw Error();
    const chunks = [];
    let size = 0;
    for (; ; ) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 131072) throw Error();
      chunks.push(Buffer.from(value));
    }
    return { ok: true, httpStatus: response.status, data: JSON.parse(Buffer.concat(chunks).toString("utf8")) };
  })();
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(Error());
    }, timeout);
  });
  try {
    return await Promise.race([work, deadline]);
  } catch {
    return { ok: false, code: "UNREACHABLE_TIMEOUT_OR_INVALID_JSON" };
  } finally {
    clearTimeout(timer);
    controller.abort();
    void reader?.cancel().catch(() => {
    });
  }
}
function command(program, args, cwd) {
  const result = spawnSync(program, args, { cwd, encoding: "utf8", timeout: 6e3, maxBuffer: 131072, stdio: ["ignore", "pipe", "pipe"] });
  return {
    ok: result.status === 0 && !result.error,
    stdout: result.stdout || "",
    noMatch: result.status === 1 && !result.error && !result.stdout && !result.stderr
  };
}
function macListener(root, port, run = command) {
  const result = run("/usr/sbin/lsof", ["-nP", "-iTCP:" + port, "-sTCP:LISTEN", "-Fpu"], root);
  if (!result.ok) return { observed: false, bindingVerified: false, portVacant: result.noMatch === true, reason: result.noMatch ? "NO_LISTENER_OBSERVED" : "LISTENER_NOT_OBSERVABLE" };
  const pids = [...new Set(result.stdout.split("\n").filter((s) => /^p\d+$/.test(s)).map((s) => s.slice(1)))];
  const owners = result.stdout.split("\n").filter((s) => /^u\d+$/.test(s)).map((s) => +s.slice(1));
  if (pids.length !== 1 || owners.length !== 1 || owners[0] !== process.getuid?.()) return { observed: true, bindingVerified: false, reason: "LISTENER_NOT_UNIQUELY_OWNED" };
  const location = run("/usr/sbin/lsof", ["-a", "-p", pids[0], "-d", "cwd", "-Fn"], root);
  const cwd = location.stdout.split("\n").find((s) => s.startsWith("n"))?.slice(1);
  if (!location.ok || !cwd || !fs2.existsSync(cwd)) return { observed: true, bindingVerified: false, reason: "RUNTIME_DIRECTORY_UNKNOWN" };
  const relative = path2.relative(fs2.realpathSync(root), fs2.realpathSync(cwd));
  const matches = relative === "" || relative === path2.join("artifacts", "api-server");
  return {
    observed: true,
    bindingVerified: matches,
    reason: matches ? "SELECTED_ROOT_CWD_MATCHES" : "ANOTHER_RUNTIME_DIRECTORY",
    loadedEntrypointVerified: false,
    note: "Working-directory observation is not loaded-code, release, process-environment or authority verification."
  };
}
function fleetChecks(data, bindings, now = Date.now(), roles = ["pi1", "pi2"]) {
  const results = [];
  const base = data?.evidenceClass === "hub_accepted_signed_telemetry" && data?.hub?.source === "local_hub_verified_receipt_database" && typeof data?.hub?.hubId === "string" && Array.isArray(data?.nodes);
  const freshness = data?.freshnessSeconds;
  const captured = Date.parse(data?.capturedAt);
  const envelopeFresh = Number.isFinite(captured) && captured <= now + 3e4 && now - captured <= 6e4;
  if (!roles.length || roles.some((role) => !["pi1", "pi2"].includes(role))) throw Error("INVALID_REQUIRED_FLEET_ROLES");
  const distinct = roles.every((role) => typeof bindings[role] === "string" && bindings[role].length > 0) && new Set(roles.map((role) => bindings[role])).size === roles.length;
  for (const role of roles) {
    const node = Array.isArray(data?.nodes) ? data.nodes.find((n) => n.nodeId === bindings[role]) : void 0;
    const issued = Date.parse(node?.lastIssuedAt), received = Date.parse(node?.lastReceivedAt), verified = Date.parse(node?.lastVerifiedAt);
    const live = base && envelopeFresh && distinct && Number.isFinite(freshness) && freshness > 0 && freshness <= 3600 && node?.ownership === "scoped" && typeof node.keyId === "string" && /^[a-f0-9]{64}$/i.test(node?.receiptHash || "") && Number.isSafeInteger(node.epochSeq) && node.epochSeq >= 0 && [issued, received, verified].every((time) => Number.isFinite(time) && time <= now + 3e4 && now - time <= freshness * 1e3);
    results.push({
      id: `${role}-signed-presence`,
      status: live ? "PASSED" : "BLOCKED",
      code: !distinct ? "DISTINCT_APPROVED_NODE_BINDINGS_REQUIRED" : live ? "FRESH_OWNER_SCOPED_HUB_RECEIPT" : "MISSING_STALE_OR_UNSCOPED_RECEIPT",
      detail: "Existing role binding only. No enrollment, LAN adjacency, physical identity, campaign authority or action-chain acceptance is inferred."
    });
  }
  return results;
}

// scripts/offline/workflow/gateway.mjs
import fs3 from "node:fs";
import { isIP } from "node:net";
var interfaceName = (value) => typeof value === "string" && value !== "." && value !== ".." && /^[A-Za-z0-9_.:@-]{1,32}$/.test(value);
var ipv4Cidr = (value) => {
  if (typeof value !== "string") return false;
  const [ip, prefix, extra] = value.split("/");
  return isIP(ip) === 4 && extra === void 0 && (prefix === void 0 || /^\d{1,2}$/.test(prefix) && +prefix <= 32);
};
var read = (file) => {
  try {
    const fd = fs3.openSync(file, "r");
    try {
      const bytes = Buffer.alloc(64);
      return bytes.subarray(0, fs3.readSync(fd, bytes, 0, 64, 0)).toString("utf8").trim();
    } finally {
      fs3.closeSync(fd);
    }
  } catch {
    return null;
  }
};
function gatewayInventory({
  platform = process.platform,
  arch = process.arch,
  run = command,
  exists = fs3.existsSync,
  readSysfs = read,
  now = Date.now()
} = {}) {
  const base = {
    schema: "gp.pi1.gateway-inventory.v1",
    capturedAt: new Date(now).toISOString(),
    evidenceScope: "LOCAL_OS_NAMESPACE_OBSERVATION_NOT_NODE_ATTESTATION",
    ready: false,
    routingChangesAuthorized: false,
    mutations: [],
    limitations: [
      "Sequential non-atomic observations.",
      "No cable, VLAN trunk, bypass, recovery or enforcement verification.",
      "Two adapter candidates do not establish an approved inline topology.",
      "IPv6 routes and enforcement are not observed by this inventory.",
      "No MAC addresses, SSIDs, credentials, neighbors or packet payloads collected."
    ]
  };
  if (platform !== "linux" || arch !== "arm64") return { ...base, status: "NOT_RUN", code: "COLLECT_ON_NATIVE_ARM64_PI1" };
  try {
    const arrays = [
      ["-j", "-d", "link", "show"],
      ["-j", "-4", "address", "show"],
      ["-j", "-4", "route", "show", "table", "main"]
    ].map((args) => {
      const result = run("ip", args, void 0);
      if (!result.ok || Buffer.byteLength(result.stdout) > 131072) throw Error();
      const value = JSON.parse(result.stdout);
      if (!Array.isArray(value) || value.length > 256) throw Error();
      return value;
    });
    const [links, addresses, routes] = arrays;
    if (!links.length || links.some((link) => !interfaceName(link.ifname))) throw Error();
    const interfaces = links.filter((link) => link.ifname !== "lo").map((link) => {
      const name = link.ifname, sys = `/sys/class/net/${name}`;
      const wireless = exists(`${sys}/wireless`);
      const kind = link.linkinfo?.info_kind;
      const wiredCandidate = link.link_type === "ether" && !wireless && !kind && exists(`${sys}/device`) && readSysfs(`${sys}/type`) === "1";
      const carrier = readSysfs(`${sys}/carrier`);
      const ipv4 = [];
      for (const record of addresses.filter((row) => row.ifname === name)) {
        if (!Array.isArray(record.addr_info)) throw Error();
        for (const address of record.addr_info) {
          if (address.family !== "inet") continue;
          if (isIP(address.local) !== 4 || !Number.isInteger(address.prefixlen) || address.prefixlen < 0 || address.prefixlen > 32) throw Error();
          ipv4.push(`${address.local}/${address.prefixlen}`);
        }
      }
      return {
        name,
        wiredCandidate,
        wireless,
        carrier: carrier === "1" ? "present" : carrier === "0" ? "absent" : "unknown",
        operstate: ["UP", "DOWN", "UNKNOWN", "DORMANT", "LOWERLAYERDOWN", "NOTPRESENT", "TESTING"].includes(link.operstate) ? link.operstate : "unspecified",
        ipv4
      };
    });
    const mainRoutes = routes.map((route) => {
      if (!interfaceName(route.dev) || !(route.dst === "default" || ipv4Cidr(route.dst)) || route.gateway !== void 0 && isIP(route.gateway) !== 4) throw Error();
      return { destination: route.dst, interface: route.dev, ...route.gateway ? { gateway: route.gateway } : {} };
    });
    const wiredCandidateCount = interfaces.filter((link) => link.wiredCandidate).length;
    return {
      ...base,
      status: "OBSERVED",
      code: wiredCandidateCount >= 2 ? "TWO_WIRED_CANDIDATES_OBSERVED" : "TWO_SIDED_WIRED_PATH_NOT_ESTABLISHED",
      interfaces,
      mainRoutes,
      wiredCandidateCount,
      topologyApproved: false,
      recoveryVerified: false,
      forwardingEnabledByCollector: false
    };
  } catch {
    return { ...base, status: "BLOCKED", code: "LOCAL_IPROUTE2_INVENTORY_UNAVAILABLE_OR_UNSUPPORTED" };
  }
}

// scripts/offline/workflow/verify.mjs
async function verifyWorkflow(contract2, options, dependencies = {}) {
  const profile = contract2.profiles[options.profile];
  if (!profile) throw Error("UNKNOWN_PROFILE");
  const state = runtime(options.root, options.apiUrl);
  const { platform = process.platform, arch = process.arch, nodeVersion = process.versions.node, send = fetch, run = command, now = Date.now() } = dependencies;
  const checks = [], add = (id, ok, code, detail) => checks.push({ id, status: ok ? "PASSED" : "BLOCKED", code, detail });
  add("native-platform", platform === profile.platform && arch === profile.arch, "NATIVE_HOST_REQUIRED", `Required ${profile.platform}/${profile.arch}; observed ${platform}/${arch}.`);
  add("node-runtime", +nodeVersion.split(".")[0] >= profile.minimumNodeMajor, `NODE_${profile.minimumNodeMajor}_REQUIRED`, `This native role requires Node.js ${profile.minimumNodeMajor}+; no compiler/model qualification is inferred.`);
  for (const file of [profile.installer, profile.starter].filter(Boolean)) add(`source:${file}`, fs4.existsSync(path3.join(state.root, file)), "MAINTAINED_ENTRYPOINT_REQUIRED", "Source presence is not proof of running code or signed delivery.");
  const hubProfile = ["mac-hub", "hub-and-pis", "data-center-testbed"].includes(options.profile);
  if (options.profile !== "pi2") add("api-configuration", Boolean(state.api), "EXPLICIT_API_CONFIGURATION_REQUIRED", "Saved PORT or explicit loopback API required; no API port is guessed.");
  let listener = null;
  if (hubProfile) {
    add("local-identity-configuration", state.config.GP_AUTH_MODE === "local", "EXPLICIT_LOCAL_IDENTITY_REQUIRED", "Selected file only; not proof of the running API environment. Do not add cloud Clerk keys.");
    if (platform === "darwin" && state.api) {
      listener = macListener(state.root, new URL(state.api).port || 80, run);
      add("active-runtime-directory", listener.bindingVerified, listener.reason, listener.note || "Preserve any other runtime; directory matching does not verify its loaded entrypoint.");
    } else add("active-runtime-directory", false, "NATIVE_OBSERVATION_NOT_RUN", "Inspect the physical Mac listener before repair or cutover.");
  }
  const headers = sessionHeaders(options.sessionFile);
  const observe = async (id, url, predicate, detail, authenticated = false) => {
    const result = await jsonRead(url, { send, headers: authenticated ? headers : {} });
    const passed = result.ok && predicate(result.data) === true;
    checks.push({
      id,
      status: passed ? "PASSED" : "BLOCKED",
      code: passed ? "LIVE_RESPONSE_OBSERVED" : result.code || "EXPECTED_STATE_NOT_OBSERVED",
      ...result.httpStatus ? { httpStatus: result.httpStatus } : {},
      detail
    });
    return result;
  };
  if (state.api && options.profile !== "pi2") {
    await Promise.all([
      observe("api", `${state.api}/health`, (d) => d?.status === "ok", "Transport only; not native workflow acceptance."),
      observe("local-account-setup", `${state.api}/platform/setup-status`, (d) => d?.setupComplete === true, "Existing local setup; never creates or resets an account.")
    ]);
    if (hubProfile) {
      const serviceChecks = [
        observe("nucleus-decoder", `http://127.0.0.1:${state.decoderPort}/health`, (d) => d?.status === "ok", "Health only; not compression or enforcement acceptance.")
      ];
      if (options.profile !== "data-center-testbed") serviceChecks.push(
        observe("nucleus-encoder", `http://127.0.0.1:${state.encoderPort}/health`, (d) => d?.status === "ok", "Health only. An approved exact-byte roundtrip and codebook acceptance are still required."),
        observe("lsoa-storage", `${state.api}/lsoa/connection-check`, (d) => d?.service === "guardian-posse-lsoa" && d?.sessionStorageAvailable === true, "HTTP 500 is a Hub/gateway failure; a missing old-build route is not a successful storage check."),
        observe("ollama", `http://127.0.0.1:11434/api/tags`, (d) => Array.isArray(d?.models) && d.models.length > 0, "Loopback inventory only. No model prompt, download, training or cloud fallback.")
      );
      await Promise.all(serviceChecks);
      if (options.profile === "data-center-testbed") {
        checks.push({
          id: "pi1-nucleus-encoder",
          status: "NOT_RUN",
          code: "SOURCE_ENCODER_WORKLOAD_BINDING_REQUIRED",
          detail: "Require actual Pi 1 encoder execution bound to the approved source, runtime/profile and applicable codebook. Hub encoder health or signed Pi presence is not a substitute."
        });
        checks.push({
          id: "verigate-path-c-receipts",
          status: "NOT_RUN",
          code: "TWO_ENDED_VERIGATE_AND_RECEIVER_ACK_REQUIRED",
          detail: "Require freshly verified retained source-encode and Hub-decode evidence plus authenticated receiver acknowledgement and terminal disposition. No self-declared JSON acceptance."
        });
      }
      if (options.profile !== "data-center-testbed") checks.push({
        id: "integrated-spiderclaw",
        status: "NOT_RUN",
        code: "GOVERNED_ACTIVATION_WITNESS_REQUIRED",
        detail: "Use the maintained native SpiderClaw/Hub qualification procedure; service health alone cannot prove activation or enforcement."
      });
    }
    if (["hub-and-pis", "data-center-testbed"].includes(options.profile)) {
      if (options.pi1NodeId && options.pi1NodeId === options.pi2NodeId) throw Error("PI_ROLE_IDENTITIES_MUST_BE_DISTINCT");
      const roles = options.profile === "data-center-testbed" && !options.pi2NodeId ? ["pi1"] : ["pi1", "pi2"];
      const result = await jsonRead(`${state.api}/telemetry/hub-local/signed-fleet/mine`, { send, headers });
      if (result.ok) checks.push(...fleetChecks(result.data, { pi1: options.pi1NodeId, pi2: options.pi2NodeId }, now, roles));
      else for (const role of roles) checks.push({
        id: `${role}-signed-presence`,
        status: "BLOCKED",
        code: result.code,
        ...result.httpStatus ? { httpStatus: result.httpStatus } : {},
        detail: "Requires the issuing local Hub's authenticated owner-scoped signed registry. No fallback to cloud or shared-bearer presence."
      });
    }
  }
  let gatewayObservation;
  if (options.profile === "pi1") {
    gatewayObservation = gatewayInventory({ platform, arch, run, now });
    add(
      "gateway-local-inventory",
      gatewayObservation.status === "OBSERVED",
      gatewayObservation.code,
      "Read-only OS inventory, not an approved topology, trusted node attestation or verified recovery path."
    );
  }
  if (["pi1", "pi2"].includes(options.profile)) {
    const systemd = platform === "linux" ? run("systemctl", ["--version"], state.root) : { ok: false };
    add("systemd-available", systemd.ok, "NATIVE_SUPERVISION_REQUIRED", "Tool availability only; existing role-local supervisor and enrollment must be independently verified.");
    checks.push({ id: "role-local-governance", status: "NOT_RUN", code: "ENROLLED_NODE_ADAPTER_WITNESS_REQUIRED", detail: "Preserve this Pi's identity and credentials. Complete its existing role-local receipt/terminal verification; the Hub fleet read is separate." });
    checks.push({ id: "role-supervisor-activation", status: "NOT_RUN", code: "EXISTING_ROLE_SERVICE_BINDING_REQUIRED", detail: "Do not assume a generic SpiderClaw service is Pi 1 or Pi 2. Reuse the installed role's native supervisor." });
  }
  const acceptance = profile.requiredEvidence.map((id) => ({
    id,
    status: "NOT_RUN",
    code: "QUALIFIED_NATIVE_EVIDENCE_REQUIRED",
    detail: contract2.gates.find((g) => g.id === id)?.description
  }));
  const operationalChecksPassed = checks.length > 0 && checks.every((c) => c.status === "PASSED");
  return {
    schema: contract2.schema,
    mode: "READ_ONLY",
    profile: options.profile,
    capturedAt: new Date(now).toISOString(),
    selectedRoot: state.root,
    api: state.api,
    configurationScope: "Selected root only; never infer the active process's environment.",
    operationalChecksPassed,
    ready: false,
    productionReady: false,
    readiness: "NOT_READY",
    operatingIntent: contract2.operatingIntent,
    gatewayObservation,
    checks,
    acceptance,
    blockers: [...checks, ...acceptance].filter((c) => c.status !== "PASSED").map((c) => ({ id: c.id, code: c.code, status: c.status })),
    mutations: [],
    listener,
    nextAction: "Preserve the working installation. Resolve the named blocker in the bound runtime; use the runbook's native qualification steps. Do not reinstall, switch ports or paste shared keys."
  };
}

// scripts/offline/workflow/plan.mjs
import fs5 from "node:fs";
import path4 from "node:path";
import os from "node:os";
import { spawnSync as spawnSync2 } from "node:child_process";
function buildPlan(contract2, options, dependencies = {}) {
  const profile = contract2.profiles[options.profile], action = options.action;
  if (!profile || !["install", "start", "update", "repair"].includes(action)) throw Error("UNSUPPORTED_PLAN");
  const state = runtime(options.root, options.apiUrl);
  const platform = dependencies.platform || process.platform, arch = dependencies.arch || process.arch;
  const blockers = [], require2 = (ok, code) => {
    if (!ok) blockers.push(code);
  };
  require2(platform === profile.platform && arch === profile.arch, "NATIVE_ROLE_HOST_REQUIRED");
  require2(+(dependencies.nodeVersion || process.versions.node).split(".")[0] >= profile.minimumNodeMajor, `NODE_${profile.minimumNodeMajor}_REQUIRED`);
  if (["mac-hub", "hub-and-pis"].includes(options.profile)) require2(Boolean(state.api), "EXPLICIT_API_CONFIGURATION_REQUIRED");
  require2(options.profile !== "hub-and-pis" || action === "start", "FLEET_PROFILE_IS_OBSERVATION_ONLY");
  let script = action === "start" ? profile.starter : profile.installer;
  if (action === "repair") {
    script = null;
    blockers.push("REPAIR_IS_DIAGNOSTIC_ONLY_USE_BOUND_NATIVE_RECOVERY");
  }
  require2(Boolean(script), "NO_ROLE_ENTRYPOINT_FOR_ACTION");
  const args = [];
  if (action === "install") {
    require2(!state.existing && !fs5.existsSync(path4.join(state.root, ".nucleus")), "EXISTING_STATE_USE_APPROVED_UPDATE");
    require2(options.confirmFreshHost === true, "EXPLICIT_FRESH_HOST_CONFIRMATION_REQUIRED");
    if (["pi1", "pi2"].includes(options.profile)) {
      require2(!(dependencies.exists || fs5.existsSync)("/opt/spiderclaw"), "EXISTING_PI_RUNTIME_REQUIRES_ROLE_NATIVE_MAINTENANCE");
      require2(!process.env.PENTEST_PI_INSTALL_DIR || process.env.PENTEST_PI_INSTALL_DIR === "/opt/spiderclaw", "CUSTOM_PI_TARGET_REQUIRES_ROLE_NATIVE_MAINTENANCE");
    }
    if (options.profile === "mac-hub" && state.api) args.push("--port", new URL(state.api).port || "80");
    if (options.profile === "pi1") args.push("--role", "pi1", "--bundle-root", state.root);
  }
  if (action === "start") {
    require2(state.existing, "EXISTING_CONFIGURATION_REQUIRED");
    require2(Boolean(state.config.PORT), "SAVED_API_PORT_REQUIRED_FOR_START");
    require2(state.config.GP_AUTH_MODE === "local", "EXPLICIT_LOCAL_IDENTITY_REQUIRED");
  }
  if (action === "update") {
    require2(options.profile === "mac-hub", "ROLE_UPDATE_REQUIRES_EXISTING_NATIVE_PROCEDURE");
    require2(!state.existing && !fs5.existsSync(path4.join(state.root, ".nucleus")), "UPDATE_DESTINATION_MUST_BE_FRESH");
    require2(Boolean(options.migrateFrom), "EXPLICIT_EXISTING_ROOT_REQUIRED");
    require2(options.recoveryApproved === true, "ISOLATED_BACKUP_RESTORE_ACCEPTANCE_REQUIRED");
    require2(/^[a-f0-9]{40}$/i.test(options.expectedCommit || ""), "INDEPENDENT_EXACT_SOURCE_PIN_REQUIRED");
    if (options.migrateFrom) {
      const old = fs5.realpathSync(options.migrateFrom);
      require2(old !== state.root && path4.relative(old, state.root).startsWith(`..${path4.sep}`), "DISTINCT_NON_NESTED_ROOTS_REQUIRED");
      require2(path4.relative(state.root, old).startsWith(`..${path4.sep}`), "DISTINCT_NON_NESTED_ROOTS_REQUIRED");
      require2(fs5.existsSync(path4.join(old, ".env.offline")), "OLD_RUNTIME_CONFIGURATION_REQUIRED");
      args.push("--migrate-from", old, "--backup-restore-confirmed");
    }
    if (options.expectedCommit) args.push("--expected-source-commit", options.expectedCommit, "--production-baseline");
    if (state.api) args.push("--port", new URL(state.api).port || "80");
  }
  let listener = null;
  if (platform === "darwin" && state.api) {
    listener = macListener(state.root, new URL(state.api).port || 80, dependencies.run || command);
    require2(listener.portVacant === true, "PORT_NOT_PROVEN_VACANT_DO_NOT_STOP_OWNER");
  }
  const files = {};
  const macFiles = ["mac-hub", "hub-and-pis"].includes(options.profile) ? ["scripts/offline/start.sh", "scripts/offline/lib/hub-port-config.sh"] : [];
  for (const file of [script, ...macFiles].filter(Boolean)) {
    try {
      files[file] = digest(regular(contained(state.root, path4.join(state.root, file)), 2097152));
    } catch {
      blockers.push("REVIEWED_ENTRYPOINT_MISSING_OR_UNSUPPORTED");
    }
  }
  const env = path4.join(state.root, ".env.offline");
  const stat = fs5.existsSync(env) ? fs5.lstatSync(env) : null;
  const nativeEnvironment = ["mac-hub", "hub-and-pis"].includes(options.profile) ? {
    PORT: state.api ? new URL(state.api).port || "80" : "",
    NUCLEUS_ENCODER_PORT: String(state.encoderPort),
    NUCLEUS_DECODER_PORT: String(state.decoderPort),
    GUARDIAN_PORT: state.config.GUARDIAN_PORT || "5173",
    ...state.config.CORE_ONLY ? { CORE_ONLY: state.config.CORE_ONLY } : {}
  } : {};
  const snapshot = {
    root: state.root,
    rootInode: fs5.statSync(state.root).ino,
    profile: options.profile,
    action,
    script,
    args,
    files,
    nativeEnvironment,
    api: state.api,
    config: state.config,
    configFile: stat ? { ino: stat.ino, size: stat.size, mtimeMs: stat.mtimeMs } : null,
    contractHash: digest(contract2),
    listener,
    blockers: [...new Set(blockers)]
  };
  const approvalHash = digest(snapshot);
  return {
    schema: contract2.schema,
    mode: "PLAN_ONLY",
    ...snapshot,
    approvalHash,
    eligible: snapshot.blockers.length === 0,
    productionReady: false,
    mutations: [],
    approvalScope: "Exact planned delegation and observed state only. Not a release signature, loaded-code attestation, backup proof or production acceptance.",
    execution: "Existing native script only. Native checks/prompts remain in force. No implicit sudo, campaign execution or automatic restart/cutover."
  };
}
function executePlan(contract2, options, dependencies = {}) {
  const plan = buildPlan(contract2, options, dependencies);
  if (!plan.eligible || options.approvePlan !== plan.approvalHash) throw Error("PLAN_BLOCKED_OR_APPROVAL_MISMATCH");
  if (process.platform !== contract2.profiles[options.profile].platform || process.arch !== contract2.profiles[options.profile].arch) throw Error("NATIVE_EXECUTION_REQUIRED");
  const rootOwner = fs5.statSync(plan.root).uid;
  if (rootOwner !== process.getuid?.()) throw Error("OWNED_ROOT_REQUIRED");
  if (["pi1", "pi2"].includes(options.profile) && process.getuid?.() !== 0) throw Error("ROLE_INSTALL_REQUIRES_EXPLICIT_PRIVILEGED_OPERATOR");
  const home = dependencies.lockHome || os.homedir(), directory = path4.join(home, ".guardianposse-workflow");
  if (!fs5.existsSync(directory)) fs5.mkdirSync(directory, { mode: 448 });
  const stat = fs5.lstatSync(directory);
  if (!stat.isDirectory() || stat.isSymbolicLink() || stat.uid !== process.getuid?.() || stat.mode & 63) throw Error("PRIVATE_OPERATOR_LOCK_REQUIRED");
  const lock = path4.join(directory, "host-action.lock");
  fs5.mkdirSync(lock, { mode: 448 });
  try {
    const rechecked = buildPlan(contract2, options, dependencies);
    if (rechecked.approvalHash !== plan.approvalHash) throw Error("PLAN_DRIFTED");
    const env = { ...process.env };
    if (Object.keys(plan.nativeEnvironment).length) {
      for (const key of ["PORT", "NUCLEUS_ENCODER_PORT", "NUCLEUS_DECODER_PORT", "GUARDIAN_PORT", "CORE_ONLY"]) delete env[key];
      Object.assign(env, plan.nativeEnvironment);
    }
    const run = dependencies.execute || ((program, args, cwd) => spawnSync2(program, args, { cwd, stdio: "inherit", env }));
    const result = run("/bin/bash", [path4.join(plan.root, plan.script), ...plan.args], plan.root);
    return {
      schema: contract2.schema,
      mode: "NATIVE_DELEGATION",
      action: plan.action,
      profile: plan.profile,
      exitCode: Number.isInteger(result.status) ? result.status : 1,
      productionReady: false,
      readiness: "NOT_READY",
      note: "Native script result only; run verify after activation. Interrupted/failed execution is not rolled back by deleting the controller lock."
    };
  } finally {
    fs5.rmdirSync(lock);
  }
}

// scripts/offline/hub-workflow.mjs
var contract = typeof define_HUB_INSTALLATION_CONTRACT_default !== "undefined" ? define_HUB_INSTALLATION_CONTRACT_default : JSON.parse(fs6.readFileSync(new URL("../../config/hub-installation-contract.json", import.meta.url), "utf8"));
function parse(args) {
  const mode = args.shift();
  if (!["check", "verify", "status", "plan", "run"].includes(mode)) throw Error("CHOOSE_CHECK_VERIFY_STATUS_PLAN_OR_RUN");
  const options = { mode, profile: "mac-hub" };
  const values = {
    "--root": "root",
    "--profile": "profile",
    "--api-url": "apiUrl",
    "--action": "action",
    "--session-file": "sessionFile",
    "--pi1-node-id": "pi1NodeId",
    "--pi2-node-id": "pi2NodeId",
    "--migrate-from": "migrateFrom",
    "--expected-commit": "expectedCommit",
    "--approve-plan": "approvePlan",
    "--report": "report"
  };
  const flags = { "--confirm-fresh-host": "confirmFreshHost", "--recovery-approved": "recoveryApproved", "--json": "json" };
  const seen = /* @__PURE__ */ new Set();
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (seen.has(arg)) throw Error("DUPLICATE_ARGUMENT");
    seen.add(arg);
    if (flags[arg]) options[flags[arg]] = true;
    else if (values[arg] && args[index + 1] && !args[index + 1].startsWith("--")) options[values[arg]] = args[++index];
    else throw Error("INVALID_ARGUMENT");
  }
  if (!options.root || !path5.isAbsolute(options.root) || !Object.hasOwn(contract.profiles, options.profile)) throw Error("EXPLICIT_ABSOLUTE_ROOT_AND_PROFILE_REQUIRED");
  if (options.approvePlan && !/^[a-f0-9]{64}$/.test(options.approvePlan)) throw Error("INVALID_PLAN_APPROVAL");
  for (const field of ["pi1NodeId", "pi2NodeId"]) if (options[field] && !/^[A-Za-z0-9._:-]{1,128}$/.test(options[field])) throw Error("INVALID_PUBLIC_NODE_BINDING");
  if (mode !== "run" && options.approvePlan) throw Error("APPROVAL_ONLY_APPLIES_TO_RUN");
  return options;
}
function writeReport(file, result) {
  const parent = fs6.realpathSync(path5.dirname(path5.resolve(file))), stat = fs6.statSync(parent);
  if (stat.uid !== process.getuid?.() || stat.mode & 63) throw Error("REPORT_DIRECTORY_MUST_BE_OWNER_PRIVATE");
  fs6.writeFileSync(path5.join(parent, path5.basename(file)), JSON.stringify(result, null, 2) + "\n", { flag: "wx", mode: 384 });
}
async function main(args) {
  if (!args.length || args.includes("--help")) {
    console.log(`Guardian Posse consolidated native workflow (${contract.schema})
Read-only: check | verify | status --root /absolute/checkout --profile ${Object.keys(contract.profiles).join("|")} [--api-url http://127.0.0.1:<saved-port>/api] [--json]
Plan only: plan --action install|start|update|repair --root /absolute/checkout --profile ROLE
Native delegation: run with the IDENTICAL plan arguments and --approve-plan EXACT_HASH.
Fresh installation requires --confirm-fresh-host. Update requires a separate fresh candidate,
--migrate-from /existing/root --expected-commit FULL_PIN --recovery-approved.
No implicit sudo, automatic repair, remote execution, enrollment, scanning or shared keys.
Fleet: --pi1-node-id ID --pi2-node-id ID [--session-file OWNER_PRIVATE_FILE].
--report FILE explicitly writes one new report in an existing owner-private directory.
Read-only 0 = scoped operational checks passed; 2 = blocked/not run; 1 = invalid/refused.
Plan hash approval is NOT release authentication or production acceptance.`);
    return 0;
  }
  const options = parse([...args]);
  let result, code;
  if (options.mode === "plan") {
    result = buildPlan(contract, options);
    code = result.eligible ? 0 : 2;
  } else if (options.mode === "run") {
    result = executePlan(contract, options);
    code = result.exitCode;
  } else {
    result = await verifyWorkflow(contract, options);
    code = result.operationalChecksPassed ? 0 : 2;
  }
  if (options.report) writeReport(options.report, result);
  console.log(JSON.stringify(result, null, 2));
  return code;
}
if (process.argv[1] && fs6.existsSync(process.argv[1]) && fs6.realpathSync(process.argv[1]) === fs6.realpathSync(fileURLToPath(import.meta.url))) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }).catch((error) => {
    console.error(JSON.stringify({
      schema: contract.schema,
      status: "REFUSED",
      code: /^[A-Z0-9_]+$/.test(error.message) ? error.message : "INVALID_OR_UNAVAILABLE_CONFIGURATION",
      productionReady: false,
      note: "No configuration, credentials, raw response bodies or process arguments are printed. A failed native script may already have completed earlier phases."
    }));
    process.exitCode = 1;
  });
}
export {
  contract,
  main,
  parse
};
