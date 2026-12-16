// Synthetic provider and HTTP responses only. Never import the real app graph.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { CustomerProjectWorkspace } from "../CustomerWorkspace";

const state = vi.hoisted(() => ({
  user: { id: "user_synthetic_A" } as { id: string } | null,
  loaded: true,
  getToken: vi.fn(),
}));
vi.mock("@clerk/react", () => ({
  useUser: () => ({ user: state.user, isLoaded: state.loaded }),
  useAuth: () => ({ getToken: state.getToken }),
  useClerk: () => ({ signOut: vi.fn() }),
  ClerkProvider: ({ children }: { children: React.ReactNode }) => children,
  SignIn: () => null,
}));
vi.mock("../HostedEmailAccount", () => ({ default: () => null }));
const project = { id: "11111111-1111-4111-8111-111111111111", name: "Synthetic project",
  address: null, clientName: null, createdAt: "2033-05-18T03:33:20Z" };
const reply = (body: object, status = 200) => ({ ok: status < 400, status, json: async () => body });
beforeEach(() => {
  state.user = { id: "user_synthetic_A" }; state.loaded = true;
  state.getToken.mockReset().mockResolvedValue("synthetic.session.token");
  vi.stubGlobal("fetch", vi.fn(async (_path, options) =>
    reply(options?.method === "POST" ? { access: "granted" } : { projects: [project] })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("restricted customer metadata workspace", () => {
  it("makes no request when signed out or loading", () => {
    state.user = null;
    const view = render(<CustomerProjectWorkspace />);
    expect(screen.getByText("Sign in to open your workspace.")).toBeTruthy();
    state.loaded = false; view.rerender(<CustomerProjectWorkspace />);
    expect(screen.getByRole("status").textContent).toMatch(/Checking/);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("exchanges the Clerk session and lists actual mocked response rows, never demo fallback", async () => {
    render(<CustomerProjectWorkspace />);
    await screen.findByRole("button", { name: project.name });
    expect(fetch).toHaveBeenCalledWith("/api/customer/session", expect.objectContaining({
      method: "POST", credentials: "omit", cache: "no-store",
      headers: { Authorization: "Bearer synthetic.session.token" },
    }));
    expect(fetch).toHaveBeenCalledWith("/api/customer/projects", expect.anything());
    expect(screen.getByText(/AI, uploads, billing checkout/)).toBeTruthy();
  });
  it("never lists projects when access is denied", async () => {
    vi.mocked(fetch).mockResolvedValue(reply({}, 403) as Response);
    render(<CustomerProjectWorkspace />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/not provisioned/);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(project.name)).toBeNull();
  });
  it("creates project metadata without passing an owner or role", async () => {
    render(<CustomerProjectWorkspace />);
    await screen.findByRole("button", { name: project.name });
    vi.mocked(fetch).mockResolvedValue(reply({ project: { ...project,
      id: "22222222-2222-4222-8222-222222222222", name: "New metadata" } }) as Response);
    fireEvent.change(screen.getByLabelText("Project name"), { target: { value: "New metadata" } });
    fireEvent.click(screen.getByRole("button", { name: "Create project" }));
    await screen.findByRole("article");
    expect(fetch).toHaveBeenLastCalledWith("/api/customer/projects", expect.objectContaining({
      method: "POST", body: JSON.stringify({ name: "New metadata" }),
    }));
  });
  it("reopens the selected project through the allowlisted detail path", async () => {
    render(<CustomerProjectWorkspace />);
    const button = await screen.findByRole("button", { name: project.name });
    vi.mocked(fetch).mockResolvedValue(reply({ project }) as Response);
    fireEvent.click(button);
    await screen.findByRole("article");
    expect(fetch).toHaveBeenLastCalledWith(`/api/customer/projects/${project.id}`, expect.anything());
  });
  it("shows a generic service failure without reporting a successful save", async () => {
    state.getToken.mockRejectedValue(new Error("synthetic-private-provider-detail"));
    render(<CustomerProjectWorkspace />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/No successful save/);
    expect(screen.queryByText(/synthetic-private/)).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("drops stale list responses after switching identity", async () => {
    let complete: ((value: Response) => void) | undefined;
    vi.mocked(fetch).mockImplementation(async path => String(path).endsWith("/session")
      ? reply({ access: "granted" }) as Response
      : new Promise<Response>(resolve => { complete = resolve; }));
    const view = render(<CustomerProjectWorkspace />);
    await waitFor(() => expect(complete).toBeDefined());
    state.user = null;
    view.rerender(<CustomerProjectWorkspace />);
    await act(async () => { complete!(reply({ projects: [project] }) as Response); });
    expect(screen.queryByText(project.name)).toBeNull();
    expect(screen.getByText("Sign in to open your workspace.")).toBeTruthy();
  });
  it("rejects malformed successful responses instead of rendering a blank page", async () => {
    vi.mocked(fetch).mockResolvedValue(reply({ unrelated: true }) as Response);
    render(<CustomerProjectWorkspace />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/service is unavailable/);
    expect(screen.queryByText(project.name)).toBeNull();
  });
  it("does not send a request after a delayed token resolves for a signed-out identity", async () => {
    let finish: ((token: string) => void) | undefined;
    state.getToken.mockImplementation(() => new Promise(resolve => { finish = resolve; }));
    const view = render(<CustomerProjectWorkspace />);
    await waitFor(() => expect(finish).toBeDefined());
    state.user = null; view.rerender(<CustomerProjectWorkspace />);
    await act(async () => { finish!("synthetic.session.token"); });
    expect(fetch).not.toHaveBeenCalled();
  });
});
