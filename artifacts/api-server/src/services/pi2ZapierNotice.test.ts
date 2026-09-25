import { describe, expect, it, vi } from "vitest";
import {
  isAllowedPi2ZapierDestination,
  queuePi2EvidenceZapierNotice,
  type QueuePi2EvidenceZapierNoticeInput,
  type ZapierNoticeFetch,
} from "./pi2ZapierNotice.js";

const baseInput: QueuePi2EvidenceZapierNoticeInput = {
  userOwnedWebhookUrl: "https://hooks.zapier.com/hooks/catch/user-owned-token/",
  ownerOpaqueId: "owner:opaque-19",
  campaignOpaqueId: "campaign:opaque-42",
  artifactId: "artifact:pcap-7",
  sha256: "A".repeat(64),
  receiptHash: "b".repeat(64),
  timestamp: "2026-01-14T12:30:00.000Z",
};

function fetchResponse(status = 200): Response {
  return new Response(null, { status });
}

describe("optional Pi2 Zapier notice", () => {
  it("allows only HTTPS hooks.zapier.com destinations", () => {
    expect(isAllowedPi2ZapierDestination("https://hooks.zapier.com/hooks/catch/x")).toBe(true);
    expect(isAllowedPi2ZapierDestination("http://hooks.zapier.com/hooks/catch/x")).toBe(false);
    expect(isAllowedPi2ZapierDestination("https://hooks.zapier.com.evil.test/hooks/catch/x")).toBe(false);
    expect(isAllowedPi2ZapierDestination("https://hooks.zapier.com@evil.test/hooks/catch/x")).toBe(false);
    expect(isAllowedPi2ZapierDestination("https://hooks.zapier.com:444/hooks/catch/x")).toBe(false);
    expect(isAllowedPi2ZapierDestination("https://hooks.zapier.com/hooks/catch/x#fragment")).toBe(false);
    expect(isAllowedPi2ZapierDestination("javascript:alert(1)")).toBe(false);
  });

  it("skips absent or rejected destinations without making a network call", async () => {
    const fetcher = vi.fn<ZapierNoticeFetch>();

    await expect(queuePi2EvidenceZapierNotice({ ...baseInput, userOwnedWebhookUrl: undefined }, fetcher))
      .resolves.toEqual({ status: "skipped", reason: "destination_not_configured" });
    await expect(queuePi2EvidenceZapierNotice({ ...baseInput, userOwnedWebhookUrl: "https://evil.test/hook" }, fetcher))
      .resolves.toEqual({ status: "skipped", reason: "destination_rejected" });

    expect(fetcher).not.toHaveBeenCalled();
  });

  it("sends only accepted-event hash metadata and reports Zapier's 2xx as queued", async () => {
    const fetcher = vi.fn<ZapierNoticeFetch>().mockResolvedValue(fetchResponse(202));
    const result = await queuePi2EvidenceZapierNotice(baseInput, fetcher);

    expect(result).toEqual({ status: "queued", httpStatus: 202 });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [destination, request] = fetcher.mock.calls[0]!;
    expect(destination).toBe(baseInput.userOwnedWebhookUrl);
    expect(request?.redirect).toBe("error");
    expect(request?.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(request?.body))).toEqual({
      event: "pi2.evidence.accepted",
      schemaVersion: 1,
      ownerOpaqueId: baseInput.ownerOpaqueId,
      campaignOpaqueId: baseInput.campaignOpaqueId,
      artifactId: baseInput.artifactId,
      sha256: "a".repeat(64),
      receiptHash: baseInput.receiptHash,
      timestamp: baseInput.timestamp,
    });
    expect(String(request?.body)).not.toMatch(/pcap bytes|finding narrative|password|https:\/\//i);
  });

  it("omits absent owner identity and fails closed for malformed evidence metadata", async () => {
    const fetcher = vi.fn<ZapierNoticeFetch>().mockResolvedValue(fetchResponse());
    const result = await queuePi2EvidenceZapierNotice({
      ...baseInput,
      ownerOpaqueId: null,
      sha256: "not-a-digest",
    }, fetcher);

    expect(result).toEqual({ status: "failed", reason: "invalid_notice" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("reports HTTP failure and network failure explicitly", async () => {
    const httpFetcher = vi.fn<ZapierNoticeFetch>().mockResolvedValue(fetchResponse(503));
    await expect(queuePi2EvidenceZapierNotice(baseInput, httpFetcher))
      .resolves.toEqual({ status: "failed", reason: "http_error", httpStatus: 503 });

    const networkFetcher = vi.fn<ZapierNoticeFetch>().mockRejectedValue(new Error("fixture network error"));
    await expect(queuePi2EvidenceZapierNotice(baseInput, networkFetcher))
      .resolves.toEqual({ status: "failed", reason: "network_error" });
  });
});