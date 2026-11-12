import path from "node:path";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { configurationFromEnvironment } from "../../lib/governance-documents/aur-integrity.mjs";

const id = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const present = value => typeof value === "string" && value.length >= 32;

/** Configuration observations only. No key generation, network, DB or service
 * changes. The report never includes values or private parser exceptions. */
export function checkGovernanceAlphaConfiguration(env = process.env) {
  const checks = [];
  const add = (name, pass) => checks.push({ name, status: pass ? "PRESENT" : "BLOCKED" });
  add("local_hub_identity_mode", env.GP_AUTH_MODE === "local");
  add("local_event_signing_authority", (env.AUDIT_KEY_AUTHORITY ?? "local") === "local");
  add("supported_event_mac_algorithm", ["sha256", "sha384", "sha512"].includes(env.AUDIT_HMAC_ALG ?? "sha384"));
  add("event_key_and_explicit_id", present(env.AUDIT_SIGNING_KEY) && id.test(env.AUDIT_SIGNING_KEY_ID ?? ""));
  let ringValid = true;
  const eventKeys = [env.AUDIT_SIGNING_KEY];
  try {
    if ((env.AUDIT_SIGNING_KEY_RING?.length ?? 0) > 131072) throw new Error("EVENT_RING_TOO_LARGE");
    const entries = JSON.parse(env.AUDIT_SIGNING_KEY_RING ?? "[]");
    const ids = new Set();
    if (!Array.isArray(entries) || entries.length > 128) ringValid = false;
    else for (const entry of entries) {
      if (!entry || !id.test(entry.keyId ?? "") || !present(entry.key) ||
          ids.has(entry.keyId) || (entry.keyId === env.AUDIT_SIGNING_KEY_ID && entry.key !== env.AUDIT_SIGNING_KEY)) {
        ringValid = false;
      }
      ids.add(entry?.keyId);
      eventKeys.push(entry?.key);
    }
  } catch { ringValid = false; }
  add("event_verify_only_key_ring", ringValid);
  let aurValid = true;
  let aurKeys = [];
  try { aurKeys = [...configurationFromEnvironment(env).keys.values()]; } catch { aurValid = false; }
  add("aur_key_and_explicit_id", aurValid && present(env.COMPLIANCE_RECEIPT_KEY) &&
    id.test(env.COMPLIANCE_RECEIPT_KEY_ID ?? ""));
  const nucleus = env.NUCLEUS_FIELD_CHAIN_KEY ?? env.PLATFORM_ENCRYPTION_KEY;
  add("nucleus_hub_chain_key", present(nucleus));
  // Verification-only keys remain cryptographic authority for retained history.
  // Allow repeated material within a family, but never across families/session.
  const families = [eventKeys, aurKeys, [nucleus]];
  const independent = ringValid && aurValid &&
    families.every(keys => keys.length > 0 && keys.every(present)) &&
    families.every((keys, index) => keys.every(key =>
      key !== env.SESSION_SECRET && families.slice(index + 1).every(other => !other.includes(key))));
  add("independent_signing_families", independent);
  return {
    schema: "gp.governance.customer-alpha-config.v1",
    status: checks.every(check => check.status === "PRESENT")
      ? "CONFIGURATION_PRESENT_NOT_ALPHA_ACCEPTANCE" : "ALPHA_CONFIGURATION_BLOCKED",
    alphaReady: false,
    scope: "local-hub-configuration-only-not-production-or-historical-verification",
    checks,
    requiredEvidence: ["verified_historical_keys_and_unsigned_interval_review",
      "independently_retained_snapshot_pin_and_tamper_tests",
      "customer_scope_and_wrong_owner_denial", "restart_and_backup_restore_continuity",
      "live_enrolled_device_and_receiver_acknowledgement_when_required",
      "approved_release_and_operator_alpha_acceptance"],
  };
}

if (process.argv[1] && realpathSync(path.resolve(process.argv[1])) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) { console.error("Usage: node scripts/offline/check-governance-alpha-config.mjs"); process.exitCode = 2; }
  else {
    const result = checkGovernanceAlphaConfiguration();
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.status === "ALPHA_CONFIGURATION_BLOCKED" ? 1 : 0;
  }
}
