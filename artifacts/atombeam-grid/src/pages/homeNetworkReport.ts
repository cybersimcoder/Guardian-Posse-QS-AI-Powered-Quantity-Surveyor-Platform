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

export interface HomeNetworkReport {
  schemaVersion: 1;
  homeId: string;
  generatedAt: string;
  evidenceStatus: string;
  receiptRecords: HomeNetworkReceiptRecord[];
  piLiveness: string;
  reportDigest: {
    algorithm: "SHA-256";
    value: string;
    description: string;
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

  const digestPayload = {
    schemaVersion: 1 as const,
    homeId,
    evidenceStatus: "API-returned receipt text; browser-computed integrity hashes only, not signature verification.",
    receiptRecords,
    piLiveness: "Not established. No signed heartbeat verified and bound to this home ID.",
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