import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const api = vi.hoisted(() => ({ platform: vi.fn(), workspace: vi.fn(), preparePlatform: vi.fn(), prepareWorkspace: vi.fn(), token: vi.fn() }));
vi.mock("@workspace/api-client-react", () => ({
  getPlatformSecureCommsEnrollments: api.platform, getWorkspaceSecureCommsEnrollments: api.workspace,
  preparePlatformSecureCommsAdmins: api.preparePlatform, prepareWorkspaceSecureCommsAdmins: api.prepareWorkspace,
}));
vi.mock("@/lib/secure-comms-auth", () => ({ getSecureCommsCloudToken: api.token }));
vi.mock("@/components/cui/EnclaveOperations", () => ({ SecureMessageEnclave: () => <div>LIVE_ENCLAVE_TRANSPORT</div> }));
import { SecureCommsEnrollment } from "./SecureCommsEnrollment";
import SecureCommsHub from "@/pages/SecureCommsHub";
const response = (workspace: string | null = null, count = 0) => ({
  scope: workspace ? "workspace" : "platform", workspaceSlug: workspace,
  enrollments: count ? [{ id: "pending-id", email: "admin@example.test", sourceRole: workspace ? "superuser" : "platform_admin",
    status: "pending_identity_and_credentials", sourceEligible: true, createdAt: "2026-10-24T12:00:00.000Z" }] : [],
  activation: "requires_verified_enclave_enrollment", preparedCount: count,
});
beforeEach(() => {
  window.history.replaceState({}, "", "/guardian-crm/secure-comms");
  api.platform.mockReset().mockResolvedValue(response());
  api.workspace.mockReset().mockImplementation(async slug => response(slug));
  api.preparePlatform.mockReset().mockResolvedValue(response(null, 1));
  api.prepareWorkspace.mockReset().mockImplementation(async slug => response(slug, 1));
  api.token.mockReset().mockReturnValue("test-session");
});
afterEach(cleanup);
describe("pending enrollment controls", () => {
  it("prepares the authenticated platform directory without user-supplied recipients", async () => {
    render(<SecureCommsEnrollment />);
    await screen.findByText(/No pending registrations/);
    fireEvent.click(screen.getByRole("button", { name: "Prepare current admins" }));
    await screen.findByText("admin@example.test");
    expect(api.preparePlatform).toHaveBeenCalledWith(expect.objectContaining({ headers: { Authorization: "Bearer test-session" } }));
    expect(api.prepareWorkspace).not.toHaveBeenCalled();
    expect(screen.getByText(/No account, certificate, key or CUI access was created/)).toBeTruthy();
  });
  it("keeps a White Label handoff inside its requested enrollment scope", async () => {
    window.history.replaceState({}, "", "/guardian-crm/secure-comms?workspace=alpha");
    render(<SecureCommsEnrollment />);
    await screen.findByText(/No pending registrations/);
    fireEvent.click(screen.getByRole("button", { name: "Prepare current admins" }));
    await screen.findByText("admin@example.test");
    expect(api.prepareWorkspace).toHaveBeenCalledWith("alpha", expect.any(Object));
    expect(api.platform).not.toHaveBeenCalled();
    expect(api.preparePlatform).not.toHaveBeenCalled();
  });
  it("does not fall back to platform enrollment for an empty workspace", async () => {
    window.history.replaceState({}, "", "/guardian-crm/secure-comms?workspace=");
    render(<SecureCommsEnrollment />);
    await screen.findByRole("alert");
    expect(api.platform).not.toHaveBeenCalled();
    expect(api.workspace).not.toHaveBeenCalled();
  });
  it("rejects a response from the wrong workspace or claiming activation", async () => {
    api.platform.mockResolvedValue({ ...response(), activation: "active" });
    render(<SecureCommsEnrollment />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/pending-only contract/);
    expect(screen.queryByText(/No pending registrations/)).toBeNull();
  });
  it("fails explicitly without a signed-in session", async () => {
    api.token.mockReturnValue(null);
    render(<SecureCommsEnrollment />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/sign-in is required/);
    expect(api.platform).not.toHaveBeenCalled();
  });
  it("does not mount or read enclave transport for an unadmitted workspace", async () => {
    window.history.replaceState({}, "", "/guardian-crm/secure-comms?workspace=alpha");
    render(<SecureCommsHub />);
    await waitFor(() => expect(api.workspace).toHaveBeenCalled());
    expect(screen.getByText("Workspace CUI admission required")).toBeTruthy();
    expect(screen.queryByText("LIVE_ENCLAVE_TRANSPORT")).toBeNull();
  });
  it("preserves the existing platform enclave operations", async () => {
    render(<SecureCommsHub />);
    expect(screen.getByText("LIVE_ENCLAVE_TRANSPORT")).toBeTruthy();
    await screen.findByText(/No pending registrations/);
  });
});
