import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CloudLocalAccountGate, checkedCloudLocalUser, isCloudLocalAccountBuild } from "@workspace/api-client-react";
import { customFetch, setCloudPlatformSessionTokenProvider } from "@workspace/api-client-react";

const user = { id: "vm-fixture-1", name: "Synthetic operator", email: "operator@example.test", role: "superAdmin", active: true };
const token = "public-test-fixture-token-not-a-real-credential";
const cache = { cancelQueries: vi.fn().mockResolvedValue(undefined), clear: vi.fn() };
const response = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { "Content-Type": "application/json" } });
function gate() {
  return render(<CloudLocalAccountGate appName="Test App" queryClient={cache}><p>Protected fixture</p></CloudLocalAccountGate>);
}
async function submit() {
  await screen.findByLabelText("Email");
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: user.email } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: "Public-fixture-password-123!" } });
  fireEvent.click(screen.getByRole("button", { name: /^Sign in$/ }));
}

beforeEach(() => {
  vi.stubEnv("VITE_GP_CLOUD_LOCAL_AUTH", "password");
  vi.stubEnv("VITE_GP_AUTH_MODE", "local");
  vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "");
  localStorage.clear();
  vi.clearAllMocks();
});
afterEach(() => { cleanup(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); setCloudPlatformSessionTokenProvider(null); });

describe("private VM password identity", () => {
  it("never treats cached profile data as a session or requests a Hub operator grant", async () => {
    localStorage.setItem("platform_user", JSON.stringify(user));
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    gate();
    await screen.findByLabelText("Email");
    expect(screen.queryByText("Protected fixture")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("verifies the issued token on the server before opening the app and persists it across reload", async () => {
    const fetch = vi.fn(async (url: string, options: RequestInit) => {
      if (url.endsWith("/login")) return response({ token });
      expect(url).toBe("/api/platform/me");
      expect(new Headers(options.headers).get("Authorization")).toBe(`Bearer ${token}`);
      return response({ user });
    });
    vi.stubGlobal("fetch", fetch);
    const first = gate();
    await submit();
    await screen.findByText("Protected fixture");
    expect(localStorage.getItem("platform_token")).toBe(token);
    expect(cache.clear).toHaveBeenCalled();
    first.unmount();
    gate();
    await screen.findByText("Protected fixture");
    expect(fetch.mock.calls.filter(([url]) => url.endsWith("/me")).length).toBe(2);
  });

  it("does not adopt a login token when its identity readback is rejected", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/login")
      ? response({ token }) : response({ error: "denied" }, 403)));
    gate(); await submit();
    await screen.findByRole("alert");
    expect(localStorage.getItem("platform_token")).toBeNull();
    expect(screen.queryByText("Protected fixture")).toBeNull();
    expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("");
  });

  it("signs out without retaining protected content or user-scoped query data", async () => {
    localStorage.setItem("platform_token", token);
    vi.stubGlobal("fetch", vi.fn(async () => response({ user })));
    gate(); await screen.findByText("Protected fixture");
    const before = cache.clear.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: /^Sign out$/ }));
    await screen.findByLabelText("Email");
    expect(localStorage.getItem("platform_token")).toBeNull();
    expect(cache.clear.mock.calls.length).toBeGreaterThan(before);
    expect(screen.queryByText("Protected fixture")).toBeNull();
  });

  it("ignores a delayed identity response after another tab has signed out", async () => {
    localStorage.setItem("platform_token", token);
    let complete!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(resolve => { complete = resolve; })));
    gate();
    await waitFor(() => expect(complete).toBeDefined());
    localStorage.removeItem("platform_token");
    window.dispatchEvent(new StorageEvent("storage", { key: "platform_token", newValue: null }));
    await screen.findByLabelText("Email");
    complete(response({ user }));
    await waitFor(() => expect(screen.queryByText("Protected fixture")).toBeNull());
    expect(localStorage.getItem("platform_token")).toBeNull();
  });

  it("revalidates role changes on focus and clears the previous role's data", async () => {
    localStorage.setItem("platform_token", token);
    let current = user;
    vi.stubGlobal("fetch", vi.fn(async () => response({ user: current })));
    gate(); await screen.findByText("Protected fixture");
    const before = cache.clear.mock.calls.length;
    current = { ...user, role: "viewer" };
    fireEvent(window, new Event("focus"));
    await screen.findByText(/Private VM · Synthetic operator · viewer/);
    expect(cache.clear.mock.calls.length).toBeGreaterThan(before);
  });

  it("rejects inactive and invented identities and never enables login-free access", () => {
    expect(() => checkedCloudLocalUser({ user: { ...user, active: false } })).toThrow();
    expect(() => checkedCloudLocalUser({ user: { ...user, role: "root" } })).toThrow();
    expect(isCloudLocalAccountBuild({ VITE_GP_CLOUD_LOCAL_AUTH: "password", VITE_GP_AUTH_MODE: "local", VITE_GP_LOCAL_OPERATOR_ACCESS: "loopback" })).toBe(false);
  });

  it("keeps invalid cloud configuration closed but preserves non-cloud builds", async () => {
    vi.stubEnv("VITE_GP_LOCAL_OPERATOR_ACCESS", "loopback");
    const first = gate();
    await screen.findByRole("alert");
    expect(screen.queryByText("Protected fixture")).toBeNull();
    first.unmount();
    vi.stubEnv("VITE_GP_CLOUD_LOCAL_AUTH", "");
    gate();
    expect(screen.getByText("Protected fixture")).toBeTruthy();
  });

  it("forwards the VM token only to same-origin API calls and preserves explicit credentials", async () => {
    const fetch = vi.fn(async (_input: RequestInfo | URL, _options?: RequestInit) => response({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    setCloudPlatformSessionTokenProvider(() => token);
    await customFetch("/api/projects");
    expect(new Headers(fetch.mock.calls[0][1]?.headers).get("authorization")).toBe(`Bearer ${token}`);
    await customFetch("https://outside.example.test/api/projects");
    expect(new Headers(fetch.mock.calls[1][1]?.headers).has("authorization")).toBe(false);
    await customFetch("/assets/metadata.json");
    expect(new Headers(fetch.mock.calls[2][1]?.headers).has("authorization")).toBe(false);
    await customFetch("/api/projects", { headers: { Authorization: "Bearer explicitly-scoped-fixture" } });
    expect(new Headers(fetch.mock.calls[3][1]?.headers).get("authorization")).toBe("Bearer explicitly-scoped-fixture");
  });

  it("rejects an external identity endpoint before sending a password or token", async () => {
    const fetch = vi.fn(); vi.stubGlobal("fetch", fetch);
    render(<CloudLocalAccountGate apiUrl="https://outside.example.test/api" appName="External fixture"><p>Protected fixture</p></CloudLocalAccountGate>);
    await submit();
    await screen.findByRole("alert");
    expect(fetch).not.toHaveBeenCalled();
    expect(localStorage.getItem("platform_token")).toBeNull();
  });

  it("does not restore a pending sign-in after another tab signs out", async () => {
    let complete!: (response: Response) => void;
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith("/login")
      ? new Promise<Response>(resolve => { complete = resolve; }) : response({ user })));
    gate(); await submit();
    await waitFor(() => expect(complete).toBeDefined());
    window.dispatchEvent(new StorageEvent("storage", { key: "platform_token", newValue: null }));
    complete(response({ token }));
    await waitFor(() => expect(screen.getByRole("button", { name: /^Sign in$/ }).hasAttribute("disabled")).toBe(false));
    expect(localStorage.getItem("platform_token")).toBeNull();
    expect(screen.queryByText("Protected fixture")).toBeNull();
  });
});
