/** GET-only monitor. No API mutation, arbitrary commands, identity joining, or cloud fallback. */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { canonicalGovernance } from "../../artifacts/guardian-qs/src/lib/hub-governance-telemetry.ts";

export const digest = value => crypto.createHash("sha256").update(canonicalGovernance(value)).digest("hex");
const fail = code => { throw Object.assign(new Error(code), { safeCode: code }); };
const exactKeys = (value, allowed) => value && typeof value === "object" && !Array.isArray(value) &&
  Object.keys(value).every(key => allowed.includes(key));
export function validateMonitorConfig(raw) {
  if (!exactKeys(raw, ["schema", "intervalSeconds", "targets"]) ||
      raw.schema !== "gp.hub.governance-monitor-config.v1" ||
      !Number.isInteger(raw.intervalSeconds) || raw.intervalSeconds < 30 || raw.intervalSeconds > 3600 ||
      !Array.isArray(raw.targets) || raw.targets.length < 1 || raw.targets.length > 20) fail("invalid_monitor_config");
  const seen = new Set();
  for (const target of raw.targets) {
    if (!exactKeys(target, ["mode", "apiBase", "projectId", "localOwnerId", "credential"]) ||
        !["offline", "online"].includes(target.mode) ||
        !Number.isSafeInteger(target.projectId) || target.projectId < 1 ||
        !exactKeys(target.credential, ["service", "account"]) ||
        !["service", "account"].every(key => typeof target.credential[key] === "string" &&
          /^[^\x00-\x1f\x7f]{1,160}$/.test(target.credential[key]))) fail("invalid_target");
    let url;
    try { url = new URL(target.apiBase); } catch { fail("invalid_api_origin"); }
    if (url.username || url.password || url.search || url.hash || url.pathname !== "/" ||
        !["http:", "https:"].includes(url.protocol)) fail("invalid_api_origin");
    const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
    if (target.mode === "offline" && !loopback) fail("offline_requires_loopback");
    if (target.mode === "online" && (url.protocol !== "https:" || loopback)) fail("online_requires_https");
    if (target.mode === "offline" && (typeof target.localOwnerId !== "string" ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(target.localOwnerId)))
      fail("offline_owner_required");
    if (target.mode === "online" && target.localOwnerId !== undefined) fail("online_local_identity_forbidden");
    const key = `${target.mode}:${url.origin}:${target.projectId}`;
    if (seen.has(key)) fail("duplicate_target");
    seen.add(key);
  }
  return raw;
}
export async function readMonitorJSON(url, token, { fetchImpl = fetch, signal } = {}) {
  if (typeof token !== "string" || !token.trim() || token.length > 16384 || /[\r\n]/.test(token)) fail("credential_unavailable");
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, { once: true });
  if (signal?.aborted) cancel();
  const timer = setTimeout(cancel, 12000);
  try {
    const response = await fetchImpl(url, {
      method: "GET", redirect: "error", credentials: "omit", cache: "no-store",
      signal: controller.signal, headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    });
    if (!response.ok) fail([401, 403, 404].includes(response.status) ? `http_${response.status}` : "source_unavailable");
    if (!(response.headers.get("content-type") ?? "").includes("application/json")) fail("non_json_response");
    if (!response.body) fail("empty_response");
    const reader = response.body.getReader();
    const chunks = [];
    let size = 0;
    try {
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        size += next.value.byteLength;
        if (size > 4 * 1024 * 1024) fail("response_limit");
        chunks.push(next.value);
      }
    } catch (error) { await reader.cancel().catch(() => {}); throw error; }
    finally { reader.releaseLock(); }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", cancel);
  }
}
export async function runMonitorCycle(config, { getToken, checkSnapshot, fetchImpl = fetch, signal, now = () => new Date().toISOString() }) {
  validateMonitorConfig(config);
  const results = [];
  for (const target of config.targets) {
    if (signal?.aborted) break;
    const api = new URL(target.apiBase).origin;
    const sourceDigest = digest({ mode: target.mode, api, projectId: target.projectId,
      localOwnerId: target.localOwnerId ?? null });
    try {
      // Resolve an explicitly configured existing credential afresh on every cycle.
      const token = await getToken(target.credential, signal);
      if (target.mode === "offline") {
        const me = await readMonitorJSON(`${api}/api/platform/me`, token, { fetchImpl, signal });
        if (me?.user?.active !== true || me.user.id !== target.localOwnerId) fail("local_identity_mismatch");
      }
      const prefix = target.mode === "offline" ? "/platform/hub-governor" : "/guardian-governor";
      const raw = await readMonitorJSON(`${api}/api${prefix}/evidence?projectId=${target.projectId}`, token, { fetchImpl, signal });
      const { assurance } = await checkSnapshot(raw, {
        projectId: target.projectId, localOwnerId: target.localOwnerId, checkedAt: now(),
      });
      results.push({ sourceDigest, mode: target.mode, ...assurance });
    } catch (error) {
      results.push({ sourceDigest, mode: target.mode, checkedAt: now(), status: "unavailable",
        reason: error?.safeCode ?? "verification_failed", evidenceSha256: null,
        signature: "NOT_PROVIDED", nativeAcceptance: "NOT_VERIFIED", systemChanges: "human-approval-required" });
    }
  }
  return results;
}
/** Private, bounded, append-only monitor receipts; not primary Governor receipts or signed proof. */
export function openMonitorJournal(directory, policyDigest) {
  if (!/^[a-f0-9]{64}$/.test(policyDigest)) fail("invalid_policy_digest");
  const root = path.resolve(directory);
  const stat = fs.lstatSync(root);
  if (!stat.isDirectory() || stat.isSymbolicLink() || (stat.mode & 0o077) ||
      (process.getuid && stat.uid !== process.getuid())) fail("private_output_directory_required");
  const file = path.join(root, "checks.jsonl");
  const fd = fs.openSync(file, fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | fs.constants.O_NOFOLLOW, 0o600);
  let previous = "0".repeat(64), sequence = 0, bytes = 0, closed = false;
  return {
    append(results) {
      if (closed) fail("journal_closed");
      const record = { format: "gp.hub.governance-monitor-receipt.v1", sequence: sequence + 1,
        predecessorHash: previous, policyDigest, results, signature: "NOT_PROVIDED",
        proofScope: "monitor-observations-not-primary-governor-or-enforcement" };
      const receiptHash = digest(record);
      const line = canonicalGovernance({ ...record, receiptHash }) + "\n";
      const length = Buffer.byteLength(line);
      if (bytes + length > 16 * 1024 * 1024 || sequence >= 10000) fail("journal_capacity_requires_operator_rotation");
      fs.writeFileSync(fd, line);
      fs.fsyncSync(fd);
      sequence++; bytes += length; previous = receiptHash;
      return { sequence, receiptHash };
    },
    close() { if (!closed) { fs.closeSync(fd); closed = true; } },
  };
}