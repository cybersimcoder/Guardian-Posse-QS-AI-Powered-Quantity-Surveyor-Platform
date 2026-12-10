import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACTIVE_GP_BASE,
  DEFAULT_GP_BASE,
  dispatchGovernanceCommand,
  isApprovedRelayHost,
  isRelayTransportConnected,
  isStaleRelayCredentialResponse,
  relayState,
  selectFleetSyncRelay,
  shouldRecoverRelayCredential,
  checkin,
  startRelay,
  stopRelay,
  forceProvision,
  activateWithCredentials,
  submitEvidence,
  verifiedEvidenceAck,
} from "./guardianPosseRelay.js";

beforeEach(() => {
  relayState.registered = false;
  relayState.online = false;
  relayState.relayId = null;
  relayState.jwtSecret = null;
  relayState.relayApiKey = null;
  relayState.evidencePushed = 0;
  relayState.evidenceFailed = 0;
  relayState.lastEvidenceAt = null;
  relayState.lastEvidenceDigest = null;
  relayState.lastCheckin = null;
  relayState.lastCheckinAttempt = null;
});

describe("all-in-one Hub relay policy", () => {
  function profile(mode: string) {
    vi.stubEnv("NODE_ROLE", "hub");
    vi.stubEnv("GP_HUB_PROFILE", "all-in-one");
    vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", mode);
  }
  afterEach(() => { stopRelay(); vi.unstubAllEnvs(); });
  it.each(["offline", "invalid"])("does not connect or change credentials in %s mode", async mode => {
    profile(mode);
    relayState.registered = true; relayState.relayId = "fixture-relay"; relayState.jwtSecret = "fixture-key";
    const send = vi.fn(); vi.stubGlobal("fetch", send);
    await startRelay(); await checkin();
    expect((await forceProvision()).ok).toBe(false);
    expect((await activateWithCredentials("other-fixture", "other-fixture-key")).ok).toBe(false);
    expect((await submitEvidence({} as Parameters<typeof submitEvidence>[0])).status).toBe("local-only");
    expect(relayState.relayId).toBe("fixture-relay");
    expect(relayState.jwtSecret).toBe("fixture-key");
    expect(relayState.online).toBe(false); expect(send).not.toHaveBeenCalled();
  });
  it("accepts transport check-in without advertising pentest or executing commands", async () => {
    profile("opportunistic");
    relayState.registered = true; relayState.relayId = "fixture-relay"; relayState.jwtSecret = "fixture-key";
    const send = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      commands: [{ dispatch_id: "fixture-dispatch", command_type: "unqualified-change", payload: {} }],
    }), { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", send);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => {});
    try {
      await checkin();
      expect(send).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(send.mock.calls[0][1])).not.toContain("pentest_execution");
      expect(warning).toHaveBeenCalledWith(expect.stringContaining("local approval required"));
    } finally { warning.mockRestore(); }
  });
});

describe("relay transport status — success, not attempted check-in", () => {
  beforeEach(() => {
    relayState.registered = true;
    relayState.relayId = "test-relay";
    relayState.jwtSecret = "test-only-secret";
  });

  it("does not call configured credentials a live connection", () => {
    relayState.online = true; // legacy registration state must not suffice
    expect(isRelayTransportConnected()).toBe(false);
  });

  it("records a successful JSON check-in separately from the attempt", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ commands: [] }), {
      headers: { "Content-Type": "application/json" },
    })));
    await checkin(false);
    expect(relayState.lastCheckinAttempt).toBeInstanceOf(Date);
    expect(relayState.lastCheckin).toBeInstanceOf(Date);
    expect(isRelayTransportConnected()).toBe(true);
    expect(isRelayTransportConnected(relayState.lastCheckin!.getTime() + 91_000)).toBe(false);
  });

  it("does not turn HTML, invalid JSON, JSON errors or HTTP failures into a successful check-in", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("<html>fallback</html>", { headers: { "Content-Type": "text/html" } }))
      .mockResolvedValueOnce(new Response("null", { headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "not authorized" }), {
        headers: { "Content-Type": "application/json" },
      }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "unavailable" }), {
        status: 503, headers: { "Content-Type": "application/json" },
      }));
    vi.stubGlobal("fetch", fetchMock);
    await checkin(false);
    await checkin(false);
    await checkin(false);
    await checkin(false);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(relayState.lastCheckinAttempt).toBeInstanceOf(Date);
    expect(relayState.lastCheckin).toBeNull();
    expect(isRelayTransportConnected()).toBe(false);
  });

  it("drops transport status after a failed check-in without erasing the last success", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("{}", { headers: { "Content-Type": "application/json" } }))
      .mockResolvedValueOnce(new Response("unavailable", { status: 503 }));
    vi.stubGlobal("fetch", fetchMock);
    await checkin(false);
    expect(isRelayTransportConnected()).toBe(true);
    const lastSuccess = relayState.lastCheckin;
    await checkin(false);
    expect(relayState.lastCheckin).toEqual(lastSuccess);
    expect(isRelayTransportConnected()).toBe(false);
  });
});

describe("submitEvidence — receipt-bound GP acceptance", () => {
  beforeEach(() => {
    vi.stubEnv("GP_RELAY_EVIDENCE_SECRET", "test-only-binding-secret");
    vi.stubEnv("GP_RELAY_EVIDENCE_RELAY_ID", "relay-test");
  });
  const receipt = {
    receiptId: "synthetic-relay-contract-001",
    contractVersion: "test-only",
    inputHash: "a".repeat(64),
    codebookVersion: "test-only",
    verdict: "unverified",
    confidence: 0,
    checksRun: [],
    latencyMicros: 0,
    issuedAt: "2026-09-28T00:00:00.000Z",
    digest: "b".repeat(64),
  };
  const ack = {
    status: "accepted",
    ack_id: "gp-ack-synthetic-001",
    receipt_id: receipt.receiptId,
    digest: receipt.digest,
  };
  const jsonResponse = (body: unknown, status = 202) => new Response(JSON.stringify(body), {
    status, headers: { "Content-Type": "application/json" },
  });

  it("never sends when no registered session is available", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await submitEvidence(receipt)).toMatchObject({ relayed: false, status: "local-only" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires the acknowledgement to bind the exact receipt and digest", () => {
    expect(verifiedEvidenceAck(ack, receipt)).toEqual(ack);
    expect(verifiedEvidenceAck({ ...ack, receipt_id: "another-receipt" }, receipt)).toBeNull();
    expect(verifiedEvidenceAck({ ...ack, digest: "c".repeat(64) }, receipt)).toBeNull();
    expect(verifiedEvidenceAck({ ...ack, ack_id: "" }, receipt)).toBeNull();
    expect(verifiedEvidenceAck({ ...ack, status: "queued" }, receipt)).toBeNull();
  });

  it("does not count HTTP 2xx HTML or unbound JSON as accepted evidence", async () => {
    relayState.registered = true;
    relayState.relayId = "relay-test";
    relayState.jwtSecret = "test-only-jwt-secret";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("<html>success</html>", {
        status: 200, headers: { "Content-Type": "text/html" },
      }))
      .mockResolvedValueOnce(jsonResponse({ success: true }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await submitEvidence(receipt)).toMatchObject({ relayed: false, status: "failed" });
    expect(await submitEvidence(receipt)).toMatchObject({ relayed: false, status: "failed" });
    expect(relayState.evidencePushed).toBe(0);
    expect(relayState.evidenceFailed).toBe(2);
  });

  it("rejects malformed JSON and an acknowledgement for another digest", async () => {
    relayState.registered = true;
    relayState.relayId = "relay-test";
    relayState.jwtSecret = "test-only-jwt-secret";
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("{broken", {
        status: 200, headers: { "Content-Type": "application/json" },
      }))
      .mockResolvedValueOnce(jsonResponse({ ...ack, digest: "c".repeat(64) }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await submitEvidence(receipt)).toMatchObject({ relayed: false, status: "failed" });
    expect(await submitEvidence(receipt)).toMatchObject({ relayed: false, status: "failed" });
    expect(relayState.evidencePushed).toBe(0);
  });

  it("uses the binding secret rather than Fleet credentials and rejects a missing receiver route", async () => {
    relayState.registered = true;
    relayState.relayId = "relay-test";
    relayState.relayApiKey = "test-only-api-key";
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ error: "not found" }, 404));
    vi.stubGlobal("fetch", fetchMock);
    expect(await submitEvidence(receipt)).toMatchObject({ relayed: false, status: "failed" });
    expect(relayState.evidencePushed).toBe(0);
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      "X-Relay-ID": "relay-test",
      "X-Idempotency-Key": receipt.receiptId,
      Authorization: expect.stringMatching(/^HMAC-SHA256 /),
    });
    expect(fetchMock.mock.calls[0][1].headers["X-Relay-Key"]).toBeUndefined();
  });

  it("sends nothing with Fleet credentials alone or a binding for another relay", async () => {
    relayState.registered = true;
    relayState.relayId = "relay-test";
    relayState.jwtSecret = "test-only-fleet-secret";
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("GP_RELAY_EVIDENCE_SECRET", "");
    expect(await submitEvidence(receipt)).toEqual({ relayed: false, status: "local-only" });
    vi.stubEnv("GP_RELAY_EVIDENCE_SECRET", "test-only-binding-secret");
    vi.stubEnv("GP_RELAY_EVIDENCE_RELAY_ID", "another-relay");
    expect(await submitEvidence(receipt)).toEqual({ relayed: false, status: "local-only" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("uses a stable idempotency key and accepts only a matching GP acknowledgement", async () => {
    relayState.registered = true;
    relayState.relayId = "relay-test";
    relayState.jwtSecret = "test-only-jwt-secret";
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse(ack));
    vi.stubGlobal("fetch", fetchMock);
    expect(await submitEvidence(receipt)).toEqual({
      relayed: true, status: "relayed", ack,
    });
    expect(relayState.evidencePushed).toBe(1);
    expect(relayState.lastEvidenceDigest).toBe(receipt.digest);
    expect(fetchMock.mock.calls[0][0].toString())
      .toBe(`${ACTIVE_GP_BASE}/local-agent/api/relay/evidence`);
    expect(fetchMock.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        method: "POST",
        redirect: "error",
        headers: expect.objectContaining({
          "X-Idempotency-Key": receipt.receiptId,
          "X-Relay-ID": "relay-test",
          Authorization: expect.stringMatching(/^HMAC-SHA256 /),
        }),
      }),
    );
    expect(verifiedEvidenceAck({ ...ack, status: "already_accepted" }, receipt)?.status)
      .toBe("already_accepted");
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("isApprovedRelayHost — relay outbound trust boundary", () => {
  it("uses the JSON-serving Fleet API host as its default", () => {
    expect(DEFAULT_GP_BASE).toBe("https://gpcybersecurity.com");
  });

  it("accepts the Guardian Posse production domain", () => {
    expect(isApprovedRelayHost("gpcybersecurity.com")).toBe(true);
    expect(isApprovedRelayHost("www.gpcybersecurity.com")).toBe(true);
  });

  it("accepts only the explicitly approved GP Replit deployments", () => {
    expect(isApprovedRelayHost("guardian-posse.replit.app")).toBe(true);
    expect(isApprovedRelayHost("ai-comic-art.replit.app")).toBe(true);
    expect(isApprovedRelayHost("other.replit.app")).toBe(false);
    expect(isApprovedRelayHost("abc-123.janeway.replit.dev")).toBe(false);
    expect(isApprovedRelayHost("legacy.repl.co")).toBe(false);
  });

  it("is case-insensitive", () => {
    expect(isApprovedRelayHost("GPCyberSecurity.com")).toBe(true);
    expect(isApprovedRelayHost("GUARDIAN-POSSE.REPLIT.APP")).toBe(true);
  });

  it("rejects arbitrary external hosts (no secret exfiltration)", () => {
    expect(isApprovedRelayHost("evil.tld")).toBe(false);
    expect(isApprovedRelayHost("example.com")).toBe(false);
    expect(isApprovedRelayHost("")).toBe(false);
  });

  it("rejects look-alike / typo-squat domains that merely contain an approved string", () => {
    expect(isApprovedRelayHost("gpcybersecurity.com.evil.tld")).toBe(false);
    expect(isApprovedRelayHost("notgpcybersecurity.com")).toBe(false);
    expect(isApprovedRelayHost("replit.app.evil.tld")).toBe(false);
  });

  it("resolves the userinfo deception form to the real (untrusted) host", () => {
    // new URL("https://gpcybersecurity.com@evil.tld").hostname === "evil.tld"
    const u = new URL("https://gpcybersecurity.com@evil.tld/local-agent/api/relay/register");
    expect(u.hostname).toBe("evil.tld");
    expect(isApprovedRelayHost(u.hostname)).toBe(false);
  });
});

describe("relay credential recovery", () => {
  it("recognizes the Fleet API credential-rejection variants without treating every 401 as rotatable", () => {
    expect(isStaleRelayCredentialResponse(401, '{"error":"Invalid token","success":false}')).toBe(true);
    expect(isStaleRelayCredentialResponse(401, '{"error":"Invalid relay token"}')).toBe(true);
    expect(isStaleRelayCredentialResponse(401, '{"error":"Unauthorized"}')).toBe(true);
    expect(isStaleRelayCredentialResponse(401, '{"error":"relay not found"}')).toBe(true);
    expect(isStaleRelayCredentialResponse(401, '{"error":"tenant denied"}')).toBe(false);
    expect(isStaleRelayCredentialResponse(403, '{"error":"Invalid token"}')).toBe(false);
  });

  it("bounds a vague 401 to one recovery attempt that still requires the fleet API credential", () => {
    expect(shouldRecoverRelayCredential(401, true, true)).toBe(true);
    expect(shouldRecoverRelayCredential(401, false, true)).toBe(false);
    expect(shouldRecoverRelayCredential(401, true, false)).toBe(false);
    expect(shouldRecoverRelayCredential(403, true, true)).toBe(false);
  });

  it("refreshes only the selected relay and selects a newest relay only when no identity was selected", () => {
    const relays = [
      { relay_id: "relay-old", jwt_secret: "old-secret", status: "ready", created_at: "2026-08-01T00:00:00Z" },
      { relay_id: "relay-new", jwt_secret: "new-secret", status: "ready", created_at: "2026-08-27T00:00:00Z" },
      { relay_id: "relay-revoked", jwt_secret: "revoked-secret", status: "revoked", created_at: "2026-08-28T00:00:00Z" },
    ];

    expect(selectFleetSyncRelay(relays, "relay-old")?.relay_id).toBe("relay-old");
    expect(selectFleetSyncRelay(relays, "relay-missing")).toBeNull();
    expect(selectFleetSyncRelay(relays, "relay-revoked")).toBeNull();
    expect(selectFleetSyncRelay(relays, null)?.relay_id).toBe("relay-new");
  });
});

describe("dispatchGovernanceCommand — authenticated relay acknowledgement", () => {
  const command = {
    requestId: "GPCR-GOV-11111111-1111-4111-8111-111111111111",
    decisionId: 42,
    subject: "DOE facility governance demonstration",
    operation: "governed-decision",
    crtaHash: "c".repeat(64),
  };

  it("does not attempt transport without registered relay credentials", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    const result = await dispatchGovernanceCommand(command);

    expect(result).toMatchObject({
      accepted: false,
      status: "unavailable",
      dispatchId: null,
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("requires a 2xx response with a concrete dispatch id", async () => {
    relayState.registered = true;
    relayState.online = true;
    relayState.relayId = "relay-test";
    relayState.jwtSecret = "test-jwt-secret";
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 202,
      json: async () => ({ dispatch_id: "dispatch-ack-001" }),
    });
    vi.stubGlobal("fetch", fetchMock);

    const result = await dispatchGovernanceCommand(command);

    expect(result).toEqual({
      accepted: true,
      status: "accepted",
      dispatchId: "dispatch-ack-001",
      reason: null,
      httpStatus: 202,
    });
    expect(fetchMock).toHaveBeenCalledWith(
      `${ACTIVE_GP_BASE}/local-agent/api/relay/dispatch`,
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "X-Relay-ID": "relay-test",
          "X-Idempotency-Key": command.requestId,
          Authorization: expect.stringMatching(/^HMAC-SHA256 /),
        }),
        redirect: "error",
        body: expect.stringContaining(
          `"idempotency_key":"${command.requestId}"`,
        ),
      }),
    );
  });

  it("rejects a successful HTTP response that omits the dispatch id", async () => {
    relayState.registered = true;
    relayState.online = true;
    relayState.relayId = "relay-test";
    relayState.relayApiKey = "test-api-key";
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ accepted: true }),
      }),
    );

    const result = await dispatchGovernanceCommand(command);

    expect(result).toMatchObject({
      accepted: false,
      status: "rejected",
      dispatchId: null,
      reason: "relay response omitted dispatch_id",
    });
  });
});
