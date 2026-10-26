import { describe, expect, it, vi } from "vitest";
import { classifyHttpObservation, makeSiemEvent, type SiemAuditRow } from "./siemEvent.js";
import { prepareSiemDelivery, sendSiemEvents } from "./siemDelivery.js";

const row = {
  id: 1, eventType: "request", userEmail: "operator@example.test",
  ipAddress: "192.0.2.10", userAgent: null, method: "GET", path: "/api/auth",
  statusCode: 401, latencyMs: 0, metadata: null, createdAt: new Date("2026-10-22T12:00:00Z"),
} as SiemAuditRow;
const policy = { GP_SIEM_ALLOWED_ORIGINS: "https://collector.example.test" };
const prepare = () => prepareSiemDelivery(
  "https://collector.example.test/intake/private-token?key=private-query",
  "Authorization: Bearer private-credential", policy);

describe("SIEM observation precision", () => {
  it.each([200, 400, 401, 403, 404, 429])("does not infer a high threat from HTTP %s", status => {
    const result = classifyHttpObservation(status);
    expect(result.severity).toBe("INFO");
    expect(result.threat_severity).toBe("UNKNOWN");
    expect(result.threat_confidence).toBeNull();
    expect(result.calibrated_risk_score).toBeNull();
    expect(result.math_verified).toBe(false);
    expect(result.signature_verified).toBe(false);
  });
  it("separates operational server errors from unknown threat seriousness", () => {
    expect(classifyHttpObservation(503)).toMatchObject({
      outcome: "SERVER_ERROR", severity: "MEDIUM", threat_severity: "UNKNOWN",
    });
  });
  it.each([null, NaN, Infinity, 0, -1, 600, 401.1])("keeps invalid/missing status %s unknown", value => {
    expect(classifyHttpObservation(value)).toMatchObject({
      severity: "UNKNOWN", severity_known: false, outcome: "UNKNOWN",
    });
  });
  it("escapes record/field injection and keeps zero latency", () => {
    const event = makeSiemEvent({ ...row, path: "/x\nCEF:0|forged admin=true\\suffix\r" });
    expect(event.cef_string).not.toContain("\n");
    expect(event.cef_string).not.toContain("\r");
    expect(event.cef_string).toContain("\\nCEF:0\\|forged admin\\=true\\\\suffix\\r");
    expect(event.cef_string).toContain("cn1=0 cn1Label=LatencyMs");
    expect(event.cef_string).toContain("cs3=UNKNOWN cs3Label=ThreatSeverity");
  });
  it("does not invent a missing observation time or claim verified receipts", () => {
    const event = makeSiemEvent({ ...row, createdAt: null });
    expect(event.timestamp).toBeNull();
    expect(event.cef_string).not.toContain("rt=");
    expect(event.receipt_standard).toContain("not verified");
  });
});

describe("request-scoped SIEM delivery", () => {
  it("requires explicit receiver approval", () => {
    expect(() => prepareSiemDelivery("https://collector.example.test", undefined, {}))
      .toThrow("siem_receiver_approval_required");
  });
  it.each(["https://collector.example.test.evil.test", "https://collector.example.test:8443"])(
    "rejects a different receiver origin %s", endpoint => {
      expect(() => prepareSiemDelivery(endpoint, undefined, policy)).toThrow("siem_receiver_not_approved");
    });
  it.each(["http://collector.example.test", "https://user:password@collector.example.test",
    "https://collector.example.test/#fragment"])("rejects unsafe endpoint %s", endpoint => {
    expect(() => prepareSiemDelivery(endpoint, undefined, policy))
      .toThrow("siem_https_without_userinfo_required");
  });
  it("rejects wildcards and URL paths in origin approval", () => {
    expect(() => prepareSiemDelivery("https://collector.example.test", undefined, {
      GP_SIEM_ALLOWED_ORIGINS: "https://collector.example.test/path",
    })).toThrow("siem_receiver_policy_invalid");
    expect(() => prepareSiemDelivery("https://collector.example.test", undefined, {
      GP_SIEM_ALLOWED_ORIGINS: "https://*.example.test",
    })).toThrow("siem_receiver_not_approved");
  });
  it.each(["Host: internal.example.test", "Content-Length: 2", "Cookie: private",
    "Authorization: token\r\nX-Injected: yes", "broken"])("rejects routing/header injection", header => {
    expect(() => prepareSiemDelivery("https://collector.example.test", header, policy))
      .toThrow("invalid_siem_auth_header");
  });
  it("sends and counts only one event in single mode, without credential reflection", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(null, { status: 202 }));
    const result = await sendSiemEvents(prepare(), [makeSiemEvent(row), makeSiemEvent(row)], "json_single", fetcher);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const options = fetcher.mock.calls[0][1];
    expect(options.redirect).toBe("error");
    expect(options.headers.get("authorization")).toBe("Bearer private-credential");
    expect(JSON.parse(options.body)).not.toBeInstanceOf(Array);
    expect(result).toMatchObject({ events_sent: 1, events_attempted: 1,
      endpoint: "https://collector.example.test", delivery_state: "HTTP_ACCEPTED_UNVERIFIED" });
    expect(JSON.stringify(result)).not.toMatch(/private-token|private-query|private-credential/);
  });
  it("does not send fake empty events", async () => {
    const fetcher = vi.fn();
    expect(await sendSiemEvents(prepare(), [], "json_single", fetcher))
      .toMatchObject({ events_sent: 0, events_attempted: 0, delivery_state: "NOT_ATTEMPTED" });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each([302, 403, 500, 207])("does not count HTTP %s as accepted delivery", async status => {
    const fetcher = vi.fn().mockResolvedValue(new Response("private upstream body", { status }));
    const result = await sendSiemEvents(prepare(), [makeSiemEvent(row)], "json_array", fetcher);
    expect(result.success).toBe(false);
    expect(result.events_sent).toBe(0);
    expect(result.events_attempted).toBe(1);
    expect(JSON.stringify(result)).not.toContain("private upstream body");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("bounds a hung adapter and aborts only its request", async () => {
    const fetcher = vi.fn(() => new Promise<Response>(() => undefined));
    await expect(sendSiemEvents(prepare(), [makeSiemEvent(row)], "json_array", fetcher, 15))
      .rejects.toMatchObject({ status: 504, code: "siem_delivery_timeout_outcome_unknown" });
    expect(fetcher.mock.calls[0][1].signal.aborted).toBe(true);
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("redacts network failures rather than returning URLs or tokens", async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error("private-token private-credential"));
    await expect(sendSiemEvents(prepare(), [makeSiemEvent(row)], "json_array", fetcher))
      .rejects.toMatchObject({ message: "siem_delivery_failed_outcome_unknown", status: 502 });
  });
});
