import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Router } from "wouter";
import { memoryLocation } from "wouter/memory-location";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import HostedEmailAccount from "../HostedEmailAccount";

const state = vi.hoisted(() => ({ loaded: true, user: null as object | null, signIn: vi.fn(), profile: vi.fn() }));
vi.mock("@clerk/react", () => ({
  useUser: () => ({ isLoaded: state.loaded, user: state.user }),
  SignIn: (props: Record<string, unknown>) => { state.signIn(props); return <div>Provider sign-in fixture</div>; },
  UserProfile: (props: Record<string, unknown>) => { state.profile(props); return <div>Provider profile fixture</div>; },
}));
afterEach(() => {
  cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks();
  state.loaded = true; state.user = null;
});
describe("identity-only hosted email page", () => {
  it.each([false, true])("uses a full-page layout for signed-in state %s without changing provider routing", signedIn => {
    state.user = signedIn ? { id: "synthetic-current-user" } : null;
    render(<HostedEmailAccount />);
    const main = screen.getByRole("main");
    expect(main.className).toContain("w-full");
    expect(main.className).toContain("min-h-dvh");
    expect(main.className).toContain("hosted-email-account");
    expect(main.className).not.toContain("max-w-");
    const provider = signedIn ? state.profile : state.signIn;
    expect(provider).toHaveBeenCalledWith(expect.objectContaining({
      routing: "hash",
      appearance: {
        elements: {
          rootBox: { width: "100%", maxWidth: "none", minWidth: 0 },
          cardBox: { width: "100%", maxWidth: "none", minWidth: 0 },
          card: { width: "100%", maxWidth: "none", minWidth: 0 },
        },
      },
    }));
  });
  it("overrides the inherited fixed-width utility only inside this account page", () => {
    const css = readFileSync(resolve(process.cwd(), "src/pages/HostedEmailAccount.css"), "utf8");
    for (const element of ["rootBox", "cardBox", "card"])
      expect(css).toContain(`.hosted-email-account .cl-${element}`);
    expect(css).toMatch(/width:\s*100%\s*!important/);
    expect(css).toMatch(/max-width:\s*none\s*!important/);
  });
  it("renders neither sign-in nor profile before Clerk finishes loading", () => {
    state.loaded = false;
    render(<HostedEmailAccount />);
    expect(screen.getByRole("status")).toBeTruthy();
    expect(state.signIn).not.toHaveBeenCalled();
    expect(state.profile).not.toHaveBeenCalled();
  });
  it.each(["/", "/guardian-qs/"])("returns signed-out users to their own mounted account route: %s", base => {
    vi.stubEnv("BASE_URL", base);
    render(<HostedEmailAccount />);
    expect(state.signIn).toHaveBeenCalledWith(expect.objectContaining({
      routing: "hash", forceRedirectUrl: `${base.replace(/\/$/, "")}/account/email`,
    }));
    expect(state.profile).not.toHaveBeenCalled();
  });
  it("opens only the current provider's profile without application API calls", () => {
    state.user = { id: "synthetic-current-user" };
    const fetch = vi.fn(() => { throw Error("application API must not be called"); });
    vi.stubGlobal("fetch", fetch);
    render(<HostedEmailAccount />);
    expect(screen.getByText("Provider profile fixture")).toBeTruthy();
    expect(state.profile).toHaveBeenCalledWith(expect.objectContaining({ routing: "hash" }));
    expect(state.signIn).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    expect(screen.getByText(/does not grant application permissions/)).toBeTruthy();
  });
  it("preserves the app mount on the return link", () => {
    const location = memoryLocation({ path: "/guardian-qs/account/email" });
    render(<Router base="/guardian-qs" hook={location.hook}><HostedEmailAccount /></Router>);
    expect(screen.getByRole("link", { name: "Return to Guardian QS" }).getAttribute("href")).toBe("/guardian-qs/");
  });
  it("keeps identity management outside application providers and the subscription gate", () => {
    // The package test runner is rooted at Guardian QS; jsdom rewrites module URLs.
    const app = readFileSync(resolve(process.cwd(), "src/App.tsx"), "utf8");
    const page = readFileSync(resolve(process.cwd(), "src/pages/HostedEmailAccount.tsx"), "utf8");
    expect(app.indexOf('if (normalized === "/account/email")')).toBeGreaterThanOrEqual(0);
    expect(app.indexOf("return <GatedRouter />")).toBeGreaterThanOrEqual(0);
    expect(app.indexOf('if (normalized === "/account/email")')).toBeLessThan(app.indexOf("return <GatedRouter />"));
    const accountBranch = app.slice(app.indexOf('if (normalized === "/account/email")'), app.indexOf('if (normalized === "/account/email")') + 480);
    expect(accountBranch).toMatch(/isOfflineMode \?/);
    expect(accountBranch).toMatch(/Hosted email settings are unavailable/);
    expect(accountBranch).toMatch(/<HostedEmailAccount/);
    expect(page).not.toMatch(/import.*(?:authContext|api-client|apiHeaders|getApiBase)/);
    expect(page).not.toMatch(/\b(?:fetch|useQuery|useAuth|useClerkAuth)\s*\(/);
    expect(page).not.toMatch(/<AuthProvider|<ClerkGate|<AppLayout/);
    expect(app).toMatch(/normalized === "\/account\/email" \|\|/);
    expect(app).toMatch(/if \(normalizedAppPath\(window\.location\.pathname\) === "\/account\/email"\)/);
  });
});
