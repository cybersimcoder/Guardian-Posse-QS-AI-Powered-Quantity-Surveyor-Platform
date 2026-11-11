import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NucleusCodecPanel } from "./NucleusCodecPanel";

const authState = vi.hoisted(() => ({
  missingGetter: false,
  token: "synthetic-operator-session" as string | null,
  userId: "fixture-operator",
  source: "platform" as "platform" | "clerk" | undefined,
  legacyLocal: false,
}));
const recordFailure = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/useNucleusFailureReports", () => ({
  useNucleusFailureReports: () => ({ reports: [], loadError: null, record: recordFailure }),
}));
vi.mock("@/lib/authContext", () => ({
  isOfflineMode: true,
  useAuth: () => ({ authSource: authState.source, userId: authState.userId, isSignedIn: true,
    localHub: authState.legacyLocal ? { loaded: true, error: null,
      user: { id: authState.userId, email: "fixture@local.invalid", name: "Fixture", role: "operator" } } : undefined,
    getApiToken: authState.missingGetter ? undefined : async () => authState.token }),
}));
vi.mock("@/lib/api", () => ({
  getApiBase: () => "",
  apiHeaders: () => ({ "Content-Type": "application/json" }),
}));
afterEach(() => {
  cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks();
  authState.missingGetter = false; authState.token = "synthetic-operator-session";
  authState.userId = "fixture-operator"; authState.source = "platform";
  authState.legacyLocal = false;
  recordFailure.mockClear();
});
const reply = (body: unknown, status = 200) => ({
  ok: status < 400, status, headers: new Headers({ "content-type": "application/json" }),
  json: async () => body,
});
function fieldReply() {
  const digest = "a".repeat(64);
  return {
    ok: true, originalBytes: 10,
    receipt: { sourceReceiptId: "fixture-encoder" }, decoderReceipt: { sourceReceiptId: "fixture-decoder" },
    roundtrip: { verified: true, exactBytes: true, chainValid: true,
      inputSha256: digest, restoredSha256: digest, payloadSha256: "b".repeat(64),
      applicationPayloadBytes: 100, netPayloadSavingsPercent: -900 },
  };
}

describe("Nucleus operator encode/decode contract", () => {
  it("uses an already-verified legacy local provider without promoting cloud identity", async () => {
    authState.source = undefined; authState.legacyLocal = true;
    const send = vi.fn().mockResolvedValue(reply(fieldReply()));
    vi.stubGlobal("fetch", send);
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Encode live Mac host telemetry"));
    await screen.findByText("Round-trip verified");
    expect(send).toHaveBeenCalledWith(expect.stringContaining("/api/nucleus/encode"),
      expect.objectContaining({ credentials: "omit", body: JSON.stringify({ source: "native-host-telemetry", verifyRoundtrip: true }) }));
  });
  it("shows API-inclusive live byte measurements and source references without PCM acceptance", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(fieldReply())));
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Encode live Mac host telemetry"));
    await screen.findByText("Round-trip verified");
    const history = within(screen.getByRole("region", { name: "Live Mac throughput and governance" }));
    expect(history.getByText("10 B / 100 B")).toBeTruthy();
    expect(history.getByText("-900 %")).toBeTruthy();
    expect(history.getByText(/Encoder: fixture-encoder/)).toBeTruthy();
    expect(history.getByText(/Decoder: fixture-decoder/)).toBeTruthy();
    expect(history.getByText("UNVERIFIED")).toBeTruthy();
    expect(history.getByText(/not network capacity/)).toBeTruthy();
  });
  it("does not turn a failed live request into zero-rate or zero-byte telemetry", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ ok: false, error: "fixture-auth-blocker" }, 500)));
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Encode live Mac host telemetry"));
    await screen.findByText("fixture-auth-blocker");
    expect(recordFailure).toHaveBeenCalledWith(expect.objectContaining({
      source: "native-host-telemetry", httpStatus: 500, inputBytes: null, payloadBytes: null,
    }), undefined);
    const history = within(screen.getByRole("region", { name: "Live Mac throughput and governance" }));
    expect(history.getByText("Failed / unverified")).toBeTruthy();
    expect(history.getAllByText(/UNMEASURED/).length).toBeGreaterThan(0);
    expect(history.queryByText("0 B/s")).toBeNull();
    expect(history.queryByText("Verified")).toBeNull();
  });
  it("excludes manual examples from the live timeline and clears measurements on account change", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(fieldReply())));
    const view = render(<NucleusCodecPanel />);
    fireEvent.change(screen.getByLabelText("Codec path"), { target: { value: "field" } });
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText("Round-trip verified");
    expect(screen.getByText(/No live Mac measurements yet/)).toBeTruthy();
    fireEvent.click(screen.getByText("Encode live Mac host telemetry"));
    await screen.findByText("10 B / 100 B");
    authState.userId = "different-fixture-operator";
    view.rerender(<NucleusCodecPanel />);
    expect(screen.getByText(/No live Mac measurements yet/)).toBeTruthy();
    expect(screen.queryByText("10 B / 100 B")).toBeNull();
  });
  it.each(["truthy flag", "bad hash", "invalid bytes", "false savings"])("rejects unsupported proof %s", async mode => {
    const data: any = fieldReply();
    if (mode === "truthy flag") data.roundtrip.verified = "true";
    if (mode === "bad hash") data.roundtrip.payloadSha256 = "not-a-digest";
    if (mode === "invalid bytes") data.roundtrip.applicationPayloadBytes = -1;
    if (mode === "false savings") data.roundtrip.netPayloadSavingsPercent = 99;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(data)));
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await screen.findByText(/Field service did not return a verified roundtrip/);
    expect(screen.queryByText("Round-trip verified")).toBeNull();
    expect(screen.getByText("Start live Mac telemetry flow")).toBeTruthy();
  });
  it("discards old results after stop and restart while accepting the new run only", async () => {
    const completions: Array<(value: unknown) => void> = [];
    const fetcher = vi.fn().mockImplementation(() => new Promise(resolve => { completions.push(resolve); }));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await vi.waitFor(() => expect(completions).toHaveLength(1));
    fireEvent.click(screen.getByText("Stop live Mac telemetry flow"));
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await vi.waitFor(() => expect(completions).toHaveLength(2));
    completions[0]!(reply(fieldReply()));
    await Promise.resolve(); await Promise.resolve();
    expect(screen.queryByText("Round-trip verified")).toBeNull();
    completions[1]!(reply(fieldReply()));
    await screen.findByText("Round-trip verified");
    expect(screen.getByText(/Verified live roundtrips this session: 1/)).toBeTruthy();
  });
  it("does not allow cloud identity to start native capture", async () => {
    authState.source = "clerk";
    authState.legacyLocal = true;
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await screen.findByText("Live Mac capture requires a verified local Hub session.");
    expect(fetcher).not.toHaveBeenCalled();
    expect(screen.getByText("Start live Mac telemetry flow")).toBeTruthy();
  });
  it("serializes double starts and cancels an in-flight browser request on stop", async () => {
    let resolveResponse!: (value: unknown) => void;
    const fetcher = vi.fn().mockImplementation(() => new Promise(resolve => { resolveResponse = resolve; }));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    const signal = fetcher.mock.calls[0]![1].signal as AbortSignal;
    fireEvent.click(screen.getByText("Encode live Mac host telemetry"));
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Stop live Mac telemetry flow"));
    expect(signal.aborted).toBe(true);
    resolveResponse(reply({ ok: false, error: "late-private-error" }, 500));
    await Promise.resolve(); await Promise.resolve();
    expect(screen.queryByText("late-private-error")).toBeNull();
    expect(screen.getByText("Start live Mac telemetry flow")).toBeTruthy();
  });
  it("cancels on actor change and clears previous actor results", async () => {
    const fetcher = vi.fn().mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetcher);
    const view = render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    const signal = fetcher.mock.calls[0]![1].signal as AbortSignal;
    authState.userId = "different-fixture-operator";
    view.rerender(<NucleusCodecPanel />);
    expect(signal.aborted).toBe(true);
    expect(screen.getByText("Start live Mac telemetry flow")).toBeTruthy();
    expect(screen.getByText(/Verified live roundtrips this session: 0/)).toBeTruthy();
  });
  it("cancels an in-flight browser capture on unmount", async () => {
    const fetcher = vi.fn().mockImplementation(() => new Promise(() => {}));
    vi.stubGlobal("fetch", fetcher);
    const view = render(<NucleusCodecPanel />);
    fireEvent.click(screen.getByText("Start live Mac telemetry flow"));
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    view.unmount();
    expect(fetcher.mock.calls[0]![1].signal.aborted).toBe(true);
  });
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
    fireEvent.change(screen.getByPlaceholderText("Paste payload to compress…"), { target: { value: "abcdefghij" } });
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
    fireEvent.change(screen.getByLabelText("Codec path"), { target: { value: "field" } });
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
    expect(screen.queryByText("Use API-host NC2 for manual payload")).toBeNull();
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toEqual({
      source: "native-host-telemetry", verifyRoundtrip: true,
    });
  });

  it("rejects changed NC2 decoded text instead of claiming restoration", async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(reply({ ok: true, compressed: "synthetic-bytes", originalBytes: 10,
        compressedBytes: 6, mode: "nc2" }))
      .mockResolvedValueOnce(reply({ ok: true, data: "changed" }));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.change(screen.getByPlaceholderText("Paste payload to compress…"), { target: { value: "abcdefghij" } });
    fireEvent.change(screen.getByLabelText("Codec path"), { target: { value: "nc2" } });
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText(/Encode success/);
    expect(fetcher.mock.calls[0]![0]).toBe("/api/nucleus/compress-transfer");
    const decode = screen.getByRole("button", { name: /verify/i });
    fireEvent.click(decode);
    await screen.findByText("Exact-byte restoration failed; no verified roundtrip.");
    expect(recordFailure).toHaveBeenCalledWith(expect.objectContaining({
      stage: "integrity", errorCode: "ROUNDTRIP_MISMATCH", inputBytes: 10, payloadBytes: 6,
    }), undefined);
    expect(JSON.parse(fetcher.mock.calls[1]![1].body).mode).toBe("nc2");
  });

  it("does not accept a legacy encoder response as roundtrip proof", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply({ ok: true, payload: {}, receipt: { sourceReceiptId: "legacy" } })));
    render(<NucleusCodecPanel />);
    fireEvent.change(screen.getByLabelText("Codec path"), { target: { value: "field" } });
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText(/Field service did not return a verified roundtrip/);
    expect(screen.queryByText(/Encode success/)).toBeNull();
  });
  it("defaults manual Encode Payload to API-host NC2 and verifies restoration without field services", async () => {
    const input = "Nucleus manual input: café 日本語 🛡️\0\n".repeat(8);
    const fetcher = vi.fn().mockImplementation(async (url: string) => url.endsWith("compress-transfer")
      ? reply({ ok: true, compressed: "fixture-nc2", mode: "nc2",
        originalBytes: new TextEncoder().encode(input).byteLength, compressedBytes: 40 })
      : reply({ ok: true, data: input }));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    expect((screen.getByLabelText("Codec path") as HTMLSelectElement).value).toBe("nc2");
    fireEvent.change(screen.getByPlaceholderText("Paste payload to compress…"), { target: { value: input } });
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText(/Encode success/);
    expect(fetcher.mock.calls[0]![0]).toBe("/api/nucleus/compress-transfer");
    expect(JSON.parse(fetcher.mock.calls[0]![1].body)).toMatchObject({ data: input });
    fireEvent.click(screen.getByRole("button", { name: /verify/i }));
    await screen.findByText("Round-trip verified");
    expect(fetcher.mock.calls[1]![0]).toBe("/api/nucleus/decode");
    expect(JSON.parse(fetcher.mock.calls[1]![1].body).mode).toBe("nc2");
    expect(screen.getByText(/No live Mac measurements yet/)).toBeTruthy();
  });
  it("provides explicit manual recovery from a failed field path, never an automatic fallback", async () => {
    const fetcher = vi.fn().mockResolvedValue(reply({ ok: false, error: "native_field_roundtrip_requires_field_services" }, 409));
    vi.stubGlobal("fetch", fetcher);
    render(<NucleusCodecPanel />);
    fireEvent.change(screen.getByLabelText("Codec path"), { target: { value: "field" } });
    fireEvent.click(screen.getByText("Encode Payload"));
    await screen.findByText("native_field_roundtrip_requires_field_services");
    expect(fetcher).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Use API-host NC2 for manual payload"));
    expect((screen.getByLabelText("Codec path") as HTMLSelectElement).value).toBe("nc2");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
  it.each(["wrong mode", "wrong input bytes", "invalid packed bytes"])(
    "rejects an invalid NC2 response with %s", async reason => {
      const data = { ok: true, compressed: "fixture-nc2", mode: "nc2", originalBytes: 10, compressedBytes: 6 };
      if (reason === "wrong mode") data.mode = "nucleus-full";
      if (reason === "wrong input bytes") data.originalBytes = 9;
      if (reason === "invalid packed bytes") data.compressedBytes = -1;
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(data)));
      render(<NucleusCodecPanel />);
      fireEvent.change(screen.getByPlaceholderText("Paste payload to compress…"), { target: { value: "abcdefghij" } });
      fireEvent.click(screen.getByText("Encode Payload"));
      await screen.findByText("NC2 response does not match the requested payload; integrity is unverified.");
      expect(screen.queryByText(/Encode success/)).toBeNull();
      expect(screen.queryByText("Round-trip verified")).toBeNull();
    },
  );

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
