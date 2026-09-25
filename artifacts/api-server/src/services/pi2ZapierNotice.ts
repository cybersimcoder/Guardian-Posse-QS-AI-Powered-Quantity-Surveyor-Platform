/**
 * Optional, hash-only Zapier notice for already-accepted signed Pi2 evidence.
 *
 * This module is deliberately not wired to any route or ingestion path. A
 * caller must opt in and pass a per-owner destination loaded from trusted
 * server-side configuration; never accept the URL from a request body.
 */

export interface Pi2EvidenceZapierNotice {
  event: "pi2.evidence.accepted";
  schemaVersion: 1;
  ownerOpaqueId?: string;
  campaignOpaqueId: string;
  artifactId: string;
  sha256: string;
  receiptHash: string;
  timestamp: string;
}

export interface QueuePi2EvidenceZapierNoticeInput {
  /** Must come from trusted per-owner settings, never from caller request data. */
  userOwnedWebhookUrl?: string | null;
  ownerOpaqueId?: string | null;
  campaignOpaqueId: string;
  artifactId: string;
  sha256: string;
  receiptHash: string;
  timestamp: string;
}

export type Pi2ZapierNoticeResult =
  | { status: "queued"; httpStatus: number }
  | { status: "skipped"; reason: "destination_not_configured" | "destination_rejected" }
  | { status: "failed"; reason: "invalid_notice" | "http_error" | "timeout" | "network_error"; httpStatus?: number };

export type ZapierNoticeFetch = typeof fetch;

const HEX_256 = /^[a-f0-9]{64}$/i;
const OPAQUE_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const TIMEOUT_MS = 10_000;

/**
 * Keep the same strict HTTPS exact-host check as zapierWebhook.ts. Requiring
 * no userinfo/fragment and the default HTTPS port rejects ambiguous URLs.
 */
export function isAllowedPi2ZapierDestination(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    return url.protocol === "https:" &&
      url.hostname.toLowerCase() === "hooks.zapier.com" &&
      url.username === "" &&
      url.password === "" &&
      (url.port === "" || url.port === "443") &&
      url.pathname.length > 1 &&
      url.hash === "";
  } catch {
    return false;
  }
}

function createNotice(input: QueuePi2EvidenceZapierNoticeInput): Pi2EvidenceZapierNotice | null {
  if (!OPAQUE_ID.test(input.campaignOpaqueId) ||
      !OPAQUE_ID.test(input.artifactId) ||
      !HEX_256.test(input.sha256) ||
      !HEX_256.test(input.receiptHash) ||
      !Number.isFinite(Date.parse(input.timestamp)) ||
      new Date(input.timestamp).toISOString() !== input.timestamp ||
      (input.ownerOpaqueId != null && !OPAQUE_ID.test(input.ownerOpaqueId))) {
    return null;
  }

  return {
    event: "pi2.evidence.accepted",
    schemaVersion: 1,
    ...(input.ownerOpaqueId ? { ownerOpaqueId: input.ownerOpaqueId } : {}),
    campaignOpaqueId: input.campaignOpaqueId,
    artifactId: input.artifactId,
    sha256: input.sha256.toLowerCase(),
    receiptHash: input.receiptHash.toLowerCase(),
    timestamp: input.timestamp,
  };
}

/**
 * Queue a minimal notification in a user-owned Zapier Catch Hook.
 *
 * "queued" means only that hooks.zapier.com returned 2xx; it does not prove a
 * Zap ran or completed. No URL, secret, file bytes, findings narrative, or
 * arbitrary payload fields are sent. If destination is absent/unsafe, this is
 * a no-op. The caller decides whether to invoke this after evidence acceptance.
 */
export async function queuePi2EvidenceZapierNotice(
  input: QueuePi2EvidenceZapierNoticeInput,
  fetcher: ZapierNoticeFetch = fetch,
): Promise<Pi2ZapierNoticeResult> {
  const destination = input.userOwnedWebhookUrl?.trim();
  if (!destination) return { status: "skipped", reason: "destination_not_configured" };
  if (!isAllowedPi2ZapierDestination(destination)) {
    return { status: "skipped", reason: "destination_rejected" };
  }

  const notice = createNotice(input);
  if (!notice) return { status: "failed", reason: "invalid_notice" };

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetcher(destination, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(notice),
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok) return { status: "failed", reason: "http_error", httpStatus: response.status };
    return { status: "queued", httpStatus: response.status };
  } catch (error) {
    return {
      status: "failed",
      reason: error instanceof Error && error.name === "AbortError" ? "timeout" : "network_error",
    };
  } finally {
    clearTimeout(timeout);
  }
}