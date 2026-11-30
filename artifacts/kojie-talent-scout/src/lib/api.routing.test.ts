import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";

// Import the real helpers after setting each build environment. Do not mock
// API_BASE: the obsolete preview alias previously survived tests that did.
const modes = [
  { name: "registered preview", prod: false, base: "/talent-scout/", auth: "" },
  { name: "production", prod: true, base: "/talent-scout/", auth: "" },
  { name: "installed local Hub", prod: true, base: "/talent-scout/", auth: "local" },
  { name: "root-mounted native workspace", prod: true, base: "/", auth: "local" },
  { name: "alternate preview frontend path", prod: false, base: "/other-scout/", auth: "" },
];

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
});
afterEach(() => {
  localStorage.clear();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each(modes)("$name recruiting routing", ({ prod, base, auth }) => {
  beforeEach(() => {
    vi.stubEnv("PROD", prod);
    vi.stubEnv("BASE_URL", base);
    vi.stubEnv("VITE_GP_AUTH_MODE", auth);
  });

  it("keeps both caller conventions on the generated API mount", async () => {
    const api = await import("./api");
    const recruiting = await import("./recruitingApi");
    const { getGetMyRecruitingFunnelUrl } = await import("@workspace/api-client-react");
    expect(`${api.API_BASE}recruiting/my-funnel`).toBe(getGetMyRecruitingFunnelUrl());
    expect(`${recruiting.API_BASE}/api/recruiting/my-funnel`).toBe("/api/recruiting/my-funnel");
    expect(`${api.API_BASE}recruiting/nav-stats`).toBe("/api/recruiting/nav-stats");
  });

  it("preserves bearer, guest session, cookies and mutation bodies", async () => {
    const { setSession } = await import("./auth");
    setSession({ token: "synthetic-workspace-token", email: "operator@example.test", isAdmin: false });
    const api = await import("./api");
    const { recruitingHeaders, getRecruitingSessionId } = await import("./recruitingApi");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ reviews: [] }) });
    vi.stubGlobal("fetch", fetchMock);

    await api.listOutreachReviews();
    await api.requestOutreachReview(12, "reviewer@example.test");
    const headers = {
      "Content-Type": "application/json",
      Authorization: "Bearer synthetic-workspace-token",
      "X-Recruiting-Session": getRecruitingSessionId(),
    };
    expect(fetchMock.mock.calls[0]).toEqual([
      "/api/recruiting/outreach-reviews",
      expect.objectContaining({ credentials: "include", headers }),
    ]);
    expect(fetchMock.mock.calls[1]).toEqual([
      "/api/recruiting/outreach-reviews/request-review",
      expect.objectContaining({
        credentials: "include", method: "POST", headers,
        body: JSON.stringify({ messageId: 12, reviewerEmail: "reviewer@example.test" }),
      }),
    ]);
    expect(recruitingHeaders()).toEqual(headers);
    expect(recruitingHeaders({ Authorization: "Bearer explicit-token" }).Authorization)
      .toBe("Bearer explicit-token");
  });

  it("keeps anonymous session continuity without inventing an identity", async () => {
    const { recruitingHeaders } = await import("./recruitingApi");
    const first = recruitingHeaders();
    expect(first.Authorization).toBeUndefined();
    expect(first["X-Recruiting-Session"]).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    expect(recruitingHeaders()["X-Recruiting-Session"]).toBe(first["X-Recruiting-Session"]);
  });

  it("routes a direct recruiting caller and session exchange without aliases", async () => {
    const { previewScoutCsv } = await import("./scout-workspace-api");
    const { API_BASE } = await import("./api");
    const { exchangeWorkspaceSession } = await import("./session-exchange");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ token: "synthetic", email: "operator@example.test", isAdmin: false }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await previewScoutCsv("name,roleTitle");
    await exchangeWorkspaceSession(API_BASE.replace(/\/$/, ""), new AbortController().signal);
    expect(fetchMock.mock.calls[0]).toEqual([
      "/api/recruiter/scout-import",
      expect.objectContaining({ credentials: "include", method: "POST", body: JSON.stringify({ csv: "name,roleTitle", commit: false }) }),
    ]);
    expect(fetchMock.mock.calls[1]).toEqual([
      "/api/auth/clerk-exchange",
      expect.objectContaining({ credentials: "include", method: "POST", body: "{}" }),
    ]);
  });

  it("surfaces authentication denial rather than retrying a legacy route", async () => {
    const { listOutreachReviews } = await import("./api");
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false, status: 401, json: async () => ({ error: "unauthorized" }),
    });
    vi.stubGlobal("fetch", fetchMock);
    await expect(listOutreachReviews()).rejects.toMatchObject({ status: 401, code: "unauthorized" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/recruiting/outreach-reviews");
  });
});

it("matches the actual registered preview paths rather than the former alias", () => {
  const apiArtifact = readFileSync(path.resolve("../api-server/.replit-artifact/artifact.toml"), "utf8");
  const webArtifact = readFileSync(path.resolve(".replit-artifact/artifact.toml"), "utf8");
  expect(apiArtifact).toMatch(/^previewPath = "\/api"/m);
  expect(apiArtifact).toMatch(/^paths = \["\/api"\]/m);
  expect(webArtifact).toMatch(/^previewPath = "\/talent-scout\/"/m);
});
