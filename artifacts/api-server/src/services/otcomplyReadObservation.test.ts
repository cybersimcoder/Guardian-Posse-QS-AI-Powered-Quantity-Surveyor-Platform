import { afterEach, describe, expect, it, vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import { db } from "@workspace/db";
import {
  OTCOMPLY_OBSERVATION_MAX_BODY_BYTES,
  persistOTComplyReadObservationIfBound,
  probeOTComplyReadObservation,
} from "./otcomplyReadObservation.js";

vi.mock("@workspace/db", () => ({ db: { execute: vi.fn() } }));

const fixedDate = new Date("2025-02-03T04:05:06.000Z");

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json" },
  });
}

function input() {
  return {
    projectId: 17,
    clientId: "bound-client_17",
    actorEmail: "admin@example.test",
    observedAt: fixedDate,
  };
}

afterEach(() => {
  delete process.env.OTCOMPLY_API_KEY;
  delete process.env.OTCOMPLY_NODE_KEY;
  delete process.env.OTCOMPLY_BASE_URL;
  delete process.env.OTCOMPLY_ALLOWED_HOSTS;
});

describe("OTComply read-only observation probe", () => {
  it("records public health separately from an authenticated client-read 401", async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const normalizedUrl = String(url);
      calls.push({ url: normalizedUrl, init });
      if (normalizedUrl.endsWith("/api/health")) return jsonResponse({ ok: true });
      if (normalizedUrl.endsWith("/api/clients/bound-client_17/documents")) {
        return jsonResponse({ error: "Authentication required" }, 401);
      }
      return jsonResponse({ error: "Authentication required" }, 401);
    }) as typeof fetch;

    const observation = await probeOTComplyReadObservation(input(), fetcher);

    expect(observation.health).toMatchObject({ httpStatus: 200, bodyKind: "json", state: "reachable" });
    expect(observation.clientDocuments).toMatchObject({ httpStatus: 401, access: "unauthorized" });
    expect(observation.openapi).toMatchObject({ httpStatus: 401, featureSchema: "unknown" });
    expect(calls.map(call => call.url).sort()).toEqual([
      "https://otcomply.com/api/clients/bound-client_17/documents",
      "https://otcomply.com/api/health",
      "https://otcomply.com/api/openapi.json",
    ]);
    expect(calls.every(call => call.init?.method === "GET")).toBe(true);
    expect(calls.every(call => call.init?.redirect === "manual")).toBe(true);
  });

  it("keeps a provider 403 distinct from a public healthy response", async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith("/api/health")) return jsonResponse({ status: "ok" });
      return jsonResponse({ error: "forbidden" }, 403);
    }) as typeof fetch;
    const observation = await probeOTComplyReadObservation(input(), fetcher);
    expect(observation.health.state).toBe("reachable");
    expect(observation.clientDocuments).toMatchObject({ httpStatus: 403, access: "forbidden" });
    expect(observation.openapi).toMatchObject({ httpStatus: 403, featureSchema: "unknown" });
  });

  it("does not infer a provider schema from 200 HTML and never returns body content", async () => {
    const bodyMarker = "private-html-marker-and-not-an-api-schema";
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith("/api/health")) return jsonResponse({ status: "ok" });
      return new Response(bodyMarker, {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }) as typeof fetch;

    const observation = await probeOTComplyReadObservation(input(), fetcher);
    expect(observation.openapi).toMatchObject({
      httpStatus: 200,
      bodyKind: "html",
      featureSchema: "unknown",
      responseBytes: null,
    });
    expect(observation.clientDocuments.access).toBe("unknown");
    expect(JSON.stringify(observation)).not.toContain(bodyMarker);
  });

  it("blocks redirects without following their Location", async () => {
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith("/api/health")) return jsonResponse({ status: "ok" });
      return new Response(null, {
        status: 302,
        headers: { location: "https://attacker.example/collect" },
      });
    }) as typeof fetch;

    const observation = await probeOTComplyReadObservation(input(), fetcher);
    expect(fetcher).toHaveBeenCalledTimes(3);
    expect(observation.clientDocuments).toMatchObject({ httpStatus: 302, bodyKind: "redirect", access: "unknown" });
    expect(observation.openapi.bodyKind).toBe("redirect");
    expect(fetcher.mock.calls.map(call => String(call[0])).some(url => url.includes("attacker.example"))).toBe(false);
  });

  it("rejects oversized declared and streamed JSON bodies", async () => {
    let oversizedStreams = 0;
    const oversized = "x".repeat(OTCOMPLY_OBSERVATION_MAX_BODY_BYTES + 1);
    const fetcher = vi.fn(async (url: string | URL | Request) => {
      if (String(url).endsWith("/api/health")) return jsonResponse({ status: "ok" });
      if (oversizedStreams++ === 0) {
        return new Response("{}", {
          status: 200,
          headers: {
            "content-type": "application/json",
            "content-length": String(OTCOMPLY_OBSERVATION_MAX_BODY_BYTES + 1),
          },
        });
      }
      return new Response(oversized, {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;

    const observation = await probeOTComplyReadObservation(input(), fetcher);
    expect(observation.clientDocuments.bodyKind).toBe("oversize");
    expect(observation.openapi.bodyKind).toBe("oversize");
    expect(observation.openapi.responseBytes).toBeNull();
    expect(JSON.stringify(observation)).not.toContain(oversized);
  });

  it("keeps credentials confined to server-side authorized reads and never serializes them", async () => {
    const secret = "runtime-server-bearer-do-not-disclose";
    process.env.OTCOMPLY_API_KEY = secret;
    const headersByUrl: Array<{ url: string; authorization: string | null }> = [];
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const normalizedUrl = String(url);
      const headers = new Headers(init?.headers);
      headersByUrl.push({ url: normalizedUrl, authorization: headers.get("authorization") });
      return jsonResponse({ echoedHeader: headers.get("authorization"), customerName: "private customer" });
    }) as typeof fetch;

    const observation = await probeOTComplyReadObservation(input(), fetcher);
    expect(headersByUrl.find(call => call.url.endsWith("/api/health"))?.authorization).toBeNull();
    expect(headersByUrl.filter(call => !call.url.endsWith("/api/health"))
      .every(call => call.authorization === `Bearer ${secret}`)).toBe(true);
    expect(JSON.stringify(observation)).not.toContain(secret);
    expect(JSON.stringify(observation)).not.toContain("private customer");
    expect(observation.digestMeaning).toBe("canonical metadata checksum; not a signature");
  });

  it("persists only bound sanitized metadata and uses a canonical metadata checksum", async () => {
    process.env.OTCOMPLY_API_KEY = "do-not-persist-this-runtime-secret";
    const dialect = new PgDialect();
    const queries: Array<{ text: string; params: unknown[] }> = [];
    vi.mocked(db.execute).mockImplementation(async query => {
      const converted = dialect.sqlToQuery(query);
      queries.push({ text: converted.sql, params: converted.params });
      return { rows: converted.sql.includes("INSERT INTO otcomply_read_observations")
        ? [{ project_id: 17 }]
        : [] } as any;
    });
    const probe = await probeOTComplyReadObservation(input(), (async (url: string | URL | Request) => {
      if (String(url).endsWith("/api/health")) return jsonResponse({ healthy: true });
      return jsonResponse({ customerName: "private customer content" });
    }) as typeof fetch);

    expect(await persistOTComplyReadObservationIfBound(probe)).toBe(true);
    const insert = queries.find(query => query.text.includes("INSERT INTO otcomply_read_observations"))!;
    expect(insert.text).toContain("otcomply_project_bindings");
    expect(insert.text).toContain("b.client_id");
    expect(insert.params).toContain("bound-client_17");
    expect(insert.params).toContain("admin@example.test");
    expect(insert.params).not.toContain("private customer content");
    expect(insert.params).not.toContain("do-not-persist-this-runtime-secret");
    expect(insert.text).not.toContain("customerName");
    expect(probe.observationDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(probe.digestMeaning).toBe("canonical metadata checksum; not a signature");
  });

  it.each([
    "http://otcomply.com",
    "https://user:password@otcomply.com",
    "https://otcomply.com:8443",
    "https://otcomply.com:443",
    "https://otcomply.com?tenant=x",
    "https://otcomply.com#fragment",
    "https://not-otcomply.example",
  ])("rejects unapproved or non-origin base URL %s before any network request", async baseUrl => {
    process.env.OTCOMPLY_BASE_URL = baseUrl;
    const fetcher = vi.fn();
    await expect(probeOTComplyReadObservation(input(), fetcher as typeof fetch))
      .rejects.toThrow("otcomply_origin_not_allowed");
    expect(fetcher).not.toHaveBeenCalled();
  });
});