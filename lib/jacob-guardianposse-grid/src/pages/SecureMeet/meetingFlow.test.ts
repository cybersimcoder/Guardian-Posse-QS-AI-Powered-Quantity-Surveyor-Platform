import { afterEach, describe, expect, it, vi } from "vitest";
import { meetingCalendar, meetingJoinLink, meetingLocalPath, newMeetingCode, parseMeetingCode,
  readMeetingPreferences, saveMeetingPreferences } from "./meetingFlow";
import { MediaLease } from "./useMeetingMedia";
import { getSignalUrl } from "../../hooks/useMeetingSignal";
afterEach(() => { sessionStorage.clear(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); window.history.replaceState(null, "", "/"); vi.restoreAllMocks(); });
describe("Meeting navigation and honest invitations", () => {
  it("preserves private workspace routing without accepting identity or bearer data in links", () => {
    const id = "private-12345678-1234-1234-1234-123456789012";
    window.history.replaceState(null, "", `/secure-meet/room/${id}?workspace=alpha`);
    expect(meetingLocalPath(id, "prejoin")).toBe(`/secure-meet/prejoin/${id}?workspace=alpha`);
    const link = meetingJoinLink(id);
    expect(new URL(link).search).toBe("?workspace=alpha");
    expect(parseMeetingCode(link)).toBe(id);
    expect(parseMeetingCode(`${link}&userId=forged`)).toBeNull();
    expect(parseMeetingCode(`${link}&ticket=secret`)).toBeNull();
    expect(parseMeetingCode(`${link}&workspace=beta`)).toBeNull();
    expect(meetingLocalPath("guest-room", "room")).toBe("/secure-meet/room/guest-room");
  });
  it("keeps LAN entry pages usable when randomUUID is unavailable without weakening entropy", () => {
    const secureRandom = vi.fn(crypto.getRandomValues.bind(crypto));
    vi.stubGlobal("crypto", { getRandomValues: secureRandom });
    expect(newMeetingCode()).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
    expect(secureRandom).toHaveBeenCalledOnce();
  });
  it("generates high-entropy codes and validates legacy compatible ones", () => {
    expect(newMeetingCode()).toMatch(/^[0-9a-f-]{36}$/);
    expect(parseMeetingCode(" Alpha-Bravo-1234 ")).toBe("alpha-bravo-1234");
    for (const bad of ["x", "../test-room", "bad/code", "code?token=1", "https://evil.test/secure-meet/prejoin/test-room"])
      expect(parseMeetingCode(bad)).toBeNull();
  });
  it.each(["/guardianposse-grid/", "/installed/guardianposse-grid/"])("keeps shared links inside module base %s", base => {
    vi.stubEnv("BASE_URL", base);
    const link = meetingJoinLink("test-room");
    expect(new URL(link).pathname).toBe(`${base}secure-meet/prejoin/test-room`);
    expect(parseMeetingCode(link)).toBe("test-room");
    expect(meetingLocalPath("test-room", "room")).toBe("/secure-meet/room/test-room");
  });
  it("uses the mounted module path when a parent installation supplies a prefix", () => {
    vi.stubEnv("BASE_URL", "/guardianposse-grid/");
    window.history.replaceState(null, "", "/installed/guardianposse-grid/secure-meet/start");
    expect(new URL(meetingJoinLink("test-room")).pathname).toBe("/installed/guardianposse-grid/secure-meet/prejoin/test-room");
    expect(getSignalUrl("test-room")).toMatch(/\/api\/meet\/signal\/test-room$/);
  });
  it("calendar exports describe limitations and cannot inject attendee fields", () => {
    const cal = meetingCalendar("test-room", meetingJoinLink("test-room"), ["person@example.test", "bad\r\nATTENDEE:intruder@example.test"]);
    expect(cal.ics).toContain("ATTENDEE:mailto:person@example.test");
    expect(cal.ics).not.toContain("intruder");
    expect(cal.ics).toContain("not verified");
    expect(cal.ics).not.toContain("ML-KEM");
    expect(new URL(cal.googleUrl).hostname).toBe("calendar.google.com");
    expect(new URL(cal.outlookUrl).hostname).toBe("outlook.live.com");
    expect(() => meetingCalendar("test-room", "https://evil.test")).toThrow();
  });
  it("preferences are room-specific, recent and structurally checked", () => {
    saveMeetingPreferences("test-room", { mic: false, cam: true, name: "Preview" });
    expect(readMeetingPreferences("test-room")).toEqual({ mic: false, cam: true, name: "Preview" });
    expect(readMeetingPreferences("other-room")).toBeNull();
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 31 * 60_000);
    expect(readMeetingPreferences("test-room")).toBeNull();
    sessionStorage.setItem("jacob-meet-devices:test-room", '{"mic":"true","cam":true}');
    expect(readMeetingPreferences("test-room")).toBeNull();
  });
});
describe("Capture lease ownership", () => {
  function fixture() {
    const stop = vi.fn();
    return { stream: { getTracks: () => [{ stop }] } as unknown as MediaStream, stop };
  }
  it("stops a late permission result after navigation", async () => {
    const lease = new MediaLease(), late = fixture();
    let release!: (s: MediaStream) => void;
    const pending = lease.acquire(() => new Promise(resolve => { release = resolve; }));
    lease.stop(); release(late.stream);
    expect(await pending).toBeNull(); expect(late.stop).toHaveBeenCalledOnce();
  });
  it("retains only the newest concurrent permission result and stops prior active capture", async () => {
    const lease = new MediaLease(), a = fixture(), b = fixture();
    let resolveA!: (s: MediaStream) => void;
    const pending = lease.acquire(() => new Promise(resolve => { resolveA = resolve; }));
    expect(await lease.acquire(async () => b.stream)).toBe(b.stream);
    resolveA(a.stream); expect(await pending).toBeNull(); expect(a.stop).toHaveBeenCalledOnce();
    lease.stop(); expect(b.stop).toHaveBeenCalledOnce();
  });
  it("ignores late rejection from a canceled permission request", async () => {
    const lease = new MediaLease();
    let reject!: (e: Error) => void;
    const pending = lease.acquire(() => new Promise((_resolve, no) => { reject = no; }));
    lease.stop(); reject(new Error("late denial"));
    expect(await pending).toBeNull();
  });
});
