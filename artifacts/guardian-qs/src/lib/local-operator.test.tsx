import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { createElement } from "react";
import { render, screen, waitFor, cleanup } from "@testing-library/react";
import { authenticateLocalAccount, ensureLocalOperatorSession, installMacOwnerAppTransfers, isLocalOperatorAccessEnabled } from "../../../../lib/api-client-react/src/local-operator";
import { LocalOperatorGate } from "../../../../lib/api-client-react/src/local-operator-gate";

const user = { id: "local-operator:abc", email: "operator@hub.local", name: "Installation operator", role: "operator", identityKind: "installation-local-operator" };
const jwt = (minutes: number) => `h.${btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + minutes * 60 })).replace(/=/g, "")}.s`;
const grant = { token: "tok-new", user, loginFree: true, scope: "hub-computer-only" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function enable() {
  vi.stubEnv("VITE_GP_AUTH_MODE", "local");
  vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback");
}

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("enable rules", () => {
  const on = { VITE_GP_AUTH_MODE: "local", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback" };
  it("requires mode, flag and loopback host", () => {
    expect(isLocalOperatorAccessEnabled(on, "localhost")).toBe(true);
    expect(isLocalOperatorAccessEnabled(on, "127.0.0.1")).toBe(true);
    expect(isLocalOperatorAccessEnabled(on, "::1")).toBe(true);
    expect(isLocalOperatorAccessEnabled(on, "hub.example.com")).toBe(false);
    expect(isLocalOperatorAccessEnabled(on, "192.168.1.20")).toBe(false);
    expect(isLocalOperatorAccessEnabled({ ...on, VITE_GP_AUTH_MODE: "clerk" }, "localhost")).toBe(false);
    expect(isLocalOperatorAccessEnabled({ VITE_GP_AUTH_MODE: "local" }, "localhost")).toBe(false);
  });
});

describe("ensureLocalOperatorSession", () => {
  it("does not overwrite an account recovered in another tab while a guest grant was pending", async () => {
    enable();
    let release!: (r: Response) => void;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/local-operator")
      ? new Promise<Response>(r => { release = r; }) : json({ user })));
    const pending = ensureLocalOperatorSession("/api");
    const rejected = expect(pending).rejects.toThrow(/account changed/);
    localStorage.setItem("platform_token", "verified-in-another-tab");
    release(json(grant));
    await rejected;
    expect(localStorage.getItem("platform_token")).toBe("verified-in-another-tab");
  });
  it.each(["admin", "superAdmin", "viewer"])("retains an existing password-authenticated %s on renewal and reload", async role => {
    enable();
    const token = `h.${btoa(JSON.stringify({ source: "platform", exp: Date.now() / 1000 + 30 }))}.s`;
    const account = { id: "existing-account", email: "existing@example.test", name: "Existing account", role };
    localStorage.setItem("platform_token", token);
    const f = vi.fn(async () => json({ user: account })); vi.stubGlobal("fetch", f);
    await expect(ensureLocalOperatorSession("/api", { renew: true })).resolves.toEqual({
      ...account, identityKind: "authenticated-local-account",
    });
    expect(f).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("gp_token")).toBe(token);
    expect(localStorage.getItem("gp_session_token")).toBe(token);
  });
  it("does not erase an expired personal account or fall back to a guest", async () => {
    enable();
    const token = `h.${btoa(JSON.stringify({ source: "platform", exp: 1 }))}.s`;
    localStorage.setItem("platform_token", token);
    const f = vi.fn(async () => json({}, 401)); vi.stubGlobal("fetch", f);
    await expect(ensureLocalOperatorSession("/api")).rejects.toThrow(/Sign in locally/);
    expect(f).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("platform_token")).toBe(token);
  });
  it("an old automatic guest grant cannot overwrite a newly authenticated super-admin", async () => {
    enable();
    let release!: (r: Response) => void;
    const token = `h.${btoa(JSON.stringify({ source: "platform", exp: Date.now() / 1000 + 3600 }))}.s`;
    const account = { id: "original-owner", email: "owner@example.test", name: "Owner", role: "superAdmin" };
    vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith("/local-operator")) return new Promise<Response>(r => { release = r; });
      if (url.endsWith("/login")) return json({ token });
      return json({ user: new Headers(init?.headers).get("Authorization") === `Bearer ${token}` ? account : user });
    }));
    const automatic = ensureLocalOperatorSession("/api");
    const rejected = expect(automatic).rejects.toThrow(/account changed/);
    await authenticateLocalAccount("/api", { email: account.email, password: "synthetic-password" });
    release(json(grant));
    await rejected;
    expect(localStorage.getItem("platform_token")).toBe(token);
    await expect(ensureLocalOperatorSession("/api")).resolves.toMatchObject({ role: "superAdmin", id: account.id });
  });
  it("refuses cloud transfer transports without attaching a credential-bearing handler", () => {
    enable();
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    expect(() => installMacOwnerAppTransfers("https://attacker.example/api")).toThrow(/loopback/);
    expect(f).not.toHaveBeenCalled();
  });
  it("claims a one-use native owner handoff and removes it before any request", async () => {
    enable();
    const owner = { id: "existing-owner", email: "owner@example.test", name: "Existing owner", role: "admin", identityKind: "authenticated-local-owner" };
    const token = `header.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 1800, macOwner: true }))}.sig`;
    window.history.replaceState(null, "", "/#gp_mac_owner=" + "A".repeat(43));
    const f = vi.fn(async (url: string) => {
      expect(window.location.hash).not.toContain("gp_mac_owner");
      return url.endsWith("/claim") ? json({ token }) : json({ user: owner });
    });
    vi.stubGlobal("fetch", f);
    await expect(ensureLocalOperatorSession("/api")).resolves.toEqual(owner);
    expect(localStorage.getItem("platform_token")).toBe(token);
    expect(f).toHaveBeenCalledTimes(2);
  });
  it("retains a readback-verified owner on reload without issuing a guest grant", async () => {
    enable();
    const token = `header.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 1800, macOwner: true }))}.sig`;
    localStorage.setItem("platform_token", token);
    const owner = { ...user, role: "superAdmin", identityKind: "authenticated-local-owner" };
    const f = vi.fn(async () => json({ user: owner }));
    vi.stubGlobal("fetch", f);
    await expect(ensureLocalOperatorSession("/api")).resolves.toEqual(owner);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("never silently downgrades a refused owner token to an installation operator", async () => {
    enable();
    localStorage.setItem("platform_token", `header.${btoa(JSON.stringify({ exp: Date.now() / 1000 + 1800, macOwner: true }))}.sig`);
    const f = vi.fn(async () => json({}, 403)); vi.stubGlobal("fetch", f);
    await expect(ensureLocalOperatorSession("/api")).rejects.toThrow(/revoked/);
    expect(f).toHaveBeenCalledTimes(1);
  });
  it("never forwards operator credentials to cloud or a different loopback hostname", async () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "local");
    vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback");
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    for (const url of ["https://example.com/api", "http://127.0.0.1:8080/api", "/api?redirect=cloud"]) {
      await expect(ensureLocalOperatorSession(url)).rejects.toThrow();
    }
    expect(f).not.toHaveBeenCalled();
  });
  it("refuses and never fetches when not enabled", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    await expect(ensureLocalOperatorSession("/api")).rejects.toThrow(/not enabled/);
    expect(f).not.toHaveBeenCalled();
  });

  it("bootstraps, stores tokens only after /platform/me readback", async () => {
    enable();
    const seen: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      seen.push(`${init.method ?? "GET"} ${url}`);
      if (url.endsWith("/local-operator")) {
        expect((init.headers as Record<string, string>)["X-GP-Local-Operator"]).toBe("1");
        expect(init.credentials).toBe("omit");
        expect(localStorage.getItem("platform_token")).toBeNull();
        return json(grant);
      }
      expect(localStorage.getItem("platform_token")).toBeNull();
      return json({ user });
    }));
    await expect(ensureLocalOperatorSession("/api")).resolves.toMatchObject({ role: "operator" });
    expect(seen).toEqual(["POST /api/platform/local-operator", "GET /api/platform/me"]);
    expect(localStorage.getItem("platform_token")).toBe("tok-new");
    expect(localStorage.getItem("gp_token")).toBe("tok-new");
  });

  it("fails explicitly and stores nothing when the grant is refused or unverifiable", async () => {
    enable();
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 403)));
    await expect(ensureLocalOperatorSession("/api")).rejects.toThrow(/refused/);
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/me") ? json({}, 401) : json(grant)));
    await expect(ensureLocalOperatorSession("/api")).rejects.toThrow(/could not be verified/);
    expect(localStorage.getItem("platform_token")).toBeNull();
  });

  it("rejects a human-identity profile (no cached/trusted profile)", async () => {
    enable();
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/me")
      ? json({ user: { ...user, role: "superAdmin", identityKind: "human" } }) : json(grant)));
    await expect(ensureLocalOperatorSession("/api")).rejects.toThrow(/invalid/);
    expect(localStorage.getItem("platform_token")).toBeNull();
  });

  it("reuses a still-valid stored token without a new grant", async () => {
    enable();
    localStorage.setItem("platform_token", jwt(29));
    const f = vi.fn(async () => json({ user })); vi.stubGlobal("fetch", f);
    await ensureLocalOperatorSession("/api");
    expect(f).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("gp_token")).toBe(localStorage.getItem("platform_token"));
  });

  it("renews a still-valid token that is inside the pre-expiry window instead of reusing it", async () => {
    enable();
    localStorage.setItem("platform_token", jwt(10));
    const f = vi.fn(async (url: string) => url.endsWith("/local-operator") ? json(grant) : json({ user }));
    vi.stubGlobal("fetch", f);
    await ensureLocalOperatorSession("/api");
    expect(f.mock.calls.some((c) => String(c[0]).endsWith("/local-operator"))).toBe(true);
    expect(localStorage.getItem("platform_token")).toBe("tok-new");
    expect(localStorage.getItem("gp_session_token")).toBe("tok-new");
  });

  it("always requests a new grant on explicit renewal", async () => {
    enable();
    localStorage.setItem("platform_token", jwt(29));
    const f = vi.fn(async (url: string) => url.endsWith("/local-operator") ? json(grant) : json({ user }));
    vi.stubGlobal("fetch", f);
    await ensureLocalOperatorSession("/api", { renew: true });
    expect(localStorage.getItem("platform_token")).toBe("tok-new");
  });

  it("recovers from an expired stored token with a fresh grant", async () => {
    enable();
    localStorage.setItem("platform_token", jwt(-5));
    vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith("/local-operator")) return json(grant);
      const auth = (init.headers as Record<string, string>).Authorization;
      return auth === `Bearer ${jwt(-5)}` ? json({}, 401) : json({ user });
    }));
    await ensureLocalOperatorSession("/api");
    expect(localStorage.getItem("platform_token")).toBe("tok-new");
  });
});

describe("LocalOperatorGate", () => {
  const Child = () => { fetch("/child-request"); return createElement("p", null, "app content"); };

  it("renders no child and sends no child request until verified, then shows notice", async () => {
    enable();
    let release!: () => void;
    const gateOpen = new Promise<void>((r) => { release = r; });
    const f = vi.fn(async (url: string) => {
      if (url === "/child-request") return json({});
      if (url.endsWith("/local-operator")) { await gateOpen; return json(grant); }
      return json({ user });
    });
    vi.stubGlobal("fetch", f);
    render(createElement(LocalOperatorGate, { apiUrl: "/api", appName: "Test", children: createElement(Child) }));
    expect(screen.getByTestId("local-operator-checking")).toBeTruthy();
    expect(screen.queryByText("app content")).toBeNull();
    expect(f.mock.calls.some((c) => c[0] === "/child-request")).toBe(false);
    release();
    await waitFor(() => expect(screen.getByText("app content")).toBeTruthy());
    expect(screen.getByTestId("local-operator-notice").textContent).toMatch(/Installation operator/);
  });

  it("shows failure with retry and never renders children", async () => {
    enable();
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 500)));
    render(createElement(LocalOperatorGate, { apiUrl: "/api", appName: "Test", children: createElement(Child) }));
    await waitFor(() => expect(screen.getByTestId("local-operator-failed")).toBeTruthy());
    expect(screen.queryByText("app content")).toBeNull();
    expect(screen.getByRole("button", { name: "Retry" })).toBeTruthy();
  });

  it("is a transparent pass-through for hosted/cloud builds (no fetch)", () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "clerk");
    const f = vi.fn(async () => json({})); vi.stubGlobal("fetch", f);
    render(createElement(LocalOperatorGate, { apiUrl: "/api", appName: "Test", children: createElement("p", null, "hosted content") }));
    expect(screen.getByText("hosted content")).toBeTruthy();
    expect(f).not.toHaveBeenCalled();
  });
});
