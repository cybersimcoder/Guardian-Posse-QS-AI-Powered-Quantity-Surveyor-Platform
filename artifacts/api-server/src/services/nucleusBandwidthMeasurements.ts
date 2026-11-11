import type { Request } from "express";
import { failureOwner } from "./nucleusFailureReports.js";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { createHash } from "node:crypto";

/** Short-lived operational observations, never the durable receipt ledger. */
export type BandwidthMeasurement = {
  observedAt: string; source: "native-host-telemetry"; inputBytes: number;
  applicationPayloadBytes: number; elapsedMs: number;
  inputSha256: string; payloadSha256: string;
  encoderReference: string; decoderReference: string;
  wireBytes: null; pcmAcceptance: "UNVERIFIED";
};
const latest = new Map<string, BandwidthMeasurement>();
function ownerKey(req: Request): string | null {
  const owner = failureOwner(req);
  if (owner) return owner;
  // Called only behind the existing verified authentication middleware.
  try {
    const subject = getAuth(req).userId;
    return subject ? createHash("sha256").update(`clerk:${subject}`).digest("hex") : null;
  } catch { return null; }
}
export const BANDWIDTH_FRESHNESS_MS = 60_000;
const hash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);
const reference = (v: unknown): v is string =>
  typeof v === "string" && v.trim().length > 0 && v.length <= 512;

export function validateBandwidthMeasurement(value: unknown, elapsedMs: number, now: number): BandwidthMeasurement | null {
  if (!value || typeof value !== "object") return null;
  const d = value as Record<string, any>;
  const r = d.roundtrip;
  if (d.ok !== true || d.source !== "native-host-telemetry" || !r || r.verified !== true || r.exactBytes !== true ||
      r.chainValid !== true || !hash(r.inputSha256) || !hash(r.payloadSha256) ||
      r.inputSha256 !== r.restoredSha256 ||
      !Number.isSafeInteger(d.originalBytes) || d.originalBytes <= 0 ||
      !Number.isSafeInteger(r.applicationPayloadBytes) || r.applicationPayloadBytes <= 0 ||
      !Number.isFinite(r.netPayloadSavingsPercent) ||
      Math.abs(r.netPayloadSavingsPercent - (1 - r.applicationPayloadBytes / d.originalBytes) * 100) > 0.01 ||
      !reference(d.receipt?.sourceReceiptId) || !reference(d.decoderReceipt?.sourceReceiptId) ||
      !Number.isFinite(elapsedMs) || elapsedMs <= 0 || !Number.isFinite(now)) return null;
  return {
    observedAt: new Date(now).toISOString(), source: "native-host-telemetry",
    inputBytes: d.originalBytes, applicationPayloadBytes: r.applicationPayloadBytes,
    elapsedMs, inputSha256: r.inputSha256, payloadSha256: r.payloadSha256,
    encoderReference: d.receipt.sourceReceiptId, decoderReference: d.decoderReceipt.sourceReceiptId,
    wireBytes: null, pcmAcceptance: "UNVERIFIED",
  };
}

export function observeBandwidth(req: Request, value: unknown, elapsedMs: number, now = Date.now()) {
  const owner = ownerKey(req);
  if (!owner || req.body?.source !== "native-host-telemetry" || req.body?.verifyRoundtrip !== true) return;
  // A failed later attempt must not leave an older result presented as current.
  latest.delete(owner);
  const measurement = validateBandwidthMeasurement(value, elapsedMs, now);
  if (!measurement) return;
  for (const [key, row] of latest) if (now - Date.parse(row.observedAt) > BANDWIDTH_FRESHNESS_MS) latest.delete(key);
  if (latest.size >= 200) latest.delete(latest.keys().next().value!);
  latest.set(owner, measurement);
}

export function readBandwidth(req: Request, now = Date.now()) {
  const owner = ownerKey(req);
  if (!owner) return null;
  const measurement = latest.get(owner) ?? null;
  return {
    schema: "gp.nucleus.bandwidth-observation.v1",
    status: !measurement ? "unavailable" :
      now < Date.parse(measurement.observedAt) || now - Date.parse(measurement.observedAt) > BANDWIDTH_FRESHNESS_MS ? "stale" : "recent",
    capturedAt: new Date(now).toISOString(), freshnessMs: BANDWIDTH_FRESHNESS_MS,
    storage: "process-memory", authority: "api-observed-roundtrip-not-independent-signature-verification",
    measurement,
  };
}
