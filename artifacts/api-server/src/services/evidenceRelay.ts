/**
 * FAM-ERB — Evidence Relay Bridge Service
 * GP-#1463–#1472
 *
 * Retains local bundle references. Legacy bundle transport is NOT qualified.
 * Local tags are not receiver signatures, custody, certification or admission.
 */

import { createHash, createHmac, randomUUID } from "node:crypto";
import * as fs   from "node:fs";
import * as path from "node:path";
import * as os   from "node:os";
import { relayState } from "../lib/guardianPosseRelay.js";

const GP_CYBER_BASE = "https://gpcybersecurity.com";

const STATE_DIR   = path.join(os.homedir(), ".local", "state", "otcomply-intelligence");
const PUSHES_PATH = path.join(STATE_DIR, "relay-pushes.json");
const SUBS_PATH   = path.join(STATE_DIR, "posture-subscribers.json");
const CERTS_PATH  = path.join(STATE_DIR, "posture-certs.json");

// ── types ─────────────────────────────────────────────────────────────────────

export interface RelayPush {
  pushId:       string;
  bundleId:     string;
  bundleHash:   string;
  captureCount: number;
  postureScore: number;
  ts:           string;
  relayId:      string | null;
  ok:           boolean;
  deliveryState?: "LOCAL_ONLY";
  error?:       string;
  erbpTag:      string;       // ERBP-CR receipt tag
  ttlExpiry:    string;       // ERBT-CR: 30-day TTL
  revoked?:     boolean;      // ERBR-CR
  revokedAt?:   string;
  revokedBy?:   string;
  deliveries:   RelayDelivery[];   // ERBD-CR
}

export interface RelayDelivery {
  deliveryId: string;
  recipient:  string;
  ts:         string;
  erdbTag:    string;
}

export interface PostureSubscriber {
  subId:         string;
  endpoint:      string;
  orgName?:      string;
  addedAt:       string;
  lastDelivery?: string;
  epsrTag:       string;   // EPSR-CR: relay-mediated trust receipt
}

export interface PostureCert {
  certId:       string;
  postureHash:  string;
  score:        number;
  certifiedAt:  string;
  certifier:    string;
  epscTag:      string;   // EPSC-CR: formal certification receipt
}

// ── helpers ───────────────────────────────────────────────────────────────────

export function sha256hexER(s: string): string {
  return createHash("sha256").update(s).digest("hex");
}

export function hmacHexER(keyHex: string, msg: string): string {
  return createHmac("sha256", Buffer.from(keyHex, "hex")).update(msg).digest("hex");
}


function readJson<T>(p: string): T | null {
  try { return JSON.parse(fs.readFileSync(p, "utf8")) as T; } catch { return null; }
}

function writeJson(p: string, v: unknown): void {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(v, null, 2));
}

export function readPushes():      RelayPush[]          { return readJson<RelayPush[]>(PUSHES_PATH) ?? []; }
export function readSubscribers(): PostureSubscriber[]  { return readJson<PostureSubscriber[]>(SUBS_PATH) ?? []; }
export function readCerts():       PostureCert[]        { return readJson<PostureCert[]>(CERTS_PATH) ?? []; }

// ── ERBS-CR (GP-#1463) + ERBP-CR (GP-#1464) — bundle seal & relay push ───────

export async function pushEvidenceBundle(opts: {
  bundleId:     string;
  bundleHash:   string;
  captureCount: number;
  postureScore: number;
  snapshot?:    unknown;
}): Promise<RelayPush> {
  const { bundleId, bundleHash, captureCount, postureScore } = opts;
  const ts      = new Date().toISOString();
  const pushId  = randomUUID();
  const relayId = relayState.relayId ?? null;

  // ERBT-CR (GP-#1467): 30-day time-bound TTL
  const ttlExpiry = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  // ERBP-CR local receipt tag
  const erbpTag = hmacHexER(
    sha256hexER(`erb:push:${os.hostname()}`),
    JSON.stringify({ pushId, bundleId, bundleHash, captureCount, ts, relayId }),
  );

  const push: RelayPush = {
    pushId, bundleId, bundleHash, captureCount, postureScore,
    ts, relayId, ok: false, erbpTag, ttlExpiry, deliveries: [],
  };

  // No qualified receiver contract, per-binding authority, body-bound signature
  // or retained acknowledgement exists for the legacy bundle endpoint.
  // Do not borrow a generic API key, transmit snapshots, or infer custody from
  // HTTP 2xx. The separate submitEvidence() channel is deliberately unchanged.
  push.deliveryState = "LOCAL_ONLY";
  push.error = "bundle_receiver_contract_not_qualified";

  const pushes = readPushes();
  pushes.push(push);
  writeJson(PUSHES_PATH, pushes.slice(-500));
  return push;
}

// ── ERBA-CR (GP-#1465) — relay attestation co-signature ──────────────────────

export function buildRelayAttestation(bundleHash: string): {
  tag: string; ts: string; relayId: string | null;
} {
  const ts  = new Date().toISOString();
  const tag = hmacHexER(
    sha256hexER(`erb:attest:${os.hostname()}`),
    JSON.stringify({ bundleHash, ts, relayId: relayState.relayId }),
  );
  return { tag, ts, relayId: relayState.relayId ?? null };
}

// ── ERBR-CR (GP-#1466) — bundle revocation ───────────────────────────────────

export function revokeBundle(bundleId: string, revokedBy: string): RelayPush | null {
  const pushes = readPushes();
  const push   = pushes.find(p => p.bundleId === bundleId);
  if (!push) return null;
  push.revoked   = true;
  push.revokedAt = new Date().toISOString();
  push.revokedBy = revokedBy;
  writeJson(PUSHES_PATH, pushes);
  return push;
}

// ── ERBX-CR (GP-#1468) — pre-signed export URL ───────────────────────────────

export function buildExportUrl(bundleId: string, ttlMs = 24 * 60 * 60 * 1000): {
  url: string; expiresAt: string; erbxTag: string;
} {
  const expiresAt = new Date(Date.now() + ttlMs).toISOString();
  const erbxTag   = hmacHexER(
    sha256hexER(`erb:export:${os.hostname()}`),
    JSON.stringify({ bundleId, expiresAt }),
  );
  const token = erbxTag.slice(0, 32);
  const url   = `${GP_CYBER_BASE}/api/relay/evidence-bundle/${bundleId}/download` +
                `?token=${token}&expires=${encodeURIComponent(expiresAt)}`;
  return { url, expiresAt, erbxTag };
}

// ── ERBV-CR (GP-#1469) — third-party verification ────────────────────────────

export function verifyBundle(bundleId: string, providedHash: string): {
  valid: boolean; push?: RelayPush; erbvTag: string;
} {
  const push  = readPushes().find(p => p.bundleId === bundleId);
  const ts    = new Date().toISOString();
  const valid = !!(push && push.bundleHash === providedHash && !push.revoked);
  const erbvTag = hmacHexER(
    sha256hexER(`erb:verify:${os.hostname()}`),
    JSON.stringify({ bundleId, providedHash, valid, ts }),
  );
  return { valid, push, erbvTag };
}

// ── ERBD-CR (GP-#1471) — delivery receipt ────────────────────────────────────

export function recordDelivery(bundleId: string, recipient: string): RelayDelivery | null {
  const pushes = readPushes();
  const push   = pushes.find(p => p.bundleId === bundleId);
  if (!push) return null;
  const ts         = new Date().toISOString();
  const deliveryId = randomUUID();
  const erdbTag    = hmacHexER(
    sha256hexER(`erb:delivery:${os.hostname()}`),
    JSON.stringify({ deliveryId, bundleId, recipient, ts }),
  );
  const delivery: RelayDelivery = { deliveryId, recipient, ts, erdbTag };
  push.deliveries = push.deliveries ?? [];
  push.deliveries.push(delivery);
  writeJson(PUSHES_PATH, pushes);
  return delivery;
}

// ── EPSS-CR (GP-#1485) + EPSR-CR (GP-#1489) — subscriber management ──────────

export function addSubscriber(endpoint: string, orgName?: string): PostureSubscriber {
  const subs     = readSubscribers();
  const existing = subs.find(s => s.endpoint === endpoint);
  if (existing) return existing;
  const subId   = randomUUID();
  const addedAt = new Date().toISOString();
  const epsrTag = hmacHexER(
    sha256hexER(`eps:sub:${os.hostname()}`),
    JSON.stringify({ subId, endpoint, addedAt }),
  );
  const sub: PostureSubscriber = { subId, endpoint, orgName, addedAt, epsrTag };
  subs.push(sub);
  writeJson(SUBS_PATH, subs.slice(-200));
  return sub;
}

export function removeSubscriber(subId: string): void {
  writeJson(SUBS_PATH, readSubscribers().filter(s => s.subId !== subId));
}

// ── EPSC-CR (GP-#1488) — formal posture certification ────────────────────────

export function certifyPosture(postureHash: string, score: number, certifier: string): PostureCert {
  const certId      = randomUUID();
  const certifiedAt = new Date().toISOString();
  const epscTag     = hmacHexER(
    sha256hexER(`eps:cert:${os.hostname()}`),
    JSON.stringify({ certId, postureHash, score, certifiedAt, certifier }),
  );
  const cert: PostureCert = { certId, postureHash, score, certifiedAt, certifier, epscTag };
  const certs = readCerts();
  certs.push(cert);
  writeJson(CERTS_PATH, certs.slice(-500));
  return cert;
}
