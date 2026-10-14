import { describe, expect, it, vi } from "vitest";
import { witnessNetworkNucleus } from "./networkNucleusWitness.js";
import { nc2Encode } from "../lib/embeddedCodec.js";
import { canonical } from "../lib/guardian-governor.js";
import { createHash } from "node:crypto";
const host = { platform: "darwin", arch: "arm64", node: 24, uid: 501 };
const hash = (input: string | Buffer) => createHash("sha256").update(input).digest("hex");
function fixture() {
  const report = { schema: "gp.hub-pi1.operations-observation.v1", role: "hub", status: "OBSERVATION_ONLY",
    capturedAt: new Date().toISOString(), network: { observation: "OBSERVED", ipv4: "192.168.68.20" },
    nested: [null, { b: "Unicode α", a: [false, 1.25] }] };
  const original = canonical(report);
  const payload = Buffer.from(nc2Encode(original).compressed, "base64");
  const artifact = Buffer.concat([Buffer.from("GPN1"), Buffer.alloc(28), payload]);
  const record = { id: "11111111-1111-4111-8111-111111111111", source: "mac-hub-operations-observation",
    codecProfile: "API-host NC2-LZ77 v2", exactBytesVerified: true, sourceSignature: "NOT_PROVIDED",
    pcmAcceptance: "NOT_ESTABLISHED", observedAt: report.capturedAt,
    inputBytes: Buffer.byteLength(original), codecBytes: payload.length, retainedBytes: payload.length + 32,
    inputSha256: hash(original), compressedSha256: hash(payload), artifactSha256: hash(artifact),
    savedBytes: Buffer.byteLength(original) - payload.length,
    savingsPercent: (1 - payload.length / Buffer.byteLength(original)) * 100 };
  let history = 0;
  const fetchImpl = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    const json = (data: unknown) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
    if (path.endsWith("/local-operator")) return json({ token: "synthetic-token", user: { id: "fixture-owner" }, loginFree: true, scope: "hub-computer-only" });
    if (path.endsWith("/me")) return json({ user: { id: "fixture-owner", active: true }, loginFree: true, scope: "hub-computer-only" });
    if (path.endsWith("/payload")) return new Response(new Uint8Array(payload), { headers: { "Content-Type": "application/octet-stream" } });
    if (path.endsWith(record.id)) return json({ record, report });
    if (init?.method === "POST") return json(record);
    return json({ available: true, records: history++ === 0 ? [] : [record] });
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;
  return { report, record, payload, artifact, fetchImpl, options: { host, fetchImpl,
    readArtifact: async () => artifact, hubUrl: "http://127.0.0.1:8080", confirmReadOnly: true } };
}
describe("installed Mac observation-path witness", () => {
  it("independently restores NC2, requires retained owner readback and exports only hashes/metrics with synthetic disclosure", async () => {
    const f = fixture();
    const result = await witnessNetworkNucleus(f.options);
    expect(result.status).toBe("SYNTHETIC_OBSERVATION_PATH_CHECK");
    expect(result.independentPayloadRestoration).toBe(true);
    expect(result.localEncryptedArtifactHashReadback).toBe(true);
    expect(result.productionReady).toBe(false);
    expect(result.pcmAcceptance).toBe("NOT_ESTABLISHED");
    expect(JSON.stringify(result)).not.toMatch(/synthetic-token|192\.168|fixture-owner|Unicode/);
    for (const [, init] of f.fetchImpl.mock.calls) {
      expect(init.redirect).toBe("error");
      expect(init.credentials).toBe("omit");
      expect(init.signal).toBeInstanceOf(AbortSignal);
    }
  });
  it("rejects cloud/root hosts, missing consent, non-loopback targets and URL credentials before any request", async () => {
    const f = fixture();
    for (const changed of [
      { host: { ...host, platform: "linux" } }, { host: { ...host, uid: 0 } },
      { confirmReadOnly: false }, { hubUrl: "https://example.com" },
      { hubUrl: "http://localhost:8080" }, { hubUrl: "http://user:pass@127.0.0.1:8080" },
      { hubUrl: "http://127.0.0.1:8080/other" },
    ]) await expect(witnessNetworkNucleus({ ...f.options, ...changed })).rejects.toThrow();
    expect(f.fetchImpl).not.toHaveBeenCalled();
  });
  it("rejects login HTML, negative local session claims, unavailable paths and missing retained history", async () => {
    for (const bad of [
      new Response("<html>Sign in</html>", { headers: { "Content-Type": "text/html" } }),
      new Response(JSON.stringify({ token: "fixture", scope: "cloud" }), { headers: { "Content-Type": "application/json" } }),
    ]) {
      const f = fixture(); f.fetchImpl.mockResolvedValueOnce(bad);
      await expect(witnessNetworkNucleus(f.options)).rejects.toThrow();
    }
    const f = fixture();
    f.fetchImpl.mockResolvedValueOnce(new Response(JSON.stringify({ token: "fixture", user: { id: "x" }, loginFree: true, scope: "hub-computer-only" }), { headers: { "Content-Type": "application/json" } }));
    await expect(witnessNetworkNucleus(f.options)).rejects.toThrow("LOCAL_OPERATOR_READBACK_REQUIRED");
    const missing = fixture();
    const originalFetch = missing.fetchImpl;
    missing.options.fetchImpl = vi.fn(async (...args: Parameters<typeof fetch>) => {
      const response = await originalFetch(...args);
      if (originalFetch.mock.calls.length === 5) return new Response(JSON.stringify({ available: true, records: [] }), { headers: { "Content-Type": "application/json" } });
      return response;
    }) as typeof fetch;
    await expect(witnessNetworkNucleus(missing.options)).rejects.toThrow("RETAINED_HISTORY_READBACK_REQUIRED");
  });
  it("rejects corrupted payloads, stale observations and oversized responses without a witnessed result", async () => {
    const corrupt = fixture();
    corrupt.payload[0] ^= 1;
    await expect(witnessNetworkNucleus(corrupt.options)).rejects.toThrow("PAYLOAD_HASH_OR_SIZE_MISMATCH");
    const stale = fixture();
    stale.record.observedAt = "2020-01-01T00:00:00Z";
    await expect(witnessNetworkNucleus(stale.options)).rejects.toThrow("FRESH_NATIVE_OBSERVATION_REQUIRED");
    const large = fixture();
    large.fetchImpl.mockResolvedValueOnce(new Response("x".repeat(196609), { headers: { "Content-Type": "application/json" } }));
    await expect(witnessNetworkNucleus(large.options)).rejects.toThrow("RESPONSE_LIMIT");
  });
  it("rejects altered local ciphertext and false savings metrics rather than promoting a witness", async () => {
    const bad = fixture();
    bad.artifact[32] ^= 1;
    await expect(witnessNetworkNucleus(bad.options)).rejects.toThrow("LOCAL_ARTIFACT_HASH_OR_SIZE_MISMATCH");
    const metrics = fixture();
    metrics.record.savedBytes += 1;
    await expect(witnessNetworkNucleus(metrics.options)).rejects.toThrow("COMPRESSION_METRICS_MISMATCH");
  });
});
