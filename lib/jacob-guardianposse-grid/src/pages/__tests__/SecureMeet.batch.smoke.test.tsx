import { afterEach, describe, it, expect, vi } from "vitest";
import { cleanup, render, screen, fireEvent } from "@testing-library/react";
import SecureMeetPreJoin from "../SecureMeet/PreJoin";
import SecureMeetLanding from "../SecureMeet/Landing";
import SecureMeetRoom from "../SecureMeet/Room";
import { saveMeetingPreferences } from "../SecureMeet/meetingFlow";
const { navigate } = vi.hoisted(() => ({ navigate: vi.fn() }));
vi.mock("wouter", () => ({
  useLocation: () => ["/", navigate], useParams: () => ({ roomId: "test-room" }),
  Link: ({ children, href }: any) => <a href={href}>{children}</a>,
}));
vi.mock("@workspace/brand-tokens/JacobIdentity", () => ({ JacobIdentity: () => <span>Jacob</span> }));
afterEach(() => { cleanup(); sessionStorage.clear(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });
function denyMedia() {
  const getUserMedia = vi.fn(() => Promise.reject(new DOMException("denied", "NotAllowedError")));
  vi.stubGlobal("navigator", { mediaDevices: { getUserMedia } });
  return getUserMedia;
}
describe("Secure Meet actual entry journey", () => {
  it("does not claim post-quantum media protection or submit notification requests", () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<SecureMeetLanding />);
    expect(screen.getByRole("button", { name: /Start meeting/ })).toBeTruthy();
    expect(screen.queryByText(/Every session sealed/i)).toBeNull();
    expect(screen.getAllByText(/unavailable/i).length).toBeGreaterThan(0);
    expect(fetcher).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Start meeting/ }));
    expect(navigate.mock.calls.at(-1)?.[0]).toMatch(/^\/secure-meet\/prejoin\/[a-f0-9-]{36}$/);
  });
  it("rejects invalid pasted links rather than navigating to another origin", () => {
    render(<SecureMeetLanding />);
    fireEvent.change(screen.getByLabelText("Meeting code or invite link"), { target: { value: "https://evil.example/secure-meet/room/test-room" } });
    fireEvent.click(screen.getByRole("button", { name: /^Join$/ }));
    expect(screen.getByRole("alert")).toBeTruthy();
  });
  it("requests devices only explicitly, recovers from denial with listen only, and preserves choices", async () => {
    const get = denyMedia();
    render(<SecureMeetPreJoin />);
    expect(get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Enable or apply device choices" }));
    expect((await screen.findByRole("alert")).textContent).toContain("permission was denied");
    expect((screen.getByRole("button", { name: "Join meeting" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Listen only" }));
    fireEvent.click(screen.getByRole("button", { name: "Join meeting" }));
    expect(JSON.parse(sessionStorage.getItem("jacob-meet-devices:test-room")!)).toMatchObject({ mic: false, cam: false });
    expect(navigate).toHaveBeenLastCalledWith("/secure-meet/room/test-room");
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("a direct room URL without recent preferences never starts capture", () => {
    const get = denyMedia(); render(<SecureMeetRoom />);
    expect(screen.getByRole("button", { name: "Go to device preview" })).toBeTruthy();
    expect(get).not.toHaveBeenCalled();
  });
  it("room denial is visible, leave remains available, and no fake transcript or recording is generated", async () => {
    denyMedia();
    vi.stubGlobal("RTCPeerConnection", class {});
    saveMeetingPreferences("test-room", { mic: true, cam: false, name: "Synthetic participant" });
    render(<SecureMeetRoom />);
    expect((await screen.findByRole("alert")).textContent).toContain("permission was denied");
    expect(screen.getByRole("button", { name: "Recording unavailable" }).hasAttribute("disabled")).toBe(true);
    expect(screen.queryByText(/Meeting secured with ML-KEM/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Leave meeting" }));
    expect(sessionStorage.getItem("jacob-meet-devices:test-room")).toBeNull();
    expect(navigate).toHaveBeenLastCalledWith("/secure-comms");
  });
});
