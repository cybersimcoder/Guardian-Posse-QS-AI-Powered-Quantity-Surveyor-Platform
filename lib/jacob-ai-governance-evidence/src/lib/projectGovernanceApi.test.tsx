import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/lib/api", () => ({
  getApiBase: () => "/prefix",
  apiHeaders: () => ({ "Content-Type": "application/json", Authorization: "Bearer fixture-session" }),
}));
vi.mock("@/lib/auth", () => ({ getToken: () => null, decodeTokenPayload: () => null }));
import { captureFile, describeError, multipartHeaders, registerProject, reviewAsset } from "./projectGovernanceApi";

const detail = { schema: "gp-project-file-governance/v1", asset: { id: "a1" }, versions: [], events: [], integrity: "consistent", limitations: [] };
const ok = () => new Response(JSON.stringify(detail), { status: 200, headers: { "content-type": "application/json" } });
afterEach(() => vi.unstubAllGlobals());

describe("project file governance api wrapper", () => {
  it("strips JSON content type for multipart but keeps auth", () => {
    expect(multipartHeaders()).toEqual({ Authorization: "Bearer fixture-session" });
  });
  it("posts multipart with prefix, auth, authorized flag and no owner field", async () => {
    const f = vi.fn().mockResolvedValue(ok()); vi.stubGlobal("fetch", f);
    await captureFile(new File(["abc"], "a.txt"), { projectId: "p1" });
    const [url, init] = f.mock.calls[0];
    expect(String(url)).toBe("/prefix/api/project-file-governance/files");
    const h = new Headers(init.headers);
    expect(h.get("content-type")).toBeNull();
    expect(h.get("authorization")).toBe("Bearer fixture-session");
    const body = init.body as FormData;
    expect(body.get("authorized")).toBe("true");
    expect(body.get("projectId")).toBe("p1");
    expect(body.has("owner")).toBe(false);
  });
  it("rejects files over 10 MiB before any network call", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    const big = new File([new Uint8Array(10 * 1024 * 1024 + 1)], "big.bin");
    await expect(captureFile(big, {})).rejects.toThrow(/10 MiB/);
    expect(f).not.toHaveBeenCalled();
  });
  it("sends review against explicit version with attestation", async () => {
    const f = vi.fn().mockResolvedValue(ok()); vi.stubGlobal("fetch", f);
    await reviewAsset("a1", "v2", "reviewed");
    expect(JSON.parse(f.mock.calls[0][1].body)).toEqual({ versionId: "v2", decision: "reviewed", attestation: true });
  });
  it("registers with JSON body and surfaces 409 as stale", async () => {
    const f = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "stale version" }), { status: 409, headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", f);
    const err = await registerProject({ title: "t", purpose: "p" }).catch(e => e);
    expect(describeError(err)).toMatch(/409/);
  });
});
