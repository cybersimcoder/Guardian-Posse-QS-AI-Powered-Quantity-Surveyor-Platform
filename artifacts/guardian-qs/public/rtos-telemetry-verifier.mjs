// Dependency-free browser and Node verifier. Integrity under a run key is not
// device enrollment, independently approved publication or timing qualification.
export const canonicalRtos = value => value === null || typeof value !== "object" ? JSON.stringify(value)
  : Array.isArray(value) ? `[${value.map(canonicalRtos).join(",")}]`
    : `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonicalRtos(value[k])}`).join(",")}}`;
const enc = new TextEncoder();
const hex = bytes => [...new Uint8Array(bytes)].map(b => b.toString(16).padStart(2, "0")).join("");
const b64 = s => {
  if (typeof s !== "string" || s.length > 1024 || !/^[A-Za-z0-9+/]+={0,2}$/.test(s) || s.length % 4) throw Error("Invalid base64");
  return Uint8Array.from(atob(s), c => c.charCodeAt(0));
};
const requireThat = (ok, message) => { if (!ok) throw Error(message); };
const POLICY = { mode: "hosted-posix", taskId: "bounded-digest", allowedTaskIds: ["bounded-digest"], budgetMs: 1000, leaseMs: 60000, externalEffects: false };
export async function verifyRtosRun(run, expectedFingerprint, subtle = globalThis.crypto?.subtle) {
  const verifiedAt = new Date().toISOString();
  try {
    requireThat(subtle, "WebCrypto unavailable; nothing was verified");
    requireThat(run?.schema === "gp.rtos-telemetry.run.v1" && run.source === "api-host" &&
      /^[a-f0-9-]{36}$/.test(run.runId) && Number.isFinite(Date.parse(run.createdAt)), "Wrong run schema, identity or source");
    requireThat(run.signingTrust === "Ephemeral per-run Ed25519 key; not enrolled device identity or independently approved publication authority" &&
      run.executionScope === "Actual fixed, bounded API-host worker execution. No Mac/Pi connection, native scheduler qualification, external commands or persistent account audit history. Signing and export are outside the measured interval.",
    "Unrecognized run-level trust or execution claims");
    const sha = async text => hex(await subtle.digest("SHA-256", enc.encode(text)));
    const spki = b64(run.publicKeySpkiBase64);
    const fingerprint = hex(await subtle.digest("SHA-256", spki));
    requireThat(fingerprint === run.keyFingerprint && (!expectedFingerprint || expectedFingerprint === fingerprint), "Signing-key fingerprint mismatch");
    const key = await subtle.importKey("spki", spki, { name: "Ed25519" }, false, ["verify"]);
    requireThat(Array.isArray(run.receipts) && run.receipts.length === 3, "Exactly three ordered receipts required");
    let predecessor = "0".repeat(64);
    const receipts = [];
    for (const [i, r] of run.receipts.entries()) {
      requireThat(typeof r.payloadJson === "string" && r.payloadJson.length <= 32768, "Invalid receipt size");
      requireThat(await sha(r.payloadJson) === r.receiptHash, "Receipt hash mismatch");
      requireThat(await subtle.verify("Ed25519", key, b64(r.signatureBase64),
        enc.encode("gp.rtos-telemetry.receipt.v1\n" + r.payloadJson)), "Invalid Ed25519 signature");
      const p = JSON.parse(r.payloadJson);
      requireThat(canonicalRtos(p) === r.payloadJson, "Noncanonical signed payload");
      requireThat(p.schema === "gp.rtos-telemetry.receipt.v1" && p.runId === run.runId &&
        p.runCreatedAt === run.createdAt && p.sequence === i + 1 &&
        p.caseId === ["allowed", "denied", "expired"][i], "Receipt run or order mismatch");
      requireThat(p.predecessorHash === predecessor && r.predecessorHash === predecessor, "Broken receipt chain");
      requireThat(p.mode === "hosted-posix" && p.source === "api-host" && p.targetConnected === false, "Wrong execution provenance");
      requireThat(canonicalRtos(p.policy) === canonicalRtos(POLICY) && await sha(canonicalRtos(p.policy)) === p.policyDigest &&
        await sha(canonicalRtos(p.request)) === p.requestDigest && p.request.policyDigest === p.policyDigest &&
        p.request.source === "api-host" && p.request.action === "execute", "Invalid request or policy binding");
      requireThat(p.request.taskId === (i === 1 ? "unapproved-device-control" : "bounded-digest") &&
        p.grant.taskId === "bounded-digest" && Number.isSafeInteger(p.grant.issuedAt) &&
        Number.isSafeInteger(p.grant.expiresAt) && p.grant.expiresAt > p.grant.issuedAt &&
        p.grant.expiresAt - p.grant.issuedAt <= POLICY.leaseMs, "Wrong task or authorization scope");
      const m = p.measurement;
      requireThat(m?.clock === "process.hrtime.bigint" && /^\d{1,16}$/.test(m.elapsedNs) &&
        Number.isFinite(m.durationMs) && m.durationMs >= 0 && m.durationMs === Number(m.elapsedNs) / 1e6 &&
        m.budgetMs === POLICY.budgetMs && Number.isFinite(Date.parse(m.startedAt)) &&
        Number.isFinite(Date.parse(m.endedAt)), "Invalid measured interval or budget");
      const requestAt = Date.parse(m.startedAt);
      requireThat(p.grant.issuedAt <= requestAt && (i === 2 ? p.grant.expiresAt <= requestAt : requestAt < p.grant.expiresAt), "Grant window contradicts outcome");
      const logs = p.executionLog;
      requireThat(Array.isArray(logs) && logs.length >= 3 && logs.length <= 9 &&
        logs.every((e, n) => e.sequence === n + 1 && Number.isFinite(Date.parse(e.recordedAt)) &&
          typeof e.message === "string" && typeof e.outcome === "string" &&
          e.details && typeof e.details === "object" && !Array.isArray(e.details) &&
          /^\d{1,16}$/.test(e.monotonicOffsetNs) && (n === 0 ||
            BigInt(e.monotonicOffsetNs) >= BigInt(logs[n - 1].monotonicOffsetNs))) &&
        logs[0].eventType === "request_received" && logs.at(-1).eventType === "terminal_recorded" &&
        logs.at(-1).outcome === p.decision &&
        BigInt(logs.at(-1).monotonicOffsetNs) >= BigInt(m.elapsedNs), "Incomplete or unordered execution log");
      requireThat(m.boundary === (m.jobExecuted
        ? "Policy gate, worker startup, fixed digest workload and awaited worker termination; excludes terminal receipt signing"
        : "Authorization gate only; no task execution") &&
        p.observationScope === "Same-process API-host instrumentation; not native RTOS scheduling, independent OS observation, clock attestation or WCET qualification",
      "Unrecognized measurement or observation boundary");
      if (i > 0) {
        const expected = i === 1 ? ["request_received", "policy_evaluated", "terminal_recorded"]
          : ["request_received", "policy_evaluated", "lease_checked", "terminal_recorded"];
        requireThat(p.decision === (i === 1 ? "denied" : "expired") && p.workerStarts === 0 &&
          m.jobExecuted === false && p.outputSha256 === null && p.iterations === 0 && p.failure === null &&
          canonicalRtos(logs.map(e => e.eventType)) === canonicalRtos(expected), "Blocked request reports execution");
      } else {
        requireThat(["completed", "deadline_missed", "timeout", "failed"].includes(p.decision) &&
          [0, 1].includes(p.workerStarts) && m.jobExecuted === (p.workerStarts === 1), "Invalid execution terminal state");
        const success = p.decision === "completed" || p.decision === "deadline_missed";
        const expected = ["request_received", "policy_evaluated", "lease_checked",
          ...(p.workerStarts ? ["worker_started"] : []), success ? "worker_result" : "worker_failed",
          ...(p.workerStarts ? ["worker_stopped"] : []), "terminal_recorded"];
        requireThat(canonicalRtos(logs.map(e => e.eventType)) === canonicalRtos(expected), "Worker lifecycle log mismatch");
        if (success) {
          requireThat(p.workerStarts === 1 && p.iterations === 256 && p.failure === null &&
            p.outputSha256 === await sha("GP_RTOS_BOUNDED_TASK_V1\n".repeat(128 * 256)) &&
            (p.decision === "completed" ? m.durationMs <= m.budgetMs : m.durationMs > m.budgetMs), "Work result or budget outcome mismatch");
        } else requireThat(p.outputSha256 === null && p.iterations === 0 &&
          p.failure === (p.decision === "timeout" ? "worker_timeout" : "worker_failed"), "Invalid failure evidence");
      }
      receipts.push({ ok: true, payload: p });
      predecessor = r.receiptHash;
    }
    return { ok: true, receipts, verifiedAt, keyFingerprint: fingerprint,
      trust: "Integrity verified under this run key only; no device identity, clock attestation or WCET qualification" };
  } catch (error) {
    return { ok: false, receipts: [], verifiedAt, error: error instanceof Error ? error.message : String(error) };
  }
}
if (typeof process !== "undefined" && process.argv?.[1] &&
    import.meta.url.endsWith("/rtos-telemetry-verifier.mjs")) void (async () => {
  const { pathToFileURL } = await import("node:url");
  if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
      const [file, fingerprint, ...extra] = process.argv.slice(2);
      requireThat(file && /^[a-f0-9]{64}$/.test(fingerprint ?? "") && !extra.length,
        "Usage: node rtos-telemetry-verifier.mjs BUNDLE.json EXPECTED_KEY_SHA256");
      const { readFileSync, statSync } = await import("node:fs");
      requireThat(file === "-" || (statSync(file).isFile() && statSync(file).size <= 262144), "Evidence file too large");
      const text = readFileSync(file === "-" ? 0 : file, "utf8");
      requireThat(Buffer.byteLength(text) <= 262144, "Evidence exceeds 256 KiB");
      const { webcrypto } = await import("node:crypto");
      const result = await verifyRtosRun(JSON.parse(text), fingerprint, webcrypto.subtle);
      process.stdout.write(JSON.stringify(result, null, 2) + "\n");
      if (!result.ok) process.exitCode = 1;
    } catch (error) { process.stderr.write("Verification FAILED: " + error.message + "\n"); process.exitCode = 1; }
  }
})();
