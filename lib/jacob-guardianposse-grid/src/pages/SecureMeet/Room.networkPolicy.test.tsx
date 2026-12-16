import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import Room from "./Room";

const state = vi.hoisted(() => ({
  call: {
    status: "Peer connection established", connected: true, remote: null, screen: null,
    sharing: false, sharePending: false, events: [], error: "", signaling: true,
    iceProfile: "local-only", evidence: [] as object[], evidencePending: false,
    collectEvidence: vi.fn(), cleanup: vi.fn(), share: vi.fn(),
  },
}));
vi.mock("wouter", () => ({ useParams: () => ({ roomId: "guest-room-code" }), useLocation: () => ["/", vi.fn()] }));
vi.mock("./MeetingShell", () => ({ MeetingShell: ({ children }: any) => <>{children}</> }));
vi.mock("./meetingFlow", () => ({
  parseMeetingCode: (value: string) => value,
  readMeetingPreferences: () => ({ mic: false, cam: false, name: "Synthetic participant" }),
  meetingJoinLink: () => "https://hub.example.test/guest-room-code", meetingLocalPath: () => "/preview",
  clearMeetingPreferences: vi.fn(),
}));
vi.mock("./useMeetingMedia", () => ({ useMeetingMedia: () => ({
  stream: null, choices: { mic: false, cam: false }, ready: true, error: "",
  choose: vi.fn(), stop: vi.fn(),
}) }));
vi.mock("./useMeetingCall", () => ({ useMeetingCall: () => state.call }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); state.call.iceProfile = "local-only"; state.call.evidence = []; });

describe("network policy and evidence in the room", () => {
  it("discloses the local-only restriction and lets the user request evidence", () => {
    vi.stubGlobal("RTCPeerConnection", class {});
    render(<Room />);
    expect(screen.getByText(/no STUN or TURN provider is configured/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Browser session events/ }));
    fireEvent.click(screen.getByRole("button", { name: "Check connection evidence" }));
    expect(state.call.collectEvidence).toHaveBeenCalledOnce();
  });
  it("does not equate configured TURN with cross-network qualification", () => {
    vi.stubGlobal("RTCPeerConnection", class {});
    state.call.iceProfile = "self-hosted-turn";
    render(<Room />);
    expect(screen.getByText(/relay-only routing.*not proof of cross-network qualification/)).toBeTruthy();
  });
  it("exports samples without the private room code or invite link and retains non-CUI limits", () => {
    vi.stubGlobal("RTCPeerConnection", class {});
    let content = "";
    vi.stubGlobal("Blob", class { constructor(parts: string[]) { content = parts.join(""); } });
    URL.createObjectURL = vi.fn(() => "blob:synthetic");
    URL.revokeObjectURL = vi.fn();
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    state.call.evidence = [{ profile: "local-only", selectedPair: null, media: [] }];
    render(<Room />);
    fireEvent.click(screen.getByRole("button", { name: /Browser session events/ }));
    fireEvent.click(screen.getByRole("button", { name: "Download browser events" }));
    expect(JSON.parse(content)).toMatchObject({ cuiAllowed: false, identityVerified: false, crossNetworkQualified: false,
      connectionSamples: state.call.evidence });
    expect(content).not.toMatch(/guest-room-code|hub.example.test|roomId/);
  });
});
