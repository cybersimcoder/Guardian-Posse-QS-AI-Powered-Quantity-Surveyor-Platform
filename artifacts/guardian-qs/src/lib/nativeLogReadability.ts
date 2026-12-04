export interface ReadableNativeLog {
  line: number;
  title: string;
  summary: string;
  level: "information" | "warning" | "error" | "unclassified";
  sourceTime: string | null;
  raw: string;
}

/** Local, deterministic presentation only. Original excerpt bytes remain in raw. */
export function readableNativeLogs(content: string): ReadableNativeLog[] {
  return content.split("\n").map((raw, index): ReadableNativeLog | null => {
    if (!raw.trim()) return null;
    let record: Record<string, unknown> = {};
    try {
      const value: unknown = JSON.parse(raw);
      if (value && typeof value === "object" && !Array.isArray(value)) record = value as Record<string, unknown>;
    } catch { /* An unstructured line stays available as original local evidence. */ }
    const level = record.level;
    const kind = record.type ?? record.event;
    const explicitLevel = typeof level === "string" ? level.toLowerCase() : level;
    let classification: ReadableNativeLog["level"] =
      (typeof explicitLevel === "number" && explicitLevel >= 50) || ["error", "fatal", "SERVER_ERROR"].includes(String(explicitLevel)) || kind === "SERVER_ERROR" ? "error"
        : explicitLevel === 40 || explicitLevel === "warn" || explicitLevel === "warning" || kind === "CLIENT_ERROR" ? "warning"
        : explicitLevel === 30 || explicitLevel === "info" ? "information" : "unclassified";
    let title = classification === "error" ? "The service recorded an error"
      : classification === "warning" ? "The service recorded a warning"
      : classification === "information" ? "The service recorded an update" : "An unclassified service entry was recorded";
    let summary = "The original local entry contains the details. No cause, action outcome or verification is inferred.";
    const response = record.res && typeof record.res === "object" ? record.res as Record<string, unknown> : {};
    const status = typeof record.status === "number" ? record.status : response.statusCode;
    if (typeof status === "number" && Number.isInteger(status) && status >= 100 && status <= 599) {
      classification = status >= 500 ? "error" : status >= 400 ? "warning" : "information";
      title = status === 401 || status === 403 ? "The API refused a request"
        : status >= 400 ? "The API returned an error response" : "The API sent a response";
      summary = `HTTP ${status} was recorded. An HTTP response does not prove a model call, tool execution or device change.`;
    }
    if (kind === "audit.collection.failed") {
      title = "Saving an audit record was not confirmed";
      summary = "The collector reported an unconfirmed write. Review retained evidence locally; this is not proof the write rolled back.";
      classification = "error";
    } else if (kind === "audit.authentication.unavailable") {
      title = "An audit record lacked authenticated integrity";
      summary = "The collector reported an unsigned record. A recorded checksum is not publisher or chain verification.";
      classification = "warning";
    } else if (kind === "agent.inference.recording-unavailable") {
      title = "An agent action could not be confirmed in its audit history";
      summary = "The recording path reported a failure. Absence from the activity list does not mean no AI work occurred.";
      classification = "error";
    }
    const time = record.ts ?? record.time;
    let sourceTime: string | null = null;
    if (typeof time === "number" && Number.isFinite(time) && Number.isFinite(new Date(time).getTime()))
      sourceTime = new Date(time).toISOString();
    else if (typeof time === "string" && /(?:Z|[+-]\d{2}:\d{2})$/.test(time) && Number.isFinite(Date.parse(time)))
      sourceTime = time; // Preserve the source's explicit offset.
    return { line: index + 1, title, summary, level: classification, sourceTime, raw };
  }).filter((entry): entry is ReadableNativeLog => entry !== null).reverse();
}
