import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalAccountRecovery } from "../../../../../lib/api-client-react/src/local-account-recovery";
import { LocalOperatorGate } from "../../../../../lib/api-client-react/src/local-operator-gate";
import { authenticateLocalAccount } from "../../../../../lib/api-client-react/src/local-operator";

const account = { id: "retained-account", name: "Retained owner", email: "owner@example.test", role: "superAdmin" };
const token = `h.${btoa(JSON.stringify({ source: "platform", exp: Date.now() / 1000 + 3600 }))}.s`;
const json = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status });
beforeEach(() => {
  localStorage.clear();
  vi.stubEnv("VITE_GP_AUTH_MODE", "local");
  vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback");
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("local account recovery without privilege invention", () => {
  it.each(["admin", "superAdmin", "viewer"])("retains the role returned by /me (%s), not the login response", async role => {
    const f = vi.fn(async (url: string) => url.endsWith("/login")
      ? json({ token, user: { ...account, role: "superAdmin" } }) : json({ user: { ...account, role } }));
    vi.stubGlobal("fetch", f);
    const verified = await authenticateLocalAccount("/api", { email: account.email, password: "synthetic" });
    expect(verified).toMatchObject({ id: account.id, role, identityKind: "authenticated-local-account" });
    for (const key of ["platform_token", "gp_token", "gp_session_token"]) expect(localStorage.getItem(key)).toBe(token);
    expect(f.mock.calls.map(c => c[0])).toEqual(["/api/platform/login", "/api/platform/me"]);
  });
  it("does not replace the current credentials when readback fails", async () => {
    localStorage.setItem("platform_token", "retained-token");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/login") ? json({ token }) : json({}, 403)));
    await expect(authenticateLocalAccount("/api", { email: account.email, password: "synthetic" })).rejects.toThrow(/could not be verified/);
    expect(localStorage.getItem("platform_token")).toBe("retained-token");
  });
  it("submits actual input, clears the password, and never stores it", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/login") ? json({ token }) : json({ user: account }));
    vi.stubGlobal("fetch", f);
    const done = vi.fn();
    render(<LocalAccountRecovery apiUrl="/api" onVerified={done} />);
    fireEvent.change(screen.getByLabelText("Local account email"), { target: { value: account.email } });
    fireEvent.change(screen.getByLabelText("Local account password"), { target: { value: "synthetic-secret" } });
    fireEvent.submit(screen.getByRole("button", { name: "Verify local account" }).closest("form")!);
    await waitFor(() => expect(done).toHaveBeenCalledWith(expect.objectContaining({ id: account.id, role: "superAdmin" })));
    expect((screen.getByLabelText("Local account password") as HTMLInputElement).value).toBe("");
    expect(JSON.stringify(localStorage)).not.toContain("synthetic-secret");
  });
  it("verifies a one-use native handoff without accepting a private key", async () => {
    const owner = { ...account, identityKind: "authenticated-local-owner" };
    const f = vi.fn(async (url: string) => url.endsWith("/claim") ? json({ token }) : json({ user: owner }));
    vi.stubGlobal("fetch", f);
    // Construct a synthetic header at runtime; never commit PEM-shaped material.
    const syntheticHeader = ["-----BEGIN", "PRIVATE KEY-----"].join(" ");
    await expect(authenticateLocalAccount("/api", { code: syntheticHeader })).rejects.toThrow(/not a private key/);
    expect(f).not.toHaveBeenCalled();
    await expect(authenticateLocalAccount("/api", { code: "A".repeat(43) })).resolves.toEqual(owner);
  });
  it("keeps inputs available when the outer access gate fails, without mounting protected children", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 403)));
    render(<LocalOperatorGate apiUrl="/api" appName="Test Hub"><div>Protected telemetry</div></LocalOperatorGate>);
    await screen.findByRole("heading", { name: "Verify your existing local account" });
    expect(screen.getByLabelText("Local account password")).toBeTruthy();
    expect(screen.queryByText("Protected telemetry")).toBeNull();
  });
  it("blocks cloud credential forwarding", async () => {
    const f = vi.fn(); vi.stubGlobal("fetch", f);
    await expect(authenticateLocalAccount("https://foreign.example/api", { email: account.email, password: "synthetic" })).rejects.toThrow(/loopback/);
    expect(f).not.toHaveBeenCalled();
  });
});
