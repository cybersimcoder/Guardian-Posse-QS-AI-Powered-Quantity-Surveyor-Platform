import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useGpRelayTelemetry } from "./use-gp-relay-telemetry";
import { gpReadFresh } from "@/lib/gp-relay-telemetry";
import { HubOperatorReadError } from "@/lib/hub-operator-read";

const h = vi.hoisted(() => ({
  auth: {} as any, read: vi.fn(), getToken: vi.fn(),
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => h.auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/gateway" }));
vi.mock("@/lib/hub-operator-read", async importOriginal => ({
  ...await importOriginal<typeof import("@/lib/hub-operator-read")>(),
  readHubOperatorJSON: h.read,
}));
beforeEach(() => {
  h.auth = {
    authSource: "clerk", isLoaded: true, isSignedIn: true, userId: "actor-1",
    apiSessionStatus: "ready", getApiToken: h.getToken,
  };
  h.read.mockReset();
  h.read.mockImplementation((_base: string, path: string) => Promise.resolve(
    path.endsWith("pcm-telemetry")
      ? { ok: true, relay_generated_at: new Date().toISOString(), pcm: { total_loaded: 0 } }
      : { ok: true, generated_at: new Date().toISOString() },
  ));
});
afterEach(() => cleanup());
function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const hook = renderHook(() => useGpRelayTelemetry(), {
    wrapper: ({ children }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>,
  });
  return { ...hook, client };
}
it("uses both protected GP routes, the configured API prefix and verified session provider", async () => {
  const { result } = setup();
  await waitFor(() => expect(result.current.telemetry.isSuccess).toBe(true));
  await waitFor(() => expect(result.current.governance.isSuccess).toBe(true));
  expect(h.read).toHaveBeenCalledWith("/gateway", "/relay/gp/pcm-telemetry",
    h.getToken, expect.any(AbortSignal), false, "include");
  expect(h.read).toHaveBeenCalledWith("/gateway", "/relay/gp/governance",
    h.getToken, expect.any(AbortSignal), false, "include");
});
it("does not read when the API session is unverified", () => {
  h.auth.apiSessionStatus = "error";
  const { result } = setup();
  expect(result.current.enabled).toBe(false);
  expect(h.read).not.toHaveBeenCalled();
});
it("retains the validated snapshot on a failed refetch but never calls it current, then recovers", async () => {
  const { result } = setup();
  await waitFor(() => expect(result.current.telemetry.isSuccess).toBe(true));
  const prior = result.current.telemetry.data;
  h.read.mockRejectedValueOnce(new HubOperatorReadError("Receiver timeout", 504, "source"));
  await act(async () => { await result.current.telemetry.refetch(); });
  await waitFor(() => expect(result.current.telemetry.isError).toBe(true));
  expect(result.current.telemetry.data).toEqual(prior);
  expect(gpReadFresh(result.current.telemetry, prior?.relay_generated_at, Date.now())).toBe(false);
  await act(async () => { await result.current.telemetry.refetch(); });
  await waitFor(() => expect(result.current.telemetry.isSuccess).toBe(true));
  expect(gpReadFresh(result.current.telemetry,
    result.current.telemetry.data?.relay_generated_at, Date.now())).toBe(true);
});
it("does not expose another actor's retained snapshot when the new actor read fails", async () => {
  const { result, rerender } = setup();
  await waitFor(() => expect(result.current.telemetry.isSuccess).toBe(true));
  h.auth = { ...h.auth, userId: "actor-2" };
  h.read.mockRejectedValue(new HubOperatorReadError("Identity denied", 403, "identity"));
  rerender();
  await waitFor(() => expect(result.current.telemetry.isError).toBe(true));
  expect(result.current.telemetry.data).toBeUndefined();
});
it("keeps native authority cookie-free and removes previous actor data from the rendered scope", async () => {
  h.auth.authSource = "platform";
  const { result, rerender } = setup();
  await waitFor(() => expect(result.current.telemetry.isSuccess).toBe(true));
  expect(h.read.mock.calls.every(c => c[5] === "omit")).toBe(true);
  h.auth = { ...h.auth, isSignedIn: false, userId: undefined };
  rerender();
  expect(result.current.enabled).toBe(false);
  expect(result.current.telemetry.data).toBeUndefined();
});
