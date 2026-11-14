import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
const state = vi.hoisted(() => ({ path: "/siem-bridge", status: "ready" }));
vi.mock("wouter", () => ({ useLocation: () => [state.path, vi.fn()] }));
vi.mock("@/lib/active-project", () => ({
  useActiveProject: () => ({ id: 5, name: "Fixture project" }), humanizeCalcSlug: () => "Fixture calculator",
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => ({
  isSignedIn: true, apiSessionStatus: state.status, authSource: "clerk", userId: "fixture", apiSessionEpoch: 1,
}) }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "", apiHeaders: () => ({ Authorization: "Bearer fixture" }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
import { CalcPinButton } from "./CalcPinButton";
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><CalcPinButton /></QueryClientProvider>);
beforeEach(() => { state.path = "/siem-bridge"; state.status = "ready"; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("calculator pin session boundary", () => {
  it("does not query an old active project's pins from the SIEM page", () => {
    const send = vi.fn(); vi.stubGlobal("fetch", send); show();
    expect(send).not.toHaveBeenCalled();
  });
  it("does not issue anonymous requests while the API exchange is loading", () => {
    state.path = "/calc/fixture"; state.status = "loading";
    const send = vi.fn(); vi.stubGlobal("fetch", send); show();
    expect(send).not.toHaveBeenCalled();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("loads pins with the current bearer only on a calculator page", async () => {
    state.path = "/calc/fixture";
    const send = vi.fn(async () => new Response("[]")); vi.stubGlobal("fetch", send); show();
    expect(await screen.findByRole("button", { name: "Pin to active project" })).toBeTruthy();
    expect(send).toHaveBeenCalledWith("/api/projects/5/calc-pins", { headers: { Authorization: "Bearer fixture" } });
  });
});
