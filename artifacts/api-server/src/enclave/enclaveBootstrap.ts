/**
 * Verification Enclave — bootstrap (side-effecting).
 *
 * IMPORTANT: import this module FIRST in the enclave entrypoint, before any
 * module that may construct a network client. ESM evaluates imported modules in
 * import order, so a leading side-effect import installs the egress guard before
 * the rest of the app is evaluated.
 */
import { installEgressGuard } from "./egressGuard.js";
import { isEnclaveOffline, enclaveAllowlist, enclaveInfo } from "./config.js";

if (isEnclaveOffline()) {
  const allowlist = enclaveAllowlist();
  installEgressGuard({ allowlist });
  const info = enclaveInfo();
  console.log("────────────────────────────────────────────────────────────");
  console.log(" VERIFICATION ENCLAVE — OFFLINE / ZERO-EGRESS MODE ACTIVE");
  console.log(" Egress guard installed. Outbound network is DENIED except for");
  console.log(" the local allowlist:");
  console.log("   " + allowlist.join(", "));
  console.log(` Node: ${info.node}`);
  console.log(" Crypto: HMAC-SHA256 keyed integrity — NOT FIPS 140-validated.");
  console.log("────────────────────────────────────────────────────────────");
} else {
  console.warn(
    "[enclave] ENCLAVE_OFFLINE is not set — egress guard NOT installed. " +
      "This process is NOT air-gapped.",
  );
}
