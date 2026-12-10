/**
 * Smoke test — Guardian QS KojieHub page (static)
 */
import React from "react";
import { describe, it, expect, afterEach, beforeEach, beforeAll, vi } from "vitest";
import { render, cleanup, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

beforeEach(() => {
  window.history.replaceState(null, "", "/");
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({
    ok: true, systems: [], upCount: 0, total: 0, peers: [], nodes: [], packs: [],
  }), { status: 200, headers: { "Content-Type": "application/json" } })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({
    userEmail: "kojie@guardianposse.com",
    isLoaded: true,
    isSignedIn: true,
    apiSessionStatus: "ready",
    signOut: vi.fn(),
    getApiToken: async () => "test-session",
  }),
}));
vi.mock("wouter", () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) =>
    <a href={href}>{children}</a>,
  useLocation: () => ["/", vi.fn()],
  useParams: () => ({}),
  useRoute: () => [false, {}],
}));

let Cmp: React.ComponentType;
async function load() {
  if (!Cmp) { const m = await import("../KojieHub"); Cmp = m.default; }
  return Cmp;
}
beforeAll(async () => { await load(); }, 20_000);
function renderHub(C: React.ComponentType) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><C /></QueryClientProvider>);
}

describe("KojieHub — static smoke", () => {
  it("renders without throwing", async () => {
    const C = await load();
    expect(() => renderHub(C)).not.toThrow();
  });
  it("renders non-empty content", async () => {
    const C = await load();
    renderHub(C);
    expect(document.body.textContent?.length ?? 0).toBeGreaterThan(20);
  });
  it("does not render a runtime-error overlay", async () => {
    const C = await load();
    renderHub(C);
    expect(document.querySelector("[data-plugin-runtime-error-modal]")).toBeNull();
  });
  it("keeps the authenticated Pen Testing Pi and HAK5 installer prominent", async () => {
    const C = await load();
    renderHub(C);
    expect(screen.getByRole("heading", { name: "Pen Testing Pi + HAK5 integrations" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: "Generate Install Command" }).length).toBeGreaterThan(0);
  });
  it("keeps branded actionable navigation and all workspace and fleet selectors working", async () => {
    const C = await load();
    renderHub(C);
    expect(screen.getByRole("heading", { name: "Guardian Posse Hub" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Add a Pi" }).getAttribute("href")).toBe("/pi-crossover-provision");
    const workspaces = screen.getByRole("tablist", { name: "Hub workspaces" });
    const select = async (name: RegExp) => {
      const tab = within(workspaces).getByRole("tab", { name });
      fireEvent.mouseDown(tab, { button: 0, ctrlKey: false });
      await waitFor(() => expect(tab.getAttribute("aria-selected")).toBe("true"));
      expect(screen.getByRole("tabpanel").getAttribute("aria-labelledby")).toBe(tab.id);
    };
    await select(/Pi Installer & Scripts/);
    expect(screen.queryByRole("heading", { name: "Pen Testing Pi + HAK5 integrations" })).toBeNull();
    await select(/Fleet Deploy/);
    for (const name of [/^Quick Install/, /^Nodes/, /^Configure/, /^Reference/]) {
      const button = within(screen.getByRole("tabpanel")).getByRole("button", { name });
      fireEvent.click(button);
      expect(button.getAttribute("aria-pressed")).toBe("true");
    }
    await select(/^Installation/);
    expect(screen.getByRole("heading", { name: "Pen Testing Pi + HAK5 integrations" })).toBeTruthy();
  }, 20_000);
  it("opens each installation layer and platform without generating an installer automatically", async () => {
    const C = await load();
    renderHub(C);
    for (const name of [/^Windows Windows/, /^Linux \/ Pi Ubuntu/, /^macOS MacBook/]) {
      fireEvent.click(screen.getByRole("button", { name }));
    }
    fireEvent.click(screen.getByRole("button", { name: /^Edge Server/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Mac Mini Edge LAN/ }));
    expect(screen.getByTestId("input-mac-mini-hub-url")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /^Pi Field Agent/ }));
    expect(screen.getByText("Know your Hub IP first")).toBeTruthy();
    expect(vi.mocked(fetch).mock.calls.some(([url]) => String(url).includes("/script/signed-url"))).toBe(false);
  });
  it("reports a failed health request rather than treating it as readiness", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 503 })));
    const C = await load();
    renderHub(C);
    expect(await screen.findByText(/Service observations unavailable \(HTTP 503\)/)).toBeTruthy();
    expect(screen.queryByText("READY")).toBeNull();
    expect(screen.queryByText("FreeRTOS POSIX · 5/5 PASS")).toBeNull();
  });
  it("honors bookmarked Pi installer workspaces and rejects partial mesh snapshots without crashing", async () => {
    window.history.replaceState(null, "", "/kojie?workspace=pi-scripts");
    const C = await load();
    renderHub(C);
    expect(screen.getByRole("tab", { name: /Pi Installer & Scripts/ }).getAttribute("aria-selected")).toBe("true");
    expect(await screen.findByText("Mesh observations returned an incomplete response.")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "Guardian Posse Hub" })).toBeTruthy();
  });
  it("generates signed fleet commands only on request and clears them when the selected target changes", async () => {
    const request = vi.mocked(fetch);
    request.mockImplementation(async (url) => new Response(JSON.stringify(String(url).includes("/script/signed-url")
      ? { scriptUrl: "https://installer.example/install.sh?token=a'b" }
      : { ok: true, systems: [], peers: [], nodes: [], packs: [] }),
    { status: 200, headers: { "Content-Type": "application/json" } }));
    window.history.replaceState(null, "", "/kojie?workspace=fleet-deploy");
    const C = await load();
    renderHub(C);
    const generate = screen.getByRole("button", { name: "Generate Signed Install Command" });
    expect(request.mock.calls.some(([url]) => String(url).includes("/script/signed-url"))).toBe(false);
    fireEvent.click(generate);
    const command = await screen.findByText(/curl -fsSL 'https:\/\/installer.example/);
    expect(command.textContent).toContain(`a'"'"'b`);
    expect(request).toHaveBeenCalledWith(expect.stringContaining("/api/kojie/pi/script/signed-url?target="),
      expect.objectContaining({ headers: { Authorization: "Bearer test-session" } }));
    const target = within(screen.getByRole("tabpanel")).getAllByRole("combobox")[0] as HTMLSelectElement;
    fireEvent.change(target, { target: { value: target.options[1].value } });
    expect(screen.queryByText(/curl -fsSL 'https:\/\/installer.example/)).toBeNull();
    expect(screen.queryByRole("link", { name: "View Script" })).toBeNull();
    // Background telemetry can also fetch after changing tabs/targets. Bind
    // the denial to its endpoint rather than whichever request runs next.
    request.mockImplementation(async (url) => String(url).includes("/script/signed-url")
      ? new Response(JSON.stringify({ error: "Installer denied" }), { status: 403 })
      : new Response(JSON.stringify({ ok: true, systems: [], peers: [], nodes: [], packs: [] }),
        { status: 200, headers: { "Content-Type": "application/json" } }));
    fireEvent.click(screen.getByRole("button", { name: "Generate Signed Install Command" }));
    expect(await screen.findByRole("alert")).toHaveProperty("textContent", "Installer denied");
    expect(screen.queryByText(/curl -fsSL 'https:\/\/installer.example/)).toBeNull();
  });
});
