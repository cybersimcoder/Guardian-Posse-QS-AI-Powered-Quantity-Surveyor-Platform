import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { LocalHubAuthGate } from "./App";

afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("grid local gate in login-free mode", () => {
  it("never shows sign-in when the stored token is expired; passes through with no /me probe", () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "local");
    vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback");
    const f = vi.fn(async () => new Response("{}", { status: 401 }));
    vi.stubGlobal("fetch", f);
    localStorage.setItem("platform_token", "expired");
    render(<LocalHubAuthGate><p>grid content</p></LocalHubAuthGate>);
    expect(screen.getByText("grid content")).toBeTruthy();
    expect(screen.queryByText(/sign-in required/i)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });
});
