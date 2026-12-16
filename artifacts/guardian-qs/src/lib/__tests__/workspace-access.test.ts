import { afterEach, describe, expect, it, vi } from "vitest";
import { loadWorkspaceAccess } from "../workspace-access";

afterEach(() => vi.unstubAllGlobals());

function sources(subscription: unknown, trial: unknown, failedPath?: string) {
  const fetcher = vi.fn(async (url: string) => {
    if (failedPath && url.includes(failedPath)) throw new Error("unavailable");
    return new Response(JSON.stringify(url.includes("trial-status") ? trial : subscription), {
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetcher);
  return fetcher;
}

describe("workspace access from existing server entitlements", () => {
  it("honours an active trial independently of an inactive subscription", async () => {
    const fetcher = sources({ active: false }, { trialActive: true });
    expect(await loadWorkspaceAccess("/gateway", "fixture@example.test"))
      .toEqual({ active: false, trialActive: true });
    expect(fetcher).toHaveBeenCalledWith("/gateway/api/auth/trial-status?email=fixture%40example.test",
      expect.objectContaining({ credentials: "include", cache: "no-store" }));
  });
  it.each([null, {}, { trialActive: false }, { trialActive: "true" }])(
    "denies missing, expired or malformed trial status: %j", async trial => {
      sources({ active: false, trialActive: true }, trial);
      expect(await loadWorkspaceAccess("", "fixture@example.test"))
        .toEqual({ active: false, trialActive: false });
    });
  it("keeps a paid subscription valid without requiring a trial", async () => {
    sources({ active: true }, null, "trial-status");
    expect(await loadWorkspaceAccess("", "fixture@example.test"))
      .toEqual({ active: true, trialActive: false });
  });
  it("does not mistake a paid-source failure for denial of a valid trial", async () => {
    sources(null, { trialActive: true }, "subscription-status");
    expect(await loadWorkspaceAccess("", "fixture@example.test"))
      .toEqual({ active: false, trialActive: true });
  });
  it("fails closed on service errors, non-OK responses and malformed JSON", async () => {
    sources(null, null, "status");
    expect(await loadWorkspaceAccess("", "fixture@example.test"))
      .toEqual({ active: false, trialActive: false });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("unavailable", { status: 503 })));
    expect(await loadWorkspaceAccess("", "fixture@example.test"))
      .toEqual({ active: false, trialActive: false });
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not JSON")));
    expect(await loadWorkspaceAccess("", "fixture@example.test"))
      .toEqual({ active: false, trialActive: false });
  });
  it("never loads entitlements without an identity", async () => {
    const fetcher = sources({ active: true }, { trialActive: true });
    expect(await loadWorkspaceAccess("", "")).toEqual({ active: false, trialActive: false });
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("discards results when the identity query was cancelled", async () => {
    sources({ active: true }, { trialActive: true });
    const controller = new AbortController();
    controller.abort();
    await expect(loadWorkspaceAccess("", "fixture@example.test", controller.signal)).rejects.toThrow();
  });
});
