import { API_BASE } from "@/lib/api";

export interface HomeNetworkReportEvent {
  event_type: string;
  layer: string;
  receipt: string | null;
  created_at: string;
}

export interface HomeNetworkReportPosture {
  hnsvb_receipt: string | null;
  hnszn_receipt: string | null;
  hnsgm_receipt: string | null;
  hnsgf_receipt: string | null;
}

export interface HomeNetworkReceiptRecord {
  source: string;
  receiptText: string;
  sha256: string;
  eventType?: string;
  layer?: string;
  createdAt?: string;
}

export type HomeNetworkPiStatus = "reporting" | "stale" | "unconfirmed" | "unlinked" | "unknown";

export interface HomeNetworkPiSnapshot {
  nodeId: string;
  status: Exclude<HomeNetworkPiStatus, "unlinked">;
  lastVerifiedAt: string | null;
  receiptHash: string | null;
  capturedAt: string;
  freshnessSeconds: number;
}

export interface HomeNetworkPiLiveness {
  source: {
    endpoint: string;
    access: string;
    assertion: string;
  };
  homeId: string;
  status: HomeNetworkPiStatus;
  nodeId: string | null;
  receiptHash: string | null;
  capturedAt: string | null;
  lastVerifiedAt: string | null;
  freshnessSeconds: number | null;
}

export interface HomeNetworkReport {
  schemaVersion: 2;
  homeId: string;
  generatedAt: string;
  evidenceStatus: string;
  receiptRecords: HomeNetworkReceiptRecord[];
  piLiveness: HomeNetworkPiLiveness;
  reportDigest: {
    algorithm: "SHA-256";
    value: string;
    description: string;
  };
}

const PI_ENDPOINT = "hns/office/:homeId/pi";
const PI_ASSERTION = "API-asserted verified status; not browser signature verification.";

export async function requestHomeNetworkPiSnapshot(
  homeId: string,
  getToken: () => Promise<string | null>,
): Promise<HomeNetworkPiSnapshot | null> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}${PI_ENDPOINT.replace(":homeId", encodeURIComponent(homeId))}`, {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok || !data || typeof data !== "object" || (data as { ok?: unknown }).ok !== true) {
    throw new Error("Could not retrieve owner-gated Pi liveness for this home.");
  }

  const responseData = data as { pi?: unknown; candidates?: unknown };
  if (!Array.isArray(responseData.candidates)
    || !responseData.candidates.every((candidate: unknown) => typeof candidate === "string" && /^[A-Za-z0-9._:-]{2,128}$/.test(candidate))) {
    throw new Error("Invalid owner-gated Pi liveness response.");
  }
  const pi = responseData.pi;
  if (pi === null) return null;
  if (!pi || typeof pi !== "object") throw new Error("Invalid owner-gated Pi liveness response.");
  const value = pi as Record<string, unknown>;
  if (
    typeof value.nodeId !== "string" || !/^[A-Za-z0-9._:-]{2,128}$/.test(value.nodeId)
    || !["unconfirmed", "stale", "reporting"].includes(String(value.status))
    || typeof value.capturedAt !== "string" || !Number.isFinite(Date.parse(value.capturedAt))
    || typeof value.freshnessSeconds !== "number" || !Number.isFinite(value.freshnessSeconds) || value.freshnessSeconds <= 0
    || !(value.lastVerifiedAt === null || (typeof value.lastVerifiedAt === "string" && Number.isFinite(Date.parse(value.lastVerifiedAt))))
    || !(value.receiptHash === null || (typeof value.receiptHash === "string" && value.receiptHash.length > 0))
    || (value.status === "reporting" && (typeof value.lastVerifiedAt !== "string" || typeof value.receiptHash !== "string"))
  ) {
    throw new Error("Invalid owner-gated Pi liveness response.");
  }

  return {
    nodeId: value.nodeId,
    status: value.status as HomeNetworkPiSnapshot["status"],
    lastVerifiedAt: value.lastVerifiedAt as string | null,
    receiptHash: value.receiptHash as string | null,
    capturedAt: value.capturedAt,
    freshnessSeconds: value.freshnessSeconds,
  };
}

function createPiLiveness(homeId: string, snapshot: HomeNetworkPiSnapshot | null, generatedAt: string): HomeNetworkPiLiveness {
  const source = {
    endpoint: `GET ${PI_ENDPOINT.replace(":homeId", encodeURIComponent(homeId))}`,
    access: "Authenticated owner-gated API response scoped to this exact home ID.",
    assertion: PI_ASSERTION,
  };
  if (!snapshot) {
    return {
      source, homeId, status: "unlinked", nodeId: null, receiptHash: null,
      capturedAt: null, lastVerifiedAt: null, freshnessSeconds: null,
    };
  }

  let status: HomeNetworkPiStatus = snapshot.status;
  if (status === "reporting") {
    const captureTime = Date.parse(snapshot.capturedAt);
    const verifiedTime = snapshot.lastVerifiedAt ? Date.parse(snapshot.lastVerifiedAt) : NaN;
    const reportTime = Date.parse(generatedAt);
    const stillFresh = Number.isFinite(captureTime) && Number.isFinite(verifiedTime) && Number.isFinite(reportTime)
      && reportTime >= captureTime && reportTime >= verifiedTime
      && reportTime - Math.min(captureTime, verifiedTime) <= snapshot.freshnessSeconds * 1000;
    if (!stillFresh) status = "stale";
  }
  return {
    source, homeId, status, nodeId: snapshot.nodeId, receiptHash: snapshot.receiptHash,
    capturedAt: snapshot.capturedAt, lastVerifiedAt: snapshot.lastVerifiedAt,
    freshnessSeconds: snapshot.freshnessSeconds,
  };
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function createHomeNetworkReport(
  homeId: string,
  posture: HomeNetworkReportPosture,
  events: HomeNetworkReportEvent[],
  piSnapshot: HomeNetworkPiSnapshot | null,
  generatedAt = new Date().toISOString(),
): Promise<HomeNetworkReport> {
  const sourceReceipts: Array<Omit<HomeNetworkReceiptRecord, "sha256">> = [
    { source: "posture.hnsvb_receipt", receiptText: posture.hnsvb_receipt ?? "" },
    { source: "posture.hnszn_receipt", receiptText: posture.hnszn_receipt ?? "" },
    { source: "posture.hnsgm_receipt", receiptText: posture.hnsgm_receipt ?? "" },
    { source: "posture.hnsgf_receipt", receiptText: posture.hnsgf_receipt ?? "" },
    ...events.map(event => ({
      source: "event.receipt",
      receiptText: event.receipt ?? "",
      eventType: event.event_type,
      layer: event.layer,
      createdAt: event.created_at,
    })),
  ].filter(record => record.receiptText.length > 0);

  const receiptRecords = await Promise.all(sourceReceipts.map(async record => ({
    ...record,
    sha256: await sha256(record.receiptText),
  })));

  const piLiveness = createPiLiveness(homeId, piSnapshot, generatedAt);
  const digestPayload = {
    schemaVersion: 2 as const,
    homeId,
    evidenceStatus: "API-returned receipt text; browser-computed integrity hashes only, not signature verification.",
    receiptRecords,
    piLiveness,
  };
  const reportDigest = await sha256(JSON.stringify(digestPayload));

  return {
    ...digestPayload,
    generatedAt,
    reportDigest: {
      algorithm: "SHA-256",
      value: reportDigest,
      description: "Browser-generated SHA-256 of the canonical report contents, excluding generatedAt and this digest.",
    },
  };
}