import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getCrmAuditTrail, setCrmSessionTokenProvider } from "@workspace/api-client-react";
import { crmFetch } from "@/lib/crm-api";
import { setClerkAuthMode } from "@/lib/gp-auth";

describe("Guardian CRM authenticated API transport", () => {
  afterEach(() => {
    setCrmSessionTokenProvider(null);
    localStorage.removeItem("gp_session_token");
    setClerkAuthMode(false);
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    localStorage.setItem("gp_session_token", "canonical-gp-session");
    setClerkAuthMode(false);
    setCrmSessionTokenProvider(() => "canonical-gp-session");
  });

  it("attaches the canonical session to generated same-origin CRM hooks", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "content-type": "application/json" }),
      body: {},
      text: async () => "[]",
    }));
    vi.stubGlobal("fetch", fetchMock);

    await expect(getCrmAuditTrail({ limit: 100 })).resolves.toEqual([]);

    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain("/api/crm/audit-trail");
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer canonical-gp-session");
  });

  it("requires a session before sending generated CRM requests", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    setCrmSessionTokenProvider(() => null);

    await expect(getCrmAuditTrail()).rejects.toThrow(/authenticated CRM session is not ready/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("authenticates direct CRM calls but rejects external storage URLs", async () => {
    const fetchMock = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    await crmFetch("/api/crm/meetings/12");
    const [, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer canonical-gp-session");
    expect(init.credentials).toBe("same-origin");

    await expect(crmFetch("https://storage.example.test/upload")).rejects.toThrow(/same-origin CRM API endpoints/i);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("authenticates convention contact writes without allowing unrelated endpoints", async () => {
    const transport = vi.fn(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal("fetch", transport);
    for (const action of ["interactions", "sync-contacts"]) {
      await crmFetch(`/api/convention/trips/ete-ba/${action}`, { method: "POST" });
      const [, init] = transport.mock.calls.at(-1) as unknown as [URL, RequestInit];
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer canonical-gp-session");
    }
    await expect(crmFetch("/api/convention/bootstrap")).rejects.toThrow(/same-origin CRM API endpoints/);
    await expect(crmFetch("https://other.example/api/convention/trips/ete-ba/interactions")).rejects.toThrow();
  });
});