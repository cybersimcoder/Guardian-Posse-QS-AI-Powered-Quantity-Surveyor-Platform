import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NucleusCodecPanel } from "./NucleusCodecPanel";

const authState = vi.hoisted(() => ({
  missingGetter: false,
  token: "synthetic-operator-session" as string | null,
}));
vi.mock("@/lib/authContext", () => ({
  useAuth: () => ({ getApiToken: authState.missingGetter ? undefined : async () => authState.token }),
}));
vi.mock("@/lib/api", () => ({
  getApiBase: () => "",
  apiHeaders: () => ({ "Content-Type": "application/json" }),
}));
afterEach(() => {
  cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  authState.missingGetter = false; authState.token = "synthetic-operator-session";
});
const reply = (body: unknown, status = 200) => ({
  ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }),
  json: async () => body,
});

describe("Nucleus operator encode/decode contract", () => {
  it.each(["missing getter", "missing token"])("blocks encoding with %s instead of sending an unauthenticated request", async mode => {
    authState.missingGetter = mode === "missing getter";
    authState.token = null;
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText("A signed-in API session is required.");
    expect(fetcher).not.toHaveBeenCalled();
  });
  it.each(["missing getter", "missing token"])("blocks decoding with %s without bypassing the API session", async mode => {
    const fetcher = vi.fn().mockResolvedValue(reply({
      ok: true, compressed: "synthetic-bytes", originalBytes: 10, compressedBytes: 6, mode: "nc2",
    }));
    vi.stubGlobal("fetch", fetcher);
    const { rerender } = render(<NucleusCodecPanel />);
    fireEvent.change(screen.getByLabelText("Codec path"), { target: { value: "nc2" } });
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText(/Encode success/);
    authState.missingGetter = mode === "missing getter"; authState.token = null;
    rerender(<NucleusCodecPanel />);
    fireEvent.click(screen.getByRole("button", { name: /verify/i }));
    await screen.findByText("A signed-in API session is required.");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it("uses same-origin native roundtrip, never forwards a session key from the browser, and exposes missing field services", async () => {
    const fetcher = vi.fn().mockResolvedValue(reply({ ok: false, error: "Field server unreachable" }, 503));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText("Field server unreachable");
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe("/api/nucleus/encode");
    expect(init.credentials).toBe("omit");
    expect(init.headers.Authorization).toBe("Bearer synthetic-operator-session");
    expect(JSON.parse(init.body)).toMatchObject({ source: "manual", verifyRoundtrip: true });
    expect(init.body).not.toContain("sessionKeyHex");
    expect(screen.queryByText(/Encode success/)).toBeNull();
  });

  it("takes native telemetry from the server, not text typed into the sample box", async () => {
    const fetcher = vi.fn().mockResolvedValue(reply({ ok: false, error: "native_mac_loopback_required" }, 409));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Encode live Mac host telemetry"));
    await screen.findByText("native_mac_loopback_required");
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toEqual({
      source: "native-host-telemetry", verifyRoundtrip: true,
    });
  });

  it("requires explicit NC2 selection and rejects changed decoded text instead of claiming restoration", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(reply({ ok: true, compressed: "synthetic-bytes", originalBytes: 10,
        compressedBytes: 6, mode: "nc2" }))
      .mockResolvedValueOnce(reply({ ok: true, data: "changed" }));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.change(screen.getByLabelText("Codec path"), { target: { value: "nc2" } });
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText(/Encode success/);
    expect(fetcher.mock.calls[0]![0]).toBe("/api/nucleus/compress-transfer");
    const decode = screen.getByRole("button", { name: /verify/i });
    fireEvent.click(decode);
    await screen.findByText("Exact-byte restoration failed; no verified roundtrip.");
    expect(JSON.parse(fetcher.mock.calls[1]![1].body).mode).toBe("nc2");
  });

  it("does not accept a legacy encoder response as roundtrip proof", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ ok: true, payload: {}, receipt: { sourceReceiptId: "legacy" } })));
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText(/Field service did not return a verified roundtrip/);
    expect(screen.queryByText(/Encode success/)).toBeNull();
  });

  it("starts a 30-second page-bound flow and stops future sampling without claiming VeriGate acceptance", async () => {
    const digest = "a".repeat(64);
    const fetcher = vi.fn().mockResolvedValue(reply({
      ok: true, originalBytes: 10,
      receipt: { sourceReceiptId: "synthetic-encoder-reference" },
      decoderReceipt: { sourceReceiptId: "synthetic-decoder-reference" },
      roundtrip: {
        verified: true, exactBytes: true, chainValid: true,
        inputSha256: digest, restoredSha256: digest, payloadSha256: "b".repeat(64),
        applicationPayloadBytes: 100, netPayloadSavingsPercent: -900,
      },
    }));
    vi.stubGlobal("fetch", fetcher);
    const intervals = vi.spyOn(globalThis, "setInterval");
    const cleared = vi.spyOn(globalThis, "clearInterval");
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await screen.findByText("Round-trip verified");
    expect(intervals).toHaveBeenCalledWith(expect.any(Function), 30000);
    expect(screen.getByText(/not signed VeriGate acceptance/)).toBeTruthy();
    expect(screen.getByText(/-900% net payload savings/)).toBeTruthy();
    fireEvent.click(screen.getByText("Stop live Mac telemetry flow"));
    expect(screen.getByText("Start live Mac telemetry flow")).toBeTruthy();
    expect(cleared).toHaveBeenCalled();
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
