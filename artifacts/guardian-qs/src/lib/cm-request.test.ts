import { beforeEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { cmSuccessNotification, sendCmRequest } from "./cm-request";

const url = "/api-server/api/projects/7/cm/repositories";
const init = { method: "POST" as const, body: '{"name":"private-fixture","kind":"software"}' };
const actor = { identity: "clerk:fixture-user", actor: "fixture@example.test", epoch: 1 };
const crypto = webcrypto as unknown as Crypto;
const stored = () => Array.from({ length: sessionStorage.length }, (_, i) => sessionStorage.getItem(sessionStorage.key(i)!)!).join("");
function setup() {
  let current: typeof actor | null = { ...actor };
  const fetch = vi.fn<typeof globalThis.fetch>().mockImplementation(async (_url, request) =>
    Response.json({ id: 1 }, { headers: { "X-CM-Operation-Id": new Headers(request?.headers).get("Idempotency-Key")! } }));
  const deps = { session: () => current, token: vi.fn(async (): Promise<string | null> => "fixture-token"), storage: sessionStorage, fetch, crypto };
  return { deps, fetch, setSession: (value: typeof current) => { current = value; } };
}
beforeEach(() => { sessionStorage.clear(); vi.restoreAllMocks(); });

describe("retained CM client operations", () => {
  it.each(["recorded", "terminal_unconfirmed", "missing", "wrong-id", "wrong-receipt", "unsafe-receipt", "wrong-status"])(
    "keeps the business commit separate from %s attempt acknowledgement", async kind => {
      const { deps, fetch } = setup();
      const attemptId = "12345678-1234-4234-8234-123456789abc";
      fetch.mockImplementationOnce(async (_, request) => {
        const headers = {
          "X-CM-Operation-Id": new Headers(request?.headers).get("Idempotency-Key")!,
          "X-CM-Attempt-Id": kind === "wrong-id" ? "22345678-1234-4234-8234-123456789abc" : attemptId,
          "X-CM-Attempt-Capture": kind === "wrong-status" ? "terminal_unconfirmed" : "recorded",
          "X-CM-Attempt-Receipt-Id": kind === "wrong-receipt" ? "20" : "19",
        };
        return Response.json({ id: 1, ...(kind === "missing" ? {} : { cmAttemptCapture: {
          attemptId, status: kind === "terminal_unconfirmed" ? kind : "recorded",
          receiptId: kind === "unsafe-receipt" ? "19" : 19,
        } }) }, { headers });
      });
      const result = await sendCmRequest(url, init, deps);
      expect(result.reconciled).toBe(false);
      expect(result.cleanupWarning).toBe(false);
      expect(sessionStorage.length).toBe(0);
      expect(fetch).toHaveBeenCalledTimes(1);
      if (kind === "recorded") expect(result.attemptCaptureWarning).toBeNull();
      else expect(result.attemptCaptureWarning).toContain("Do not repeat the business action");
      if (kind === "wrong-id") expect(result.attemptCaptureWarning).not.toContain(attemptId);
    });
  it("does not hide capture or cleanup gaps behind reconciliation or ordinary success", () => {
    const result = { reconciled: true, cleanupWarning: true, attemptCaptureWarning: "Attempt capture unconfirmed." };
    expect(cmSuccessNotification(result, "Created", "Reconciled")).toEqual({
      title: "CM committed; attempt evidence needs review",
      description: "Attempt capture unconfirmed. Local operation-key cleanup also needs review.",
    });
    expect(cmSuccessNotification({ ...result, attemptCaptureWarning: null }, "Created", "Reconciled"))
      .toEqual({ title: "CM committed; local key cleanup needs review" });
    expect(cmSuccessNotification({ ...result, cleanupWarning: false, attemptCaptureWarning: null }, "Created", "Reconciled"))
      .toEqual({ title: "Reconciled" });
  });
  it("retains an ID before dispatch and never stores body values, actor or token", async () => {
    const { deps, fetch } = setup();
    fetch.mockImplementationOnce(async (_, r) => {
      const id = new Headers(r?.headers).get("Idempotency-Key")!;
      expect(stored()).toContain(id);
      for (const value of ["private-fixture", "fixture-token", actor.actor, actor.identity]) expect(stored()).not.toContain(value);
      expect(r?.credentials).toBe("same-origin");
      return Response.json({ id: 1 }, { headers: { "X-CM-Operation-Id": id } });
    });
    expect(await sendCmRequest(url, init, deps)).toEqual({ reconciled: false, cleanupWarning: false,
      attemptCaptureWarning: expect.stringContaining("acknowledgement is missing") });
    expect(sessionStorage.length).toBe(0);
  });
  it("uses a distinct ID for a new acknowledged identical operation", async () => {
    const { deps, fetch } = setup();
    await sendCmRequest(url, init, deps); await sendCmRequest(url, init, deps);
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get("Idempotency-Key"))
      .not.toBe(new Headers(fetch.mock.calls[1][1]?.headers).get("Idempotency-Key"));
  });
  it("reuses a retained ID after module reload and recognizes a committed operation", async () => {
    const { deps, fetch } = setup();
    fetch.mockRejectedValueOnce(new TypeError("lost fixture reply"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("unconfirmed");
    const id = new Headers(fetch.mock.calls[0][1]?.headers).get("Idempotency-Key")!;
    fetch.mockResolvedValueOnce(Response.json({ error: "cm_operation_already_committed", operationId: id, receiptId: 42 },
      { status: 409, headers: { "X-CM-Operation-Id": id } }));
    vi.resetModules();
    const reloaded = (await import("./cm-request")).sendCmRequest;
    expect(await reloaded(url, init, deps)).toEqual({ reconciled: true, cleanupWarning: false,
      attemptCaptureWarning: expect.stringContaining("acknowledgement is missing") });
    expect(new Headers(fetch.mock.calls[1][1]?.headers).get("Idempotency-Key")).toBe(id);
    expect(sessionStorage.length).toBe(0);
  });
  it("blocks changed inputs after an uncertain response without dispatching them", async () => {
    const { deps, fetch } = setup(); fetch.mockRejectedValueOnce(new Error("lost"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow();
    await expect(sendCmRequest(url, { ...init, body: '{"name":"changed"}' }, deps)).rejects.toThrow("unchanged inputs");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("matches reordered JSON keys and permits token refresh for the same actor", async () => {
    const { deps, fetch } = setup(); fetch.mockRejectedValueOnce(new Error("lost"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow();
    deps.token.mockResolvedValueOnce("refreshed-fixture-token");
    await sendCmRequest(url, { ...init, body: '{"kind":"software","name":"private-fixture"}' }, deps);
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get("Idempotency-Key"))
      .toBe(new Headers(fetch.mock.calls[1][1]?.headers).get("Idempotency-Key"));
  });
  it("isolates different project/target operations", async () => {
    const { deps, fetch } = setup(); fetch.mockRejectedValueOnce(new Error("lost"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow();
    await sendCmRequest(url.replace("/7/", "/8/"), init, deps);
    expect(sessionStorage.length).toBe(1);
  });
  it("does not adopt another account's retained operation", async () => {
    const { deps, fetch, setSession } = setup(); fetch.mockRejectedValueOnce(new Error("lost"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow();
    setSession({ ...actor, identity: "platform:fixture-user" });
    await sendCmRequest(url, init, deps);
    expect(sessionStorage.length).toBe(1);
  });
  it("blocks changed server-actor binding for the same account", async () => {
    const { deps, fetch, setSession } = setup(); fetch.mockRejectedValueOnce(new Error("lost"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow();
    setSession({ ...actor, actor: "changed@example.test" });
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("storage");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("denies an absent account before token lookup or dispatch", async () => {
    const { deps, fetch, setSession } = setup(); setSession(null);
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("verified");
    expect(deps.token).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled();
  });
  it("fails before sending when Web Crypto is unavailable", async () => {
    const { deps, fetch } = setup();
    await expect(sendCmRequest(url, init, { ...deps, crypto: {} as Crypto })).rejects.toThrow("secure context");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("rejects account changes while obtaining a token", async () => {
    const { deps, fetch, setSession } = setup();
    deps.token.mockImplementationOnce(async () => { setSession(null); return "fixture-token"; });
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("changed");
    expect(fetch).not.toHaveBeenCalled(); expect(sessionStorage.length).toBe(0);
  });
  it("retains the key when the session changes during a dispatched request", async () => {
    const { deps, fetch, setSession } = setup();
    fetch.mockImplementationOnce(async (_, r) => {
      setSession({ ...actor, epoch: 2 });
      return Response.json({}, { headers: { "X-CM-Operation-Id": new Headers(r?.headers).get("Idempotency-Key")! } });
    });
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("changed");
    expect(sessionStorage.length).toBe(1);
  });
  it("does not persist or dispatch a new operation without a token", async () => {
    const { deps, fetch } = setup(); deps.token.mockResolvedValueOnce(null);
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("Nothing sent");
    expect(fetch).not.toHaveBeenCalled(); expect(sessionStorage.length).toBe(0);
  });
  it("fails before dispatch when storage cannot write", async () => {
    const { deps, fetch } = setup();
    vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => { throw new Error("quota"); });
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("Nothing sent");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("fails before dispatch on a lost storage write", async () => {
    const { deps, fetch } = setup(); vi.spyOn(Storage.prototype, "setItem").mockImplementationOnce(() => {});
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("Nothing sent");
    expect(fetch).not.toHaveBeenCalled();
  });
  it("refuses corrupt retained state instead of replacing it", async () => {
    const { deps, fetch } = setup(); fetch.mockRejectedValueOnce(new Error("lost"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow();
    sessionStorage.setItem(sessionStorage.key(0)!, "{}");
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("storage");
    expect(stored()).toBe("{}"); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it.each([500, 503, 429, 409])("retains uncertain/review HTTP %s outcomes", async status => {
    const { deps, fetch } = setup(); fetch.mockResolvedValueOnce(Response.json({ error: "fixture_failure" }, { status }));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("requires review");
    expect(sessionStorage.length).toBe(1);
  });
  it.each([null, "not-an-object"])("retains malformed acknowledgement %s", async value => {
    const { deps, fetch } = setup(); fetch.mockResolvedValueOnce(Response.json(value));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("unconfirmed");
    expect(sessionStorage.length).toBe(1);
  });
  it("retains a successful status with an unbound operation header", async () => {
    const { deps, fetch } = setup(); fetch.mockResolvedValueOnce(Response.json({ id: 1 }));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("requires review");
    expect(sessionStorage.length).toBe(1);
  });
  it("requires positive receipt evidence and matching operation for a 409", async () => {
    const { deps, fetch } = setup();
    fetch.mockImplementationOnce(async (_, r) => {
      const id = new Headers(r?.headers).get("Idempotency-Key")!;
      return Response.json({ error: "cm_operation_already_committed", operationId: id, receiptId: null },
        { status: 409, headers: { "X-CM-Operation-Id": id } });
    });
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("requires review");
    expect(sessionStorage.length).toBe(1);
  });
  it("retires a fresh validation rejection so corrected inputs can be submitted", async () => {
    const { deps, fetch } = setup(); fetch.mockResolvedValueOnce(Response.json({ error: "invalid_body" }, { status: 400 }));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("request rejected");
    expect(sessionStorage.length).toBe(0);
    await sendCmRequest(url, { ...init, body: '{"name":"corrected"}' }, deps);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("does not let a later denial erase an earlier unconfirmed operation", async () => {
    const { deps, fetch } = setup(); fetch.mockRejectedValueOnce(new Error("lost"));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow();
    fetch.mockResolvedValueOnce(Response.json({ error: "denied" }, { status: 403 }));
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("requires review");
    await expect(sendCmRequest(url, { ...init, body: "{}" }, deps)).rejects.toThrow("unchanged inputs");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("reports cleanup failure after a known fresh rejection without claiming an unknown server outcome", async () => {
    const { deps, fetch } = setup();
    fetch.mockResolvedValueOnce(Response.json({ error: "invalid_body" }, { status: 400 }));
    vi.spyOn(Storage.prototype, "removeItem").mockImplementationOnce(() => { throw new Error("storage unavailable"); });
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("Local key cleanup failed");
    expect(sessionStorage.length).toBe(1);
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("does not relabel acknowledged success when cleanup fails", async () => {
    const { deps } = setup();
    vi.spyOn(Storage.prototype, "removeItem").mockImplementationOnce(() => { throw new Error("unavailable"); });
    expect(await sendCmRequest(url, init, deps)).toEqual({ reconciled: false, cleanupWarning: true,
      attemptCaptureWarning: expect.stringContaining("acknowledgement is missing") });
    expect(sessionStorage.length).toBe(1);
  });
  it("blocks a concurrent duplicate before its token lookup", async () => {
    const { deps, fetch } = setup();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    let admitted!: () => void;
    const started = new Promise<void>(resolve => { admitted = resolve; });
    deps.token.mockImplementationOnce(async () => { admitted(); await gate; return "fixture-token"; });
    const first = sendCmRequest(url, init, deps); await started;
    await expect(sendCmRequest(url, init, deps)).rejects.toThrow("in flight");
    release(); await first; expect(fetch).toHaveBeenCalledTimes(1);
  });
});
