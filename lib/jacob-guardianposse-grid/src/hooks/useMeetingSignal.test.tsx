import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useMeetingSignal } from "./useMeetingSignal";
class Socket {
  static OPEN = 1;
  static instances: Socket[] = [];
  readyState = 0;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onerror: (() => void) | null = null;
  send = vi.fn();
  close = vi.fn(() => { this.readyState = 3; this.onclose?.(); });
  constructor(public url: string) { Socket.instances.push(this); }
  open() { this.readyState = 1; this.onopen?.(); }
  message(m: object) { this.onmessage?.({ data: JSON.stringify(m) }); }
}
beforeEach(() => { Socket.instances = []; vi.stubGlobal("WebSocket", Socket); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
describe("browser private admission is not media connectivity", () => {
  it("never opens a private socket without an admission provider", () => {
    const hook = renderHook(() => useMeetingSignal("private-test-room", vi.fn()));
    expect(Socket.instances).toHaveLength(0);
    expect(hook.result.current.error).toContain("Guest fallback is disabled");
  });
  it("sends only a ticket in the first frame and marks admission only after the server confirms it", async () => {
    const callback = vi.fn(), ticket = vi.fn(async () => "synthetic-ticket");
    const hook = renderHook(() => useMeetingSignal("private-test-room", callback, ticket));
    const socket = Socket.instances[0]!;
    act(() => socket.open());
    expect(hook.result.current.connected).toBe(false);
    expect(hook.result.current.admitted).toBe(false);
    await waitFor(() => expect(socket.send).toHaveBeenCalledWith(JSON.stringify({ type: "admit", ticket: "synthetic-ticket" })));
    expect(socket.url).not.toContain("ticket");
    act(() => socket.message({ type: "joined", admission: "workspace-approved", peers: [] }));
    expect(hook.result.current.admitted).toBe(true);
    expect(hook.result.current.connected).toBe(true);
    act(() => socket.message({ type: "access-ended", code: "PRIVATE_ACCESS_ENDED" }));
    expect(hook.result.current.admitted).toBe(false);
    expect(hook.result.current.connected).toBe(false);
    expect(socket.close).toHaveBeenCalled();
    expect(hook.result.current.error).toBeTruthy();
  });
  it("rejects an apparent guest join on a private socket", () => {
    const ticket = vi.fn(async () => "synthetic-ticket");
    const hook = renderHook(() => useMeetingSignal("private-test-room", vi.fn(), ticket));
    act(() => Socket.instances[0]!.message({ type: "joined", peers: [] }));
    expect(hook.result.current.admitted).toBe(false);
    expect(hook.result.current.error).toBeTruthy();
    expect(Socket.instances[0]!.close).toHaveBeenCalled();
  });
  it("discards a pending ticket after unmount and requires fresh admission on reconnect", async () => {
    let resolve!: (s: string) => void;
    const ticket = vi.fn(() => new Promise<string>(r => { resolve = r; }));
    const hook = renderHook(() => useMeetingSignal("private-test-room", vi.fn(), ticket));
    const first = Socket.instances[0]!;
    act(() => first.open()); hook.unmount();
    await act(async () => resolve("late-ticket"));
    expect(first.send).not.toHaveBeenCalled();
    const fresh = vi.fn(async () => "fresh-ticket");
    renderHook(() => useMeetingSignal("private-test-room", vi.fn(), fresh));
    act(() => Socket.instances[1]!.open());
    await waitFor(() => expect(fresh).toHaveBeenCalledTimes(1));
  });
  it("keeps guest signaling explicitly unadmitted", () => {
    const hook = renderHook(() => useMeetingSignal("guest-test-room", vi.fn()));
    const socket = Socket.instances[0]!;
    act(() => { socket.open(); socket.message({ type: "joined", peers: [] }); });
    expect(hook.result.current.connected).toBe(true);
    expect(hook.result.current.admitted).toBe(false);
    expect(socket.send).not.toHaveBeenCalled();
  });
});
