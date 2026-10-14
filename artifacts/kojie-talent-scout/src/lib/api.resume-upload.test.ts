import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ token: "owner-a-test", session: "session-a-test" }));
vi.mock("./auth", () => ({ authHeaders: () => auth.token ? { Authorization: `Bearer ${auth.token}` } : {} }));
vi.mock("./recruitingApi", () => ({ getRecruitingSessionId: () => auth.session }));
import { uploadScoutResume } from "./api";

const fetchMock = vi.fn();
beforeEach(() => {
  auth.token = "owner-a-test"; auth.session = "session-a-test";
  fetchMock.mockReset().mockResolvedValue({
    ok: true, json: async () => ({ resume: { id: 1, scoutId: 7 }, contactId: null }),
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

function deferredFile() {
  let resolve!: (buffer: ArrayBuffer) => void;
  const pending = new Promise<ArrayBuffer>(r => { resolve = r; });
  return {
    file: { name: "candidate.txt", type: "text/plain", arrayBuffer: () => pending } as File,
    resolve,
  };
}

describe("resume upload transport scope", () => {
  it("pins original authorization and session while encoding a file", async () => {
    const { file, resolve } = deferredFile();
    const upload = uploadScoutResume(7, file);
    auth.token = "owner-b-test"; auth.session = "session-b-test";
    resolve(new Uint8Array([65, 66, 67]).buffer);
    await upload;
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toContain("recruiting/scouts/7/resume");
    expect(init.credentials).toBe("omit");
    expect(init.headers.Authorization).toBe("Bearer owner-a-test");
    expect(init.headers["X-Recruiting-Session"]).toBe("session-a-test");
    expect(JSON.parse(init.body).content).toBe("QUJD");
  });
  it("does not adopt a newly signed-in bearer when the original session had none", async () => {
    auth.token = "";
    const { file, resolve } = deferredFile();
    const upload = uploadScoutResume(7, file);
    auth.token = "owner-b-test"; auth.session = "session-b-test";
    resolve(new Uint8Array([65]).buffer);
    await upload;
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("");
    expect(fetchMock.mock.calls[0][1].credentials).toBe("omit");
  });
  it("does not send a file canceled during preparation", async () => {
    const controller = new AbortController();
    const { file, resolve } = deferredFile();
    const upload = uploadScoutResume(7, file, undefined, { signal: controller.signal });
    controller.abort(); resolve(new Uint8Array([65]).buffer);
    await expect(upload).rejects.toMatchObject({ name: "AbortError" });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("passes cancellation to the POST without claiming server rollback", async () => {
    const controller = new AbortController();
    const { file, resolve } = deferredFile();
    const upload = uploadScoutResume(7, file, undefined, { signal: controller.signal });
    resolve(new Uint8Array([65]).buffer);
    await upload;
    expect(fetchMock.mock.calls[0][1].signal).toBe(controller.signal);
  });
  it("reports the server error rather than marking an upload saved", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 422, json: async () => ({ error: "no_text", detail: "No readable text was extracted" }) });
    const { file, resolve } = deferredFile();
    const upload = uploadScoutResume(7, file);
    resolve(new Uint8Array([65]).buffer);
    await expect(upload).rejects.toThrow("no_text: No readable text was extracted");
  });
  it("requires confirmation of a saved record for the exact scout", async () => {
    fetchMock.mockResolvedValue({ ok: true, json: async () => ({ resume: { id: 9, scoutId: 8 } }) });
    const { file, resolve } = deferredFile();
    const upload = uploadScoutResume(7, file);
    resolve(new Uint8Array([65]).buffer);
    await expect(upload).rejects.toThrow("Server did not confirm a saved resume for this scout");
  });

  it("uses the generic path for null scout and confirms only a null-scout record", async () => {
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ resume: { id: 3, scoutId: null }, contactId: 5 }) });
    const file = { name: "a.txt", type: "text/plain", arrayBuffer: async () => new Uint8Array([65]).buffer } as File;
    const out = await uploadScoutResume(null, file, 5);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toMatch(/recruiting\/resumes$/);
    expect(JSON.parse(init.body).contactId).toBe(5);
    expect(out.contactId).toBe(5);
    fetchMock.mockResolvedValueOnce({ ok: true, json: async () => ({ resume: { id: 3, scoutId: 7 }, contactId: 5 }) });
    await expect(uploadScoutResume(null, file)).rejects.toThrow("Server did not confirm");
  });
});
