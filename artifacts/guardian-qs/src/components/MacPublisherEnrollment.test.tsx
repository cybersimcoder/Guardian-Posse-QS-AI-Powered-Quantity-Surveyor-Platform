import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MacPublisherEnrollment } from "./MacPublisherEnrollment";

const auth = vi.hoisted(() => ({ userId: "test-owner", authSource: "clerk",
  isSignedIn: true, getApiToken: vi.fn(async () => "test-session") }));
vi.mock("@/lib/authContext", () => ({ useAuth: () => auth }));
vi.mock("@/lib/api", () => ({ getApiBase: () => "/api-server" }));
const request = { version: 1, nodeId: "existing-mac-encoder", nodeLabel: "Mac Encoder",
  mode: "encoder", credentialId: "existing-key", publicKeyPem: "-----BEGIN PUBLIC KEY-----\nfixture\n-----END PUBLIC KEY-----",
  fingerprint: "a".repeat(64) };
describe("Mac public publisher enrollment", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "clerk");
    auth.getApiToken.mockReset().mockResolvedValue("test-session"); vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
  function approve(text = JSON.stringify(request)) {
    fireEvent.change(screen.getByLabelText("Public enrollment request"), { target: { value: text } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Enroll public key" }));
  }
  it("requires explicit approval before sending public material", () => {
    render(<MacPublisherEnrollment onEnrolled={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Public enrollment request"), { target: { value: JSON.stringify(request) } });
    expect(screen.getByRole("button", { name: "Enroll public key" }).hasAttribute("disabled")).toBe(true);
    expect(fetch).not.toHaveBeenCalled();
  });
  it("binds through authenticated owner enrollment, refreshes and never says live", async () => {
    const refreshed = vi.fn();
    vi.mocked(fetch).mockResolvedValue(Response.json({ ok: true, nodeId: request.nodeId,
      credentialId: request.credentialId, publicKeyFingerprint: request.fingerprint }));
    render(<MacPublisherEnrollment onEnrolled={refreshed} />);
    approve();
    await waitFor(() => expect(refreshed).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledWith("/api-server/api/nucleus/field/enroll-mine",
      expect.objectContaining({ method: "POST", body: JSON.stringify(request),
        headers: { "Content-Type": "application/json", Authorization: "Bearer test-session" } }));
    expect(screen.getByRole("status").textContent).toContain("NOT live yet");
    expect((screen.getByLabelText("Public enrollment request") as HTMLTextAreaElement).value).toBe("");
  });
  it("rejects private material without sending it", async () => {
    render(<MacPublisherEnrollment onEnrolled={vi.fn()} />);
    approve(JSON.stringify({ publicKeyPem: ["-----BEGIN ", "PRIVATE KEY-----"].join("") }));
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("never private keys"));
    expect(fetch).not.toHaveBeenCalled();
  });
  it("uses the distinct native enrollment route with cookies omitted in explicit local builds", async () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "local");
    const refreshed = vi.fn();
    vi.mocked(fetch).mockResolvedValue(Response.json({ ok: true, nodeId: request.nodeId,
      credentialId: request.credentialId, publicKeyFingerprint: request.fingerprint }));
    render(<MacPublisherEnrollment onEnrolled={refreshed} />);
    expect(screen.getByText(/Offline enrollment requires a signed-in local administrator/)).toBeTruthy();
    approve();
    await waitFor(() => expect(refreshed).toHaveBeenCalledOnce());
    expect(fetch).toHaveBeenCalledWith("/api-server/api/nucleus/field/enroll-local",
      expect.objectContaining({ credentials: "omit", body: JSON.stringify(request) }));
  });
  it("keeps a local administrator denial visible without retrying or replacing keys", async () => {
    vi.stubEnv("VITE_GP_AUTH_MODE", "local");
    const refreshed = vi.fn();
    vi.mocked(fetch).mockResolvedValue(Response.json({ error: "local_administrator_enrollment_approval_required" }, { status: 403 }));
    render(<MacPublisherEnrollment onEnrolled={refreshed} />); approve();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("Verified administrator"));
    expect(fetch).toHaveBeenCalledOnce(); expect(refreshed).not.toHaveBeenCalled();
  });
  it("does not rotate an existing identity after conflict", async () => {
    const refreshed = vi.fn();
    vi.mocked(fetch).mockResolvedValue(Response.json({ error: "duplicate" }, { status: 409 }));
    render(<MacPublisherEnrollment onEnrolled={refreshed} />);
    approve();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("do not rotate"));
    expect(refreshed).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenCalledOnce();
  });
  it("rejects an acknowledgement for another key", async () => {
    vi.mocked(fetch).mockResolvedValue(Response.json({ ok: true, nodeId: request.nodeId,
      credentialId: "other-key", publicKeyFingerprint: request.fingerprint }));
    render(<MacPublisherEnrollment onEnrolled={vi.fn()} />);
    approve();
    await waitFor(() => expect(screen.getByRole("status").textContent).toContain("does not match"));
  });
});
