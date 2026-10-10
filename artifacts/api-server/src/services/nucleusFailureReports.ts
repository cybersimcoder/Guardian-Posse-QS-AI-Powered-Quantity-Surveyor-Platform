import { createHash, randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { z } from "zod";
import type { NextFunction, Request, Response } from "express";
import { verifyToken } from "../middleware/security.js";

const bytes = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).nullable();
const digest = z.string().regex(/^[a-f0-9]{64}$/).nullable();
export const failureObservation = z.object({
  attemptId: z.string().uuid(),
  source: z.enum(["manual", "native-host-telemetry"]),
  codec: z.enum(["nc2", "field"]),
  operation: z.enum(["encode", "decode"]),
  stage: z.enum(["session", "transport", "response", "integrity", "api"]),
  errorCode: z.enum(["AUTH_REQUIRED", "NATIVE_LOCAL_SESSION_REQUIRED", "API_RESPONSE_FAILED",
    "CONTRACT_INVALID", "ROUNDTRIP_MISMATCH", "REQUEST_TIMED_OUT", "TRANSPORT_UNAVAILABLE"]),
  httpStatus: z.number().int().min(100).max(599).nullable(),
  durationMs: z.number().finite().min(0).max(86_400_000).nullable(),
  inputBytes: bytes, payloadBytes: bytes,
  inputSha256: digest, payloadSha256: digest,
}).strict();
export type FailureObservation = z.infer<typeof failureObservation>;

function canonical(value: unknown): string {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return `{${Object.entries(value).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
      .map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

export function failureOwner(req: Request): string | null {
  const platformId = (req as Request & { platformUserId?: string }).platformUserId;
  if (platformId) return createHash("sha256").update(`platform:${platformId}`).digest("hex");
  const authorization = req.headers.authorization;
  const session = authorization?.startsWith("Bearer ") ? verifyToken(authorization.slice(7)) : null;
  if (!session) return null;
  // Preserve Clerk subject identity; legacy sessions stay in a separate namespace.
  return createHash("sha256").update(session.verifiedClerkUserId
    ? `clerk:${session.verifiedClerkUserId}` : `legacy:${session.email.toLowerCase()}`).digest("hex");
}

export function makeFailureDocument(observation: FailureObservation, provenance: "API_OBSERVATION" | "BROWSER_OBSERVATION") {
  const normalized = failureObservation.parse(observation);
  const core = { schema: "nucleus-pcm-failure-v1", checksumAlgorithm: "SHA256_SORTED_JSON_V1", observation: normalized, provenance,
    roundtrip: "FAILED_OR_UNVERIFIED", effectiveInputBytesPerSecond: null,
    netPayloadSavingsPercent: normalized.inputBytes && normalized.payloadBytes !== null
      ? (1 - normalized.payloadBytes / normalized.inputBytes) * 100 : null,
    savingsBasis: "reported sizes, not verified restoration or measured wire savings",
    pcmAcceptance: "UNVERIFIED" };
  return { ...core, checksumSha256: createHash("sha256").update(canonical(core)).digest("hex") };
}

export async function retainFailure(owner: string, document: ReturnType<typeof makeFailureDocument>) {
  const result = await pool.query({ text: `INSERT INTO nucleus_failure_reports(owner_key,id,document)
    VALUES($1,$2,$3::jsonb) ON CONFLICT(owner_key,id) DO NOTHING RETURNING document,recorded_at`,
    values: [owner, document.observation.attemptId, JSON.stringify(document)], query_timeout: 2000 });
  const row = result.rows[0] ?? (await pool.query({ text:
    "SELECT document,recorded_at FROM nucleus_failure_reports WHERE owner_key=$1 AND id=$2",
    values: [owner, document.observation.attemptId], query_timeout: 2000 })).rows[0];
  if (!row || row.document.checksumSha256 !== document.checksumSha256) throw new Error("failure_report_conflict");
  return { document: row.document, recordedAt: new Date(row.recorded_at).toISOString(), retention: "RETAINED" };
}
export async function listFailures(owner: string) {
  const result = await pool.query({ text: `SELECT document,recorded_at FROM nucleus_failure_reports
    WHERE owner_key=$1 ORDER BY recorded_at DESC,id DESC LIMIT 25`, values: [owner], query_timeout: 2000 });
  return result.rows.map(row => ({ document: row.document, recordedAt: new Date(row.recorded_at).toISOString(), retention: "RETAINED" }));
}

/** Authenticated codec errors create metadata-only reports before the error reply. */
export function reportNucleusFailure(req: Request, res: Response, next: NextFunction) {
  const started = performance.now();
  const original = res.json.bind(res);
  const owner = failureOwner(req);
  res.json = ((body: Record<string, unknown>) => {
    if (!owner || (res.statusCode < 400 && body?.ok !== false)) return original(body);
    const observation: FailureObservation = {
      attemptId: randomUUID(), source: req.body?.source === "native-host-telemetry" ? "native-host-telemetry" : "manual",
      codec: req.path.endsWith("compress-transfer") || req.body?.mode === "nc2" ? "nc2" : "field",
      operation: req.path.endsWith("decode") ? "decode" : "encode", stage: "api",
      errorCode: "API_RESPONSE_FAILED", httpStatus: res.statusCode,
      durationMs: Math.max(0, performance.now() - started),
      inputBytes: typeof req.body?.data === "string" ? Buffer.byteLength(req.body.data, "utf8") : null,
      payloadBytes: null, inputSha256: typeof req.body?.data === "string"
        ? createHash("sha256").update(req.body.data, "utf8").digest("hex") : null, payloadSha256: null,
    };
    const document = makeFailureDocument(observation, "API_OBSERVATION");
    void retainFailure(owner, document).then(report => original({ ...body, failureReport: report }))
      .catch(() => original({ ...body, failureReport: { document, recordedAt: null, retention: "UNCONFIRMED" } }));
    return res;
  }) as typeof res.json;
  next();
}
