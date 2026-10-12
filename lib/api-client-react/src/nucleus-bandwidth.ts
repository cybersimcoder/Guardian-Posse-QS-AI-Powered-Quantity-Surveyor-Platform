export type BandwidthSnapshot = {
  schema: "gp.nucleus.bandwidth-observation.v1";
  status: "recent" | "stale" | "unavailable"; capturedAt: string; freshnessMs: 60000;
  storage: "process-memory"; authority: "api-observed-roundtrip-not-independent-signature-verification";
  measurement: null | {
    observedAt: string; source: "native-host-telemetry"; inputBytes: number;
    applicationPayloadBytes: number; elapsedMs: number; inputSha256: string; payloadSha256: string;
    encoderReference: string; decoderReference: string; wireBytes: null; pcmAcceptance: "UNVERIFIED";
  };
};
const object = (v: unknown): Record<string, unknown> => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("Invalid bandwidth observation");
  return v as Record<string, unknown>;
};
const time = (v: unknown) => typeof v === "string" && Number.isFinite(Date.parse(v));
const count = (v: unknown) => typeof v === "number" && Number.isSafeInteger(v) && v > 0;
const reference = (v: unknown) => typeof v === "string" && !!v.trim() && v.length <= 512;
/** One exact read contract shared by the dashboard and calculator. */
export const bandwidthSnapshotSchema = {
  parse(raw: unknown): BandwidthSnapshot {
    const d = object(raw);
    if (d.schema !== "gp.nucleus.bandwidth-observation.v1" ||
        !["recent", "stale", "unavailable"].includes(String(d.status)) ||
        !time(d.capturedAt) || d.freshnessMs !== 60000 || d.storage !== "process-memory" ||
        d.authority !== "api-observed-roundtrip-not-independent-signature-verification") throw Error("Invalid bandwidth snapshot");
    if (d.measurement !== null) {
      const m = object(d.measurement);
      if (d.status === "unavailable" || !time(m.observedAt) || m.source !== "native-host-telemetry" ||
          !count(m.inputBytes) || !count(m.applicationPayloadBytes) ||
          typeof m.elapsedMs !== "number" || !Number.isFinite(m.elapsedMs) || m.elapsedMs <= 0 ||
          ![m.inputSha256, m.payloadSha256].every(h => typeof h === "string" && /^[a-f0-9]{64}$/.test(h)) ||
          !reference(m.encoderReference) || !reference(m.decoderReference) ||
          m.wireBytes !== null || m.pcmAcceptance !== "UNVERIFIED") throw Error("Invalid bandwidth measurement");
    } else if (d.status !== "unavailable") throw Error("Missing bandwidth measurement");
    return raw as BandwidthSnapshot;
  },
};
export function bandwidthNumbers(snapshot: BandwidthSnapshot | null, now: number, pricePerMiB: number) {
  const m = snapshot?.measurement;
  if (!m || snapshot.status !== "recent" || !Number.isFinite(now) || !Number.isFinite(pricePerMiB) || pricePerMiB < 0 ||
      now < Date.parse(m.observedAt) || now < Date.parse(snapshot.capturedAt) ||
      now - Date.parse(m.observedAt) > snapshot.freshnessMs ||
      now - Date.parse(snapshot.capturedAt) > snapshot.freshnessMs) return null;
  const sampleCostDifference = (m.inputBytes - m.applicationPayloadBytes) / (1024 * 1024) * pricePerMiB;
  const rate = m.inputBytes * 1000 / m.elapsedMs;
  if (!Number.isFinite(sampleCostDifference)) return null;
  return {
    ratio: m.inputBytes / m.applicationPayloadBytes,
    savingsPercent: 100 * (1 - m.applicationPayloadBytes / m.inputBytes),
    sampleCostDifference, apiInputBytesPerSecond: Number.isFinite(rate) ? rate : null,
  };
}
