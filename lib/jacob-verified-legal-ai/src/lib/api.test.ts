// ─── fetchVerifierHashes — honesty contract for the verifier-integrity surface ──
//
// The /verify page is load-bearing for auditors: when the canonical
// verifier-hashes surface cannot be confirmed, the page must show an explicit
// "treat the bundled verifier as unverified" warning instead of silently
// rendering nothing or a bare error. That honesty rests entirely on
// fetchVerifierHashes throwing a DISTINCT, descriptive message for each failure
// mode (network, non-OK HTTP, invalid JSON, unexpected shape) and only
// returning a payload that passes the strict isValidVerifierHashes shape guard.
//
// These tests pin all four failure modes (each a different message) plus the
// happy path, so a future refactor cannot collapse them back into one opaque
// error without going red here.

import { describe, it, expect, vi, afterEach } from "vitest";
import { fetchVerifierHashes, type VerifierHashes } from "@/lib/api";

// A payload that satisfies isValidVerifierHashes: non-empty format + algorithm
// and at least one verifier with a 64-hex sha256 and numeric byte count.
const VALID_PAYLOAD: VerifierHashes = {
  format: "verified-legal-ai/verifier-hashes",
  formatVersion: "1",
  algorithm: "sha256",
  note: "Canonical hashes of the shipped offline verifiers.",
  verifiers: [
    { file: "verify-bundle.html", sha256: "a".repeat(64), bytes: 12_345 },
    { file: "verify-bundle.mjs", sha256: "b".repeat(64), bytes: 6_789 },
  ],
};

// Build a minimal Response-like stub for the global fetch mock. `jsonImpl`
// controls what res.json() does (resolve a value, or reject to simulate an
// unparseable body).
function fakeResponse(opts: {
  ok: boolean;
  status?: number;
  jsonImpl: () => Promise<unknown>;
}): Response {
  return {
    ok: opts.ok,
    status: opts.status ?? (opts.ok ? 200 : 500),
    json: opts.jsonImpl,
  } as unknown as Response;
}

function stubFetchResolve(res: Response): void {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res));
}

function stubFetchReject(err: unknown): void {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(err));
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("fetchVerifierHashes — success", () => {
  it("returns a payload that passes the strict shape guard", async () => {
    stubFetchResolve(
      fakeResponse({ ok: true, jsonImpl: () => Promise.resolve(VALID_PAYLOAD) }),
    );

    const result = await fetchVerifierHashes();
    // Round-trips the exact valid payload — proving isValidVerifierHashes
    // accepts a well-formed surface (format + algorithm + 64-hex sha256 rows).
    expect(result).toEqual(VALID_PAYLOAD);
    expect(result.verifiers).toHaveLength(2);
    expect(result.verifiers[0].sha256).toMatch(/^[0-9a-f]{64}$/i);
  });
});

describe("fetchVerifierHashes — distinct failure messages per mode", () => {
  it("network/connection failure: surfaces an unreachable message", async () => {
    stubFetchReject(new TypeError("Failed to fetch"));
    await expect(fetchVerifierHashes()).rejects.toThrow(
      /could not reach the canonical verifier-hashes surface/i,
    );
  });

  it("non-OK HTTP: surfaces the status code", async () => {
    stubFetchResolve(
      fakeResponse({
        ok: false,
        status: 503,
        // No parseable error body → falls back to the generic HTTP message.
        jsonImpl: () => Promise.reject(new Error("no body")),
      }),
    );
    await expect(fetchVerifierHashes()).rejects.toThrow(
      /verifier-hashes surface returned an error \(HTTP 503\)/i,
    );
  });

  it("non-OK HTTP: prefers a structured { error } body when present", async () => {
    stubFetchResolve(
      fakeResponse({
        ok: false,
        status: 500,
        jsonImpl: () => Promise.resolve({ error: "hashes temporarily disabled" }),
      }),
    );
    await expect(fetchVerifierHashes()).rejects.toThrow(
      /hashes temporarily disabled/i,
    );
  });

  it("invalid JSON: surfaces a not-valid-JSON message", async () => {
    stubFetchResolve(
      fakeResponse({
        ok: true,
        jsonImpl: () => Promise.reject(new SyntaxError("Unexpected token < in JSON")),
      }),
    );
    await expect(fetchVerifierHashes()).rejects.toThrow(
      /returned a response that is not valid JSON/i,
    );
  });

  it("unexpected shape (missing verifiers): surfaces a shape message", async () => {
    stubFetchResolve(
      fakeResponse({
        ok: true,
        jsonImpl: () =>
          Promise.resolve({ format: "x", algorithm: "sha256" /* no verifiers */ }),
      }),
    );
    await expect(fetchVerifierHashes()).rejects.toThrow(
      /returned an unexpected shape/i,
    );
  });

  it("unexpected shape (malformed sha256): surfaces a shape message", async () => {
    stubFetchResolve(
      fakeResponse({
        ok: true,
        jsonImpl: () =>
          Promise.resolve({
            format: "x",
            algorithm: "sha256",
            verifiers: [{ file: "verify-bundle.html", sha256: "not-a-hash", bytes: 10 }],
          }),
      }),
    );
    await expect(fetchVerifierHashes()).rejects.toThrow(
      /returned an unexpected shape/i,
    );
  });
});

// Guards the whole point of the honesty surface: each failure mode must throw a
// message DISTINCT from the others, so the page can tell an auditor *why* it
// could not vouch for the verifier rather than collapsing into one opaque error.
describe("fetchVerifierHashes — failure messages are mutually distinct", () => {
  async function messageFor(install: () => void): Promise<string> {
    install();
    try {
      await fetchVerifierHashes();
      throw new Error("expected fetchVerifierHashes to reject");
    } catch (e) {
      return (e as Error).message;
    } finally {
      vi.unstubAllGlobals();
    }
  }

  it("produces four different messages for the four failure modes", async () => {
    const network = await messageFor(() => stubFetchReject(new TypeError("x")));
    const http = await messageFor(() =>
      stubFetchResolve(
        fakeResponse({ ok: false, status: 503, jsonImpl: () => Promise.reject(new Error()) }),
      ),
    );
    const badJson = await messageFor(() =>
      stubFetchResolve(
        fakeResponse({ ok: true, jsonImpl: () => Promise.reject(new SyntaxError()) }),
      ),
    );
    const badShape = await messageFor(() =>
      stubFetchResolve(
        fakeResponse({ ok: true, jsonImpl: () => Promise.resolve({ format: "x", algorithm: "y" }) }),
      ),
    );

    const messages = [network, http, badJson, badShape];
    expect(new Set(messages).size).toBe(4);
  });
});
