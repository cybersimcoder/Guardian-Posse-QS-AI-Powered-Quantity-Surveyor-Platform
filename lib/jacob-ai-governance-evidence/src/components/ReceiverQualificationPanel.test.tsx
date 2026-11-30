import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
vi.mock("@/pages/NuclearCompliance/api", () => ({
  apiFetch: vi.fn(), useCollectionProjects: () => ({ data: [{ id: 7, name: "Owned project" }, { id: 8, name: "Second project" }], isLoading: false }),
}));
import { apiFetch } from "@/pages/NuclearCompliance/api";
import ReceiverQualificationPanel from "./ReceiverQualificationPanel";
const report = { schema: "gp-engineering-receiver-qualification/v1", projectId: 7,
  checkedAt: "2026-10-23T12:00:00Z", state: "BLOCKED", qualified: false,
  checks: [{ id: "capabilities", label: "Protected receiver contract", status: "FAIL", detail: "gp_relay_receiver_upgrade_required" }],
  evidenceShared: false, decisionAdmission: "NOT_AUTHORIZED", nextStep: "Upgrade the existing receiver without replacing its identity." };
let stored: unknown = null;
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
  <ReceiverQualificationPanel /></QueryClientProvider>);
beforeEach(() => {
  localStorage.clear();
  localStorage.setItem("gp_session_token", "fixture-session");
  stored = null; vi.clearAllMocks();
  vi.mocked(apiFetch).mockImplementation(async (path, options) => {
    if (options?.method === "POST") { stored = { qualification: report, receiptId: 42 }; return stored; }
    return path.includes("/projects/8/") ? { qualification: null, receiptId: null } : stored ?? { qualification: null, receiptId: null };
  });
});
afterEach(() => { cleanup(); localStorage.clear(); });
describe("receiver qualification controls", () => {
  it("does not assume a project or invent a successful connection", () => {
    show();
    expect((screen.getByRole("button", { name: "Run receiver qualification" }) as HTMLButtonElement).disabled).toBe(true);
    expect(apiFetch).not.toHaveBeenCalled();
  });
  it("runs the exact scoped check, displays its blocker and reloads the retained observation", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Authorized project"), { target: { value: "7" } });
    await screen.findByText(/No retained qualification/);
    fireEvent.click(screen.getByRole("button", { name: "Run receiver qualification" }));
    await screen.findByText("Blocked — receiver not qualified");
    expect(apiFetch).toHaveBeenCalledWith("/nuclear-evidence-broker/projects/7/receiver/qualification", { method: "POST", body: "{}" });
    expect(screen.getByText("gp_relay_receiver_upgrade_required")).toBeTruthy();
    expect(screen.getByText(/Evidence shared: no/)).toBeTruthy();
    cleanup(); show();
    fireEvent.change(screen.getByLabelText("Authorized project"), { target: { value: "7" } });
    await screen.findByText("Blocked — receiver not qualified");
    expect(screen.getByText(/Receipt 42/)).toBeTruthy();
  });
  it("clears the previous project's report when scope changes", async () => {
    stored = { qualification: report, receiptId: 42 }; show();
    fireEvent.change(screen.getByLabelText("Authorized project"), { target: { value: "7" } });
    await screen.findByText("Blocked — receiver not qualified");
    fireEvent.change(screen.getByLabelText("Authorized project"), { target: { value: "8" } });
    await screen.findByText(/No retained qualification/);
    expect(screen.queryByText("gp_relay_receiver_upgrade_required")).toBeNull();
  });
  it("shows history failure as an error, not an empty collection", async () => {
    vi.mocked(apiFetch).mockRejectedValue(new Error("project_access_denied")); show();
    fireEvent.change(screen.getByLabelText("Authorized project"), { target: { value: "7" } });
    await screen.findByRole("alert");
    expect(screen.queryByText(/No retained qualification/)).toBeNull();
    expect(screen.getByRole("button", { name: "Retry saved qualification" })).toBeTruthy();
  });
  it("does not fabricate a retained receipt when qualification fails", async () => {
    show();
    fireEvent.change(screen.getByLabelText("Authorized project"), { target: { value: "7" } });
    await screen.findByText(/No retained qualification/);
    vi.mocked(apiFetch).mockRejectedValue(new Error("receiver_qualification_unavailable"));
    fireEvent.click(screen.getByRole("button", { name: "Run receiver qualification" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("receiver_qualification_unavailable"));
    expect(screen.queryByText(/Receipt 42/)).toBeNull();
  });
});
