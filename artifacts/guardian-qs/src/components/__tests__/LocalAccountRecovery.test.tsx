import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalAccountRecovery } from "../../../../../lib/api-client-react/src/local-account-recovery";
import { LocalOperatorGate } from "../../../../../lib/api-client-react/src/local-operator-gate";
import { authenticateLocalAccount, changeLocalAccountPassword, ensureLocalOperatorSession } from "../../../../../lib/api-client-react/src/local-operator";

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
  it("revalidates the signed-in owner while an old installation refresh is outstanding", async () => {
    let completeOld!: (response: Response) => void;
    const oldGrant = new Promise<Response>(resolve => { completeOld = resolve; });
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (url.endsWith("/local-operator")) return oldGrant;
      if (url.endsWith("/login")) return json({ token });
      return json({ user: account });
    }));
    const previous = ensureLocalOperatorSession("/api");
    const previousOutcome = previous.catch(error => error);
    await authenticateLocalAccount("/api", { email: account.email, password: "synthetic" });
    await expect(ensureLocalOperatorSession("/api")).resolves.toMatchObject({ role: "superAdmin", id: account.id });
    completeOld(json({ token: "old-installation", loginFree: true, scope: "hub-computer-only" }));
    expect(await previousOutcome).toMatchObject({ message: "Local account changed; recheck the current session." });
    expect(localStorage.getItem("platform_token")).toBe(token);
  });

  it("shows a refused password sign-in without discarding the current session", async () => {
    localStorage.setItem("platform_token", "retained-token");
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/login") ? json({}, 401) : json({ setupComplete: true })));
    const done = vi.fn();
    render(<LocalAccountRecovery apiUrl="/api" onVerified={done} />);
    fireEvent.change(screen.getByLabelText("Local account email"), { target: { value: account.email } });
    fireEvent.change(screen.getByLabelText("Local account password"), { target: { value: "synthetic" } });
    fireEvent.submit(screen.getByRole("button", { name: "Verify local account" }).closest("form")!);
    expect((await screen.findByRole("alert")).textContent).toContain("HTTP 401");
    expect(localStorage.getItem("platform_token")).toBe("retained-token");
    expect(done).not.toHaveBeenCalled();
  });
  it("exposes explicit first-account setup only after the Hub confirms no accounts", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/setup-status") ? json({ setupComplete: false })
      : url.endsWith("/setup") ? json({ token }) : json({ user: account }));
    vi.stubGlobal("fetch", f);
    const done = vi.fn();
    render(<LocalAccountRecovery apiUrl="/api" onVerified={done} />);
    await screen.findByRole("heading", { name: "Set up the first local Hub administrator" });
    fireEvent.click(await screen.findByRole("button", { name: "Create first administrator" }));
    fireEvent.change(screen.getByLabelText("Account name"), { target: { value: "First human" } });
    fireEvent.change(screen.getByLabelText("Local account email"), { target: { value: account.email } });
    for (const label of ["New password", "Confirm new password"])
      fireEvent.change(screen.getByLabelText(label), { target: { value: "TestNewPassword123!" } });
    fireEvent.submit(screen.getByRole("button", { name: "Create first human administrator" }).closest("form")!);
    await waitFor(() => expect(done).toHaveBeenCalledWith(expect.objectContaining({ role: "superAdmin" })));
    const request = f.mock.calls.find(([url]) => url.endsWith("/setup"))!;
    expect(JSON.parse((request as unknown as [string, RequestInit])[1].body as string)).toEqual({
      email: account.email, name: "First human", password: "TestNewPassword123!",
    });
    expect(JSON.stringify(localStorage)).not.toContain("TestNewPassword123!");
    expect(screen.queryByRole("button", { name: "Create first administrator" })).toBeNull();
  });
  it("keeps setup blocked when account status is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 503)));
    render(<LocalAccountRecovery apiUrl="/api" onVerified={vi.fn()} />);
    await screen.findByText(/setup status is unavailable/);
    expect(screen.queryByRole("button", { name: "Create first administrator" })).toBeNull();
  });
  it("accepts an invitation, never a requested role", async () => {
    const f = vi.fn(async (url: string) => url.endsWith("/setup-status") ? json({ setupComplete: true })
      : url.endsWith("/accept-invite") ? json({ token }) : json({ user: { ...account, role: "viewer" } }));
    vi.stubGlobal("fetch", f);
    const done = vi.fn();
    render(<LocalAccountRecovery apiUrl="/api" onVerified={done} />);
    fireEvent.click(screen.getByRole("button", { name: "Create invited account" }));
    fireEvent.change(screen.getByLabelText("Account name"), { target: { value: "Invited human" } });
    fireEvent.change(screen.getByLabelText("Invitation token"), { target: { value: "synthetic-invitation" } });
    for (const label of ["New password", "Confirm new password"])
      fireEvent.change(screen.getByLabelText(label), { target: { value: "TestNewPassword123!" } });
    fireEvent.submit(screen.getByRole("button", { name: "Accept invitation" }).closest("form")!);
    await waitFor(() => expect(done).toHaveBeenCalledWith(expect.objectContaining({ role: "viewer" })));
    const request = f.mock.calls.find(([url]) => url.endsWith("/accept-invite"))!;
    expect(JSON.parse((request as unknown as [string, RequestInit])[1].body as string)).toEqual({
      token: "synthetic-invitation", name: "Invited human", password: "TestNewPassword123!",
    });
  });
  it("changes only a server-verified human password and clears both entries", async () => {
    localStorage.setItem("platform_token", token);
    const f = vi.fn(async (url: string) => url.endsWith("/setup-status") ? json({ setupComplete: true })
      : url.endsWith("/me") ? json({ user: account }) : json({ ok: true }));
    vi.stubGlobal("fetch", f);
    render(<LocalAccountRecovery apiUrl="/api" onVerified={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Change password" }));
    fireEvent.change(screen.getByLabelText("Current password"), { target: { value: "OldTestPassword123!" } });
    for (const label of ["New password", "Confirm new password"])
      fireEvent.change(screen.getByLabelText(label), { target: { value: "NewTestPassword123!" } });
    fireEvent.submit(screen.getByRole("button", { name: "Save new password" }).closest("form")!);
    await screen.findByText("Your local account password was changed.");
    expect((screen.getByLabelText("New password") as HTMLInputElement).value).toBe("");
    expect((screen.getByLabelText("Current password") as HTMLInputElement).value).toBe("");
    expect(JSON.stringify(localStorage)).not.toContain("TestPassword");
  });
  it("does not let the installation operator acquire a human password", async () => {
    localStorage.setItem("platform_token", token);
    const f = vi.fn(async () => json({ user: { ...account, role: "operator", identityKind: "installation-local-operator" } }));
    vi.stubGlobal("fetch", f);
    await expect(changeLocalAccountPassword("/api", { currentPassword: "old", newPassword: "NewTestPassword123!" }))
      .rejects.toThrow(/installation operator has no account password/);
    expect(f.mock.calls).toHaveLength(1);
  });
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

  it("completes mandatory offline TOTP MFA enrollment during privileged localhost sign-in", async () => {
    const f = vi.fn(async (url: string) => {
      if (url.endsWith("/setup-status")) return json({ setupComplete: true });
      if (url.endsWith("/login")) {
        return json({ ok: true, mfaEnrollmentRequired: true, mfaEnrollToken: "enroll-tok-1", user: account });
      }
      if (url.endsWith("/mfa/enroll/start")) {
        return json({
          ok: true,
          manualEntryKey: "JBSWY3DPEHPK3PXP",
          otpauthUri: "otpauth://totp/Guardian%20Posse:owner@example.test?secret=JBSWY3DPEHPK3PXP",
          recoveryCodes: ["AAAA-BBBB", "CCCC-DDDD"],
        });
      }
      if (url.endsWith("/mfa/enroll/confirm")) {
        return json({ ok: true, token });
      }
      return json({ user: account });
    });
    vi.stubGlobal("fetch", f);
    const done = vi.fn();
    render(<LocalAccountRecovery apiUrl="/api" onVerified={done} />);
    fireEvent.change(screen.getByLabelText("Local account email"), { target: { value: account.email } });
    fireEvent.change(screen.getByLabelText("Local account password"), { target: { value: "synthetic-secret" } });
    fireEvent.submit(screen.getByRole("button", { name: "Verify local account" }).closest("form")!);
    await screen.findByText("JBSWY3DPEHPK3PXP");
    const qrImg = await screen.findByAltText("Authenticator setup QR code");
    expect(qrImg.getAttribute("src")).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(screen.getByText("AAAA-BBBB")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("6-digit authenticator code"), { target: { value: "123456" } });
    fireEvent.submit(screen.getByRole("button", { name: "Confirm MFA & sign in" }).closest("form")!);
    await waitFor(() => expect(done).toHaveBeenCalledWith(expect.objectContaining({ id: account.id, role: "superAdmin" })));
    expect(localStorage.getItem("platform_token")).toBe(token);
  });

  it("completes offline TOTP MFA challenge during enrolled localhost sign-in", async () => {
    const f = vi.fn(async (url: string) => {
      if (url.endsWith("/setup-status")) return json({ setupComplete: true });
      if (url.endsWith("/login")) {
        return json({ ok: true, mfaRequired: true, mfaChallengeToken: "chal-tok-1", user: account });
      }
      if (url.endsWith("/mfa/verify")) {
        return json({ ok: true, token });
      }
      return json({ user: account });
    });
    vi.stubGlobal("fetch", f);
    const done = vi.fn();
    render(<LocalAccountRecovery apiUrl="/api" onVerified={done} />);
    fireEvent.change(screen.getByLabelText("Local account email"), { target: { value: account.email } });
    fireEvent.change(screen.getByLabelText("Local account password"), { target: { value: "synthetic-secret" } });
    fireEvent.submit(screen.getByRole("button", { name: "Verify local account" }).closest("form")!);
    await screen.findByRole("heading", { name: "Enter your offline authenticator code" });
    fireEvent.change(screen.getByLabelText("6-digit authenticator code"), { target: { value: "654321" } });
    fireEvent.submit(screen.getByRole("button", { name: "Verify MFA code" }).closest("form")!);
    await waitFor(() => expect(done).toHaveBeenCalledWith(expect.objectContaining({ id: account.id, role: "superAdmin" })));
    expect(localStorage.getItem("platform_token")).toBe(token);
  });
});
