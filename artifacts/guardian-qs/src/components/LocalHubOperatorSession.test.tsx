import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { LocalHubOperatorSession } from "./LocalHubOperatorSession";
import { useAuth } from "@/lib/authContext";

vi.mock("@/lib/api", () => ({ getApiBase: () => "" }));
vi.mock("@/lib/authContext", async () => {
  const { createContext, useContext } = await import("react");
  const AuthContext = createContext<any>({ signOut: () => {} });
  return { AuthContext, useAuth: () => useContext(AuthContext) };
});
function Probe() {
  const auth = useAuth();
  return <span data-testid="probe">{auth.isSignedIn ? auth.userId : "signed-out"}</span>;
}
afterEach(() => { cleanup(); localStorage.clear(); vi.unstubAllGlobals(); });
describe("page-local read-only native account bridge", () => {
  it("does not trust cached claims or request anything without a token", async () => {
    localStorage.setItem("platform_user", JSON.stringify({ id: "untrusted" }));
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<LocalHubOperatorSession><Probe /></LocalHubOperatorSession>);
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toBe("signed-out"));
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("exposes only the server-verified active identity and issues GET only", async () => {
    localStorage.setItem("platform_token", "fixture-token");
    const fetcher = vi.fn().mockResolvedValue(new Response(JSON.stringify({
      user: { id: "verified-id", email: "fixture@example.invalid", active: true },
    }), { headers: { "content-type": "application/json" } }));
    vi.stubGlobal("fetch", fetcher);
    render(<LocalHubOperatorSession><Probe /></LocalHubOperatorSession>);
    await waitFor(() => expect(screen.getByTestId("probe").textContent).toBe("verified-id"));
    expect(fetcher.mock.calls[0][0]).toBe("/api/platform/me");
    expect(fetcher.mock.calls[0][1].method).toBe("GET");
    expect(fetcher.mock.calls[0][1].credentials).toBe("omit");
    expect(localStorage.getItem("platform_token")).toBe("fixture-token");
    expect(localStorage.getItem("platform_user")).toBeNull();
  });
  it("rejects an HTML response and retains the existing token without mutating login", async () => {
    localStorage.setItem("platform_token", "fixture-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html/>", {
      headers: { "content-type": "text/html" },
    })));
    render(<LocalHubOperatorSession><Probe /></LocalHubOperatorSession>);
    await waitFor(() => expect(screen.getByTestId("local-operator-session").textContent).toMatch(/failed/));
    expect(screen.getByTestId("probe").textContent).toBe("signed-out");
    expect(localStorage.getItem("platform_token")).toBe("fixture-token");
  });
  it("rejects an inactive account", async () => {
    localStorage.setItem("platform_token", "fixture-token");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      user: { id: "inactive", email: "fixture@example.invalid", active: false },
    }), { headers: { "content-type": "application/json" } })));
    render(<LocalHubOperatorSession><Probe /></LocalHubOperatorSession>);
    await waitFor(() => expect(screen.getByTestId("local-operator-session").textContent).toMatch(/failed/));
    expect(screen.getByTestId("probe").textContent).toBe("signed-out");
  });
});