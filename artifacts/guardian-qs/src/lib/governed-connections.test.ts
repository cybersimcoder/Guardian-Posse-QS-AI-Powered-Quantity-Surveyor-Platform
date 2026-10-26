import { describe, expect, it } from "vitest";
import { councilApiUrl, councilResponse } from "./govrnd-council";
import { councilBridgesSchema, codebookCheckinSchema, currentConnectionRead } from "./governed-connections";

describe("source check-in boundaries", () => {
  const now = 1_800_000_000_000;
  const fresh = { data: {}, isError: false, isPending: false, dataUpdatedAt: now };
  it("recognizes only a current successful read", () => {
    expect(currentConnectionRead(fresh, now, new Date(now).toISOString())).toBe(true);
  });
  it.each([
    { isError: true }, { isPending: true }, { fetchStatus: "paused" },
    { dataUpdatedAt: 0 }, { dataUpdatedAt: now + 1 }, { dataUpdatedAt: now - 60001 },
    { data: undefined },
  ])("never promotes unavailable/retained data: %j", override => {
    expect(currentConnectionRead({ ...fresh, ...override }, now)).toBe(false);
  });
  it.each(["not-a-date", new Date(now + 1).toISOString(), new Date(now - 60001).toISOString()])(
    "requires a current source timestamp: %s", timestamp => {
      expect(currentConnectionRead(fresh, now, timestamp)).toBe(false);
    });
  it("rejects incomplete and duplicate council families", () => {
    const rows = ["GPCR", "STA", "SVC", "SCM"].map(family => ({ family, status: "connected", count: 0 }));
    expect(councilBridgesSchema.safeParse({ bridges: rows }).success).toBe(true);
    expect(councilBridgesSchema.safeParse({ bridges: rows.slice(1) }).success).toBe(false);
    expect(councilBridgesSchema.safeParse({ bridges: [...rows.slice(1), rows[1]] }).success).toBe(false);
    expect(councilBridgesSchema.safeParse({ bridges: rows.map(row => ({ ...row, count: -1 })) }).success).toBe(false);
  });
  it("rejects malformed codebook digests instead of claiming activation", () => {
    expect(codebookCheckinSchema.safeParse({
      readiness: { codebookMode: "active_evaluation" }, trust: { trustedPublicKeyConfigured: true },
      activeCodebook: { codebookId: "book", artifactDigest: "not-a-digest", state: "active_evaluation" },
    }).success).toBe(false);
  });
});
describe("council API contract", () => {
  it.each(["", "/", "/api-server", "/api-server/"])("builds an absolute API path from %s", base => {
    expect(councilApiUrl(base, "/gpcr/decisions")).toBe(`${base.replace(/\/+$/, "")}/api/gpcr/decisions`);
  });
  it("does not accept a denied success-shaped action response", async () => {
    await expect(councilResponse(Response.json({ message: "dispatched" }, { status: 403 }))).rejects.toThrow("HTTP 403");
  });
  it("rejects HTML, malformed JSON and error envelopes", async () => {
    await expect(councilResponse(new Response("<html/>"))).rejects.toThrow("page");
    await expect(councilResponse(new Response("{", { headers: { "content-type": "application/json" } }))).rejects.toThrow();
    await expect(councilResponse(Response.json({ error: "refused" }))).rejects.toThrow("no successful outcome");
  });
  it("bounds response bodies", async () => {
    await expect(councilResponse(new Response(" ".repeat(4 * 1024 * 1024 + 1),
      { headers: { "content-type": "application/json" } }))).rejects.toThrow("4 MiB");
  });
});
