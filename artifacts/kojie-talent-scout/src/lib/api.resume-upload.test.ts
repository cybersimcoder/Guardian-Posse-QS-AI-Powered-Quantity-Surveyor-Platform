import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const auth = vi.hoisted(() => ({ token: "owner-a-test", session: "session-a-test" }));
vi.mock("./auth", () => ({ authHeaders: () => auth.token ? { Authorization: `Bearer ${auth.token}` } : {} }));
vi.mock("./recruitingApi", () => ({ getRecruitingSessionId: () => auth.session }));
import { uploadScoutResume } from "./api";
import { RESUME_UPLOAD_TIMEOUT_MS } from "./resumeUploadDeadline";

const fetchMock = vi.fn();
beforeEach(() => {
  auth.token = "owner-a-test"; auth.session = "session-a-test";
  fetchMock.mockReset().mockResolvedValue({
    ok: true, json: async () => ({ resume: { id: 1, scoutId: 7 }, contactId: null }),
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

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
    const requestSignal = fetchMock.mock.calls[0][1].signal;
    expect(requestSignal).toBeInstanceOf(AbortSignal);
    controller.abort();
    // Successful calls detach their parent listener, with no pending client work.
    expect(requestSignal.aborted).toBe(false);
  });
  it("bounds a stalled POST even when fetch ignores cancellation", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const { file, resolve } = deferredFile();
    const pending = uploadScoutResume(7, file);
    const rejected = expect(pending).rejects.toMatchObject({ code: "resume_upload_timeout" });
    resolve(new Uint8Array([65]).buffer);
    await vi.advanceTimersByTimeAsync(0);
    const requestSignal = fetchMock.mock.calls[0][1].signal;
    await vi.advanceTimersByTimeAsync(RESUME_UPLOAD_TIMEOUT_MS);
    await rejected;
    expect(requestSignal.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("bounds preparation and never sends late file bytes after timeout", async () => {
    vi.useFakeTimers();
    const { file, resolve } = deferredFile();
    const pending = uploadScoutResume(7, file);
    const rejected = expect(pending).rejects.toMatchObject({ code: "resume_upload_timeout" });
    await vi.advanceTimersByTimeAsync(RESUME_UPLOAD_TIMEOUT_MS);
    await rejected;
    resolve(new Uint8Array([65]).buffer);
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it("bounds a stalled response body rather than only response headers", async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue({ ok: true, json: () => new Promise(() => {}) });
    const { file, resolve } = deferredFile();
    const pending = uploadScoutResume(7, file);
    const rejected = expect(pending).rejects.toMatchObject({ code: "resume_upload_timeout" });
    resolve(new Uint8Array([65]).buffer);
    await vi.advanceTimersByTimeAsync(RESUME_UPLOAD_TIMEOUT_MS);
    await rejected;
  });
  it("Stop rejects promptly even when fetch ignores abort", async () => {
    const controller = new AbortController();
    fetchMock.mockImplementation(() => new Promise(() => {}));
    const { file, resolve } = deferredFile();
    const pending = uploadScoutResume(7, file, undefined, { signal: controller.signal });
    const rejected = expect(pending).rejects.toMatchObject({ name: "AbortError" });
    resolve(new Uint8Array([65]).buffer);
    await Promise.resolve(); await Promise.resolve();
    controller.abort();
    await rejected;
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
