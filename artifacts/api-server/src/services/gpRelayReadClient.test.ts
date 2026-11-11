import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  GP_READ_CONTRACT_VERSION,
  gpLegacyRequestSignature,
  gpReadRequestSignature,
  gpReadResponseSignature,
  isGpReadSigningKeyConfigured,
  readGpService,
  type GpReadService,
} from "./gpRelayReadClient.js";

const path = "/api/relay/read-v2/security-overview";
const vectorPath = "/api/relay/read-v2/manifest";
const legacyPath = "/api/relay/manifest";
const fixedNonce = "00000000-0000-4000-8000-000000000000";

beforeEach(() => {
  // Never inherit the operator's actual dedicated signing key into test vectors.
  vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function configured() {
  vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "test-secret");
  vi.stubEnv("GP_RELAY_ID", "relay-1");
  vi.stubEnv("GP_RELAY_READ_KEY_ID", "kojie-relay-read");
  vi.stubEnv("GP_RELAY_READ_TENANT_ID", "kojie.works");
  vi.stubEnv("GP_RELAY_READ_PROTOCOL", "gp-readonly-v2");
}

it("allows an explicit signed capability probe without migrating legacy feeds", async () => {
  configured();
  vi.stubEnv("GP_RELAY_READ_PROTOCOL", "legacy-hmac");
  const probe = vi.fn<typeof fetch>().mockResolvedValue(new Response("{}", { status: 404 }));
  expect((await readGpService("security-capabilities", probe)).status).toBe(503);
  expect(probe).not.toHaveBeenCalled();
  expect((await readGpService("security-capabilities", probe, { qualificationV2Probe: true })).status).toBe(404);
  expect(probe).toHaveBeenCalledOnce();
  expect(probe.mock.calls[0][0]).toBe("https://gpcybersecurity.com/api/relay/read-v2/security-capabilities");
  expect((probe.mock.calls[0][1]?.headers as Record<string, string>)["X-GP-Protocol"]).toBe("gp-readonly-v2");
  expect(process.env.GP_RELAY_READ_PROTOCOL).toBe("legacy-hmac");
});
it("does not turn the qualification probe into a general protocol override", async () => {
  configured();
  const probe = vi.fn<typeof fetch>();
  const result = await readGpService("portfolio", probe, { qualificationV2Probe: true });
  expect(result).toMatchObject({ ok: false, status: 503 });
  expect(probe).not.toHaveBeenCalled();
});

function successfulFetch(
  options: { status?: number; body?: string; signed?: boolean } = {},
): typeof fetch {
  return (async (input: string | URL | Request, init?: RequestInit) => {
    expect(String(input)).toBe(`https://gpcybersecurity.com${path}`);
    const headers = new Headers(init?.headers);
    const body = options.body ?? JSON.stringify({
      contractVersion: GP_READ_CONTRACT_VERSION,
      service: "security-overview",
      tenantId: "kojie.works",
      generatedAt: "2026-01-01T00:00:00.000Z",
      readOnly: true,
      data: { status: "ready" },
    });
    const bytes = new TextEncoder().encode(body);
    const signature = gpReadResponseSignature({
      key: "test-secret",
      status: options.status ?? 200,
      path,
      rawResponseBytes: bytes,
      requestTimestamp: headers.get("X-GP-Timestamp")!,
      requestNonce: headers.get("X-GP-Nonce")!,
      keyId: headers.get("X-GP-Key-Id")!,
      tenantId: headers.get("X-GP-Tenant-Id")!,
      relayId: headers.get("X-Relay-ID")!,
    });
    return new Response(bytes, {
      status: options.status ?? 200,
      headers: {
        "content-type": "application/json",
        ...(options.signed === false ? {} : { "X-GP-Response-Signature": signature }),
      },
    });
  }) as typeof fetch;
}

describe("GP shared-key read-only protocol v2", () => {
  it("uses the exact production portfolio path, current Unix seconds and sig= header", async () => {
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "portfolio-test-read-key");
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "legacy-hmac");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-10-12T14:00:00Z"));
    const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const portfolioPath = "/api/relay/portfolio";
      expect(String(url)).toBe(`https://gpcybersecurity.com${portfolioPath}`);
      expect(init?.method).toBe("GET");
      expect(init?.redirect).toBe("manual");
      const headers = new Headers(init?.headers);
      const timestamp = String(Math.floor(Date.now() / 1000));
      expect(headers.get("X-GP-Timestamp")).toBe(timestamp);
      expect(headers.get("X-GP-Signature")).toBe(
        `sig=${gpLegacyRequestSignature("portfolio-test-read-key", portfolioPath, timestamp)}`,
      );
      return new Response('{"success":true}', { headers: { "content-type": "application/json" } });
    });
    expect(await readGpService("portfolio", fetcher as typeof fetch)).toMatchObject({ ok: true, status: 200 });
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it.each([undefined, "", " "])("never substitutes other credentials for missing read key %s", async key => {
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", key);
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "legacy-hmac");
    vi.stubEnv("KOJIE_API_KEY", "unrelated-app-key");
    vi.stubEnv("RELAY_OPERATOR_KEY", "unrelated-operator-key");
    vi.stubEnv("GP_RELAY_JWT_SECRET", "unrelated-fleet-key");
    vi.stubEnv("GP_RELAY_EVIDENCE_SECRET", "unrelated-evidence-key");
    const fetcher = vi.fn();
    expect(isGpReadSigningKeyConfigured()).toBe(false);
    expect(await readGpService("portfolio", fetcher)).toMatchObject({
      ok: false, status: 503, body: { origin: "configuration" },
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("all-in-one offline mode does not contact GP or try alternate credentials", async () => {
    configured();
    vi.stubEnv("NODE_ROLE", "hub"); vi.stubEnv("GP_HUB_PROFILE", "all-in-one");
    vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "offline");
    const fetcher = vi.fn();
    const r = await readGpService("security-overview", fetcher);
    expect(r.ok).toBe(false);
    expect(r.body).toMatchObject({ error: "gp_relay_offline_local_mode", readOnly: true });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("all-in-one rejects stale signed intelligence, but accepts a fresh signed advisory snapshot", async () => {
    configured(); vi.stubEnv("NODE_ROLE", "hub"); vi.stubEnv("GP_HUB_PROFILE", "all-in-one");
    vi.stubEnv("GP_HUB_INTELLIGENCE_MODE", "opportunistic");
    const stale = await readGpService("security-overview", successfulFetch());
    expect(stale.ok).toBe(false);
    expect(stale.body).toMatchObject({ error: "gp_relay_stale_intelligence" });
    const body = JSON.stringify({ contractVersion: GP_READ_CONTRACT_VERSION,
      service: "security-overview", tenantId: "kojie.works", generatedAt: new Date().toISOString(),
      readOnly: true, data: { status: "advisory" } });
    const fresh = await readGpService("security-overview", successfulFetch({ body }));
    expect(fresh.ok).toBe(true);
  });
  it("matches fixed request and response HMAC vectors", () => {
    expect(gpReadRequestSignature({
      key: "test-secret",
      path: vectorPath,
      timestamp: "1700000000",
      nonce: fixedNonce,
      keyId: "kojie-relay-read",
      tenantId: "kojie.works",
      relayId: "relay-1",
    })).toBe("11061e0d80fe455aa10e0b82867e023772100bedcd13565a43f77dd38e4cb1ca");
    expect(gpReadResponseSignature({
      key: "test-secret",
      status: 200,
      path: vectorPath,
      rawResponseBytes: new TextEncoder().encode('{"ok":true}'),
      requestTimestamp: "1700000000",
      requestNonce: fixedNonce,
      keyId: "kojie-relay-read",
      tenantId: "kojie.works",
      relayId: "relay-1",
    })).toBe("4a3737bb6a98947acee338b8bec7b40e226ca6926d655d1bc3ffd78ab21f12c8");
    expect(gpLegacyRequestSignature("test-secret", legacyPath, "1700000000"))
      .toBe("36923083c6333d5ed468bc6321669780aca61e5303699b6c1184709aa4c94ed3");
  });

  it("uses only the fixed HTTPS URL, GET, signed v2 headers, and no redirects", async () => {
    configured();
    const fetcher = vi.fn(successfulFetch());
    const result = await readGpService("security-overview", fetcher);
    expect(result.ok).toBe(true);
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(`https://gpcybersecurity.com${path}`);
    expect(init?.method).toBe("GET");
    expect(init?.redirect).toBe("manual");
    const headers = new Headers(init?.headers);
    expect(headers.get("X-GP-Protocol")).toBe(GP_READ_CONTRACT_VERSION);
    expect(headers.get("X-GP-Signature")).toMatch(/^[a-f0-9]{64}$/);
    expect(headers.get("Authorization")).toBeNull();
    expect(headers.get("Accept")).toBe("application/json");
  });

  it("defaults to the original legacy HMAC contract for existing endpoints without requiring a relay ID", async () => {
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "test-secret");
    vi.stubEnv("GP_RELAY_ID", "");
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "");
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response(JSON.stringify({ legacy: true }), {
        headers: { "content-type": "application/json" },
      });
    }) as typeof fetch;
    const result = await readGpService("manifest", fetcher);
    expect(result).toEqual({ ok: true, status: 200, body: { legacy: true } });
    expect(capturedUrl).toBe(`https://gpcybersecurity.com${legacyPath}`);
    expect(capturedInit?.method).toBe("GET");
    expect(capturedInit?.redirect).toBe("manual");
    const headers = new Headers(capturedInit?.headers);
    expect(headers.get("X-GP-Timestamp")).toMatch(/^\d+$/);
    expect(headers.get("X-GP-Signature")).toBe(
      `sig=${gpLegacyRequestSignature("test-secret", legacyPath, headers.get("X-GP-Timestamp")!)}`,
    );
    expect(headers.get("X-Relay-ID")).toBe("");
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("X-GP-Nonce")).toBeNull();
    expect(headers.get("X-GP-Response-Signature")).toBeNull();
    expect(headers.get("X-GP-Protocol")).toBeNull();
    expect(headers.get("X-GP-Tenant-Id")).toBeNull();
    expect(await readGpService("manifest", (async () => new Response("not json", {
      headers: { "content-type": "application/json" },
    })) as typeof fetch)).toMatchObject({ ok: false, status: 502 });
  });

  it("uses the dedicated read signing key as primary and never falls back when explicitly empty", async () => {
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "legacy-hmac");
    vi.stubEnv("KOJIE_API_KEY", "unrelated-kojie-key");
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "gp-read-key");
    vi.stubEnv("GP_RELAY_ID", "");
    let capturedInit: RequestInit | undefined;
    const fetcher = (async (_url: string | URL | Request, init?: RequestInit) => {
      capturedInit = init;
      return new Response('{"legacy":true}', { headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    expect((await readGpService("manifest", fetcher)).ok).toBe(true);
    const headers = new Headers(capturedInit?.headers);
    expect(headers.get("X-GP-Signature")).toBe(
      `sig=${gpLegacyRequestSignature("gp-read-key", legacyPath, headers.get("X-GP-Timestamp")!)}`,
    );

    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "");
    const noFallbackFetcher = vi.fn();
    expect(await readGpService("manifest", noFallbackFetcher)).toMatchObject({
      ok: false,
      status: 503,
      body: { origin: "configuration" },
    });
    expect(noFallbackFetcher).not.toHaveBeenCalled();
  });

  it("keeps legacy services on their legacy path when v2 expansion is enabled", async () => {
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "gp-readonly-v2");
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "test-secret");
    vi.stubEnv("GP_RELAY_ID", "");
    let capturedUrl = "";
    let capturedInit: RequestInit | undefined;
    const fetcher = (async (url: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedInit = init;
      return new Response('{"legacy":true}', { headers: { "content-type": "application/json" } });
    }) as typeof fetch;
    expect((await readGpService("manifest", fetcher)).ok).toBe(true);
    expect(capturedUrl).toBe(`https://gpcybersecurity.com${legacyPath}`);
    const headers = new Headers(capturedInit?.headers);
    expect(headers.get("X-GP-Signature")).toBe(
      `sig=${gpLegacyRequestSignature("test-secret", legacyPath, headers.get("X-GP-Timestamp")!)}`,
    );
    expect(headers.get("X-GP-Protocol")).toBeNull();
  });

  it("rejects unknown runtime service values before any fetch", async () => {
    const fetcher = vi.fn();
    expect(await readGpService("attacker-controlled/path" as GpReadService, fetcher)).toMatchObject({
      ok: false,
      status: 503,
      body: { origin: "configuration", endpoint: "unknown" },
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects legacy null, array, error, and success:false JSON as unhealthy responses", async () => {
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "test-secret");
    vi.stubEnv("GP_RELAY_ID", "");
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "legacy-hmac");
    for (const body of ["null", "[]", '{"error":"private"}', '{"success":false}']) {
      const fetcher = (async () => new Response(body, {
        headers: { "content-type": "application/json" },
      })) as typeof fetch;
      const result = await readGpService("manifest", fetcher);
      expect(result).toMatchObject({
        ok: false,
        status: 502,
        body: { error: "gp_relay_protocol_error" },
      });
      expect(JSON.stringify(result)).not.toContain("private");
    }
  });

  it("blocks newly proposed paths under the legacy default", async () => {
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "test-secret");
    vi.stubEnv("GP_RELAY_ID", "relay-1");
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "");
    const fetcher = vi.fn();
    expect(await readGpService("security-overview", fetcher)).toMatchObject({
      ok: false,
      status: 503,
      body: { origin: "configuration", error: "gp_relay_receiver_upgrade_required" },
    });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("fails configuration before outbound fetch when key or relay id is missing", async () => {
    vi.stubEnv("GP_RELAY_READ_PROTOCOL", "gp-readonly-v2");
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "");
    vi.stubEnv("GP_RELAY_ID", "relay-1");
    const fetcher = vi.fn();
    const result = await readGpService("security-overview", fetcher);
    expect(result).toMatchObject({ ok: false, status: 503, body: { origin: "configuration" } });
    vi.stubEnv("GP_RELAY_READ_SIGNING_KEY", "test-secret");
    vi.stubEnv("GP_RELAY_ID", "");
    expect(await readGpService("security-overview", fetcher))
      .toMatchObject({ ok: false, status: 503, body: { origin: "configuration" } });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("rejects unsigned, malformed and oversized responses without echoing their bodies", async () => {
    configured();
    const unsigned = await readGpService("security-overview", successfulFetch({ signed: false, body: "private" }));
    expect(unsigned).toMatchObject({ ok: false, status: 502 });
    expect(JSON.stringify(unsigned)).not.toContain("private");

    const malformed = await readGpService("security-overview", successfulFetch({ body: "not json" }));
    expect(malformed).toMatchObject({ ok: false, status: 502 });

    const largeBytes = new Uint8Array(1024 * 1024 + 1);
    const oversizedFetcher = (async () => new Response(largeBytes)) as typeof fetch;
    expect(await readGpService("security-overview", oversizedFetcher)).toMatchObject({
      ok: false,
      status: 502,
      body: { error: "gp_relay_response_too_large" },
    });
  });

  it("rejects a valid signature for the wrong service or tenant", async () => {
    configured();
    const wrongService = JSON.stringify({
      contractVersion: GP_READ_CONTRACT_VERSION,
      service: "portfolio",
      tenantId: "kojie.works",
      generatedAt: "2026-01-01T00:00:00.000Z",
      readOnly: true,
      data: {},
    });
    expect(await readGpService("security-overview", successfulFetch({ body: wrongService })))
      .toMatchObject({ ok: false, status: 502 });
    const wrongTenant = JSON.stringify({
      contractVersion: GP_READ_CONTRACT_VERSION,
      service: "security-overview",
      tenantId: "another.tenant",
      generatedAt: "2026-01-01T00:00:00.000Z",
      readOnly: true,
      data: {},
    });
    expect(await readGpService("security-overview", successfulFetch({ body: wrongTenant })))
      .toMatchObject({ ok: false, status: 502 });
  });

  it("preserves only sanitized selected upstream statuses and maps other failures safely", async () => {
    configured();
    for (const status of [401, 403, 404, 501]) {
      const result = await readGpService("security-overview", successfulFetch({ status }));
      expect(result).toMatchObject({
        ok: false,
        status,
        body: { origin: "upstream", upstreamStatus: status, readOnly: true },
      });
      expect(JSON.stringify(result)).not.toContain("test-secret");
    }
    expect(await readGpService("security-overview", (async () => { throw new Error("secret detail"); }) as typeof fetch))
      .toMatchObject({ ok: false, status: 502, body: { error: "gp_relay_unreachable" } });
  });

  it("times out outbound operations with a sanitized 504", async () => {
    configured();
    vi.useFakeTimers();
    const fetcher = (async () => new Promise<Response>(() => {})) as typeof fetch;
    const pending = readGpService("security-overview", fetcher);
    await vi.advanceTimersByTimeAsync(10_001);
    await expect(pending).resolves.toMatchObject({
      ok: false,
      status: 504,
      body: { error: "gp_relay_timeout", origin: "upstream" },
    });

    vi.useRealTimers();
    vi.useFakeTimers();
    const stalledBodyFetch = (async () => new Response(new ReadableStream({
      pull() {
        return new Promise<void>(() => {});
      },
    }), { headers: { "content-type": "application/json" } })) as typeof fetch;
    const bodyPending = readGpService("security-overview", stalledBodyFetch);
    await vi.advanceTimersByTimeAsync(10_001);
    await expect(bodyPending).resolves.toMatchObject({ ok: false, status: 504 });
  });

  it("does not follow redirects", async () => {
    configured();
    const redirectFetch = (async () => new Response(null, {
      status: 302,
      headers: { location: "https://attacker.invalid/collect" },
    })) as typeof fetch;
    expect(await readGpService("security-overview", redirectFetch))
      .toMatchObject({ ok: false, status: 502, body: { error: "gp_relay_protocol_error" } });
  });
});