import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createHash } from "node:crypto";
import Pi2SignedEvidencePanel from "../Pi2SignedEvidencePanel";

const pcapId = "a47c15ea-1b45-4f30-8e5b-862d7b0e5a93";
const findingId = "c6551ad9-48a1-4093-8e8b-12c836081f03";
const pcapBytes = new Uint8Array([1, 2, 3, 4]);
const pcapSha256 = createHash("sha256").update(pcapBytes).digest("hex");
const receiptHash = "b".repeat(64);
const originalCreateObjectURL = Object.getOwnPropertyDescriptor(URL, "createObjectURL");
const originalRevokeObjectURL = Object.getOwnPropertyDescriptor(URL, "revokeObjectURL");

function pcap(overrides: Record<string, unknown> = {}) {
  return {
    id: pcapId,
    type: "pcap",
    nodeId: "pi2-test-node",
    campaignId: "passive-campaign-9",
    filename: "capture.pcapng",
    sha256: pcapSha256,
    sizeBytes: pcapBytes.byteLength,
    receiptHash,
    metadata: null,
    issuedAt: "2026-09-25T12:00:00.000Z",
    acceptedAt: "2026-09-25T12:01:00.000Z",
    origin: "pi2-key-signed-handoff",
    authorization: "passive-campaign",
    physicalCaptureOriginVerified: false,
    analysis: "not_performed",
    ...overrides,
  };
}

function finding(overrides: Record<string, unknown> = {}) {
  return {
    id: findingId,
    type: "finding",
    nodeId: "pi2-test-node",
    campaignId: "passive-campaign-9",
    filename: null,
    sha256: "a".repeat(64),
    sizeBytes: 220,
    receiptHash,
    metadata: {
      kind: "operator-observation",
      severity: "info",
      summary: "Operator noted a test banner.",
      details: "Recorded as a signed observation, not a vulnerability verdict.",
      observedAt: "2026-09-25T11:59:00.000Z",
      evidenceSha256: null,
    },
    issuedAt: "2026-09-25T12:00:00.000Z",
    acceptedAt: "2026-09-25T12:01:00.000Z",
    origin: "pi2-key-signed-handoff",
    authorization: "passive-campaign",
    physicalCaptureOriginVerified: false,
    analysis: "not_performed",
    ...overrides,
  };
}

function listing(evidence: unknown[]) {
  return { ok: true, evidence };
}

function jsonResponse(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "content-type": "application/json" },
  });
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem("gp_token");
  if (originalCreateObjectURL) Object.defineProperty(URL, "createObjectURL", originalCreateObjectURL);
  else Reflect.deleteProperty(URL, "createObjectURL");
  if (originalRevokeObjectURL) Object.defineProperty(URL, "revokeObjectURL", originalRevokeObjectURL);
  else Reflect.deleteProperty(URL, "revokeObjectURL");
});

describe("owner-scoped signed Pi2 evidence panel", () => {
  it("renders signed PCAP and operator observation read-only and sends only platform auth", async () => {
    localStorage.setItem("gp_token", "owner-platform-token");
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(listing([pcap(), finding()])),
    );
    render(<Pi2SignedEvidencePanel apiBase="/api-server" />);

    expect(await screen.findByText("capture.pcapng")).toBeTruthy();
    expect(screen.getByText("Operator noted a test banner.")).toBeTruthy();
    expect(screen.getByText(/physical Packet Squirrel capture origin is not verified/)).toBeTruthy();
    expect(screen.getByText(/no AI or compliance conclusion has been made/)).toBeTruthy();
    expect(screen.getByText(/Signed operator observation only/)).toBeTruthy();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("/download"))).toBe(false);

    const [url, request] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe("/api-server/api/telemetry/pi2/evidence/mine");
    expect(request?.method).toBe("GET");
    expect(request?.credentials).toBe("include");
    expect((request?.headers as Record<string, string>).Authorization).toBe("Bearer owner-platform-token");
  });

  it("clears previously shown evidence when the owner request is forbidden", async () => {
    let forbidden = false;
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      forbidden ? jsonResponse({ error: "forbidden" }, 403) : jsonResponse(listing([pcap()])),
    );
    render(<Pi2SignedEvidencePanel apiBase="" />);
    expect(await screen.findByText("capture.pcapng")).toBeTruthy();

    forbidden = true;
    fireEvent.click(screen.getByRole("button", { name: "Refresh signed Pi2 evidence" }));
    expect(await screen.findByTestId("pi2-evidence-restricted")).toBeTruthy();
    expect(screen.queryByText("capture.pcapng")).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("rejects malformed signed metadata instead of showing an empty fleet", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      jsonResponse(listing([finding({ metadata: { kind: "operator-observation", summary: "<script>bad</script>" } })])),
    );
    render(<Pi2SignedEvidencePanel apiBase="" />);

    expect(await screen.findByTestId("pi2-evidence-malformed")).toBeTruthy();
    expect(screen.queryByText(/No signed Pi2 evidence is registered/)).toBeNull();
    expect(screen.queryByText("<script>bad</script>")).toBeNull();
  });

  it("keeps server errors distinct from an empty list", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse({ error: "unavailable" }, 503));
    render(<Pi2SignedEvidencePanel apiBase="" />);

    expect(await screen.findByText(/Signed Pi2 evidence is unavailable \(HTTP 503\)/)).toBeTruthy();
    expect(screen.queryByText(/No signed Pi2 evidence is registered/)).toBeNull();
  });

  it("shows an explicit empty state only for a valid empty owner-scoped response", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(jsonResponse(listing([])));
    render(<Pi2SignedEvidencePanel apiBase="" />);

    expect(await screen.findByTestId("pi2-evidence-empty")).toBeTruthy();
    expect(screen.queryByTestId("pi2-evidence-malformed")).toBeNull();
  });

  it("does not save a downloaded PCAP when browser SHA-256 validation fails", async () => {
    const digestMock = vi.fn(async () => new Uint8Array(32).buffer);
    vi.stubGlobal("crypto", { subtle: { digest: digestMock } });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).includes("/download")) {
        return new Response(pcapBytes, {
          status: 200,
          headers: { "X-Content-SHA256": pcapSha256 },
        });
      }
      return jsonResponse(listing([pcap()]));
    });
    render(<Pi2SignedEvidencePanel apiBase="" />);
    expect(await screen.findByText("capture.pcapng")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/do not match the signed size and SHA-256/);
    expect(click).not.toHaveBeenCalled();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes(`/evidence/${pcapId}/download`))).toBe(true);
  });

  it("verifies the exact downloaded bytes before an explicit save", async () => {
    const digestMock = vi.fn(async (_algorithm: string, data: ArrayBuffer) => {
      const digest = createHash("sha256").update(new Uint8Array(data)).digest();
      return digest.buffer.slice(digest.byteOffset, digest.byteOffset + digest.byteLength);
    });
    vi.stubGlobal("crypto", { subtle: { digest: digestMock } });
    Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:verified") });
    Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      if (String(input).includes("/download")) {
        return new Response(pcapBytes, {
          status: 200,
          headers: { "X-Content-SHA256": pcapSha256 },
        });
      }
      return jsonResponse(listing([pcap()]));
    });
    const { unmount } = render(<Pi2SignedEvidencePanel apiBase="" />);
    expect(await screen.findByText("capture.pcapng")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Download" }));
    await waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(digestMock).toHaveBeenCalled();
    unmount();
  });
});