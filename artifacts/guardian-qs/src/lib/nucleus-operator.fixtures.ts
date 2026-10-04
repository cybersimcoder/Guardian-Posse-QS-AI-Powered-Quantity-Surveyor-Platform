import { nucleusOwnerSnapshotSchema } from "./nucleus-operator-telemetry";

/** Synthetic test metadata only; never used by the operator UI. */
export function operatorSnapshot() {
  const now = Date.parse("2026-10-04T12:00:00Z");
  return nucleusOwnerSnapshotSchema.parse({
    ok: true, scope: "owner", capturedAt: new Date(now).toISOString(), freshnessSeconds: 150,
    nodes: [{
      nodeId: "fixture-encoder", nodeLabel: "Fixture encoder", mode: "encoder", active: true,
      lastHeartbeatAt: new Date(now).toISOString(), lastReceiptAt: new Date(now).toISOString(),
      heartbeatStatus: "recent", latestReceipt: {
        receiptId: "fixture-receipt", type: "encode", sequence: 1, eventTs: new Date(now).toISOString(),
        originalBytes: 1024, compressionRatio: 4, verification: "verified", chainValid: true,
        failedBlocksCount: 0,
      },
    }],
  });
}