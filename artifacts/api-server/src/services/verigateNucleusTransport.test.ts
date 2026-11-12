/** In-memory transport/handler tests: no network listeners or services. */
import { describe, expect, it, vi } from "vitest";
import { Readable } from "node:stream";
import { createNucleusJsonTransport, PEER_PATHS, peerOrigin } from "./verigateNucleusTransport.js";
import { nucleusPeerHandler, startLocalNucleusPeer } from "./verigateNucleusPeer.js";
import { prepareCanonicalNucleusSource } from "./verigateNucleusComposition.js";

const json = (body: string, status = 200, headers: Record<string, string> = {}) =>
  new Response(body, { status, headers: { "content-type": "application/json", ...headers } });
describe("bounded authenticated peer transport, no actual HTTP", () => {
  it("refuses remote reconstructible transfer before canonical database composition", async () => {
    await expect(prepareCanonicalNucleusSource({
      receiverOrigin: "https://receiver.example", allowLocalArtifactTransfer: true,
    } as Parameters<typeof prepareCanonicalNucleusSource>[0]))
      .rejects.toThrow("separate_remote_custody_approval_required");
  });
  it("requires explicit local custody permission before composing any source", async () => {
    await expect(prepareCanonicalNucleusSource({
      receiverOrigin: "http://127.0.0.1:4321", allowLocalArtifactTransfer: false,
    } as Parameters<typeof prepareCanonicalNucleusSource>[0]))
      .rejects.toThrow("separate_remote_custody_approval_required");
  });
  it("allows exact HTTPS and literal loopback origins only", () => {
    expect(peerOrigin("http://127.0.0.1:4321")).toBe("http://127.0.0.1:4321");
    expect(peerOrigin("https://receiver.example")).toBe("https://receiver.example");
    for (const value of ["http://receiver.example", "https://user:secret@receiver.example",
      "http://localhost:4321", "https://receiver.example/path", "https://receiver.example/?redirect=x"]) {
      expect(() => peerOrigin(value)).toThrow("exact_https_or_loopback_origin_required");
    }
  });
  it("posts only the fixed route, without redirects/cookies or client-provided authority headers", async () => {
    const request = vi.fn(async () => json('{"ok":true}'));
    const post = createNucleusJsonTransport("http://127.0.0.1:4321", request as typeof fetch);
    const signal = new AbortController().signal;
    expect(await post(PEER_PATHS.authority, { signature: "fixture" }, signal)).toEqual({ ok: true });
    expect(request).toHaveBeenCalledWith("http://127.0.0.1:4321/v1/nucleus/expected", expect.objectContaining({
      method: "POST", credentials: "omit", redirect: "error", signal,
    }));
    await expect(post("/other" as any, {}, signal)).rejects.toThrow("peer_route_not_allowed");
  });
  it("rejects login HTML, HTTP errors, duplicate keys, oversized headers and chunked overflow", async () => {
    for (const response of [
      new Response("<html>login</html>", { headers: { "content-type": "text/html" } }),
      json('{"error":"denied"}', 403),
      json('{"receipt":"first","receipt":"second"}'),
      json("{}", 200, { "content-length": "999999" }),
      json(JSON.stringify({ value: "x".repeat(40_000) })),
    ]) {
      const post = createNucleusJsonTransport("http://127.0.0.1:4321", (async () => response) as typeof fetch);
      await expect(post(PEER_PATHS.accept, {}, new AbortController().signal)).rejects.toThrow();
    }
  });
  it("enforces the request bound before invoking a transport", async () => {
    const request = vi.fn(), post = createNucleusJsonTransport("http://127.0.0.1:4321", request);
    await expect(post(PEER_PATHS.accept, { input: "x".repeat(40_000) }, new AbortController().signal))
      .rejects.toThrow("peer_request_size_limit");
    expect(request).not.toHaveBeenCalled();
  });
});

async function invoke(handler: ReturnType<typeof nucleusPeerHandler>, body: string, overrides: object = {}) {
  const req = Object.assign(Readable.from([Buffer.from(body)]), {
    method: "POST", url: PEER_PATHS.authority,
    headers: { "content-type": "application/json" }, ...overrides,
  });
  let text = "", status = 200;
  const res = {
    setHeader: vi.fn(), get statusCode() { return status; }, set statusCode(code: number) { status = code; },
    end: (value: string) => { text = value; },
  };
  await handler(req as any, res as any);
  return { status, body: JSON.parse(text) };
}
describe("role-separated machine peer handlers, no listener", () => {
  it("serves only its configured role and returns verified callback output", async () => {
    const authority = vi.fn(async () => ({ signed: true }));
    const handler = nucleusPeerHandler("authority", { authority });
    expect(await invoke(handler, '{"challenge":"unit"}')).toEqual({ status: 200, body: { signed: true } });
    expect(await invoke(handler, "{}", { url: PEER_PATHS.accept })).toMatchObject({ status: 404 });
    expect(await invoke(handler, "{}", { url: PEER_PATHS.authority + "?scope=other" })).toMatchObject({ status: 404 });
    expect(() => nucleusPeerHandler("receiver", { authority })).toThrow("exact_peer_role_required");
  });
  it("rejects ambient browser/session authority and malformed input before the callback", async () => {
    const authority = vi.fn(async () => ({ signed: true }));
    const handler = nucleusPeerHandler("authority", { authority });
    for (const headers of [
      { "content-type": "application/json", cookie: "session=fixture" },
      { "content-type": "application/json", authorization: "Bearer fixture" },
      { "content-type": "application/json", origin: "https://other.example" },
    ]) expect(await invoke(handler, "{}", { headers })).toMatchObject({ status: 403 });
    expect(await invoke(handler, '{"a":1,"a":2}')).toMatchObject({ status: 409 });
    expect(await invoke(handler, JSON.stringify({ value: "x".repeat(40_000) }))).toMatchObject({ status: 413 });
    expect(authority).not.toHaveBeenCalled();
  });
  it("does not expose canonical internal errors and refuses unapproved listener startup", async () => {
    const handler = nucleusPeerHandler("authority", { authority: async () => { throw Error("private database detail"); } });
    const result = await invoke(handler, "{}");
    expect(result).toEqual({ status: 409, body: { error: "peer_evidence_not_accepted", productionReady: false } });
    await expect(startLocalNucleusPeer(handler, { allowLocalListener: false }))
      .rejects.toThrow("local_acceptance_listener_not_authorized");
  });
});
