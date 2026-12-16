import { afterEach, expect, it, vi } from "vitest";
vi.mock("../api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer synthetic" }) }));
import { checkActivityReceipt } from "../activity-receipt";
afterEach(() => vi.unstubAllGlobals());
it("checks the exact owner-scoped receipt using a non-cached same-origin request", async () => {
  const request = vi.fn().mockResolvedValue(new Response(JSON.stringify({
    id: 7, bindingValid: true, governance: "AUTHENTICATED", privateField: "not forwarded",
  })));
  vi.stubGlobal("fetch", request);
  expect(await checkActivityReceipt("inference:7", new AbortController().signal))
    .toEqual({ bindingValid: true, governance: "AUTHENTICATED" });
  expect(request).toHaveBeenCalledWith("/api/spiderclaw/agent/inference-audit?verifyId=7",
    expect.objectContaining({ cache: "no-store", credentials: "omit", redirect: "error" }));
});
it("refuses mismatched, contradictory and unauthorized verification responses", async () => {
  const request = vi.fn(); vi.stubGlobal("fetch", request);
  for (const body of [
    { id: 8, bindingValid: true, governance: "AUTHENTICATED" },
    { id: 7, bindingValid: false, governance: "AUTHENTICATED" },
    { id: 7, bindingValid: true, governance: "unknown" },
  ]) {
    request.mockResolvedValueOnce(new Response(JSON.stringify(body)));
    await expect(checkActivityReceipt("inference:7", new AbortController().signal)).rejects.toThrow();
  }
  request.mockResolvedValueOnce(new Response("{}", { status: 403 }));
  await expect(checkActivityReceipt("inference:7", new AbortController().signal)).rejects.toThrow();
});
it("does not send arbitrary references to a verifier", async () => {
  const request = vi.fn(); vi.stubGlobal("fetch", request);
  await expect(checkActivityReceipt("request:7", new AbortController().signal)).rejects.toThrow();
  expect(request).not.toHaveBeenCalled();
});
