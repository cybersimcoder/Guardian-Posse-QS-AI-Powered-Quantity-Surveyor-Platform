import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { evidenceSession, fetchHubEvidence } from "../hubAgentEvidenceClient";

vi.mock("../api", () => ({ getApiBase: () => "/api-server", getStoredToken: vi.fn(() => null) }));

describe("Hub evidence client", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());
  it("supports the existing local token even when the older shared provider reports signed out", () => {
    localStorage.setItem("platform_token", "synthetic-local-token");
    expect(evidenceSession(false).local).toBe(true);
  });
  it("does not put credentials in the cache identity and rotates it across account changes", () => {
    localStorage.setItem("platform_token", "synthetic-first-token");
    const first = evidenceSession(true);
    localStorage.setItem("platform_token", "synthetic-second-token");
    const second = evidenceSession(true);
    expect(first.key).not.toBe(second.key);
    expect(second.key).not.toContain("synthetic-second-token");
  });
  it("omits cookies and sends only explicit confirmation to the scoped local endpoint", async () => {
    localStorage.setItem("platform_token", "synthetic-local-token");
    const fetcher = vi.fn().mockResolvedValue(new Response("{}"));
    vi.stubGlobal("fetch", fetcher);
    await fetchHubEvidence(evidenceSession(true), true);
    expect(fetcher).toHaveBeenCalledWith("/api-server/api/platform/hub-governor/agent-evidence",
      expect.objectContaining({ method: "POST", credentials: "omit", body: '{"confirmed":true}' }));
  });
  it.each([401, 403, 404, 409, 429, 503])("surfaces HTTP %s rather than reporting zero evidence", async status => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status })));
    await expect(fetchHubEvidence(evidenceSession(true))).rejects.toThrow();
  });
});
