/**
 * CONTINUOUS MONITORING ENTRYPOINT (RMF step 7 / CA.L2-3.12.3)
 * ─────────────────────────────────────────────────────────────────────────────
 * Turns the one-time assessment snapshot into a repeatable program. Designed to
 * run on a schedule (cron / systemd timer) inside the enclave. It re-checks the
 * security posture and emits a structured verdict; on FAILURE it exits non-zero
 * so the operator's scheduler can alert.
 *
 * HONESTY BOUNDARY:
 *   * This is LOG-BASED monitoring. It produces machine-readable evidence and a
 *     non-zero exit on failure. It does NOT itself page anyone — wiring the exit
 *     code / JSON into a SOC, email, or alerting pipeline is an operator step
 *     (AU.L2-3.3.4). We do not pretend to deliver alerts we don't deliver.
 *   * Checks degrade honestly: development reports unavailable evidence as
 *     `skip`; production converts every skip to `fail`, so a high-posture result
 *     cannot be issued while critical evidence is missing.
 */

import { readFileSync, statSync } from "node:fs";
import path from "node:path";
import { hostAllowed } from "./egressGuard.js";
import { cryptoAttestation } from "../lib/cryptoAttest.js";
import { auditPqcOverlayStatus } from "../lib/auditPqcOverlay.js";
import { DEFAULT_SECURITY_STREAM } from "./securityEvents.js";
import { sourceSbomInputDigest } from "./sbom.js";

/**
 * A stable, non-sensitive reason code for a caught error. Raw exception messages
 * can carry connection strings or internal paths, and these details are surfaced
 * in the publicly-renderable posture page — so we expose only `code`/`name`,
 * never the free-form message body.
 */
function errCode(err: any): string {
  return String(err?.code ?? err?.name ?? "error");
}

export type CheckStatus = "pass" | "fail" | "skip";

export interface CheckResult {
  name: string;
  status: CheckStatus;
  detail: string;
}

export type PostureMode = "development" | "production";

export function activePostureMode(): PostureMode {
  const explicit = (process.env.ENCLAVE_POSTURE_MODE ?? "").trim().toLowerCase();
  if (process.env.NODE_ENV === "production") return "production";
  if (explicit === "production") return "production";
  if (explicit === "development") return "development";
  return "development";
}

/**
 * Egress posture: the default-deny allowlist must still deny known external
 * hosts and still permit loopback. This is the in-process invariant behind the
 * `enclave-egress` proof — cheap to re-assert continuously without network I/O.
 */
export function checkEgressPosture(): CheckResult {
  const externalDenied = [
    "8.8.8.8",
    "generativelanguage.googleapis.com",
    "api.adzuna.com",
  ].every((h) => hostAllowed(h) === false);
  const loopbackAllowed = hostAllowed("127.0.0.1") && hostAllowed("localhost");
  if (externalDenied && loopbackAllowed) {
    return {
      name: "egress-posture",
      status: "pass",
      detail: "default-deny intact: external hosts denied, loopback permitted",
    };
  }
  return {
    name: "egress-posture",
    status: "fail",
    detail: `default-deny BROKEN: externalDenied=${externalDenied} loopbackAllowed=${loopbackAllowed}`,
  };
}

/**
 * SBOM freshness: supply-chain evidence (CM.L2-3.4.1) must not go stale. The
 * Use the document's generation date, never its copy/checkout mtime.
 * A source SBOM binds source inputs and is NOT built-image qualification.
 */
export function checkSbomFreshness(
  maxAgeDays = 30,
  sbomPath = path.resolve(process.cwd(), "../../deploy/airgap/out/sbom.spdx.json"),
  sourceRoot = path.resolve(process.cwd(), "../.."),
): CheckResult {
  try {
    const st = statSync(sbomPath);
    if (!st.isFile() || st.size > 16 * 1024 * 1024) throw new Error("INVALID_SBOM_FILE");
    const doc = JSON.parse(readFileSync(sbomPath, "utf8"));
    const created = doc.creationInfo?.created;
    const generatedAt = typeof created === "string" && /^\d{4}-\d\d-\d\dT/.test(created) ? Date.parse(created) : NaN;
    if (doc.spdxVersion !== "SPDX-2.3" || !Array.isArray(doc.packages) || !doc.packages.length ||
        !Number.isFinite(generatedAt) || generatedAt > Date.now() + 300_000) throw new Error("INVALID_SBOM_DOCUMENT");
    const source = doc.name === "verification-enclave-source-sbom";
    if (source) {
      const binding = /SOURCE_INPUT_SHA256=([a-f0-9]{64})\./.exec(doc.creationInfo.comment ?? "")?.[1];
      if (!binding || binding !== sourceSbomInputDigest(sourceRoot)) {
        return { name: "sbom-freshness", status: "fail",
          detail: "Source SBOM input binding missing or stale — regenerate with enclave:sbom; not image qualification." };
      }
    }
    const scope = source ? "SOURCE/direct dependency SBOM (not an image SBOM)" : "SPDX SBOM (subject qualification not checked)";
    const ageDays = (Date.now() - generatedAt) / 86_400_000;
    if (ageDays > maxAgeDays) {
      return {
        name: "sbom-freshness",
        status: "fail",
        detail: `${scope} is ${ageDays.toFixed(1)}d old (> ${maxAgeDays}d) — regenerate for its actual subject`,
      };
    }
    return {
      name: "sbom-freshness",
      status: "pass",
      detail: `${scope} generation age ${ageDays.toFixed(1)}d (<= ${maxAgeDays}d); not signature or release acceptance`,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") return {
      name: "sbom-freshness", status: "fail", detail: "SBOM is invalid or its source inputs cannot be verified.",
    };
    return {
      name: "sbom-freshness",
      status: "skip",
      detail: `no SBOM at ${sbomPath} — generate one with build-airgap.sh (skipped, not passed)`,
    };
  }
}

/** Crypto posture: surface FIPS state as continuous evidence (never a claim). */
export function checkCryptoPosture(): CheckResult {
  const c = cryptoAttestation();
  if (c.fipsModeRequested && !c.fipsModeActive) {
    return {
      name: "crypto-posture",
      status: "fail",
      detail: "ENCLAVE_REQUIRE_FIPS set but runtime is NOT in FIPS mode",
    };
  }
  return {
    name: "crypto-posture",
    status: "pass",
    detail: `${c.keyedAlgorithm}; fipsModeActive=${c.fipsModeActive}; cmvpValidated=${c.cmvpValidated}`,
  };
}

/** Post-quantum audit signing posture; production requires a verified key pair. */
export function checkPqcPosture(mode: PostureMode = activePostureMode()): CheckResult {
  const status = auditPqcOverlayStatus();
  if (!status.ready) {
    return {
      name: "pqc-audit-posture",
      status: status.required || mode === "production" ? "fail" : "skip",
      detail: status.note,
    };
  }
  return {
    name: "pqc-audit-posture",
    status: "pass",
    detail: `${status.alg}; keyId=${status.keyId}; required=${status.required}; key pair verified`,
  };
}

/**
 * Audit-chain integrity for a configured stream. Requires DB access; when the DB
 * is unreachable or no stream is configured the check is SKIPPED (honest), not
 * passed. Imported lazily so the pure checks above need no DB.
 */
export async function checkAuditChain(
  stream = (process.env.ENCLAVE_AUDIT_CHAIN_STREAM ?? "").trim() ||
    DEFAULT_SECURITY_STREAM,
): Promise<CheckResult> {
  try {
    const { loadAndVerifyChain } = await import("../lib/audit-chain.js");
    const r = await loadAndVerifyChain(stream);
    // An empty stream is legitimately "intact" but reporting a confident pass
    // would be misleading — nothing has been chained yet. Report it as a skip.
    if (r.count === 0) {
      return {
        name: "audit-chain",
        status: "skip",
        detail: `stream "${stream}" has no chained records yet — nothing to verify (not passed)`,
      };
    }
    return {
      name: "audit-chain",
      status: r.valid ? "pass" : "fail",
      detail: `stream "${stream}": ${r.reason} (count=${r.count}, brokenAt=${r.brokenAt})`,
    };
  } catch (err: any) {
    return {
      name: "audit-chain",
      status: "skip",
      detail: `chain check could not run (reason: ${errCode(err)}) — reported as skipped, not passed`,
    };
  }
}

/**
 * Tail-truncation check: compares the live chain head against the last EXTERNAL
 * head anchor. A hash chain alone cannot detect removal of its most recent rows;
 * an off-box append-only anchor closes that gap (only as strongly as the anchor
 * store is trusted). Skipped honestly when no anchor exists. Requires DB access.
 */
export async function checkAuditAnchor(
  stream = (process.env.ENCLAVE_AUDIT_CHAIN_STREAM ?? "").trim() ||
    DEFAULT_SECURITY_STREAM,
): Promise<CheckResult> {
  try {
    const { verifyAgainstAnchor } = await import("../lib/audit-anchor.js");
    const r = await verifyAgainstAnchor(stream);
    if (r.status === "no-anchor") {
      return {
        name: "audit-anchor",
        status: "skip",
        detail: `no external head anchor for "${stream}" — tail truncation undetectable until one is written (enclave:anchor)`,
      };
    }
    return {
      name: "audit-anchor",
      status: r.status === "intact" ? "pass" : "fail",
      detail: `stream "${stream}": ${r.reason}`,
    };
  } catch (err: any) {
    return {
      name: "audit-anchor",
      status: "skip",
      detail: `anchor check could not run (reason: ${errCode(err)}) — reported as skipped, not passed`,
    };
  }
}

export interface MonitorReport {
  ts: string;
  ok: boolean;
  mode: PostureMode;
  checks: CheckResult[];
}

export function applyPosturePolicy(checks: CheckResult[], mode: PostureMode): CheckResult[] {
  if (mode !== "production") return checks;
  return checks.map((check) =>
    check.name === "sbom-freshness" && check.status === "pass"
      ? { ...check, status: "fail" as const,
          detail: "Production image SBOM subject and provenance are not verified by this freshness check; separate image verification required." }
      :
    check.status === "skip"
      ? {
          ...check,
          status: "fail" as const,
          detail: `production policy requires this evidence; original result: ${check.detail}`,
        }
      : check,
  );
}

/** Run all checks. Production converts missing/skipped critical evidence to failure. */
export async function runMonitor(): Promise<MonitorReport> {
  const mode = activePostureMode();
  const checks = applyPosturePolicy([
    checkEgressPosture(),
    checkCryptoPosture(),
    checkPqcPosture(mode),
    checkSbomFreshness(),
    await checkAuditChain(),
    await checkAuditAnchor(),
  ], mode);
  const ok = checks.every((c) => c.status !== "fail");
  return { ts: new Date().toISOString(), ok, mode, checks };
}

// Direct-execution entrypoint: print JSON, exit non-zero on any failure so a
// scheduler can alert. Development preserves skips; production fails them.
const invokedDirectly =
  process.argv[1] && process.argv[1].endsWith("monitor.ts");
if (invokedDirectly) {
  runMonitor()
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (!report.ok) {
        console.error(
          "[enclave-monitor] FAIL — one or more checks failed. Operator alerting (AU-3.3.4) should act on this exit code.",
        );
        process.exit(1);
      }
      console.log(`[enclave-monitor] OK — ${report.mode} posture checks passed${report.mode === "development" ? " (skips noted above)" : ""}.`);
    })
    .catch((err) => {
      console.error("[enclave-monitor] CRASH —", err);
      process.exit(2);
    });
}
