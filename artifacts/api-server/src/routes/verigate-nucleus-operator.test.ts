/** Genuine test API-session signatures; no real identity/human approval is claimed. */
import { beforeAll, afterAll, describe, it, expect, vi } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";

let createRouter: typeof import("./verigate-nucleus-operator.js").createNucleusVeriGateOperatorRouter;
let token: typeof import("../middleware/security.js").generateToken;
const saved = process.env.SESSION_SECRET;
beforeAll(async () => {
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  ({ createNucleusVeriGateOperatorRouter: createRouter } = await import("./verigate-nucleus-operator.js"));
  ({ generateToken: token } = await import("../middleware/security.js"));
});
afterAll(() => {
  if (saved === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = saved;
});
async function invoke(router: any, route: string, bearer?: string, body: unknown = {}, id = randomUUID()) {
  const req: any = {
    method: "POST", params: { id }, body, path: route,
    headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), "x-user-email": "operator@example.invalid" },
    socket: { remoteAddress: "127.0.0.1" }, ip: "127.0.0.1",
  };
  let code = 200, value: unknown, ended = false;
  const res: any = {
    setHeader: vi.fn(), status: (n: number) => { code = n; return res; },
    json: (v: unknown) => { value = v; ended = true; return res; },
  };
  for (const layer of router.stack) {
    if (ended) break;
    if (!layer.route) {
      let next = false;
      await layer.handle(req, res, () => { next = true; });
      if (!next) break;
    } else if (layer.route.path === route && layer.route.methods.post) {
      await layer.route.stack[0].handle(req, res); break;
    }
  }
  return { code, value, headers: res.setHeader };
}
function fixture() {
  const source = { retained: vi.fn(), enqueue: vi.fn(), deliver: vi.fn() };
  const broker = { verifiedTransferEvidence: vi.fn() }, intake = vi.fn();
  const router = createRouter({
    source: source as any, broker, intake: intake as any,
    enrollment: { body: { requester: "operator@example.invalid" } } as any,
  });
  return { router, source, broker, intake };
}
describe("optional operator router preserves authentication and hash-only responses", () => {
  it("denies anonymous, forged header, non-admin and wrong-owner admins before touching any store", async () => {
    const f = fixture();
    for (const [bearer, status] of [
      [undefined, 401], ["forged", 401],
      [token("operator@example.invalid", false), 403],
      [token("different-owner@example.invalid", true), 403],
    ] as const) {
      for (const route of ["/jobs/:id/transfer-review", "/jobs/:id/enqueue", "/jobs/:id/deliver"])
        expect((await invoke(f.router, route, bearer)).code).toBe(status);
    }
    expect(f.broker.verifiedTransferEvidence).not.toHaveBeenCalled();
    expect(f.source.retained).not.toHaveBeenCalled();
    expect(f.source.enqueue).not.toHaveBeenCalled();
    expect(f.source.deliver).not.toHaveBeenCalled();
  });
  it("rejects caller-supplied authority, enrollment, envelope and target fields", async () => {
    const f = fixture(), bearer = token("operator@example.invalid", true);
    for (const body of [{ approved: true }, { owner: "other" }, { receiverEndpoint: "https://other.invalid/" }, { envelope: {} }])
      expect((await invoke(f.router, "/jobs/:id/enqueue", bearer, body)).code).toBe(400);
    expect(f.broker.verifiedTransferEvidence).not.toHaveBeenCalled();
  });
  it("returns only digests after server-owned enqueue and retries the retained delivery only", async () => {
    const f = fixture(), id = randomUUID(), bearer = token("operator@example.invalid", true);
    const envelope = { body: { evidence: { job: { id }, receipt: { encodedBase64: "PRIVATE" } } } };
    f.broker.verifiedTransferEvidence.mockResolvedValue({ private: "TEST" });
    f.source.enqueue.mockResolvedValue(envelope);
    const enqueued = await invoke(f.router, "/jobs/:id/enqueue", bearer, {}, id);
    expect(enqueued.code).toBe(202);
    expect(JSON.stringify(enqueued.value)).not.toContain("PRIVATE");
    expect(JSON.stringify(enqueued.value)).not.toContain("encodedBase64");
    f.source.retained.mockReturnValue(envelope);
    f.source.deliver.mockResolvedValue({ status: "LOCAL_COMPLETE_ACKNOWLEDGEMENT_PENDING", executionRetryAllowed: false });
    const delivered = await invoke(f.router, "/jobs/:id/deliver", bearer, {}, id);
    expect(delivered.value).toMatchObject({ executionRetryAllowed: false });
    expect(f.source.deliver).toHaveBeenCalledWith(envelope);
    expect(f.broker.verifiedTransferEvidence).toHaveBeenCalledTimes(1);
  });
});
