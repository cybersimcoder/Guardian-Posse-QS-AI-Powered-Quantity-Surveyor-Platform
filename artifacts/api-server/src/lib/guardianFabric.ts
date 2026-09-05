/**
 * Guardian Fabric v1 remote discovery and transport.
 *
 * This is deliberately independent of the legacy Guardian Posse relay.  It
 * neither reads its credentials nor establishes trust from discovery data:
 * callers must provide the acknowledgement verifier (normally backed by a
 * locally pinned key) explicitly.
 */
import { createHash } from "node:crypto";
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";

export const GUARDIAN_FABRIC_ORIGIN = "https://gpcybersecurity.com";
export const GUARDIAN_FABRIC_DISCOVERY_URL =
  `${GUARDIAN_FABRIC_ORIGIN}/.well-known/guardian-posse`;
export const MAX_MANIFEST_BYTES = 64 * 1024;
export const DEFAULT_TIMEOUT_MS = 8_000;
export const GUARDIAN_FABRIC_PROTOCOL = "guardian-connection-fabric/v1";
export const GUARDIAN_FABRIC_SCHEMA_VERSION = 1;
export const GUARDIAN_FABRIC_CLASSIFICATIONS = ["PUBLIC", "INTERNAL", "CUI"] as const;
export const GUARDIAN_FABRIC_ACK_DISPOSITIONS = ["RECEIVED", "REJECTED", "ACCEPTED_FOR_REVIEW"] as const;
export type GuardianFabricClassification = typeof GUARDIAN_FABRIC_CLASSIFICATIONS[number];
export type GuardianFabricAckDisposition = typeof GUARDIAN_FABRIC_ACK_DISPOSITIONS[number];

export interface GuardianFabricLogger {
  warn(context: object, message: string): void;
  info?(context: object, message: string): void;
}

export interface GuardianFabricManifest {
  protocolVersion: typeof GUARDIAN_FABRIC_PROTOCOL;
  schemaVersion: typeof GUARDIAN_FABRIC_SCHEMA_VERSION;
  trustBootstrap: "out-of-band";
  signed: false;
  recipientId: string;
  capabilities: string[];
  endpoints: { envelopes: string; acknowledgements: string };
  classifications: GuardianFabricClassification[];
  ackDispositions: GuardianFabricAckDisposition[];
  /** Informational only. Discovery keys never become a verifier or trust root. */
  publicKeys?: unknown[];
}
/** The sole local discovery contract.  It contains no trust material. */
export function guardianFabricManifest(recipientId: string): GuardianFabricManifest {
  return {
    protocolVersion: GUARDIAN_FABRIC_PROTOCOL, schemaVersion: GUARDIAN_FABRIC_SCHEMA_VERSION,
    trustBootstrap: "out-of-band", signed: false, recipientId,
    capabilities: ["reference-only-envelope", "ed25519-pinned-keys", "offline-signed-acks", "polling"],
    endpoints: { envelopes: "/api/guardian-fabric/v1/envelopes", acknowledgements: "/api/guardian-fabric/v1/acknowledgements/:messageId/query" },
    classifications: ["PUBLIC", "INTERNAL", "CUI"], ackDispositions: ["RECEIVED", "REJECTED", "ACCEPTED_FOR_REVIEW"],
  };
}
export function guardianFabricManifestDigest(recipientId: string) {
  return sha256Hex(canonicalJson(guardianFabricManifest(recipientId)));
}

export interface DiscoveredGuardianFabric {
  manifest: GuardianFabricManifest;
  canonicalDigest: string;
}

export interface DiscoveryDependencies {
  fetch?: typeof fetch;
  lookup?: (hostname: string) => Promise<{ address: string } | Array<{ address: string }>>;
  logger?: GuardianFabricLogger;
  timeoutMs?: number;
  maxBytes?: number;
}

const noLogger: GuardianFabricLogger = { warn: () => undefined };

function fail(message: string): never {
  throw new Error(`Guardian Fabric discovery rejected: ${message}`);
}

/** Canonical JSON used only for content identity; it is not a signature. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  const record = value as Record<string, unknown>;
  return `{${Object.keys(record).sort().map(key =>
    `${JSON.stringify(key)}:${canonicalJson(record[key])}`).join(",")}}`;
}

export function sha256Hex(bytes: Uint8Array | string): string {
  return createHash("sha256").update(bytes).digest("hex");
}

export function isPublicIp(address: string): boolean {
  const family = isIP(address);
  if (family === 4) {
    const [a, b] = address.split(".").map(Number);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168)));
  }
  if (family === 6) {
    const normalized = address.toLowerCase();
    return !(normalized === "::1" || normalized === "::" ||
      normalized.startsWith("fc") || normalized.startsWith("fd") ||
      normalized.startsWith("fe8") || normalized.startsWith("fe9") ||
      normalized.startsWith("fea") || normalized.startsWith("feb") ||
      normalized.startsWith("::ffff:"));
  }
  return false;
}

export function validateGuardianFabricUrl(raw: string): URL {
  let url: URL;
  try { url = new URL(raw); } catch { return fail("URL is malformed"); }
  if (url.protocol !== "https:" || url.hostname !== "gpcybersecurity.com" ||
    url.port || url.username || url.password) {
    return fail("URL is not HTTPS on the approved host");
  }
  return url;
}

async function assertPublicDns(
  url: URL,
  lookup: DiscoveryDependencies["lookup"],
): Promise<void> {
  const resolved = await (lookup ?? (async hostname => dnsLookup(hostname, { all: true })))(url.hostname);
  const records = Array.isArray(resolved) ? resolved : [resolved];
  if (records.length === 0 || records.some(record => !isPublicIp(record.address))) {
    fail("DNS resolution is absent or includes a non-public address");
  }
}

async function readLimited(response: Response, limit: number): Promise<Uint8Array> {
  const declared = Number(response.headers.get("content-length") ?? "");
  if (Number.isFinite(declared) && declared > limit) fail("response exceeds size limit");
  if (!response.body) return new Uint8Array(await response.arrayBuffer());
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const item = await reader.read();
    if (item.done) break;
    total += item.value.byteLength;
    if (total > limit) {
      await reader.cancel();
      fail("response exceeds size limit");
    }
    chunks.push(item.value);
  }
  const joined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return joined;
}

function parseManifest(value: unknown): GuardianFabricManifest {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail("body is not a JSON object");
  const manifest = value as Partial<GuardianFabricManifest>;
  const allowed = new Set(["protocolVersion", "schemaVersion", "trustBootstrap", "signed", "recipientId",
    "capabilities", "endpoints", "classifications", "ackDispositions", "publicKeys"]);
  if (Object.keys(manifest).some(key => !allowed.has(key)) ||
    manifest.protocolVersion !== GUARDIAN_FABRIC_PROTOCOL ||
    manifest.schemaVersion !== GUARDIAN_FABRIC_SCHEMA_VERSION ||
    manifest.trustBootstrap !== "out-of-band" || manifest.signed !== false ||
    typeof manifest.recipientId !== "string" || !manifest.recipientId ||
    !Array.isArray(manifest.capabilities) || !manifest.capabilities.every(value => typeof value === "string") ||
    !Array.isArray(manifest.classifications) ||
    !manifest.classifications.every(value => GUARDIAN_FABRIC_CLASSIFICATIONS.includes(value as GuardianFabricClassification)) ||
    !Array.isArray(manifest.ackDispositions) ||
    !manifest.ackDispositions.every(value => GUARDIAN_FABRIC_ACK_DISPOSITIONS.includes(value as GuardianFabricAckDisposition))) {
    fail("protocol or version is incompatible");
  }
  if (!manifest.endpoints || typeof manifest.endpoints !== "object" || Array.isArray(manifest.endpoints) ||
    Object.keys(manifest.endpoints).length !== 2 ||
    typeof manifest.endpoints.envelopes !== "string" || typeof manifest.endpoints.acknowledgements !== "string") {
    fail("endpoint schema is invalid");
  }
  resolveManifestEndpoint(manifest.endpoints.envelopes);
  resolveManifestEndpoint(manifest.endpoints.acknowledgements);
  if (manifest.publicKeys !== undefined && !Array.isArray(manifest.publicKeys)) fail("publicKeys is invalid");
  return manifest as GuardianFabricManifest;
}

/** Resolves only a clean origin-relative endpoint against the sole approved origin. */
export function resolveManifestEndpoint(path: string): URL {
  if (!path.startsWith("/") || path.startsWith("//") || /%2f|%5c|\\|(?:^|\/)\.{1,2}(?:\/|$)/i.test(path)) {
    return fail("endpoint is not a clean origin-relative path");
  }
  const url = new URL(path, GUARDIAN_FABRIC_ORIGIN);
  return validateGuardianFabricUrl(url.toString());
}

/** Fetches discovery with redirects disabled; a redirect is a trust-boundary failure. */
export async function discoverGuardianFabric(
  dependencies: DiscoveryDependencies = {},
): Promise<DiscoveredGuardianFabric> {
  const logger = dependencies.logger ?? noLogger;
  const url = validateGuardianFabricUrl(GUARDIAN_FABRIC_DISCOVERY_URL);
  await assertPublicDns(url, dependencies.lookup);
  let response: Response;
  try {
    response = await (dependencies.fetch ?? fetch)(url, {
      method: "GET",
      redirect: "manual",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(dependencies.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch (error) {
    logger.warn({ err: error }, "Guardian Fabric discovery request failed");
    throw error;
  }
  if (response.status >= 300 && response.status < 400) fail("redirects are not permitted");
  if (!response.ok) fail(`HTTP ${response.status}`);
  if (!/^application\/(?:[\w.+-]+\+)?json\b/i.test(response.headers.get("content-type") ?? "")) {
    fail("response is not JSON");
  }
  const text = new TextDecoder().decode(await readLimited(response, dependencies.maxBytes ?? MAX_MANIFEST_BYTES));
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return fail("body is not valid JSON"); }
  const manifest = parseManifest(parsed);
  return { manifest, canonicalDigest: sha256Hex(canonicalJson(parsed)) };
}

export type GuardianConnectionState = "UNDISCOVERED" | "DISCOVERED_UNTRUSTED" | "READY" | "BACKING_OFF";
export function deriveGuardianConnectionState(input: {
  discovered: boolean; trusted: boolean; retryAt?: number; now: number;
}): GuardianConnectionState {
  if (!input.discovered) return "UNDISCOVERED";
  if (!input.trusted) return "DISCOVERED_UNTRUSTED";
  if (input.retryAt !== undefined && input.retryAt > input.now) return "BACKING_OFF";
  return "READY";
}

export function boundedBackoffMs(attempt: number, random: number, baseMs = 250, capMs = 30_000): number {
  const exponential = Math.min(capMs, baseMs * 2 ** Math.max(0, attempt));
  const jitter = Math.max(0, Math.min(1, random));
  return Math.min(capMs, Math.floor(exponential * (0.5 + jitter * 0.5)));
}

export interface SignedEnvelope { messageId: string; bytes: Uint8Array; }
export interface SignedAcknowledgement { message_id: string; status: string; signature: string; [key: string]: unknown; }
export type AcknowledgementVerifier = (ack: SignedAcknowledgement, binding: {
  messageId: string; envelopeDigest: string;
}) => boolean | Promise<boolean>;
export type SubmissionResult =
  | { status: "ACKNOWLEDGED"; acknowledgement: SignedAcknowledgement }
  | { status: "ACK_PENDING"; reason: string }
  | { status: "SUBMITTED_UNKNOWN"; reason: string }
  | { status: "REJECTED"; reason: string };

export interface TransportDependencies {
  fetch?: typeof fetch;
  lookup?: DiscoveryDependencies["lookup"];
  verifyAcknowledgement: AcknowledgementVerifier;
  timeoutMs?: number;
  logger?: GuardianFabricLogger;
}

async function checkedResponse(
  response: Response, envelope: SignedEnvelope, verifier: AcknowledgementVerifier,
): Promise<SubmissionResult> {
  if (!response.ok) return { status: "REJECTED", reason: `HTTP ${response.status}` };
  let ack: SignedAcknowledgement;
  try { ack = await response.json() as SignedAcknowledgement; } catch {
    return { status: "SUBMITTED_UNKNOWN", reason: "acknowledgement was not JSON" };
  }
  const binding = { messageId: envelope.messageId, envelopeDigest: sha256Hex(envelope.bytes) };
  if (!ack || (ack.message_id !== envelope.messageId && (ack as any).messageId !== envelope.messageId) || typeof ack.signature !== "string" ||
    !(await verifier(ack, binding))) {
    return { status: "SUBMITTED_UNKNOWN", reason: "acknowledgement failed signature or binding verification" };
  }
  return { status: "ACKNOWLEDGED", acknowledgement: ack };
}

/** Sends the caller's pre-signed bytes unchanged.  It never signs, mutates, or retries them. */
export async function submitSignedEnvelope(
  discovered: DiscoveredGuardianFabric, envelope: SignedEnvelope, dependencies: TransportDependencies,
): Promise<SubmissionResult> {
  const url = resolveManifestEndpoint(discovered.manifest.endpoints.envelopes);
  try {
    await assertPublicDns(url, dependencies.lookup);
    const response = await (dependencies.fetch ?? fetch)(url, {
      method: "POST", redirect: "manual",
      headers: { "Content-Type": "application/json", Accept: "application/json", "X-Guardian-Message-Id": envelope.messageId },
      body: envelope.bytes,
      signal: AbortSignal.timeout(dependencies.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    if (response.status === 202) return { status: "ACK_PENDING", reason: "remote accepted envelope; signed acknowledgement pending" };
    if (response.status >= 300 && response.status < 400) return { status: "SUBMITTED_UNKNOWN", reason: "redirect response" };
    return checkedResponse(response, envelope, dependencies.verifyAcknowledgement);
  } catch (error) {
    dependencies.logger?.warn({ err: error, messageId: envelope.messageId }, "Guardian Fabric submission outcome is unknown");
    return { status: "SUBMITTED_UNKNOWN", reason: "transport timeout or failure" };
  }
}

/** Polls only the explicit acknowledgement endpoint; evidence references are never fetched. */
export async function pollSignedReceipt(
  discovered: DiscoveredGuardianFabric, envelope: SignedEnvelope, dependencies: TransportDependencies,
): Promise<SubmissionResult> {
  const url = resolveManifestEndpoint(discovered.manifest.endpoints.acknowledgements.replace(":messageId", encodeURIComponent(envelope.messageId)));
  try {
    await assertPublicDns(url, dependencies.lookup);
    const response = await (dependencies.fetch ?? fetch)(url, {
      // The remote boundary is POST-only; callers supply already-signed bytes,
      // never a dereferenceable guessed identifier.
      method: "POST", redirect: "manual", headers: { Accept: "application/json", "Content-Type": "application/json", "X-Guardian-Message-Id": envelope.messageId }, body: envelope.bytes,
      signal: AbortSignal.timeout(dependencies.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
    if (response.status === 202) return { status: "ACK_PENDING", reason: "remote acknowledgement remains pending" };
    if (response.status >= 300 && response.status < 400) return { status: "SUBMITTED_UNKNOWN", reason: "redirect response" };
    return checkedResponse(response, envelope, dependencies.verifyAcknowledgement);
  } catch (error) {
    dependencies.logger?.warn({ err: error, messageId: envelope.messageId }, "Guardian Fabric receipt outcome is unknown");
    return { status: "SUBMITTED_UNKNOWN", reason: "transport timeout or failure" };
  }
}