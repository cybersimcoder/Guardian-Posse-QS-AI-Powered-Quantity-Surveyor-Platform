import { createHash } from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";

export const OTCOMPLY_OBSERVATION_MAX_BODY_BYTES = 64 * 1024;
export const OTCOMPLY_OBSERVATION_TIMEOUT_MS = 5_000;
const OTCOMPLY_DEFAULT_ORIGIN = "https://otcomply.com";
const OTCOMPLY_CLIENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export type ObservationBodyKind =
  | "json"
  | "invalid_json"
  | "html"
  | "other"
  | "oversize"
  | "redirect"
  | "timeout"
  | "network_error";

export interface SanitizedEndpointObservation {
  httpStatus: number | null;
  bodyKind: ObservationBodyKind;
  responseBytes: number | null;
}

export interface OTComplyReadObservation {
  schemaVersion: "otcomply-read-observation/v1";
  projectId: number;
  clientId: string;
  actorEmail: string;
  observedAt: string;
  health: SanitizedEndpointObservation & { state: "reachable" | "unavailable" };
  clientDocuments: SanitizedEndpointObservation & {
    access: "authorized" | "unauthorized" | "forbidden" | "unknown";
  };
  openapi: SanitizedEndpointObservation & { featureSchema: "unknown" };
  observationDigest: string;
  digestMeaning: "canonical metadata checksum; not a signature";
  boundary: {
    evidenceTransfer: "not_requested";
    providerReceipt: "not_observed";
    providerReview: "unknown";
    approval: "unknown";
  };
}

export interface OTComplyReadObservationInput {
  projectId: number;
  clientId: string;
  actorEmail: string;
  observedAt?: Date;
}

type FetchLike = typeof fetch;

function approvedOrigin(): { origin: string; baseUrl: string; apiKey: string | null } {
  const configured = (process.env.OTCOMPLY_BASE_URL ?? OTCOMPLY_DEFAULT_ORIGIN).trim();
  const authority = /^https:\/\/([^/?#]+)\/?$/i.exec(configured)?.[1];
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    throw new Error("otcomply_origin_not_allowed");
  }
  const configuredHosts = (process.env.OTCOMPLY_ALLOWED_HOSTS ?? "")
    .split(",")
    .map(host => host.trim().toLowerCase())
    .filter(Boolean);
  const hostname = url.hostname.toLowerCase();
  const hostAllowed = hostname === "otcomply.com" || configuredHosts.includes(hostname);
  if (
    !authority
    || authority.toLowerCase() !== hostname
    || url.protocol !== "https:"
    || !hostAllowed
    || !url.hostname
    || url.username
    || url.password
    || url.port
    || url.search
    || url.hash
    || (url.pathname !== "/" && url.pathname !== "")
  ) {
    throw new Error("otcomply_origin_not_allowed");
  }
  const apiKey = (process.env.OTCOMPLY_API_KEY ?? process.env.OTCOMPLY_NODE_KEY ?? "").trim();
  return { origin: url.origin, baseUrl: url.origin, apiKey: apiKey || null };
}

function contentType(response: Response): string {
  return (response.headers.get("content-type") ?? "")
    .split(";", 1)[0]
    .trim()
    .toLowerCase();
}

function isJsonContentType(value: string): boolean {
  return value === "application/json" || value.endsWith("+json");
}

async function readBoundedResponse(response: Response, signal?: AbortSignal): Promise<{
  bodyKind: ObservationBodyKind;
  responseBytes: number | null;
}> {
  if (response.status >= 300 && response.status < 400) {
    try { await response.body?.cancel(); } catch { /* best effort */ }
    return { bodyKind: "redirect", responseBytes: null };
  }

  const type = contentType(response);
  if (type === "text/html" || type === "application/xhtml+xml") {
    try { await response.body?.cancel(); } catch { /* best effort */ }
    return { bodyKind: "html", responseBytes: null };
  }
  if (!isJsonContentType(type)) {
    try { await response.body?.cancel(); } catch { /* best effort */ }
    return { bodyKind: "other", responseBytes: null };
  }

  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > OTCOMPLY_OBSERVATION_MAX_BODY_BYTES) {
    try { await response.body?.cancel(); } catch { /* best effort */ }
    return { bodyKind: "oversize", responseBytes: null };
  }

  if (!response.body) return { bodyKind: "invalid_json", responseBytes: 0 };
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > OTCOMPLY_OBSERVATION_MAX_BODY_BYTES) {
        await reader.cancel();
        return { bodyKind: "oversize", responseBytes: null };
      }
      chunks.push(value);
    }
  } catch {
    try { await reader.cancel(); } catch { /* best effort */ }
    return { bodyKind: signal?.aborted ? "timeout" : "network_error", responseBytes: null };
  }

  const bytes = Buffer.concat(chunks.map(chunk => Buffer.from(chunk)));
  try {
    JSON.parse(bytes.toString("utf8"));
    return { bodyKind: "json", responseBytes: total };
  } catch {
    return { bodyKind: "invalid_json", responseBytes: total };
  }
}

async function getEndpoint(
  url: string,
  apiKey: string | null,
  fetchImpl: FetchLike,
): Promise<SanitizedEndpointObservation> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), OTCOMPLY_OBSERVATION_TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { accept: "application/json" };
    if (apiKey) headers.authorization = `Bearer ${apiKey}`;
    const response = await fetchImpl(url, {
      method: "GET",
      headers,
      redirect: "manual",
      signal: controller.signal,
    });
    const body = await readBoundedResponse(response, controller.signal);
    return { httpStatus: response.status, ...body };
  } catch (error) {
    return {
      httpStatus: null,
      bodyKind: error instanceof Error && error.name === "AbortError" ? "timeout" : "network_error",
      responseBytes: null,
    };
  } finally {
    clearTimeout(timeout);
  }
}

function observationDigest(observation: Omit<OTComplyReadObservation, "observationDigest" | "digestMeaning">): string {
  const canonical = JSON.stringify({
    schemaVersion: observation.schemaVersion,
    projectId: observation.projectId,
    clientId: observation.clientId,
    actorEmail: observation.actorEmail,
    observedAt: observation.observedAt,
    health: observation.health,
    clientDocuments: observation.clientDocuments,
    openapi: observation.openapi,
    boundary: observation.boundary,
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export async function probeOTComplyReadObservation(
  input: OTComplyReadObservationInput,
  fetchImpl: FetchLike = fetch,
): Promise<OTComplyReadObservation> {
  const { origin, baseUrl, apiKey } = approvedOrigin();
  if (!Number.isInteger(input.projectId) || input.projectId <= 0
    || !OTCOMPLY_CLIENT_ID_PATTERN.test(input.clientId)) {
    throw new Error("otcomply_bound_scope_invalid");
  }
  const encodedClientId = encodeURIComponent(input.clientId);
  const [health, clientDocuments, openapi] = await Promise.all([
    getEndpoint(`${origin}/api/health`, null, fetchImpl),
    getEndpoint(`${baseUrl}/api/clients/${encodedClientId}/documents`, apiKey, fetchImpl),
    getEndpoint(`${baseUrl}/api/openapi.json`, apiKey, fetchImpl),
  ]);
  const observedAt = (input.observedAt ?? new Date()).toISOString();
  const healthy = health.httpStatus !== null && health.httpStatus >= 200 && health.httpStatus < 300;
  const access = clientDocuments.httpStatus === 401 ? "unauthorized"
    : clientDocuments.httpStatus === 403 ? "forbidden"
    : clientDocuments.httpStatus !== null
      && clientDocuments.httpStatus >= 200 && clientDocuments.httpStatus < 300
      && clientDocuments.bodyKind === "json" ? "authorized"
      : "unknown";
  const withoutDigest: Omit<OTComplyReadObservation, "observationDigest" | "digestMeaning"> = {
    schemaVersion: "otcomply-read-observation/v1",
    projectId: input.projectId,
    clientId: input.clientId,
    actorEmail: input.actorEmail,
    observedAt,
    health: { ...health, state: healthy ? "reachable" : "unavailable" },
    clientDocuments: { ...clientDocuments, access },
    // A response that happens to be JSON does not verify the provider feature
    // schema or establish any CMMC evidence contract.
    openapi: { ...openapi, featureSchema: "unknown" },
    boundary: {
      evidenceTransfer: "not_requested",
      providerReceipt: "not_observed",
      providerReview: "unknown",
      approval: "unknown",
    },
  };
  return {
    ...withoutDigest,
    observationDigest: observationDigest(withoutDigest),
    digestMeaning: "canonical metadata checksum; not a signature",
  };
}

let ensureTablePromise: Promise<void> | null = null;

export async function ensureOTComplyReadObservationTable(): Promise<void> {
  if (!ensureTablePromise) {
    ensureTablePromise = (async () => {
      await db.execute(sql`
        CREATE TABLE IF NOT EXISTS otcomply_read_observations (
          project_id INTEGER NOT NULL REFERENCES qs_projects(id) ON DELETE CASCADE,
          client_id VARCHAR(128) NOT NULL,
          actor_email TEXT NOT NULL,
          observed_at TIMESTAMPTZ NOT NULL,
          health_http_status INTEGER,
          health_body_kind TEXT NOT NULL,
          health_response_bytes INTEGER,
          documents_http_status INTEGER,
          documents_access TEXT NOT NULL,
          documents_body_kind TEXT NOT NULL,
          documents_response_bytes INTEGER,
          openapi_http_status INTEGER,
          openapi_body_kind TEXT NOT NULL,
          openapi_response_bytes INTEGER,
          observation_digest CHAR(64) NOT NULL,
          PRIMARY KEY (project_id, client_id)
        )
      `);
    })().catch(error => {
      ensureTablePromise = null;
      throw error;
    });
  }
  await ensureTablePromise;
}

function statusOrNull(value: number | null): number | null {
  return value !== null && Number.isInteger(value) && value >= 100 && value <= 599 ? value : null;
}

function bytesOrNull(value: number | null): number | null {
  return value !== null && Number.isInteger(value) && value >= 0 && value <= OTCOMPLY_OBSERVATION_MAX_BODY_BYTES
    ? value
    : null;
}

/** Save only sanitized metadata, conditioned on the durable binding still matching. */
export async function persistOTComplyReadObservationIfBound(
  observation: OTComplyReadObservation,
): Promise<boolean> {
  await ensureOTComplyReadObservationTable();
  const result = await db.execute(sql`
    WITH matching_binding AS MATERIALIZED (
      SELECT b.project_id, b.client_id
      FROM otcomply_project_bindings b
      JOIN qs_projects p ON p.id = b.project_id
      WHERE b.project_id = ${observation.projectId} AND b.client_id = ${observation.clientId}
      FOR SHARE OF b
    )
    INSERT INTO otcomply_read_observations (
      project_id, client_id, actor_email, observed_at,
      health_http_status, health_body_kind, health_response_bytes,
      documents_http_status, documents_access, documents_body_kind, documents_response_bytes,
      openapi_http_status, openapi_body_kind, openapi_response_bytes, observation_digest
    )
    SELECT
      ${observation.projectId}, ${observation.clientId}, ${observation.actorEmail},
      ${observation.observedAt}::timestamptz,
      ${statusOrNull(observation.health.httpStatus)}, ${observation.health.bodyKind}, ${bytesOrNull(observation.health.responseBytes)},
      ${statusOrNull(observation.clientDocuments.httpStatus)}, ${observation.clientDocuments.access},
      ${observation.clientDocuments.bodyKind}, ${bytesOrNull(observation.clientDocuments.responseBytes)},
      ${statusOrNull(observation.openapi.httpStatus)}, ${observation.openapi.bodyKind},
      ${bytesOrNull(observation.openapi.responseBytes)}, ${observation.observationDigest}
    FROM matching_binding
    WHERE project_id = ${observation.projectId} AND client_id = ${observation.clientId}
    ON CONFLICT (project_id, client_id) DO UPDATE SET
      actor_email = EXCLUDED.actor_email,
      observed_at = EXCLUDED.observed_at,
      health_http_status = EXCLUDED.health_http_status,
      health_body_kind = EXCLUDED.health_body_kind,
      health_response_bytes = EXCLUDED.health_response_bytes,
      documents_http_status = EXCLUDED.documents_http_status,
      documents_access = EXCLUDED.documents_access,
      documents_body_kind = EXCLUDED.documents_body_kind,
      documents_response_bytes = EXCLUDED.documents_response_bytes,
      openapi_http_status = EXCLUDED.openapi_http_status,
      openapi_body_kind = EXCLUDED.openapi_body_kind,
      openapi_response_bytes = EXCLUDED.openapi_response_bytes,
      observation_digest = EXCLUDED.observation_digest
    RETURNING project_id
  `);
  return (result as any).rows?.length > 0;
}

export async function getLatestOTComplyReadObservation(
  projectId: number,
  clientId: string,
): Promise<OTComplyReadObservation | null> {
  await ensureOTComplyReadObservationTable();
  const result = await db.execute<{
    project_id: number;
    client_id: string;
    actor_email: string;
    observed_at: Date | string;
    health_http_status: number | null;
    health_body_kind: ObservationBodyKind;
    health_response_bytes: number | null;
    documents_http_status: number | null;
    documents_access: OTComplyReadObservation["clientDocuments"]["access"];
    documents_body_kind: ObservationBodyKind;
    documents_response_bytes: number | null;
    openapi_http_status: number | null;
    openapi_body_kind: ObservationBodyKind;
    openapi_response_bytes: number | null;
    observation_digest: string;
  }>(sql`
    SELECT * FROM otcomply_read_observations
    WHERE project_id = ${projectId} AND client_id = ${clientId}
    LIMIT 1
  `);
  const row = (result as any).rows?.[0];
  if (!row) return null;
  const observedAt = row.observed_at instanceof Date
    ? row.observed_at.toISOString()
    : new Date(row.observed_at).toISOString();
  const health = {
    httpStatus: row.health_http_status,
    bodyKind: row.health_body_kind,
    responseBytes: row.health_response_bytes,
    state: row.health_http_status !== null && row.health_http_status >= 200 && row.health_http_status < 300
      ? "reachable" as const : "unavailable" as const,
  };
  return {
    schemaVersion: "otcomply-read-observation/v1",
    projectId: row.project_id,
    clientId: row.client_id,
    actorEmail: row.actor_email,
    observedAt,
    health,
    clientDocuments: {
      httpStatus: row.documents_http_status,
      access: row.documents_access,
      bodyKind: row.documents_body_kind,
      responseBytes: row.documents_response_bytes,
    },
    openapi: {
      httpStatus: row.openapi_http_status,
      bodyKind: row.openapi_body_kind,
      responseBytes: row.openapi_response_bytes,
      featureSchema: "unknown",
    },
    observationDigest: row.observation_digest,
    digestMeaning: "canonical metadata checksum; not a signature",
    boundary: {
      evidenceTransfer: "not_requested",
      providerReceipt: "not_observed",
      providerReview: "unknown",
      approval: "unknown",
    },
  };
}