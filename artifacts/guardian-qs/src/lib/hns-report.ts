export type HnsReceiptRecord = {
  code: string;
  source: "deployment" | "event";
  value: string;
  sha256OfReceiptText: string;
  recordedAt?: string;
  eventType?: string;
  layer?: string;
};

export type HnsReport = {
  schema: "guardian-qs-hns-report-v1";
  homeId: string;
  capturedAt: string;
  source: string;
  posture: {
    value: string | null;
    lockdownActive: boolean | null;
    deployedAt: string | null;
    updatedAt: string | null;
  };
  receipts: HnsReceiptRecord[];
  sovereignPiHeartbeat: {
    status: "unavailable";
    explanation: string;
    setupGuidance: string;
  };
  reportDigestSha256: string;
  reportDigestScope: string;
};

const DEPLOYMENT_RECEIPTS = [
  ["HNSVB-CR", "hnsvb_receipt"],
  ["HNSZN-CR", "hnszn_receipt"],
  ["HNSGM-CR", "hnsgm_receipt"],
  ["HNSGF-CR", "hnsgf_receipt"],
] as const;

export async function sha256Text(value: string): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("This browser does not provide Web Crypto SHA-256 support.");
  }
  const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

function asRecord(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === "object" ? value as Record<string, unknown> : {};
}

function textOrNull(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

export async function createHnsReport(
  response: unknown,
  capturedAt = new Date().toISOString(),
): Promise<HnsReport> {
  const envelope = asRecord(response);
  if (envelope.ok !== true) {
    throw new Error(typeof envelope.error === "string" ? envelope.error : "The HNS posture API did not return a successful response.");
  }
  const posture = asRecord(envelope.posture);
  const homeId = textOrNull(posture.home_id);
  if (!homeId) throw new Error("The HNS posture response did not contain a home ID.");

  const receipts: HnsReceiptRecord[] = [];
  for (const [code, key] of DEPLOYMENT_RECEIPTS) {
    const value = textOrNull(posture[key]);
    if (value) {
      receipts.push({
        code,
        source: "deployment",
        value,
        sha256OfReceiptText: await sha256Text(value),
        recordedAt: textOrNull(posture.updated_at) ?? undefined,
      });
    }
  }

  const events = Array.isArray(envelope.events) ? envelope.events : [];
  for (const item of events) {
    const event = asRecord(item);
    const value = textOrNull(event.receipt);
    if (!value) continue;
    receipts.push({
      code: textOrNull(event.layer) ?? "HNS event receipt",
      source: "event",
      value,
      sha256OfReceiptText: await sha256Text(value),
      recordedAt: textOrNull(event.created_at) ?? undefined,
      eventType: textOrNull(event.event_type) ?? undefined,
      layer: textOrNull(event.layer) ?? undefined,
    });
  }

  const reportBody = {
    schema: "guardian-qs-hns-report-v1" as const,
    homeId,
    capturedAt,
    source: `GET /api/hns/posture/${encodeURIComponent(homeId)}`,
    posture: {
      value: textOrNull(posture.posture),
      lockdownActive: typeof posture.lockdown_active === "boolean" ? posture.lockdown_active : null,
      deployedAt: textOrNull(posture.deployed_at),
      updatedAt: textOrNull(posture.updated_at),
    },
    receipts,
    sovereignPiHeartbeat: {
      status: "unavailable" as const,
      explanation: "The HNS posture API does not expose a Sovereign Pi device or service heartbeat, so hardware and service liveness cannot be established by this report.",
      setupGuidance: "Enroll the Sovereign Pi using its supported node identity and configure a server-verified heartbeat with an HNS home-to-node association; then expose that authenticated freshness in the HNS posture API before reporting heartbeat status.",
    },
  };

  return {
    ...reportBody,
    reportDigestSha256: await sha256Text(JSON.stringify(reportBody)),
    reportDigestScope: "SHA-256 of the JSON report fields above (excluding reportDigestSha256 and reportDigestScope); calculated locally in this browser. This digest is not an API-issued receipt or signature.",
  };
}