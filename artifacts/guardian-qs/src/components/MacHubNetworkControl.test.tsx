import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const api = vi.hoisted(() => ({ s: vi.fn(), o: vi.fn(), d: vi.fn() }));
const auth = vi.hoisted(() => ({ v: { isSignedIn: true, userId: "u1", getApiToken: async () => "tok" } as any }));
vi.mock("@workspace/api-client-react", () => ({
  getMacHubNetworkStatus: api.s, observeMacHubNetwork: api.o, createMacHubNetworkDraft: api.d,
}));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth.v }));
import { MacHubNetworkControl } from "./MacHubNetworkControl";

const status = { state: "NOT_READY", nativeHost: true, expectedPlatform: "darwin", executionEnabled: false, cloudAuthority: "NOT_PAIRED",
  regulatoryApplicability: "UNCONFIGURED", agents: [], capabilities: [], blockers: [] };
const base = { observedAt: "t", digest: "d1", macOSVersion: "26", managementInterfaces: ["en0"], gaps: [],
  services: [
    { name: "Ethernet", interface: "en0", disabled: false, management: true, dnsServers: ["1.1.1.1"], dnsState: "explicit" },
    { name: "Wi-Fi", interface: "en1", disabled: false, management: false, dnsServers: ["8.8.8.8"], dnsState: "explicit" },
  ] };
afterEach(() => { cleanup(); vi.clearAllMocks(); auth.v = { isSignedIn: true, userId: "u1", getApiToken: async () => "tok" }; });

describe("MacHubNetworkControl", () => {
  it("hosted view makes no calls", () => {
    render(<MacHubNetworkControl localAccount={false} />);
    expect(screen.getByText(/NOT_READY/)).toBeTruthy();
    expect(api.s).not.toHaveBeenCalled();
  });
  it("shows role denial", async () => {
    api.s.mockRejectedValue({ status: 403 });
    render(<MacHubNetworkControl localAccount />);
    await screen.findByText(/not an active admin/);
  });
  it("observes only on click with bearer/omit, excludes management, drafts unsigned", async () => {
    api.s.mockResolvedValue(status); api.o.mockResolvedValue(base);
    api.d.mockResolvedValue({ state: "DRAFT_UNAPPROVED", signed: false, approval: null, executionEnabled: false, rollback: { qualified: false }, blockers: [] });
    render(<MacHubNetworkControl localAccount />);
    await screen.findByTestId("mac-network-status");
    expect(api.o).not.toHaveBeenCalled();
    expect(api.s.mock.calls[0][0]).toMatchObject({ credentials: "omit", headers: { Authorization: "Bearer tok" } });
    fireEvent.click(screen.getByText("Run read-only observation"));
    await screen.findByTestId("mac-network-observation");
    const opts = Array.from(screen.getByLabelText("Service").querySelectorAll("option")).map(o => o.textContent);
    expect(opts).toContain("Wi-Fi"); expect(opts).not.toContain("Ethernet");
    fireEvent.change(screen.getByLabelText("Service"), { target: { value: "Wi-Fi" } });
    fireEvent.change(screen.getByLabelText("DNS servers"), { target: { value: "192.0.2.1, 2001:db8::53" } });
    fireEvent.change(screen.getByLabelText("Reason"), { target: { value: "Review isolated service DNS" } });
    fireEvent.click(screen.getByText("Create unsigned draft"));
    await screen.findByTestId("mac-network-draft");
    expect(api.d.mock.calls[0][0]).toMatchObject({ service: "Wi-Fi", observedDigest: "d1", domain: "home", dnsServers: ["192.0.2.1", "2001:db8::53"] });
    expect(screen.queryByText(/apply|approve/i, { selector: "button" })).toBeNull();
  });
  it("clears observation on identity change", async () => {
    api.s.mockResolvedValue(status); api.o.mockResolvedValue(base);
    const { rerender } = render(<MacHubNetworkControl localAccount />);
    await screen.findByTestId("mac-network-status");
    fireEvent.click(screen.getByText("Run read-only observation"));
    await screen.findByTestId("mac-network-observation");
    auth.v = { ...auth.v, userId: "u2" };
    rerender(<MacHubNetworkControl localAccount />);
    await waitFor(() => expect(screen.queryByTestId("mac-network-observation")).toBeNull());
  });
  it("drops a late observation response after the local identity changes", async () => {
    let resolve: (value: typeof base) => void = () => {};
    api.s.mockResolvedValue(status);
    api.o.mockImplementation(() => new Promise<typeof base>(done => { resolve = done; }));
    const { rerender } = render(<MacHubNetworkControl localAccount />);
    await screen.findByTestId("mac-network-status");
    fireEvent.click(screen.getByText("Run read-only observation"));
    await waitFor(() => expect(api.o).toHaveBeenCalledOnce());
    auth.v = { ...auth.v, userId: "u2" };
    rerender(<MacHubNetworkControl localAccount />);
    await act(async () => { resolve(base); });
    expect(screen.queryByTestId("mac-network-observation")).toBeNull();
  });
  it("does not enable native observation for a cloud source", async () => {
    api.s.mockResolvedValue({ ...status, nativeHost: false });
    render(<MacHubNetworkControl localAccount />);
    await screen.findByTestId("mac-network-status");
    expect((screen.getByText("Run read-only observation") as HTMLButtonElement).disabled).toBe(true);
    expect(api.o).not.toHaveBeenCalled();
  });
});
