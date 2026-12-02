import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMeetingCall } from "./useMeetingCall";
const signal = vi.hoisted(() => ({ callback: (_msg: any) => {}, error: "", send: vi.fn() }));
vi.mock("../../hooks/useMeetingSignal", () => ({
  useMeetingSignal: (_room: string, callback: (m: any) => void) => {
    signal.callback = callback;
    return { connected: !signal.error, error: signal.error, send: signal.send };
  },
}));
function track(kind: string) { return { kind, enabled: true, readyState: "live", stop: vi.fn(), onended: null }; }
function stream() {
  const audio = track("audio"), video = track("video");
  return { audio, video, getTracks: () => [audio, video], getAudioTracks: () => [audio], getVideoTracks: () => [video] };
}
class Peer {
  static instances: Peer[] = [];
  connectionState = "new";
  localDescription: unknown = null;
  remoteDescription: unknown = null;
  onicecandidate: null | ((e: any) => void) = null;
  ontrack: null | ((e: any) => void) = null;
  onconnectionstatechange: null | (() => void) = null;
  sender = { replaceTrack: vi.fn(async (_track: unknown) => {}) };
  constructor() { Peer.instances.push(this); }
  addTrack = vi.fn();
  addTransceiver = vi.fn();
  getTransceivers = () => [{ receiver: { track: { kind: "video" } }, sender: this.sender }];
  createOffer = vi.fn(async () => ({ type: "offer", sdp: "test-offer" }));
  createAnswer = vi.fn(async () => ({ type: "answer", sdp: "test-answer" }));
  setLocalDescription = vi.fn(async (sdp: unknown) => { this.localDescription = sdp; });
  setRemoteDescription = vi.fn(async (sdp: unknown) => { this.remoteDescription = sdp; });
  addIceCandidate = vi.fn(async (_c: unknown) => {});
  close = vi.fn(() => { this.connectionState = "closed"; });
}
beforeEach(() => { Peer.instances = []; signal.error = ""; signal.send.mockReset(); vi.stubGlobal("RTCPeerConnection", Peer); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.useRealTimers(); });
async function emit(msg: object) { await act(async () => { signal.callback(msg); }); }
async function makeConnection() {
  const media = stream();
  const hook = renderHook(() => useMeetingCall("test-room", media as unknown as MediaStream, true));
  await emit({ type: "joined", peers: [], participantId: "self" });
  await emit({ type: "peer-joined", participantId: "peer" });
  await waitFor(() => expect(signal.send).toHaveBeenCalledWith(expect.objectContaining({ type: "offer", targetId: "peer" })));
  return { hook, media, peer: Peer.instances[0] };
}
describe("browser call controller", () => {
  it("does not equate remote track arrival or signaling with a connected call, and closes peers on signaling loss", async () => {
    const { hook, peer } = await makeConnection();
    await act(async () => { peer.ontrack?.({ streams: [stream()] }); });
    expect(hook.result.current.connected).toBe(false);
    await act(async () => { peer.connectionState = "connected"; peer.onconnectionstatechange?.(); });
    expect(hook.result.current.connected).toBe(true);
    signal.error = "Signaling disconnected"; hook.rerender();
    await waitFor(() => expect(peer.close).toHaveBeenCalled());
    expect(hook.result.current.connected).toBe(false);
    expect(hook.result.current.remote).toBeNull();
  });
  it("queues ICE that arrives before the SDP offer and flushes after remote description", async () => {
    const media = stream();
    renderHook(() => useMeetingCall("test-room", media as unknown as MediaStream, true));
    await emit({ type: "joined", peers: ["peer"], participantId: "self" });
    const candidate = { candidate: "synthetic-ice" };
    await emit({ type: "ice-candidate", fromId: "peer", candidate });
    await emit({ type: "offer", fromId: "peer", sdp: { type: "offer", sdp: "synthetic" } });
    await waitFor(() => expect(Peer.instances[0].addIceCandidate).toHaveBeenCalledWith(candidate));
    expect(signal.send).toHaveBeenCalledWith(expect.objectContaining({ type: "answer", targetId: "peer" }));
  });
  it("reports full rooms without asserting a peer connection", async () => {
    const hook = renderHook(() => useMeetingCall("test-room", null, true));
    await emit({ type: "error", code: "ROOM_FULL" });
    expect(hook.result.current.error).toContain("two participants");
    expect(hook.result.current.connected).toBe(false);
  });
  it("stops a late screen-permission result after leave", async () => {
    const { hook, peer } = await makeConnection();
    await act(async () => { peer.connectionState = "connected"; peer.onconnectionstatechange?.(); });
    let release!: (s: MediaStream) => void;
    const display = stream();
    vi.stubGlobal("navigator", { mediaDevices: { getDisplayMedia: () => new Promise<MediaStream>(resolve => { release = resolve; }) } });
    let share!: Promise<void>;
    await act(async () => { share = hook.result.current.share(); });
    hook.unmount();
    release(display as unknown as MediaStream); await share;
    expect(display.video.stop).toHaveBeenCalledOnce();
    expect(display.audio.stop).toHaveBeenCalledOnce();
    expect(peer.sender.replaceTrack).not.toHaveBeenCalled();
  });
  it("restores the camera when screen sharing stops and releases capture on unmount", async () => {
    const { hook, media, peer } = await makeConnection(), display = stream();
    vi.stubGlobal("navigator", { mediaDevices: { getDisplayMedia: async () => display } });
    await act(async () => { peer.connectionState = "connected"; peer.onconnectionstatechange?.(); });
    await act(async () => { await hook.result.current.share(); });
    expect(hook.result.current.sharing).toBe(true);
    expect(peer.sender.replaceTrack).toHaveBeenLastCalledWith(display.video);
    await act(async () => { await hook.result.current.share(); });
    expect(display.video.stop).toHaveBeenCalledOnce();
    expect(peer.sender.replaceTrack).toHaveBeenLastCalledWith(media.video);
    expect(hook.result.current.sharing).toBe(false);
    hook.unmount(); expect(peer.close).toHaveBeenCalled();
  });
});
