/**
 * Verification Enclave — runtime configuration.
 *
 * The "enclave" is the air-gap-capable subset of the API server: VeriGate
 * edge+core, CRTA, keyed audit, telemetry ingest, and Postgres corpus
 * retrieval. It is designed to run with ZERO external network egress.
 *
 * This module is the single source of truth for:
 *   • whether offline/zero-egress mode is active (ENCLAVE_OFFLINE)
 *   • the egress allowlist (loopback + the local database host + ENCLAVE_ALLOW)
 *
 * Honesty note: enabling offline mode INSTALLS an enforcement guard (see
 * egressGuard.ts). It is not a label — outbound connections to anything not on
 * the allowlist are actively denied and recorded.
 */

import { cryptoAttestation } from "../lib/cryptoAttest.js";

const TRUTHY = new Set(["1", "true", "yes", "on"]);

/** True when the process should run as a zero-egress verification enclave. */
export function isEnclaveOffline(): boolean {
  const v = (process.env.ENCLAVE_OFFLINE ?? "").trim().toLowerCase();
  return TRUTHY.has(v);
}

/** Loopback identities that are always reachable (local IPC / same-host DB). */
export const LOOPBACK_HOSTS = [
  "127.0.0.1",
  "::1",
  "0.0.0.0",
  "localhost",
];

function dbHostFromUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    return u.hostname ? u.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Hosts the enclave is permitted to reach. Loopback is always allowed; the
 * local Postgres host (parsed from DATABASE_URL / PGHOST) is allowed so the
 * enclave can persist its ledger; ENCLAVE_ALLOW (comma-separated) lets an
 * operator add the in-cluster DB service name (e.g. "db") for compose/k8s.
 */
export function enclaveAllowlist(): string[] {
  const set = new Set<string>(LOOPBACK_HOSTS.map((h) => h.toLowerCase()));
  const dbHost = dbHostFromUrl(process.env.DATABASE_URL);
  if (dbHost) set.add(dbHost);
  if (process.env.PGHOST) set.add(process.env.PGHOST.toLowerCase());
  const extra = (process.env.ENCLAVE_ALLOW ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  for (const h of extra) set.add(h);
  return [...set];
}

export function enclaveInfo() {
  return {
    offline: isEnclaveOffline(),
    allowlist: enclaveAllowlist(),
    node: process.version,
    // Honest crypto posture: SHA-256 HMAC is used for keyed integrity / CRTA,
    // but it is NOT a FIPS 140-validated cryptographic module. `fipsValidated`
    // is retained for backward-compat; the live runtime detail (FIPS mode on/off,
    // requested-vs-active, OpenSSL version) is in `crypto`.
    fipsValidated: false,
    crypto: cryptoAttestation(),
  };
}
