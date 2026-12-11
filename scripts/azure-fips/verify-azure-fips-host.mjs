#!/usr/bin/env node
/**
 * Guardian Posse — Azure FIPS Host & PQC Preflight Verifier
 *
 * Runs on an Azure Linux 3.0 (SymCrypt/SCOSSL) or Ubuntu Pro FIPS VM before
 * starting the verification enclave. Emits a STRICT-HONESTY JSON report.
 *
 * Usage:
 *   node scripts/azure-fips/verify-azure-fips-host.mjs [--json] [--require-fips] [--require-fips-pqc]
 *
 * HONESTY BOUNDARY:
 *   - `fipsModeActive` observes `crypto.getFips() === 1` at runtime.
 *   - `kernelFipsEnabled` observes `/proc/sys/crypto/fips_enabled === "1"`.
 *   - `cmvpValidated` is ALWAYS `false` — software cannot self-assert CMVP
 *     certification; the operator must bind this host to its OS vendor's CMVP
 *     certificate number and verify whether FIPS 203/204 are in scope.
 */

import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

export function readKernelFipsFlag(fsImpl = fs) {
  try {
    const raw = fsImpl.readFileSync("/proc/sys/crypto/fips_enabled", "utf8").trim();
    return { readable: true, enabled: raw === "1", raw };
  } catch {
    return { readable: false, enabled: false, raw: null };
  }
}

export function probeNodeFipsMode(cryptoImpl = crypto) {
  try {
    return typeof cryptoImpl.getFips === "function" && cryptoImpl.getFips() === 1;
  } catch {
    return false;
  }
}

export function probeNativeOpenSslPqc(cryptoImpl = crypto) {
  try {
    if (typeof cryptoImpl.encapsulate !== "function" || typeof cryptoImpl.decapsulate !== "function") {
      return { available: false, selfTestPassed: false, reason: "node:crypto encapsulate/decapsulate unavailable (requires Node 24.7+ / OpenSSL 3.5+)" };
    }
    const sigKp = cryptoImpl.generateKeyPairSync("ml-dsa-65");
    const msg = Buffer.from("guardian-posse-azure-fips-pqc-preflight", "utf8");
    const sig = cryptoImpl.sign(null, msg, sigKp.privateKey);
    const sigOk = cryptoImpl.verify(null, msg, sigKp.publicKey, sig);

    const kemKp = cryptoImpl.generateKeyPairSync("ml-kem-768");
    const { ciphertext, sharedKey } = cryptoImpl.encapsulate(kemKp.publicKey);
    const recovered = cryptoImpl.decapsulate(kemKp.privateKey, ciphertext);
    const kemOk = Buffer.isBuffer(sharedKey) && Buffer.isBuffer(recovered) && sharedKey.equals(recovered);

    return {
      available: true,
      selfTestPassed: Boolean(sigOk && kemOk),
      reason: sigOk && kemOk ? "native ml-dsa-65 and ml-kem-768 round-trip verified" : "native PQC self-test failed",
    };
  } catch (err) {
    return {
      available: false,
      selfTestPassed: false,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Pure posture evaluator for deterministic unit testing and CLI execution.
 */
export function evaluateHostFipsPosture({
  platform = process.platform,
  arch = process.arch,
  nodeVersion = process.version,
  opensslVersion = process.versions.openssl ?? "unknown",
  kernelFips = readKernelFipsFlag(),
  fipsModeActive = probeNodeFipsMode(),
  nativePqc = probeNativeOpenSslPqc(),
  env = process.env,
  requireFips = false,
  requireFipsPqc = false,
} = {}) {
  const configuredProvider = (env.PQC_PROVIDER ?? "").trim() || "noble-js";
  const persistentKeyConfigured = Boolean((env.PQCB_SECRET_KEY ?? "").trim() && (env.PQCB_PUBLIC_KEY ?? "").trim());
  const fipsPqcReady = Boolean(
    fipsModeActive &&
    configuredProvider === "node-openssl-pqc" &&
    nativePqc.available &&
    nativePqc.selfTestPassed,
  );

  const blockers = [];
  if (requireFips && !fipsModeActive) {
    blockers.push("Node/OpenSSL is not operating in FIPS mode (crypto.getFips() !== 1). Run with NODE_OPTIONS=--force-fips on an Azure Linux 3.0 or Ubuntu Pro FIPS host.");
  }
  if (requireFips && platform === "linux" && kernelFips.readable && !kernelFips.enabled) {
    blockers.push("Linux kernel FIPS mode is OFF (/proc/sys/crypto/fips_enabled !== 1).");
  }
  if (requireFipsPqc && !fipsPqcReady) {
    blockers.push(
      `FIPS-backed PQC is required (--require-fips-pqc), but active posture is not ready (fipsModeActive=${fipsModeActive}, PQC_PROVIDER=${configuredProvider}, nativeOpenSslPqc=${nativePqc.available}/${nativePqc.selfTestPassed}).`,
    );
  }
  if (configuredProvider === "node-openssl-pqc" && (!nativePqc.available || !nativePqc.selfTestPassed)) {
    blockers.push(`PQC_PROVIDER=node-openssl-pqc requested, but native OpenSSL PQC is unavailable: ${nativePqc.reason}`);
  }

  return {
    checkedAt: new Date().toISOString(),
    host: {
      hostname: os.hostname(),
      platform,
      arch,
      nodeVersion,
      opensslVersion,
    },
    fips: {
      kernelFipsReadable: kernelFips.readable,
      kernelFipsEnabled: kernelFips.enabled,
      fipsModeActive,
      cmvpValidated: false,
      note: fipsModeActive
        ? "OpenSSL FIPS mode is ACTIVE. Operator must still record and verify the host OS CMVP FIPS 140-3 certificate number and approved algorithm scope."
        : "OpenSSL FIPS mode is OFF. Do not assert FIPS 140-3 posture on this host.",
    },
    pqc: {
      configuredProvider,
      algorithms: ["ML-KEM-768", "ML-DSA-65"],
      nativeOpenSslPqcAvailable: nativePqc.available,
      nativeOpenSslPqcSelfTestPassed: nativePqc.selfTestPassed,
      nativeOpenSslPqcDetail: nativePqc.reason,
      fipsPqcReady,
      persistentPqcbKeyConfigured: persistentKeyConfigured,
      cmvpValidated: false,
    },
    ok: blockers.length === 0,
    blockers,
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const asJson = args.has("--json");
  const requireFips = args.has("--require-fips") || ["1", "true", "yes", "on"].includes((process.env.ENCLAVE_REQUIRE_FIPS ?? "").trim().toLowerCase());
  const requireFipsPqc = args.has("--require-fips-pqc") || ["1", "true", "yes", "on"].includes((process.env.ENCLAVE_REQUIRE_FIPS_PQC ?? "").trim().toLowerCase());

  const report = evaluateHostFipsPosture({ requireFips, requireFipsPqc });

  if (asJson) {
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } else {
    console.log("Guardian Posse — Azure FIPS & PQC Host Preflight");
    console.log(`  Host:              ${report.host.platform}/${report.host.arch} · Node ${report.host.nodeVersion} · OpenSSL ${report.host.opensslVersion}`);
    console.log(`  Kernel FIPS:       ${report.fips.kernelFipsReadable ? (report.fips.kernelFipsEnabled ? "ON" : "OFF") : "N/A"}`);
    console.log(`  OpenSSL FIPS mode: ${report.fips.fipsModeActive ? "ACTIVE (crypto.getFips() === 1)" : "OFF"}`);
    console.log(`  PQC provider:      ${report.pqc.configuredProvider} (native OpenSSL PQC: ${report.pqc.nativeOpenSslPqcAvailable ? "available" : "unavailable"})`);
    console.log(`  PQCB persistent:   ${report.pqc.persistentPqcbKeyConfigured ? "configured" : "NOT configured"}`);
    console.log(`  CMVP validated:    false (operator attestation required out-of-band)`);
    if (report.blockers.length > 0) {
      console.error("\nBLOCKERS:");
      for (const b of report.blockers) console.error(`  - ${b}`);
    } else {
      console.log("\nPreflight status: PASS (within requested policy flags)");
    }
  }

  if (!report.ok) {
    process.exit(2);
  }
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main();
}
