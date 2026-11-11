export interface FailureObservation {
  attemptId: string; source: "manual" | "native-host-telemetry"; codec: "nc2" | "field";
  operation: "encode" | "decode"; stage: "session" | "transport" | "response" | "integrity" | "api";
  errorCode: "AUTH_REQUIRED" | "NATIVE_LOCAL_SESSION_REQUIRED" | "API_RESPONSE_FAILED" |
    "CONTRACT_INVALID" | "ROUNDTRIP_MISMATCH" | "REQUEST_TIMED_OUT" | "TRANSPORT_UNAVAILABLE";
  httpStatus: number | null; durationMs: number | null; inputBytes: number | null; payloadBytes: number | null;
  inputSha256: string | null; payloadSha256: string | null;
}
export interface FailureReport {
  document: {
    schema: "nucleus-pcm-failure-v1"; checksumAlgorithm: "SHA256_SORTED_JSON_V1"; observation: FailureObservation;
    provenance: "API_OBSERVATION" | "BROWSER_OBSERVATION";
    roundtrip: "FAILED_OR_UNVERIFIED"; effectiveInputBytesPerSecond: null;
    netPayloadSavingsPercent: number | null; savingsBasis: string;
    pcmAcceptance: "UNVERIFIED"; checksumSha256: string | null;
  };
  recordedAt: string | null; retention: "RETAINED" | "LOCAL_ONLY" | "PENDING" | "UNCONFIRMED";
}
export function failureCode(error: unknown, stage: FailureObservation["stage"]): FailureObservation["errorCode"] {
  const message = error instanceof Error ? error.message : "";
  if (/timed out|timeout|cancelled/i.test(message)) return "REQUEST_TIMED_OUT";
  if (/local Hub session/i.test(message)) return "NATIVE_LOCAL_SESSION_REQUIRED";
  if (stage === "session") return "AUTH_REQUIRED";
  if (stage === "integrity") return "ROUNDTRIP_MISMATCH";
  if (stage === "response") return "CONTRACT_INVALID";
  return stage === "api" ? "API_RESPONSE_FAILED" : "TRANSPORT_UNAVAILABLE";
}
export function localFailure(observation: FailureObservation): FailureReport {
  return { recordedAt: null, retention: "LOCAL_ONLY", document: {
    schema: "nucleus-pcm-failure-v1", checksumAlgorithm: "SHA256_SORTED_JSON_V1", observation, provenance: "BROWSER_OBSERVATION",
    roundtrip: "FAILED_OR_UNVERIFIED", effectiveInputBytesPerSecond: null,
    netPayloadSavingsPercent: observation.inputBytes && observation.payloadBytes !== null
      ? (1 - observation.payloadBytes / observation.inputBytes) * 100 : null,
    savingsBasis: "reported sizes, not verified restoration or measured wire savings",
    pcmAcceptance: "UNVERIFIED", checksumSha256: null,
  } };
}
/** Pick only the metadata contract; never export an arbitrary server response. */
export function parseFailureReport(value: unknown): FailureReport | null {
  const r = value as FailureReport;
  const o = r?.document?.observation;
  if (!o || r.document.schema !== "nucleus-pcm-failure-v1" ||
      r.document.checksumAlgorithm !== "SHA256_SORTED_JSON_V1" ||
      r.document.roundtrip !== "FAILED_OR_UNVERIFIED" ||
      r.document.pcmAcceptance !== "UNVERIFIED" || r.document.effectiveInputBytesPerSecond !== null ||
      !/^[0-9a-f-]{36}$/i.test(o.attemptId) ||
      !["manual", "native-host-telemetry"].includes(o.source) ||
      !["nc2", "field"].includes(o.codec) || !["encode", "decode"].includes(o.operation) ||
      !["session", "transport", "response", "integrity", "api"].includes(o.stage) ||
      !["AUTH_REQUIRED", "NATIVE_LOCAL_SESSION_REQUIRED", "API_RESPONSE_FAILED", "CONTRACT_INVALID",
        "ROUNDTRIP_MISMATCH", "REQUEST_TIMED_OUT", "TRANSPORT_UNAVAILABLE"].includes(o.errorCode) ||
      ![o.inputBytes, o.payloadBytes].every(n => n === null || Number.isSafeInteger(n) && n >= 0) ||
      !(o.durationMs === null || Number.isFinite(o.durationMs) && o.durationMs >= 0) ||
      !(o.httpStatus === null || Number.isInteger(o.httpStatus) && o.httpStatus >= 100 && o.httpStatus <= 599) ||
      ![o.inputSha256, o.payloadSha256].every(s => s === null || typeof s === "string" && /^[a-f0-9]{64}$/.test(s)) ||
      !["API_OBSERVATION", "BROWSER_OBSERVATION"].includes(r.document.provenance) ||
      !["RETAINED", "LOCAL_ONLY", "PENDING", "UNCONFIRMED"].includes(r.retention)) return null;
  const clean = localFailure({
    attemptId: o.attemptId, source: o.source, codec: o.codec, operation: o.operation, stage: o.stage,
    errorCode: o.errorCode, httpStatus: o.httpStatus, durationMs: o.durationMs,
    inputBytes: o.inputBytes, payloadBytes: o.payloadBytes, inputSha256: o.inputSha256, payloadSha256: o.payloadSha256,
  });
  clean.retention = r.retention;
  clean.recordedAt = typeof r.recordedAt === "string" && Number.isFinite(Date.parse(r.recordedAt)) ? r.recordedAt : null;
  clean.document.provenance = r.document.provenance;
  if (r.document.netPayloadSavingsPercent !== clean.document.netPayloadSavingsPercent) return null;
  clean.document.checksumSha256 = typeof r.document.checksumSha256 === "string" &&
    /^[a-f0-9]{64}$/.test(r.document.checksumSha256) ? r.document.checksumSha256 : null;
  return clean;
}
