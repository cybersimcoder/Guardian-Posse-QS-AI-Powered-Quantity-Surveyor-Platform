import { afterEach, describe, expect, it, vi } from "vitest";
import { HUB_AUTOMATIONS_BASE, hubAutomationFetch } from "../hubAutomationsApi";

afterEach(() => vi.unstubAllGlobals());

describe("Hub Automations API routing", () => {
  it("requests the API route instead of the SPA fallback", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true, hooks: [] }), {
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    expect(HUB_AUTOMATIONS_BASE).toMatch(/\/api\/hub-automations$/);
    expect(await hubAutomationFetch("/hooks")).toEqual({ ok: true, hooks: [] });
    expect(fetchMock.mock.calls[0][0]).toBe(`${HUB_AUTOMATIONS_BASE}/hooks`);
  });

  it("reports HTML, HTTP auth errors, and network failures without parsing HTML as JSON", async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(new Response("<!DOCTYPE html>", { headers: { "Content-Type": "text/html" } }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401, headers: { "Content-Type": "application/json" },
      }))
      .mockRejectedValueOnce(new Error("Network unavailable"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(hubAutomationFetch("/hooks")).resolves.toMatchObject({ ok: false, error: expect.stringContaining("non-JSON") });
    await expect(hubAutomationFetch("/hooks")).resolves.toEqual({ ok: false, error: "Unauthorized" });
    await expect(hubAutomationFetch("/hooks")).resolves.toEqual({ ok: false, error: "Network unavailable" });
  });
});