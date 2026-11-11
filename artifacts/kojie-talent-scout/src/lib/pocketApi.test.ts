// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

let sess: any = { token: "tok", email: "a@x.test" };
vi.mock("./api", () => ({ API_BASE: "/api/" }));
vi.mock("./auth", () => ({ getSession: () => sess, authHeaders: () => (sess ? { Authorization: `Bearer ${sess.token}` } : {}) }));
vi.mock("./recruitingApi", () => ({ getRecruitingSessionId: () => "sid-1" }));
let owner = "o1";
vi.mock("./recruiting-forward-plan", () => ({ ownerKey: () => owner }));
import * as p from "./pocketApi";

const scope = () => p.currentPocketScope(9);
const ok = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status });
const f = vi.fn();
beforeEach(() => { sess = { token: "tok", email: "a@x.test" }; owner = "o1"; f.mockReset(); vi.stubGlobal("fetch", f); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("pocketApi transport", () => {
  it("sends real URLs, headers, bodies", async () => {
    f.mockResolvedValue(ok({ previewToken: "t", preview: {} }));
    await p.previewPocketImport(scope(), " https://app.heypocket.com/app/share/abc ");
    let [u, i] = f.mock.calls[0];
    expect(u).toBe("/api/recruiting/contacts/9/pocket-imports/preview");
    expect(i.credentials).toBe("omit");
    expect(i.headers.Authorization).toBe("Bearer tok");
    expect(i.headers["X-Recruiting-Session"]).toBe("sid-1");
    expect(JSON.parse(i.body)).toEqual({ url: "https://app.heypocket.com/app/share/abc" });
    f.mockResolvedValue(ok({ import: {}, duplicate: false }));
    await p.savePocketImport(scope(), "orig.tok");
    [u, i] = f.mock.calls[1];
    expect(u).toBe("/api/recruiting/contacts/9/pocket-imports");
    expect(JSON.parse(i.body)).toEqual({ previewToken: "orig.tok", confirmCandidate: true });
    f.mockResolvedValue(ok({ deleted: true }));
    await p.deletePocketImport(scope(), 4);
    [u, i] = f.mock.calls[2];
    expect(u).toBe("/api/recruiting/contacts/9/pocket-imports/4"); expect(i.method).toBe("DELETE");
  });
  it("blanks Authorization when signed out", async () => {
    sess = null; f.mockResolvedValue(ok({ imports: [] }));
    await p.listPocketImports(scope());
    expect(f.mock.calls[0][1].headers.Authorization).toBe("");
  });
  it("surfaces detail errors", async () => {
    f.mockResolvedValue(ok({ detail: "Link not shared" }, 422));
    await expect(p.listPocketImports(scope())).rejects.toThrow("Link not shared");
  });
  it("never sends when already aborted or scope differs at start", async () => {
    const c = new AbortController(); c.abort();
    await expect(p.listPocketImports(scope(), c.signal)).rejects.toBeInstanceOf(p.PocketStaleError);
    const s = scope(); sess = { token: "tok", email: "b@x.test" };
    await expect(p.listPocketImports(s)).rejects.toBeInstanceOf(p.PocketStaleError);
    expect(f).not.toHaveBeenCalled();
  });
  it("times out stalled body even if signal ignored; mutation warning avoids rollback claim", async () => {
    vi.useFakeTimers();
    f.mockImplementation(async () => ({ ok: true, status: 200, json: () => new Promise(() => {}) }));
    const r = p.savePocketImport(scope(), "t"); const assertion = expect(r).rejects.toThrow(/may or may not have completed/);
    await vi.advanceTimersByTimeAsync(35_001); await assertion;
    f.mockImplementation(() => new Promise(() => {}));
    const g = p.listPocketImports(scope()); const a2 = expect(g).rejects.toBeInstanceOf(p.PocketTimeoutError);
    await vi.advanceTimersByTimeAsync(35_001); await a2;
  });
  it("discards result when owner or email changes while pending", async () => {
    let res!: (r: Response) => void;
    f.mockImplementation(() => new Promise((r) => { res = r; }));
    const a = p.listPocketImports(scope()); owner = "o2"; res(ok({ imports: [] }));
    await expect(a).rejects.toBeInstanceOf(p.PocketStaleError);
    owner = "o1";
    const b = p.listPocketImports(scope()); sess = { token: "tok", email: "z@x.test" }; res(ok({ imports: [] }));
    await expect(b).rejects.toBeInstanceOf(p.PocketStaleError);
  });
  it("propagates external abort", async () => {
    f.mockImplementation((_u: string, i: RequestInit) => new Promise((_r, rej) => i.signal!.addEventListener("abort", () => rej(new DOMException("x", "AbortError")))));
    const c = new AbortController(); const a = p.listPocketImports(scope(), c.signal); c.abort();
    await expect(a).rejects.toBeInstanceOf(p.PocketStaleError);
  });
});
