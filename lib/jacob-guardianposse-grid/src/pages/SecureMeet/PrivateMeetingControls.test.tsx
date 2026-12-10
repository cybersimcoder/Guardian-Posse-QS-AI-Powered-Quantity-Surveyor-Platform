import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({
  token: vi.fn(async () => "synthetic-cloud-token"), userId: "synthetic-alice",
  command: vi.fn(), navigate: vi.fn(), error: "", cleanup: vi.fn(),
}));
vi.mock("@clerk/react", () => ({ useAuth: () => ({ getToken: mocks.token, userId: mocks.userId }) }));
vi.mock("wouter", () => ({ useParams: () => ({ roomId: "private-12345678-1234-1234-1234-123456789012" }),
  useLocation: () => ["/", mocks.navigate], Link: ({ children }: any) => <a>{children}</a> }));
vi.mock("./privateMeetingApi", async original => ({
  ...await original<typeof import("./privateMeetingApi")>(), privateMeetingCommand: mocks.command,
}));
vi.mock("./useMeetingCall", () => ({ useMeetingCall: () => ({ connected: false, signaling: true, admitted: true,
  status: "Waiting for another participant", error: mocks.error, remote: null, screen: null, events: [], cleanup: mocks.cleanup }) }));
import { CreatePrivateMeeting, PrivateMeetingAccess } from "./PrivateMeetingControls";
import Room from "./Room";
import { saveMeetingPreferences } from "./meetingFlow";
const room = "private-12345678-1234-1234-1234-123456789012";
beforeEach(() => {
  mocks.command.mockReset(); mocks.navigate.mockReset(); mocks.cleanup.mockReset();
  mocks.userId = "synthetic-alice"; mocks.error = "";
  sessionStorage.clear();
  window.history.replaceState(null, "", `/secure-meet/room/${room}?workspace=alpha`);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("private room browser controls", () => {
  it("creates only from the server directory and explicit non-CUI confirmation", async () => {
    mocks.command.mockResolvedValueOnce({ members: [{ memberId: 22, email: "bob@example.test" }] })
      .mockResolvedValueOnce({ roomId: room });
    render(<CreatePrivateMeeting />);
    fireEvent.change(screen.getByLabelText("Workspace slug"), { target: { value: "alpha" } });
    fireEvent.click(screen.getByText("Load approved members"));
    await screen.findByText("bob@example.test");
    fireEvent.change(screen.getByLabelText("Approved participant"), { target: { value: "22" } });
    expect((screen.getByText("Create private meeting") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText(/I confirm/));
    fireEvent.click(screen.getByText("Create private meeting"));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(`/secure-meet/prejoin/${room}?workspace=alpha`));
    expect(mocks.command).toHaveBeenLastCalledWith("alpha", { action: "create", peerMemberId: 22, nonCuiConfirmed: true }, "synthetic-cloud-token");
  });
  it("does not render a room after a denied admission or expose old access across identities", async () => {
    mocks.command.mockResolvedValueOnce({ roomId: room, canRevoke: true, expiresAt: Date.now() + 60_000 })
      .mockRejectedValueOnce(new Error("Private access denied"));
    const view = render(<PrivateMeetingAccess roomId={room}>{() => <div>Private room content</div>}</PrivateMeetingAccess>);
    await screen.findByText("Private room content");
    mocks.userId = "synthetic-eve";
    view.rerender(<PrivateMeetingAccess roomId={room}>{() => <div>Private room content</div>}</PrivateMeetingAccess>);
    expect(screen.queryByText("Private room content")).toBeNull();
    await screen.findByText("Private access denied");
    expect(screen.queryByText("Private room content")).toBeNull();
  });
  it("stops device capture on private access loss, separately from media connectivity", async () => {
    mocks.command.mockResolvedValue({ roomId: room, canRevoke: true, expiresAt: Date.now() + 60_000 });
    const stop = vi.fn(), track = { stop, kind: "audio", enabled: true, readyState: "live" };
    const stream = { getTracks: () => [track], getAudioTracks: () => [track], getVideoTracks: () => [] };
    vi.stubGlobal("RTCPeerConnection", class {});
    vi.stubGlobal("navigator", { mediaDevices: { getUserMedia: vi.fn(async () => stream) } });
    saveMeetingPreferences(room, { mic: true, cam: false, name: "Local label" });
    const view = render(<Room />);
    await screen.findByText(/Identity admission: workspace-approved. Media connectivity: not connected/);
    await waitFor(() => expect(screen.getByText("Mute microphone").hasAttribute("disabled")).toBe(false));
    mocks.error = "Private access expired or was revoked.";
    await act(async () => view.rerender(<Room />));
    await waitFor(() => expect(stop).toHaveBeenCalled());
    expect(mocks.cleanup).toHaveBeenCalled();
    expect(screen.getByText(/Private access ended; media stopped/)).toBeTruthy();
  });
  it("exposes explicit owner revocation without sending mail", async () => {
    mocks.command.mockResolvedValueOnce({ roomId: room, canRevoke: true, expiresAt: Date.now() + 60_000 })
      .mockResolvedValueOnce({ revoked: true });
    saveMeetingPreferences(room, { mic: false, cam: false, name: "Local" });
    render(<Room />);
    fireEvent.click(await screen.findByText("End private access for everyone"));
    await screen.findByText(/Both participants have lost access/);
    expect(mocks.command).toHaveBeenLastCalledWith("alpha", { action: "revoke", roomId: room }, "synthetic-cloud-token");
  });
});
