import type { InferSelectModel } from "drizzle-orm";
import type { auditLogsTable } from "@workspace/db";

export type SiemAuditRow = InferSelectModel<typeof auditLogsTable>;

/** HTTP outcome classification, not a calibrated threat or mathematical verdict. */
export function classifyHttpObservation(status: number | null) {
  const valid = Number.isInteger(status) && status! >= 100 && status! <= 599;
  const outcome = !valid ? "UNKNOWN" : status! >= 500 ? "SERVER_ERROR"
    : status === 401 || status === 403 ? "ACCESS_DENIED"
    : status! >= 400 ? "CLIENT_ERROR" : status! >= 300 ? "REDIRECT" : "REQUEST_OBSERVED";
  return {
    rule_version: "http-observation/v1",
    outcome,
    severity: !valid ? "UNKNOWN" : status! >= 500 ? "MEDIUM" : "INFO",
    // CEF requires a numeric severity. Zero is only a transport placeholder for UNKNOWN.
    severity_code: !valid ? 0 : status! >= 500 ? 5 : 1,
    severity_known: valid,
    severity_basis: "observed-http-outcome-only",
    threat_severity: "UNKNOWN",
    calibrated_risk_score: null,
    threat_confidence: null,
    math_verified: false,
    signature_verified: false,
  } as const;
}

function classifyDomains(path: string, eventType: string): string[] {
  const domains = new Set<string>();
  if (eventType.startsWith("compliance:") || path.includes("/cmmc") || path.includes("/oversight")) domains.add("CA");
  if (path.includes("/auth") || path.includes("/sign")) domains.add("IA");
  if (path.includes("/admin")) domains.add("AC");
  if (path.includes("/drift")) domains.add("RA");
  if (path.includes("/deployment")) domains.add("CM");
  if (path.includes("/audit") || eventType === "nav" || !domains.size) domains.add("AU");
  return [...domains];
}

/** CEF extension values must not introduce fields or additional syslog records. */
export function escapeCefValue(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/=/g, "\\=")
    .replace(/\|/g, "\\|").replace(/\r/g, "\\r").replace(/\n/g, "\\n");
}

export function makeSiemEvent(row: SiemAuditRow) {
  const observation = classifyHttpObservation(row.statusCode);
  const domains = classifyDomains(row.path ?? "", row.eventType ?? "");
  const date = row.createdAt ? new Date(row.createdAt) : null;
  const timestamp = date && Number.isFinite(date.getTime()) ? date.toISOString() : null;
  const ext = (key: string, value: string | number) => `${key}=${escapeCefValue(String(value))}`;
  const extensions = [
    timestamp ? ext("rt", date!.getTime()) : null,
    row.ipAddress ? ext("src", row.ipAddress) : null,
    row.userEmail ? ext("suser", row.userEmail) : null,
    row.method ? ext("requestMethod", row.method) : null,
    row.path ? ext("request", row.path) : null,
    row.statusCode != null ? ext("outcome", row.statusCode) : null,
    row.latencyMs != null ? `${ext("cn1", row.latencyMs)} cn1Label=LatencyMs` : null,
    `${ext("cs1", domains.join(","))} cs1Label=CmmcDomainHints`,
    `cs2=${observation.outcome} cs2Label=HttpOutcome`,
    `cs3=UNKNOWN cs3Label=ThreatSeverity`,
    `cs4=${observation.severity_known} cs4Label=OutcomeSeverityKnown`,
  ].filter(Boolean).join(" ");
  const cef = [
    "CEF:0", "Guardian Posse LLC", "PCM^RTOS Governance Kernel", "3.0",
    `GP-${(row.eventType ?? "AUDIT").toUpperCase().replace(/[^A-Z0-9]/g, "-").slice(0, 20)}`,
    "AuditObservation", String(observation.severity_code), extensions,
  ].join("|");
  return {
    timestamp, vendor: "Guardian Posse LLC", product: "PCM^RTOS Governance Kernel",
    source_event_ref: Number.isSafeInteger(row.id) && row.id > 0 ? `audit:${row.id}` : null,
    product_version: "3.0", event_type: row.eventType ?? "audit",
    severity: observation.severity, severity_code: observation.severity_code,
    assessment: observation, actor: row.userEmail ?? "unauthenticated",
    source_ip: row.ipAddress ?? null, http_method: row.method ?? null,
    request_path: row.path ?? null, status_code: row.statusCode ?? null,
    latency_ms: row.latencyMs ?? null, cmmc_domains: domains,
    cmmc_framework: "NIST SP 800-171r2 / CMMC 2.0 Level 2",
    mapping_basis: "path-and-event-type-hints-not-control-satisfaction",
    receipt_family: "PCM-CRTA",
    receipt_standard: "Audit observation; source chain/signature not verified by this adapter",
    cef_string: cef,
    tags: ["guardian-posse", "audit-observation", "threat-severity-unknown",
      ...domains.map(d => `cmmc-domain:${d.toLowerCase()}`)],
  };
}

/** Cross-boundary export: keep only controlled labels and a source-local row reference. */
export function makeSiemExportEvent(row: SiemAuditRow) {
  const eventType = ["nav", "request", "relay_callback_accepted", "relay_callback_rejected"]
    .includes(row.eventType ?? "") ? row.eventType : "audit";
  const method = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"]
    .includes(row.method ?? "") ? row.method : null;
  const event = makeSiemEvent({
    ...row, userEmail: null, ipAddress: null, path: null, userAgent: null,
    metadata: null, eventType, method,
  });
  const sourceRef = event.source_event_ref;
  return {
    ...event, actor: "redacted",
    cef_string: sourceRef
      ? `${event.cef_string} cs5=${sourceRef} cs5Label=SourceAuditRef`
      : event.cef_string,
  };
}
