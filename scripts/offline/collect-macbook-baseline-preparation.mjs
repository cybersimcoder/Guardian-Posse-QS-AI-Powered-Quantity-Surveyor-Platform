#!/usr/bin/env node
/**
 * Read-only preparation, NOT installation or acceptance.
 * No credential initialization, Keychain access, private-key-body reads,
 * service commands, model execution, database reads or repository mutation.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { collectInventory } from "./collect-native-appliance-inventory.mjs";
import { collectHubPreflight, parsePort } from "./collect-mac-hub-live-preflight.mjs";

export const REPOSITORY = "https://github.com/cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git";
export const TOOLS = [
  ["guardian-qs", "Guardian Posse Hub / QS", "/"],
  ["api-server", "Shared API", "/api"],
  ["guardianposse-grid", "GP PCM / Nucleus / VeriGate", "/guardianposse-grid/"],
  ["ai-governance-evidence", "AI Governance Evidence", "/ai-governance-evidence/"],
  ["guardian-crm", "Guardian CRM", "/guardian-crm/"],
  ["kojie-talent-scout", "Kojie Talent Scout", "/kojie-talent-scout/"],
  ["kojie-tools", "Kojie nuclear tools", "/kojie-tools/"],
  ["forward-plan-engine", "Forward Plan Engine", "/forward-plan-engine/"],
  ["verified-legal-ai", "Verified Legal AI", "/verified-legal-ai/"],
  ["sovereign-wl-composer", "White-label Composer", "/sovereign-wl-composer/"],
  ["lsoa-desktop-agent", "LSOA product page (not native Electron)", "/lsoa-desktop-agent/"],
  ["bfs-recruiter-guide-reference", "BFS reference deck", "/bfs-recruiter-guide-reference/"],
  ["autospec", "AutoSpec source (registration needs verification)", null],
];
const sha = value => crypto.createHash("sha256").update(value).digest("hex");
function present(file) {
  try { fs.lstatSync(file); return true; }
  catch (e) { if (e.code === "ENOENT") return false; throw e; }
}
function regular(file, maxBytes) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const st = fs.fstatSync(fd);
    if (!st.isFile() || st.size > maxBytes) throw new Error("Bounded regular file required.");
    return fs.readFileSync(fd, "utf8");
  } finally { fs.closeSync(fd); }
}
function git(root, args) {
  const r = spawnSync("git", ["--no-pager", "-c", "core.fsmonitor=false",
    "-c", "core.hooksPath=/dev/null", "-C", root, ...args], {
    env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" }, encoding: "utf8",
    timeout: 5000, maxBuffer: 65536, stdio: ["ignore", "pipe", "pipe"],
  });
  return !r.error && r.status === 0 ? r.stdout.trim() : null;
}
export function safeRepository(value) {
  if (typeof value !== "string") return null;
  if (value === "git@github.com:cybersimcoder/Guardian-Posse-QS-AI-Powered-Quantity-Surveyor-Platform.git") return REPOSITORY;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.hostname !== "github.com" || url.port || url.search || url.hash) return null;
    url.username = ""; url.password = "";
    return url.href === REPOSITORY ? REPOSITORY : null;
  } catch { return null; }
}
function sourceInventory(root) {
  const info = fs.lstatSync(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error("Existing Hub root must be a regular directory, not a symlink.");
  const top = git(root, ["rev-parse", "--show-toplevel"]);
  const exactCheckout = top !== null && path.resolve(top) === fs.realpathSync(root);
  const head = exactCheckout ? git(root, ["rev-parse", "HEAD"]) : null;
  const changed = exactCheckout ? git(root, ["status", "--porcelain=v1", "--untracked-files=no"]) : null;
  const untracked = exactCheckout ? git(root, ["ls-files", "--others", "--exclude-standard"]) : null;
  let freeBytes = null;
  try {
    const st = fs.statfsSync(root), free = st.bavail * st.bsize;
    if (Number.isSafeInteger(free) && free >= 0) freeBytes = free;
  } catch { /* unavailable stays unknown */ }
  return {
    currentCommit: /^[a-f0-9]{40}$/.test(head ?? "") ? head : null,
    exactCheckoutRoot: exactCheckout,
    declaredOrigin: exactCheckout ? safeRepository(git(root, ["remote", "get-url", "origin"])) : null,
    trackedChanges: changed === null ? null : changed.length > 0,
    untrackedFileCount: untracked === null ? null : untracked ? untracked.split("\n").length : 0,
    freeBytes, freshDestinationOccupied: present(path.join(path.dirname(root), "GuardianPosseHub-fresh")),
    loadedApiMatchesCheckout: "UNVERIFIED",
    githubParity: "UNVERIFIED",
    tools: TOOLS.map(([directory, title, declaredPreviewPath]) => {
      let sourcePresent = false, buildScriptPresent = false;
      try {
        const p = JSON.parse(regular(path.join(root, "artifacts", directory, "package.json"), 65536));
        sourcePresent = p.name === `@workspace/${directory}`;
        buildScriptPresent = typeof p.scripts?.build === "string";
      } catch { /* no source proof */ }
      return { directory, title, declaredPreviewPath, sourcePresent, buildScriptPresent,
        nativeStartup: "UNVERIFIED", navigation: "UNVERIFIED", functionalBridge: "UNVERIFIED" };
    }),
    nativeLsoaSourcePresent: present(path.join(root, "desktop/lsoa-agent/src-main/skill-governance.ts")),
  };
}

/** Explicit file selection only. Public fingerprints are observations, not trusted enrollment. */
export function inspectPem(file) {
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.isFile() || stat.size > 65536) throw new Error("PEM must be a bounded regular file.");
    // Read only the first line until LF. Never read any private-key body.
    let header = "";
    const byte = Buffer.alloc(1);
    for (let i = 0; i < 96; i++) {
      if (!fs.readSync(fd, byte, 0, 1, i) || byte[0] === 10) break;
      header += String.fromCharCode(byte[0]);
    }
    header = header.replace(/\r$/, "");
    const privateHeader = /^-----BEGIN (?:ENCRYPTED |RSA |EC )?PRIVATE KEY-----$/.test(header);
    const ownerMatches = !process.getuid || stat.uid === process.getuid();
    const publicHeader = /^-----BEGIN (?:RSA )?PUBLIC KEY-----$/.test(header);
    const result = { selectionId: sha(path.resolve(file)).slice(0, 16),
      kind: privateHeader ? "PRIVATE_PEM_HEADER_ONLY" : publicHeader ? "PUBLIC_PEM" : "UNSUPPORTED_HEADER",
      encryptedPrivateHeader: header === ["-----BEGIN ", "ENCRYPTED PRIVATE KEY-----"].join(""),
      ownerMatches, privatePermissionsRestricted: (stat.mode & 0o077) === 0,
      publicFingerprint: null, algorithm: null, purpose: "UNASSIGNED", trust: "NOT_VERIFIED",
      privateKeyBodyRead: false, keyPairMatch: "NOT_TESTED" };
    if (publicHeader) {
      const key = crypto.createPublicKey(fs.readFileSync(fd, "utf8"));
      result.publicFingerprint = `sha256:${sha(key.export({ type: "spki", format: "der" }))}`;
      result.algorithm = key.asymmetricKeyType;
    }
    return result;
  } finally { fs.closeSync(fd); }
}

export async function collectPreparation({
  root = path.join(os.homedir(), "GuardianPosseHub"), port = 8080, pemFiles = [],
  platform = process.platform, arch = process.arch,
  inventory = () => collectInventory("mac-hub"),
  source = sourceInventory, preflight = collectHubPreflight,
} = {}) {
  const selectedPort = parsePort(port);
  if (!Array.isArray(pemFiles) || pemFiles.length > 16 || !pemFiles.every(f => typeof f === "string" && path.isAbsolute(f))) {
    throw new Error("Select at most 16 explicit absolute PEM paths.");
  }
  const hardware = inventory();
  const native = platform === "darwin" && arch === "arm64" && hardware.targetHardwareMatch === "matches";
  const report = { schema: "gp.macbook.baseline-preparation.v1", capturedAt: new Date().toISOString(),
    scope: "READ_ONLY_PREPARATION", status: "NOT_READY", baselineAccepted: false,
    hardware, source: null, localPreflight: null, pemInventory: [], keychain: "NOT_READ",
    selectedPort, portMatchesRuntimeConfiguration: "UNVERIFIED",
    blockers: [
      "Reviewed current source must be published and independently pinned before fresh clone.",
      "All-product native startup, navigation, authentication, records and bridges need live acceptance.",
      "Nucleus exact-byte restore plus retained PCM/VeriGate evidence has not been exercised.",
      "Key purpose, independent trust, enrollment and continuity need operator review.",
      "Restart, reboot, backups and recovery have not been accepted.",
    ] };
  if (!native) {
    report.blockers.unshift("This collector must run on the target native Apple Silicon Mac; no source/key/API probes were performed.");
    return report;
  }
  report.source = source(root);
  report.localPreflight = await preflight({ port: selectedPort, inventory: () => hardware });
  report.pemInventory = pemFiles.map(inspectPem);
  return report;
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const options = { pemFiles: [] }, args = process.argv.slice(2);
    for (let i = 0; i < args.length; i += 2) {
      if (!args[i + 1] || !["--root", "--port", "--pem"].includes(args[i])) throw new Error("Usage: --root PATH --port NUMBER [--pem ABSOLUTE_PATH ...]");
      if (args[i] === "--pem") options.pemFiles.push(args[i + 1]);
      else options[args[i].slice(2)] = args[i + 1];
    }
    console.log(JSON.stringify(await collectPreparation(options), null, 2));
    process.exitCode = 20; // Observations never declare a baseline accepted.
  } catch {
    console.error("Preparation collection blocked. Check the native target, literal port, regular Hub directory and explicit PEM selections. No installation or key changes were made.");
    process.exitCode = 21;
  }
}
