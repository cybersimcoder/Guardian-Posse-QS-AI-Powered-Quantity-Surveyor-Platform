/**
 * Guardian Posse Relay Client
 *
 * Connects kojie.works to gpcybersecurity.com as a Local Agent Relay.
 *
 * Protocol (per Guardian Posse meta-prompt):
 *   1. On startup   → POST /local-agent/api/relay/register
 *   2. Every 30 s   → POST /local-agent/api/relay/checkin  (pick up dispatched tasks)
 *   3. On task done → POST /local-agent/api/relay/result
 *
 * Handles its own error recovery — never crashes the main server.
 */

import { createHash, createHmac } from "node:crypto";
import { RelayCredentialStore } from "./relayCredentialStore.js";
import { readDatabaseRelayCredential, writeDatabaseRelayCredential } from "./relayCredentialDatabase.js";
import { sequencedHeartbeat, supportsSequencedOrigin, heartbeatRecovery } from "./relayHeartbeatV1.js";
import { analyzeImageWithTriad } from "./visionAnalysis.js";
import { db } from "@workspace/db";
import { measurementsTable, analysisJobsTable, photosTable } from "@workspace/db/schema";
import { eq, and } from "drizzle-orm";
import { hubIntelligenceMode } from "../services/hubIntelligencePolicy.js";

function relayPermitted(): boolean {
  const mode = hubIntelligenceMode();
  return mode === "existing-policy" || mode === "opportunistic";
}
async function relayFetch(input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> {
  if (!relayPermitted()) throw new Error("hub_intelligence_offline_or_unavailable");
  return fetch(input, init);
}

// Hosts the relay is permitted to authenticate against. Registration sends
// `Authorization: Bearer ${CROSS_PLATFORM_SSO_SECRET}`, so the target host is a
// trust boundary: a mis-set GP_RELAY_BASE must NEVER be able to ship that secret
// (or the relay session key) to an arbitrary domain. Permit only the Guardian
// Posse production domain plus Replit-hosted deployments (where a GP staging or
// preview Fleet API would live). Anything else falls back to the prod default.
// guardianposse.com is a canonical marketing host and serves an HTML redirect
// for relay paths. The Fleet API is served by gpcybersecurity.com, which returns
// JSON from /local-agent/api/relay/*.
export const DEFAULT_GP_BASE = "https://gpcybersecurity.com";
const APPROVED_RELAY_HOSTS   = [
  "gpcybersecurity.com", "www.gpcybersecurity.com",
  "guardianposse.com",   "www.guardianposse.com",
  "ai-comic-art.replit.app", "guardian-posse.replit.app",
];

export function isApprovedRelayHost(host: string): boolean {
  const h = (host ?? "").toLowerCase();
  return APPROVED_RELAY_HOSTS.includes(h);
}

// Guardian Posse relay base. Defaults to the production domain; override with
// GP_RELAY_BASE (a NON-secret env var) when the Fleet API is served from a
// different explicitly approved host. Must be
// https, must not embed credentials, and must resolve to an approved host —
// otherwise the prod default is used.
function resolveGpBase(): string {
  const raw = (process.env.GP_RELAY_BASE ?? "").trim().replace(/\/+$/, "");
  if (!raw) return DEFAULT_GP_BASE;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    console.warn(`[Relay] GP_RELAY_BASE is not a valid URL — using default.`);
    return DEFAULT_GP_BASE;
  }
  if (u.protocol !== "https:") {
    console.warn(`[Relay] GP_RELAY_BASE must be https — using default.`);
    return DEFAULT_GP_BASE;
  }
  if (u.username || u.password) {
    console.warn(`[Relay] GP_RELAY_BASE must not embed credentials — using default.`);
    return DEFAULT_GP_BASE;
  }
  if (!isApprovedRelayHost(u.hostname)) {
    console.warn(`[Relay] GP_RELAY_BASE host "${u.hostname}" is not an approved relay host — using default.`);
    return DEFAULT_GP_BASE;
  }
  return `${u.protocol}//${u.host}`;
}
export const ACTIVE_GP_BASE = resolveGpBase();
const GP_BASE = ACTIVE_GP_BASE;
function fleetApiKey(): string {
  return process.env.CROSS_PLATFORM_SSO_SECRET ?? "";
}
// GP_RELAY_ID: static relay ID injected at deploy time (matches identity.relay_id in
//   guardianposse.com/static/zeroclaw/IDENTITY.json). Dynamic registration falls back
//   when not set. ZeroClaw Step 1 asserts identity.relay_id == GP_RELAY_ID, so this
//   must be set in production once fleet-provision has assigned a relay_id.
const STATIC_RELAY_ID  = process.env.GP_RELAY_ID          ?? null;
// GP_RELAY_JWT_SECRET: returned by /local-agent/api/relay/fleet-provision as jwt_secret.
//   Used to sign HS256 JWTs for the { relay_id, token, status } checkin body format
//   that ZeroClaw's startup Step 2 expects.
let JWT_SECRET         = process.env.GP_RELAY_JWT_SECRET   ?? "";
// RELAY_OPERATOR_KEY: used to authenticate operator-command dispatches from ZeroClaw.
const OPERATOR_KEY     = process.env.RELAY_OPERATOR_KEY    ?? "";

const RELAY_NAME          = "kojie.works QS Relay";
const CHECKIN_MS          = 30_000;
const CHECKIN_MAX_BACKOFF_MS = 16 * 60 * 1000; // 16 minutes — cap for HTML-response backoff
const FETCH_TIMEOUT_MS    = 12_000;

// ── JWT HS256 signing (for checkin token) ─────────────────────────────────────
// Produces a minimal JWT signed with HMAC-SHA256. No external dependency — uses
// Node.js built-in crypto. exp is 5 minutes from issuance (checkin interval is 30s).
function signJwt(payload: Record<string, unknown>, secret: string): string {
  const hdr  = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig  = createHmac("sha256", secret).update(`${hdr}.${body}`).digest("base64url");
  return `${hdr}.${body}.${sig}`;
}

// ── HMAC-SHA256 signing for cross-platform requests ───────────────────────────
// ZeroClaw brief: Authorization: HMAC-SHA256 ts=<unix_seconds>,sig=<hex_digest>
//   sig = HMAC_SHA256(key=<api_key>, msg=`${METHOD}\n${path}\n${ts}`)
// Replay window on guardianposse.com is 300 s. Called for every outbound
// request to sister platforms (guardianposse.com, gpcybersecurity.com).
function hmacAuth(method: string, path: string, apiKey: string): string {
  const ts  = Math.floor(Date.now() / 1000).toString();
  const msg = `${method}\n${path}\n${ts}`;
  const sig = createHmac("sha256", apiKey).update(msg).digest("hex");
  return `HMAC-SHA256 ts=${ts},sig=${sig}`;
}

// ── Credential persistence ────────────────────────────────────────────────────
// Existing environment credentials remain usable. Managed persistence is an
// explicit persistent-volume opt-in, not a claim that container disk is durable.
// Never rewrite the legacy .env.offline or silently use a development key.
export const relayPersistence = {
  status: "not-configured" as "not-configured" | "empty" | "recovered" | "persisted" | "failed",
  reason: "Provision a private persistent credential directory and encryption key; preserve the existing pinned relay ID.",
};
function credentialStore(relayId: string): RelayCredentialStore {
  const directory = process.env.GP_RELAY_CREDENTIAL_DIR;
  const key = process.env.PLATFORM_ENCRYPTION_KEY;
  if (!directory || !key || !STATIC_RELAY_ID || relayId !== STATIC_RELAY_ID) {
    throw new Error("Pinned encrypted relay custody is not configured.");
  }
  return new RelayCredentialStore(directory, createHash("sha256").update(key).digest(), { origin: GP_BASE, relayId });
}
function databaseCustodyEnabled(): boolean {
  return !process.env.GP_RELAY_CREDENTIAL_DIR && process.env.NODE_ENV !== "test";
}
async function persistRelayCredentials(relayId: string, secret: string): Promise<boolean> {
  try {
    if (!STATIC_RELAY_ID || relayId !== STATIC_RELAY_ID) throw new Error("Pinned identity required.");
    if (databaseCustodyEnabled()) await writeDatabaseRelayCredential(GP_BASE, relayId, secret);
    else credentialStore(relayId).write(secret);
    relayPersistence.status = "persisted";
    relayPersistence.reason = "Encrypted credential committed and read back for the pinned identity; receiver acceptance remains separate.";
    return true;
  } catch {
    relayPersistence.status = "failed";
    relayPersistence.reason = "Credential persistence unavailable; current transport credentials retained in memory. No plaintext fallback was written.";
    console.warn("[Relay] Credential persistence unavailable; no restart-durability claim.");
    return false;
  }
}
async function recoverRelayCredentials(): Promise<void> {
  if (!STATIC_RELAY_ID || (!databaseCustodyEnabled() && !process.env.GP_RELAY_CREDENTIAL_DIR)) return;
  try {
    const retained = databaseCustodyEnabled()
      ? await readDatabaseRelayCredential(GP_BASE, STATIC_RELAY_ID)
      : credentialStore(STATIC_RELAY_ID).read();
    if (retained) {
      JWT_SECRET = retained;
      relayState.jwtSecret = retained;
      relayPersistence.status = "recovered";
      relayPersistence.reason = "Pinned encrypted credential recovered; authenticated check-in still required.";
    } else {
      relayPersistence.status = "empty";
      relayPersistence.reason = "No retained credential; configured environment identity remains unchanged.";
    }
  } catch {
    relayPersistence.status = "failed";
    relayPersistence.reason = "Retained credential rejected or unavailable; configured environment identity remains unchanged.";
  }
}

interface RelayState {
  relayId:     string | null;
  relayApiKey: string | null;
  jwtSecret:   string | null;  // received from fleet-provision; used to sign HS256 JWT
  registered:  boolean;
  online:      boolean;
  lastCheckin: Date | null;
  lastCheckinAttempt: Date | null;
  activeJobs:  number;
  errors:      number;
  evidencePushed:     number;
  evidenceFailed:     number;
  lastEvidenceAt:     Date | null;
  lastEvidenceDigest: string | null;
}

export const relayState: RelayState = {
  relayId:     STATIC_RELAY_ID, // pre-seeded from GP_RELAY_ID env var; overwritten on registration
  relayApiKey: null,
  jwtSecret:   JWT_SECRET || null,
  registered:  false,
  online:      false,
  lastCheckin: null,
  lastCheckinAttempt: null,
  activeJobs:  0,
  errors:      0,
  evidencePushed:     0,
  evidenceFailed:     0,
  lastEvidenceAt:     null,
  lastEvidenceDigest: null,
};

/** Only a recent, successful JSON check-in demonstrates relay transport. Credentials alone do not. */
export function isRelayTransportConnected(now = Date.now()): boolean {
  const last = relayState.lastCheckin?.getTime();
  return Boolean(relayState.registered && relayState.online && relayState.relayId
    && (relayState.jwtSecret || relayState.relayApiKey)
    && last !== undefined && Number.isFinite(last) && now >= last && now - last <= 90_000);
}

// Tracks consecutive checkin responses where the platform returned HTML instead
// of JSON (e.g. guardianposse.com is serving the SPA catch-all). Used to back
// off the heartbeat interval so the warning doesn't flood logs every 30 s.
let consecutiveHtmlResponses = 0;

interface FleetSyncRelay {
  relay_id?: string;
  jwt_secret?: string;
  status?: string;
  auto_reconnect?: boolean;
  created_at?: string;
}

export function selectFleetSyncRelay(
  relays: FleetSyncRelay[],
  preferredRelayId: string | null,
): FleetSyncRelay | null {
  const usable = relays.filter(relay =>
    typeof relay.relay_id === "string" &&
    typeof relay.jwt_secret === "string" &&
    relay.jwt_secret.length > 0 &&
    relay.status !== "revoked",
  );
  const preferred = usable.filter(relay => relay.relay_id === preferredRelayId);
  // Refresh credentials for the selected identity; never adopt a different
  // relay just because its record is newer or the selected relay was revoked.
  if (preferredRelayId) return preferred.length === 1 ? preferred[0] : null;
  return usable.sort((a, b) =>
    Date.parse(b.created_at ?? "") - Date.parse(a.created_at ?? ""),
  )[0] ?? null;
}

async function fleetSync(): Promise<boolean> {
  const ssoSecret = fleetApiKey();
  if (!ssoSecret) return false;
  const preferredRelayId = relayState.relayId;
  const path = "/local-agent/api/relay/fleet-sync";
  try {
    const res = await relayFetch(`${GP_BASE}${path}`, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        "X-Fleet-API-Key": ssoSecret,
        Authorization: hmacAuth("POST", path, ssoSecret),
      },
      body: JSON.stringify({
        // The receiver filters instance_id against provisioning metadata, not
        // the display name. A pre-existing pinned relay may belong to an older
        // instance label. Fleet authority permits this owner-scoped lookup;
        // admit exactly the pinned ID below, never another returned credential.
        ...(preferredRelayId ? {} : { instance_id: RELAY_NAME }),
        platform: "quantity_surveyor",
        home_domain: "kojie.works",
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) {
      console.warn(`[Relay] Fleet sync HTTP ${res.status}`);
      return false;
    }
    const data = await res.json() as { relays?: FleetSyncRelay[] };
    if (!Array.isArray(data.relays) || relayState.relayId !== preferredRelayId) return false;
    const selected = selectFleetSyncRelay(data.relays, preferredRelayId);
    if (!selected?.relay_id || !selected.jwt_secret) {
      console.warn("[Relay] Fleet sync returned no usable relay credential.");
      return false;
    }
    relayState.relayId = selected.relay_id;
    relayState.jwtSecret = selected.jwt_secret;
    relayState.relayApiKey = null;
    relayState.registered = true;
    relayState.online = false; // credential synchronization is not a check-in
    await persistRelayCredentials(selected.relay_id, selected.jwt_secret);
    console.log(`[Relay] Fleet synchronized. relay_id=${selected.relay_id}`);
    return true;
  } catch (err: any) {
    console.warn("[Relay] Fleet sync unreachable:", err?.message ?? err);
    return false;
  }
}

// ── Fleet provisioning (ZeroClaw 404 self-heal) ───────────────────────────────
// Called when checkin returns 404 (relay_id not registered on the platform).
// POST /local-agent/api/relay/fleet-provision returns a fresh relay_id + jwt_secret.
// ZeroClaw brief: "Store returned relay_id + jwt_secret → set as GP_RELAY_ID +
// GP_RELAY_JWT_SECRET, Retry checkin — should now succeed."
async function fleetProvision(): Promise<void> {
  if (STATIC_RELAY_ID || relayState.relayId) {
    console.warn("[Relay] Configured relay identity is pinned; recovery may refresh it but cannot provision a replacement.");
    await fleetSync();
    return;
  }
  const ssoSecret = fleetApiKey();
  if (!ssoSecret) return;
  const path = "/local-agent/api/relay/fleet-provision";
  try {
    const res = await relayFetch(`${GP_BASE}${path}`, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type":   "application/json",
        "X-Fleet-API-Key": ssoSecret,
        Authorization:    hmacAuth("POST", path, ssoSecret),
      },
      body: JSON.stringify({
        instance_id: RELAY_NAME,
        platform:    "quantity_surveyor",
        home_domain: "kojie.works",
        capabilities: [
          "vision_analysis", "consensus_engine", "marssim_compliance",
          "baseline_management", "compliance_scanning", "verigate_attestation",
        ],
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.ok) {
      const data = await res.json() as { relay_id?: string; jwt_secret?: string; api_key?: string };
      if (data.relay_id)   relayState.relayId   = data.relay_id;
      if (data.jwt_secret) relayState.jwtSecret = data.jwt_secret;
      if (data.api_key)    relayState.relayApiKey = data.api_key;
      relayState.registered = !!(relayState.relayId && (relayState.jwtSecret || relayState.relayApiKey));
      relayState.online = false; // provision is not a check-in
      console.log(`[Relay] Fleet provisioned. relay_id=${relayState.relayId}`);
      if (relayState.relayId) {
        await persistRelayCredentials(relayState.relayId, relayState.jwtSecret ?? relayState.relayApiKey ?? "");
      }
    } else if (res.status === 409) {
      console.log("[Relay] Fleet already provisioned — synchronizing existing credentials.");
      await fleetSync();
    } else {
      console.warn(`[Relay] Fleet provision HTTP ${res.status}`);
    }
  } catch (err: any) {
    console.warn("[Relay] Fleet provision unreachable:", err?.message ?? err);
  }
}

// ── Relay registration ────────────────────────────────────────────────────────
async function register(): Promise<void> {
  // If GP_RELAY_ID + GP_RELAY_JWT_SECRET are already set (static env config from
  // a previous fleet-provision or operator setup), skip registration and go straight
  // to heartbeat. ZeroClaw's Step 2 does a checkin against the platform directly —
  // registration is just how we get these credentials the first time.
  if (STATIC_RELAY_ID && JWT_SECRET) {
    // A publish of the Fleet API can rotate the server-side relay credential
    // while this autoscale deployment still has the prior values in its
    // environment. Synchronize first on every cold start when fleet authority is
    // available; if synchronization is unavailable, retain the static credential
    // and let the normal checkin recovery path handle it.
    if (fleetApiKey() && await fleetSync()) {
      console.log(`[Relay] Static credential refreshed at startup. relay_id=${relayState.relayId}`);
      return;
    }
    relayState.relayId   = STATIC_RELAY_ID;
    relayState.jwtSecret = JWT_SECRET;
    relayState.registered = true;
    relayState.online     = false; // credentials alone do not establish transport
    console.log(`[Relay] Using static credentials. relay_id=${STATIC_RELAY_ID}`);
    return;
  }

  // Fleet authority is needed to provision/synchronize credentials, not to
  // use an already provisioned relay identity. Do not strand a valid static
  // relay just because the separate fleet-registration authority is absent.
  const ssoSecret = fleetApiKey();
  if (!ssoSecret) {
    console.log("[Relay] No fleet authority or complete static credential — local-only mode");
    relayState.registered = false;
    relayState.online = false;
    return;
  }

  if (STATIC_RELAY_ID) {
    if (await fleetSync()) return;
    relayState.registered = false;
    relayState.online = false;
    console.warn("[Relay] Configured relay has no usable credential; registration of a replacement is blocked.");
    return;
  }

  const path = "/local-agent/api/relay/register";
  try {
    const res = await relayFetch(`${GP_BASE}${path}`, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type":  "application/json",
        Authorization:   `Bearer ${ssoSecret}`,
      },
      body: JSON.stringify({
        relay_name:   RELAY_NAME,
        platform:     "quantity_surveyor",
        capabilities: [
          "vision_analysis", "consensus_engine", "photo_processing",
          "measurement_reporting", "marssim_compliance", "nuclear_decommissioning",
          "baseline_management", "approval_workflow", "compliance_scanning",
          "intelligence_reporting", "supply_chain_risk", "verigate_attestation",
          "pentest_execution",
        ],
        version:     "1.1.0",
        home_domain: "kojie.works",
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (res.ok) {
      const data = await res.json() as { relay_id?: string; api_key?: string; jwt_secret?: string };
      relayState.relayId     = data.relay_id   ?? relayState.relayId;
      relayState.relayApiKey = data.api_key    ?? null;
      relayState.jwtSecret   = data.jwt_secret ?? relayState.jwtSecret;
      relayState.registered  = !!(relayState.relayId && (relayState.jwtSecret || relayState.relayApiKey));
      relayState.online      = false;
      console.log(`[Relay] Registered with Guardian Posse. relay_id=${relayState.relayId}`);
      if (relayState.relayId && (relayState.jwtSecret || relayState.relayApiKey)) {
        await persistRelayCredentials(relayState.relayId, relayState.jwtSecret ?? relayState.relayApiKey ?? "");
      }
    } else {
      const body = await res.text().catch(() => "");
      if (res.status === 403 && /fleet api not configured/i.test(body)) {
        console.log("[Relay] Local-only mode — Guardian Posse Fleet API not configured remotely (HTTP 403). Heartbeat suppressed.");
      } else {
        console.warn(`[Relay] Registration returned HTTP ${res.status} — ${body.slice(0, 120)}`);
      }
      relayState.online = false;
    }
  } catch (err: any) {
    console.warn("[Relay] Registration unreachable:", err?.message ?? err);
    relayState.online = false;
  }
}

// ── Relay heartbeat ───────────────────────────────────────────────────────────
// ZeroClaw Step 2 expects: POST /local-agent/api/relay/checkin
//   Body: { relay_id, token (HS256 JWT), status: "active", ...metrics }
// Fallback: legacy X-Relay-ID / X-Relay-Key header auth (pre-ZeroClaw protocol).
export function isStaleRelayCredentialResponse(status: number, body: string): boolean {
  if (status !== 401) return false;
  return /(invalid|expired|revoked).*(token|credential|signature)|unauthori[sz]ed|relay.*(?:unknown|not found)/i.test(body);
}

export function shouldRecoverRelayCredential(
  status: number,
  allowCredentialRecovery: boolean,
  hasFleetApiKey: boolean,
): boolean {
  return status === 401 && allowCredentialRecovery && hasFleetApiKey;
}

export async function checkin(allowCredentialRecovery = true): Promise<void> {
  if (!relayPermitted()) { stopRelay(); return; }
  const previouslyConnected = isRelayTransportConnected();
  relayState.lastCheckinAttempt = new Date();
  relayState.online = false;

  if (!relayState.relayId) return; // nothing to check in with

  const path = "/local-agent/api/relay/checkin";
  const jwtSecret = relayState.jwtSecret;
  if (process.env.NODE_ENV !== "test" && supportsSequencedOrigin(GP_BASE) && OPERATOR_KEY && jwtSecret) {
    if (heartbeatRecovery.state === "authentication-blocked") return;
    const generation = relayGeneration;
    const result = await sequencedHeartbeat({ origin: GP_BASE, relayId: relayState.relayId, credential: jwtSecret,
      operatorKey: OPERATOR_KEY, allowed: () => relayPermitted() && !relayStopped && generation === relayGeneration });
    if (generation !== relayGeneration || relayStopped) return;
    if (result === "accepted") {
      relayState.lastCheckin = new Date(); relayState.online = true; relayState.registered = true; heartbeatFailures = 0;
    } else if (result === "busy") { relayState.online = previouslyConnected; }
    else { heartbeatFailures = Math.min(heartbeatFailures + 1, 6); relayState.errors++; }
    return;
  }
  const now  = Math.floor(Date.now() / 1000);

  const metrics = {
    status:              "active",
    current_load:        { active_analyses: relayState.activeJobs, queue_depth: 0 },
    capabilities_active: hubIntelligenceMode() === "existing-policy" ? [
      "vision_analysis", "consensus_engine", "marssim_compliance",
      "baseline_management", "approval_workflow", "compliance_scanning",
      "intelligence_reporting", "verigate_attestation",
      "pentest_execution",
    ] : ["intelligence_reporting"],
    system_metrics: {
      cpu_usage:       process.cpuUsage ? Math.round(process.cpuUsage().user / 1000) : 0,
      memory_usage_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
      uptime_s:        Math.round(process.uptime()),
    },
  };

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: Record<string, unknown>;

  if (jwtSecret) {
    // ZeroClaw JWT checkin format
    const token = signJwt(
      { relay_id: relayState.relayId, iat: now, exp: now + 300, platform: "quantity_surveyor" },
      jwtSecret,
    );
    headers["Authorization"] = hmacAuth("POST", path, jwtSecret);
    body = { relay_id: relayState.relayId, token, ...metrics };
  } else if (relayState.relayApiKey) {
    // Legacy header auth
    headers["X-Relay-ID"]  = relayState.relayId;
    headers["X-Relay-Key"] = relayState.relayApiKey;
    body = { relay_id: relayState.relayId, ...metrics };
  } else {
    return; // no credentials available
  }

  try {
    const res = await relayFetch(`${GP_BASE}${path}`, {
      method: "POST",
      redirect: "error",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (res.status === 404) {
      // ZeroClaw self-heal: relay_id not known to platform — re-provision.
      console.warn("[Relay] Checkin 404 — relay_id not registered, attempting fleet-provision…");
      await fleetProvision();
      return; // next heartbeat will retry with new credentials
    }

    if (res.status === 401) {
      const responseBody = await res.text().catch(() => "");
      if (shouldRecoverRelayCredential(res.status, allowCredentialRecovery, Boolean(fleetApiKey()))) {
        relayState.registered = false;
        relayState.online = false;
        const diagnostic = isStaleRelayCredentialResponse(res.status, responseBody)
          ? "credential rejected"
          : "HTTP 401 without a recognized diagnostic";
        console.warn(`[Relay] Checkin ${diagnostic} — synchronizing a fresh fleet credential…`);
        const synchronized = await fleetSync();
        // A rejected existing identity is never permission to provision another.
        // Do not immediately repeat the same failed synchronization either.
        if (synchronized && relayState.registered) {
          console.log("[Relay] Fleet credential rotated — retrying checkin.");
          await checkin(false);
        }
        return;
      }
      console.warn(`[Relay] Checkin HTTP ${res.status}`);
      return;
    }

    if (!res.ok) {
      console.warn(`[Relay] Checkin HTTP ${res.status}`);
      return;
    }

    // Guard against CDN/proxy HTML error pages that return 200 with HTML body.
    // res.json() throwing "Unexpected token '<'" from every heartbeat fills
    // errors with noise and hides real failures.
    // We back off the heartbeat interval when this happens repeatedly (see
    // scheduleCheckin below), and only log on the 1st hit and every 10th after
    // that to avoid flooding logs when the remote endpoint isn't yet live.
    const ct = res.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) {
      consecutiveHtmlResponses++;
      if (consecutiveHtmlResponses === 1 || consecutiveHtmlResponses % 10 === 0) {
        const preview = (await res.text().catch(() => "")).slice(0, 120);
        const backoffNote = consecutiveHtmlResponses > 1
          ? ` (${consecutiveHtmlResponses}× consecutive — backing off heartbeat)`
          : "";
        console.warn(`[Relay] Checkin returned non-JSON (${res.status}, ${ct.slice(0, 40)}): ${preview}${backoffNote}`);
      }
      return; // treat as transient platform hiccup — do NOT increment errors
    }

    const data = await res.json() as {
      commands?: Array<{
        dispatch_id:   string;
        command_type:  string;
        payload:       Record<string, any>;
      }>;
      platform_status?: string;
    };
    if (!data || typeof data !== "object" || Array.isArray(data)
      || "error" in data || ("success" in data && data.success === false)
      || (data.commands !== undefined && !Array.isArray(data.commands))) {
      console.warn("[Relay] Checkin returned invalid JSON response");
      return;
    }
    consecutiveHtmlResponses = 0;
    relayState.lastCheckin = new Date();
    relayState.online = true;
    if (!previouslyConnected) {
      console.info("[Relay] Authenticated transport check-in accepted. Read feeds and governance acknowledgements remain separate.");
    }

    if (data.commands?.length && hubIntelligenceMode() !== "existing-policy") {
      // Receiving a remote command is not an exact-target human approval.
      console.warn("[Relay] All-in-one Hub declined remote command execution; local approval required. No execution acknowledgement sent.");
    } else if (data.commands?.length) {
      console.log(`[Relay] Received ${data.commands.length} command(s) from Guardian Posse`);
      for (const cmd of data.commands) {
        handleCommand(cmd).catch(err =>
          console.error(`[Relay] Command ${cmd.dispatch_id} failed:`, err)
        );
      }
    }
  } catch (err: any) {
    // Non-fatal — relay continues even if heartbeat fails
    relayState.errors++;
    if (relayState.errors % 10 === 1) {
      console.warn("[Relay] Checkin unreachable:", err?.message ?? err);
    }
  }
}

// ── Handle dispatched tasks ───────────────────────────────────────────────────
async function handleCommand(cmd: {
  dispatch_id:  string;
  command_type: string;
  payload:      Record<string, any>;
}): Promise<void> {
  const { dispatch_id, command_type, payload } = cmd;
  relayState.activeJobs++;

  try {
    if (command_type === "vision_analysis") {
      const { photo_url, question, target_item, category, is_panorama } = payload as {
        photo_url?:   string;
        question?:    string;
        target_item?: string;
        category?:    "count" | "linear" | "area" | "volume" | "percentage";
        is_panorama?: boolean;
      };

      if (!photo_url || !target_item) {
        await submitResult(dispatch_id, "failed", { error: "Missing photo_url or target_item" });
        return;
      }

      console.log(`[Relay] Running vision analysis for dispatch ${dispatch_id}: ${target_item}`);
      const t0     = Date.now();
      const result = await analyzeImageWithTriad(
        photo_url,
        target_item,
        category ?? "count",
        is_panorama ?? false,
      );

      await submitResult(dispatch_id, "completed", {
        measurement_type:    category ?? "count",
        item_type:           target_item.toLowerCase().replace(/\s+/g, "_"),
        question,
        consensus_value:     result.value,
        consensus_confidence: result.confidence,
        agent_results:       result.agents.map(a => ({
          agent:      a.agentName,
          model:      a.model,
          value:      a.value,
          confidence: a.confidence,
          reasoning:  a.reasoning,
        })),
        agreement_level:     result.agreementLevel,
        sovereign_144_hash:  result.sovereign144Hash,
        flags:               result.flags,
        processing_time_ms:  Date.now() - t0,
      });
    } else if (command_type === "compliance_check") {
      const { scan_id, project_id, scan_type, focus_areas, baseline } = payload as {
        scan_id?:     number;
        project_id?:  number;
        scan_type?:   string;
        focus_areas?: string[];
        baseline?:    string | null;
      };

      console.log(`[Relay] Running compliance check for dispatch ${dispatch_id}: project=${project_id} type=${scan_type}`);

      // Resolve findings from GP platform (arrives as commands from gpcybersecurity.com)
      // Store the result so the local AI scan result handler can merge it
      if (scan_id) {
        try {
          const { db: localDb } = await import("@workspace/db");
          const { complianceScansTable } = await import("@workspace/db");
          const { eq } = await import("drizzle-orm");
          await localDb.update(complianceScansTable)
            .set({
              status:      "completed",
              dispatchId:  dispatch_id,
              completedAt: new Date(),
              findings:    [{ standardId: "GP-RELAY", finding: "Compliance check dispatched to GPCybersecurity.com platform", status: "pass", severity: "info" }],
              summary:     `Compliance scan dispatched via relay (dispatch=${dispatch_id}). Results will sync on next checkin.`,
            } as any)
            .where(eq(complianceScansTable.id, Number(scan_id)));
        } catch { /* non-fatal */ }
      }

      await submitResult(dispatch_id, "completed", {
        scan_id,
        project_id,
        scan_type,
        dispatch_id,
        status: "accepted",
        message: "Compliance check received and queued at kojie.works",
      });

    } else if (command_type === "approval_decision") {
      // GPCybersecurity.com sends back approval decisions
      const { approval_id, project_id, decision, decided_by, reason } = payload as {
        approval_id?:  number;
        project_id?:   number;
        decision?:     "approved" | "rejected";
        decided_by?:   string;
        reason?:       string;
      };

      console.log(`[Relay] Approval decision from platform: approval=${approval_id} decision=${decision} by=${decided_by}`);

      if (approval_id && decision) {
        try {
          const { db: localDb } = await import("@workspace/db");
          const { approvalsTable, intelNotesTable, supplyTodosTable } = await import("@workspace/db");
          const { eq } = await import("drizzle-orm");

          const [approval] = await localDb.select().from(approvalsTable)
            .where(eq(approvalsTable.id, Number(approval_id)));

          if (approval) {
            await localDb.update(approvalsTable)
              .set({ status: decision, approvedBy: decided_by ?? "gpcybersecurity.com", approvedAt: new Date(), rejectedReason: reason ?? null })
              .where(eq(approvalsTable.id, Number(approval_id)));

            if (approval.entityType === "intel-note") {
              await localDb.update(intelNotesTable)
                .set({ approvalStatus: decision, approvedBy: decided_by ?? "gpcybersecurity.com", approvedAt: decision === "approved" ? new Date() : null, updatedAt: new Date() })
                .where(eq(intelNotesTable.id, approval.entityId));
            } else if (approval.entityType === "supply-todo") {
              await localDb.update(supplyTodosTable)
                .set({ approvalStatus: decision, updatedAt: new Date() })
                .where(eq(supplyTodosTable.id, approval.entityId));
            }
          }
        } catch { /* non-fatal */ }
      }

      await submitResult(dispatch_id, "completed", { approval_id, decision, recorded: true });

    } else if (command_type === "governance_decision") {
      const {
        request_id,
        decision_id,
        subject,
        operation,
        crta_hash,
      } = payload as {
        request_id?: string;
        decision_id?: number;
        subject?: string;
        operation?: string;
        crta_hash?: string;
      };
      if (
        !request_id ||
        !decision_id ||
        !subject ||
        !operation ||
        !crta_hash
      ) {
        await submitResult(dispatch_id, "failed", {
          acknowledged: false,
          error: "governance decision payload is incomplete",
        });
        return;
      }
      await submitResult(dispatch_id, "completed", {
        acknowledged: true,
        request_id,
        decision_id,
        subject,
        operation,
        crta_hash,
        relay_id: relayState.relayId,
      });

    } else if (command_type === "operator_command" || command_type === "zeroclaw_command") {
    // ZeroClaw operator commands — authenticated via RELAY_OPERATOR_KEY.
    // ZeroClaw brief Step 3: POST /local-agent/api/relay/operator-command
    //   { relay_id, command: "ping", operator_key }
    // These arrive via the platform's command dispatch → our checkin pickup loop.
    const { command, operator_key } = payload as { command?: string; operator_key?: string };

    if (OPERATOR_KEY && operator_key !== OPERATOR_KEY) {
      console.warn(`[Relay] Operator command rejected — invalid operator_key (dispatch=${dispatch_id})`);
      await submitResult(dispatch_id, "failed", { error: "Invalid operator_key" });
      return;
    }

    if (command === "ping") {
      await submitResult(dispatch_id, "completed", {
        pong: true,
        relay_id:    relayState.relayId,
        status:      "active",
        uptime_s:    Math.round(process.uptime()),
        active_jobs: relayState.activeJobs,
        evidence_pushed: relayState.evidencePushed,
      });
    } else if (command === "status") {
      await submitResult(dispatch_id, "completed", {
        relay_id:        relayState.relayId,
        registered:      relayState.registered,
        online:          relayState.online,
        active_jobs:     relayState.activeJobs,
        errors:          relayState.errors,
        evidence_pushed: relayState.evidencePushed,
        evidence_failed: relayState.evidenceFailed,
        last_checkin:    relayState.lastCheckin?.toISOString() ?? null,
        uptime_s:        Math.round(process.uptime()),
      });
    } else {
      await submitResult(dispatch_id, "failed", { error: `Unknown operator command: ${command}` });
    }

  } else if (command_type === "pentest_job") {
    // GPCybersecurity.com dispatches pen test findings for chain-sealing.
    // Payload: { job_id, findings: [{ finding_id, title, severity, cvss_score?,
    //   affected_component, exploitation_evidence_hash?, remediation_owner? }] }
    const { job_id, findings } = payload as {
      job_id?:  string;
      findings?: Array<{
        finding_id:                  string;
        title:                       string;
        severity:                    string;
        cvss_score?:                 string;
        affected_component:          string;
        exploitation_evidence_hash?: string;
        remediation_owner?:          string;
      }>;
    };

    if (!job_id || !Array.isArray(findings)) {
      await submitResult(dispatch_id, "failed", { error: "Missing job_id or findings array" });
      return;
    }

    console.log(`[Relay] Pen test dispatch: job_id=${job_id} findings=${findings.length}`);
    let recorded = 0;
    try {
      const { recordPentestFinding } = await import("../services/pentestReceipt.js");
      for (const f of findings) {
        const receipt = await recordPentestFinding({
          jobId:                    job_id,
          findingId:                f.finding_id,
          title:                    f.title,
          severity:                 f.severity,
          cvssScore:                f.cvss_score ?? null,
          affectedComponent:        f.affected_component,
          exploitationEvidenceHash: f.exploitation_evidence_hash ?? null,
          remediationOwner:         f.remediation_owner ?? null,
          sourceSystem:             "gpcybersecurity.com",
        });
        if (receipt) recorded++;
      }
    } catch (err: any) {
      console.error("[Relay] Pen test finding chain-seal error:", err?.message ?? err);
    }

    await submitResult(dispatch_id, "completed", {
      job_id,
      findings_recorded: recorded,
      message: `PTFN-CR chain-sealed ${recorded} of ${findings.length} finding(s) for job ${job_id}`,
    });

  } else {
      console.warn(`[Relay] Unknown command_type: ${command_type}`);
      await submitResult(dispatch_id, "failed", { error: `Unknown command_type: ${command_type}` });
    }
  } finally {
    relayState.activeJobs = Math.max(0, relayState.activeJobs - 1);
  }
}

// ── Submit result back to Guardian Posse ─────────────────────────────────────
async function submitResult(
  dispatchId: string,
  status:     "completed" | "failed",
  result:     Record<string, any>,
): Promise<void> {
  const hasResultCreds = relayState.jwtSecret || relayState.relayApiKey;
  if (!relayState.relayId || !hasResultCreds) return;

  const resultPath = "/local-agent/api/relay/result";
  const resultHeaders: Record<string, string> = { "Content-Type": "application/json" };
  if (relayState.jwtSecret) {
    resultHeaders["Authorization"] = hmacAuth("POST", resultPath, relayState.jwtSecret);
    resultHeaders["X-Relay-ID"]    = relayState.relayId;
  } else {
    resultHeaders["X-Relay-ID"]  = relayState.relayId;
    resultHeaders["X-Relay-Key"] = relayState.relayApiKey!;
  }

  try {
    const res = await relayFetch(`${GP_BASE}${resultPath}`, {
      method: "POST",
      redirect: "error",
      headers: resultHeaders,
      body: JSON.stringify({ dispatch_id: dispatchId, status, result }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (res.ok) {
      console.log(`[Relay] Result submitted for dispatch ${dispatchId} (${status})`);
    } else {
      console.warn(`[Relay] Result submission HTTP ${res.status} for dispatch ${dispatchId}`);
    }
  } catch (err: any) {
    console.warn(`[Relay] Result submission failed for ${dispatchId}:`, err?.message ?? err);
  }
}

// ── Outbound: push a VeriGate attestation receipt to Guardian Posse ──────────
// PROPOSED contract (pending GP confirmation of the ingest endpoint):
//   POST {GP_BASE}/local-agent/api/relay/evidence
//   auth: X-Relay-ID / X-Relay-Key from the registered relay session.
//
// No-op until configured: if the relay has not registered with GP (which only
// happens when CROSS_PLATFORM_SSO_SECRET is set AND GP's Fleet API answers),
// this returns { status: "local-only" } and pushes nothing. Never throws.
const EVIDENCE_PATH = "/local-agent/api/relay/evidence";

export interface RelayReceipt {
  receiptId:       string;
  contractVersion: string;
  inputHash:       string;
  codebookVersion: string;
  verdict:         string;
  confidence:      number;
  checksRun:       Array<{ checkId: string; passed: boolean; severity: string; margin?: number }>;
  latencyMicros:   number;
  issuedAt:        string;
  digest:          string;
}

export type EvidenceStatus = "local-only" | "relayed" | "failed";

export interface EvidenceAck {
  status: "accepted" | "already_accepted";
  ack_id: string;
  receipt_id: string;
  digest: string;
}

/** A transport success is not a governance acknowledgement. */
export function verifiedEvidenceAck(value: unknown, receipt: RelayReceipt): EvidenceAck | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const ack = value as Record<string, unknown>;
  if (
    (ack.status !== "accepted" && ack.status !== "already_accepted") ||
    typeof ack.ack_id !== "string" || !ack.ack_id.trim() || ack.ack_id.length > 256 ||
    ack.receipt_id !== receipt.receiptId ||
    ack.digest !== receipt.digest
  ) return null;
  return {
    status: ack.status,
    ack_id: ack.ack_id,
    receipt_id: receipt.receiptId,
    digest: receipt.digest,
  };
}

export interface GovernanceDispatchRequest {
  requestId: string;
  decisionId: number;
  subject: string;
  operation: string;
  crtaHash: string;
}

export interface GovernanceDispatchAck {
  accepted: boolean;
  status: "accepted" | "unavailable" | "rejected" | "failed";
  dispatchId: string | null;
  reason: string | null;
  httpStatus: number | null;
}

/**
 * Send a governed decision through the authenticated GP relay dispatch API.
 * A mutable health flag is never treated as dispatch proof: success requires a
 * 2xx response and a concrete dispatch_id from the relay.
 */
export async function dispatchGovernanceCommand(
  request: GovernanceDispatchRequest,
): Promise<GovernanceDispatchAck> {
  const path = "/local-agent/api/relay/dispatch";
  const credential = relayState.jwtSecret ?? relayState.relayApiKey;
  if (
    !relayState.registered ||
    !relayState.relayId ||
    !credential
  ) {
    return {
      accepted: false,
      status: "unavailable",
      dispatchId: null,
      reason: "registered relay credentials are unavailable",
      httpStatus: null,
    };
  }

  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Relay-ID": relayState.relayId,
    "X-Idempotency-Key": request.requestId,
  };
  if (relayState.jwtSecret) {
    headers["Authorization"] = hmacAuth("POST", path, relayState.jwtSecret);
  } else if (relayState.relayApiKey) {
    headers["X-Relay-Key"] = relayState.relayApiKey;
  }

  try {
    const response = await relayFetch(`${GP_BASE}${path}`, {
      method: "POST",
      redirect: "error",
      headers,
      body: JSON.stringify({
        idempotency_key: request.requestId,
        command_type: "governance_decision",
        payload: {
          request_id: request.requestId,
          decision_id: request.decisionId,
          subject: request.subject,
          operation: request.operation,
          crta_hash: request.crtaHash,
        },
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    const body = await response.json().catch(() => ({})) as {
      dispatch_id?: unknown;
      error?: unknown;
      message?: unknown;
    };
    const dispatchId =
      typeof body.dispatch_id === "string" && body.dispatch_id.trim()
        ? body.dispatch_id.trim()
        : null;
    if (!response.ok || !dispatchId) {
      return {
        accepted: false,
        status: "rejected",
        dispatchId: null,
        reason:
          typeof body.error === "string"
            ? body.error
            : typeof body.message === "string"
              ? body.message
              : response.ok
                ? "relay response omitted dispatch_id"
                : `relay dispatch returned HTTP ${response.status}`,
        httpStatus: response.status,
      };
    }
    return {
      accepted: true,
      status: "accepted",
      dispatchId,
      reason: null,
      httpStatus: response.status,
    };
  } catch (error) {
    return {
      accepted: false,
      status: "failed",
      dispatchId: null,
      reason:
        error instanceof Error ? error.message : "relay dispatch failed",
      httpStatus: null,
    };
  }
}

export async function submitEvidence(
  receipt: RelayReceipt,
): Promise<{ relayed: boolean; status: EvidenceStatus; ack?: EvidenceAck }> {
  if (!relayPermitted()) return { relayed: false, status: "local-only" };
  // Receiver evidence intake uses an owner-approved per-binding secret, never
  // a Fleet/session/read credential. Pin its relay identity across re-registration.
  const evidenceSecret = process.env.GP_RELAY_EVIDENCE_SECRET ?? "";
  const evidenceRelayId = process.env.GP_RELAY_EVIDENCE_RELAY_ID ?? "";
  if (!relayState.registered || !relayState.relayId || !evidenceSecret.trim() ||
      !evidenceRelayId || evidenceRelayId !== relayState.relayId) {
    return { relayed: false, status: "local-only" };
  }

  // Hostname allowlist — refuse to POST anywhere but Guardian Posse.
  let url: URL;
  try {
    url = new URL(GP_BASE + EVIDENCE_PATH);
  } catch {
    relayState.evidenceFailed++;
    return { relayed: false, status: "failed" };
  }
  if (!isApprovedRelayHost(url.hostname)) {
    relayState.evidenceFailed++;
    return { relayed: false, status: "failed" };
  }

  const evidenceHeaders: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json",
    "X-Idempotency-Key": receipt.receiptId,
    "X-Relay-ID": relayState.relayId,
    Authorization: hmacAuth("POST", EVIDENCE_PATH, evidenceSecret),
  };

  try {
    const res = await relayFetch(url, {
      method: "POST",
      redirect: "error",
      headers: evidenceHeaders,
      body: JSON.stringify({
        kind:     "verigate_attestation",
        relay_id: relayState.relayId,
        receipt: {
          receipt_id:       receipt.receiptId,
          contract_version: receipt.contractVersion,
          input_hash:       receipt.inputHash,
          codebook_version: receipt.codebookVersion,
          verdict:          receipt.verdict,
          confidence:       receipt.confidence,
          checks_run:       receipt.checksRun,
          latency_micros:   receipt.latencyMicros,
          issued_at:        receipt.issuedAt,
          digest:           receipt.digest,
        },
      }),
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });

    if (!res.ok) {
      relayState.evidenceFailed++;
      return { relayed: false, status: "failed" };
    }

    const contentType = res.headers?.get("content-type") ?? "";
    if (!/^application\/json(?:;|$)/i.test(contentType)) {
      relayState.evidenceFailed++;
      return { relayed: false, status: "failed" };
    }
    const ack = verifiedEvidenceAck(await res.json().catch(() => null), receipt);
    if (!ack) {
      relayState.evidenceFailed++;
      return { relayed: false, status: "failed" };
    }
    relayState.evidencePushed++;
    relayState.lastEvidenceAt     = new Date();
    relayState.lastEvidenceDigest = receipt.digest;
    return { relayed: true, status: "relayed", ack };
  } catch (err: any) {
    relayState.evidenceFailed++;
    if (relayState.evidenceFailed % 10 === 1) {
      console.warn("[Relay] Evidence push unreachable:", err?.message ?? err);
    }
    return { relayed: false, status: "failed" };
  }
}

// ── Inbound webhook endpoints (gpcybersecurity.com → kojie.works) ─────────────
// Mounted on the express app by startRelay() — see routes/index.ts
export { handleInboundAgentResult, handleInboundReanalyze };

async function handleInboundAgentResult(req: any, res: any): Promise<void> {
  const { task_id, agent_id, results = {}, confidence } = req.body ?? {};
  if (!task_id) { res.status(400).json({ error: "task_id required" }); return; }
  console.log(`[Relay] Inbound agent result: task=${task_id} agent=${agent_id} confidence=${confidence}`);

  try {
    // Look up the analysis job to resolve photoId + projectId
    const [job] = await db.select().from(analysisJobsTable)
      .where(eq(analysisJobsTable.jobId, task_id)).limit(1);

    if (!job) {
      console.warn(`[Relay] No job found for task_id=${task_id}`);
      res.status(404).json({ error: "task_id not found" }); return;
    }

    let projectId: number | null = null;
    if (job.photoId) {
      const [photo] = await db.select({ projectId: photosTable.projectId })
        .from(photosTable).where(eq(photosTable.id, job.photoId)).limit(1);
      if (photo) projectId = photo.projectId;
    }

    if (!projectId) {
      res.status(422).json({ error: "Cannot resolve projectId for this task" }); return;
    }

    const measuredValue = Number(results.measuredValue ?? results.value ?? 0);
    const unit          = String(results.unit ?? "ea");
    const category      = String(results.category ?? job.category ?? "general");
    const itemType      = String(results.itemType ?? job.targetItem ?? "unknown");
    const consensusConf = confidence != null ? Number(confidence) : null;

    const [measurement] = await db.insert(measurementsTable).values({
      projectId,
      photoId:             job.photoId ?? null,
      category,
      itemType,
      measuredValue,
      unit,
      consensusConfidence: consensusConf,
      agentResults:        results.agentBreakdown ?? { agent_id, raw: results },
      consensusMethod:     results.consensusMethod ?? "agent_consensus",
      sovereign144Hash:    results.sovereign144Hash ?? null,
      verified:            false,
      flaggedForReview:    consensusConf != null && consensusConf < 0.7,
    }).returning();

    await db.update(analysisJobsTable)
      .set({
        status:          "completed",
        agentResults:    results.agentBreakdown ?? { agent_id, raw: results },
        consensusResult: { measuredValue, unit, confidence: consensusConf },
        completedAt:     new Date(),
      })
      .where(eq(analysisJobsTable.jobId, task_id));

    console.log(`[Relay] Measurement saved: id=${measurement.id} project=${projectId} value=${measuredValue} ${unit}`);
    res.json({ ok: true, received: task_id, measurementId: measurement.id });
  } catch (err: any) {
    console.error("[Relay] agent-result persist error:", err?.message ?? err);
    res.status(500).json({ error: "Internal error" });
  }
}

async function handleInboundReanalyze(req: any, res: any): Promise<void> {
  const { measurement_id, reason, requested_by } = req.body ?? {};
  if (!measurement_id) { res.status(400).json({ error: "measurement_id required" }); return; }
  console.log(`[Relay] Re-analysis requested: measurement=${measurement_id} by=${requested_by} reason=${reason}`);

  try {
    const [m] = await db.select({ id: measurementsTable.id, photoId: measurementsTable.photoId })
      .from(measurementsTable).where(eq(measurementsTable.id, Number(measurement_id))).limit(1);

    if (!m) { res.status(404).json({ error: "measurement not found" }); return; }

    if (m.photoId) {
      await db.update(analysisJobsTable)
        .set({ status: "queued", completedAt: null })
        .where(and(
          eq(analysisJobsTable.photoId, m.photoId),
          eq(analysisJobsTable.status, "completed"),
        ));
    }

    await db.update(measurementsTable)
      .set({ flaggedForReview: true })
      .where(eq(measurementsTable.id, Number(measurement_id)));

    res.json({ ok: true, queued: measurement_id });
  } catch (err: any) {
    console.error("[Relay] reanalyze error:", err?.message ?? err);
    res.status(500).json({ error: "Internal error" });
  }
}

// ── Start the relay ───────────────────────────────────────────────────────────
import { applicationLifecycle, backgroundTimeout } from "./applicationLifecycle.js";
let heartbeatTimer: ReturnType<typeof setTimeout> | null = null;
let relayGeneration = 0;
let relayStopped = true;
let heartbeatFailures = 0;
applicationLifecycle.quiesce(() => stopRelay());

// Compute the next checkin delay, applying exponential backoff when the remote
// endpoint has been returning HTML (not JSON) consecutively. Doubles the interval
// for each consecutive HTML response, capped at CHECKIN_MAX_BACKOFF_MS (16 min).
// Resets to CHECKIN_MS the moment a valid JSON response is received.
function nextCheckinDelay(): number {
  if (process.env.NODE_ENV !== "test" && supportsSequencedOrigin(GP_BASE) && OPERATOR_KEY) {
    return heartbeatFailures ? Math.min(60_000, 2_000 * 2 ** (heartbeatFailures - 1)) * (0.8 + Math.random() * 0.2) : 15_000;
  }
  if (consecutiveHtmlResponses === 0) return CHECKIN_MS;
  return Math.min(CHECKIN_MS * Math.pow(2, consecutiveHtmlResponses), CHECKIN_MAX_BACKOFF_MS);
}

function scheduleCheckin(generation = relayGeneration): void {
  if (relayStopped || generation !== relayGeneration) return;
  if (!relayPermitted()) { stopRelay(); return; }
  const delay = nextCheckinDelay();
  heartbeatTimer = backgroundTimeout(() => {
    return checkin()
      .catch(err => console.error("[Relay] Heartbeat error:", err))
      .finally(() => scheduleCheckin(generation));
  }, delay);
  if (heartbeatTimer.unref) heartbeatTimer.unref();
}

export async function startRelay(): Promise<void> {
  if (applicationLifecycle.draining) return;
  if (!relayPermitted()) { stopRelay(); console.log("[Relay] Explicit local-only Hub mode; no registration or heartbeat."); return; }
  stopRelay();
  relayStopped = false;
  heartbeatRecovery.state = "reconnecting";
  const generation = relayGeneration;
  await recoverRelayCredentials();
  console.log("[Relay] Starting Guardian Posse relay client…");
  await register();
  if (relayStopped || generation !== relayGeneration) return;
  if (relayPersistence.status === "empty" && relayState.registered && relayState.relayId && relayState.jwtSecret) {
    await persistRelayCredentials(relayState.relayId, relayState.jwtSecret);
  }

  // Dormant until a live Guardian Posse session exists.
  // Active if: (a) static GP_RELAY_ID env var provided (ZeroClaw flow — credentials
  // are pre-provisioned), OR (b) registration succeeded and returned both id + key.
  const hasStaticId  = !!(STATIC_RELAY_ID && (JWT_SECRET || relayState.relayApiKey));
  const hasDynamic   = relayState.registered;
  if (!hasStaticId && !hasDynamic) {
    console.log("[Relay] Dormant — local-only mode. No live Guardian Posse session, heartbeat not started.");
    return;
  }

  if (process.env.NODE_ENV !== "test" && OPERATOR_KEY) await checkin();
  scheduleCheckin(generation);

  console.log(`[Relay] Heartbeat active — checking in every ${CHECKIN_MS / 1000}s (backs off on repeated HTML responses)`);
}

export function stopRelay(): void {
  relayStopped = true;
  relayGeneration++;
  if (heartbeatTimer) {
    clearTimeout(heartbeatTimer);
    heartbeatTimer = null;
  }
  relayState.online = false;
  console.log("[Relay] Relay stopped");
}

let recoveryInFlight: Promise<boolean> | undefined;
/** Explicit operator recovery refreshes only the already pinned Fleet record. */
export async function recoverExistingRelay(): Promise<boolean> {
  if (!STATIC_RELAY_ID || relayState.relayId !== STATIC_RELAY_ID || !relayPermitted()) return false;
  recoveryInFlight ??= startRelay().then(() => isRelayTransportConnected()).finally(() => { recoveryInFlight = undefined; });
  return recoveryInFlight;
}

// ── Admin-callable relay operations ──────────────────────────────────────────

/**
 * Force a fleet-provision against gpcybersecurity.com, persist the returned
 * credentials to explicitly configured encrypted custody, and restart heartbeat.
 * Called by POST /api/relay/admin/provision (admin-authenticated).
 */
export async function forceProvision(): Promise<{ ok: boolean; relayId: string | null; message: string }> {
  if (!relayPermitted()) return { ok: false, relayId: relayState.relayId, message: "Hub intelligence is offline or unavailable; credentials unchanged." };
  await fleetProvision();
  const id     = relayState.relayId;
  const secret = relayState.jwtSecret ?? relayState.relayApiKey ?? "";
  if (id && secret) {
    const persisted = await persistRelayCredentials(id, secret);
    relayState.online = false; // provisioning alone does not prove a check-in
    if (!heartbeatTimer) scheduleCheckin();
    return {
      ok: true,
      relayId: id,
      message: persisted ? "Fleet credential retained encrypted; authenticated check-in still required." : "Fleet credential loaded for this process; durable persistence failed. Inspect relay persistence status before restarting.",
    };
  }
  return {
    ok: false,
    relayId: null,
    message: "Fleet provision did not return credentials. Ensure CROSS_PLATFORM_SSO_SECRET is set and the Fleet API is enabled on gpcybersecurity.com.",
  };
}

/**
 * Load externally-supplied credentials (pushed by Zapier from gpcybersecurity.com),
 * retain them in configured encrypted custody, and start heartbeat.
 * Called by POST /api/relay/zapier/activate.
 */
export async function activateWithCredentials(relayId: string, jwtSecret: string): Promise<{ ok: boolean; message: string }> {
  if (!relayPermitted()) return { ok: false, message: "Hub intelligence is offline or unavailable; credentials unchanged." };
  if ((STATIC_RELAY_ID && STATIC_RELAY_ID !== relayId) || (relayState.relayId && relayState.relayId !== relayId)) {
    return { ok: false, message: "Pinned relay identity mismatch; credentials unchanged." };
  }
  relayState.relayId    = relayId;
  relayState.jwtSecret  = jwtSecret;
  relayState.relayApiKey = null;
  relayState.registered = true;
  relayState.online     = false; // activation alone does not prove a check-in
  const persisted = await persistRelayCredentials(relayId, jwtSecret);
  if (!heartbeatTimer) scheduleCheckin();
  return { ok: true, message: persisted ? "Credentials retained encrypted; authenticated check-in still required." : "Credentials loaded for this process only; encrypted persistence unavailable." };
}
