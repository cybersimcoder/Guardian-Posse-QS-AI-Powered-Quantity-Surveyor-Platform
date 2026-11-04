import type { LocalSignedFleet, LocalSignedNode } from "./localSignedFleet";

export type LocalReceiptObservation = Pick<LocalSignedNode,
  "nodeId" | "keyId" | "role" | "receiptHash" | "lastIssuedAt" | "lastReceivedAt" | "lastVerifiedAt">;
export type LocalReceiptFeed = { owner: string; hubId: string; observations: LocalReceiptObservation[] };

/** Browser-session observations of latest per-node receipts, not a complete journal. */
export function mergeLocalReceiptFeed(previous: LocalReceiptFeed | null, owner: string, snapshot: LocalSignedFleet): LocalReceiptFeed {
  const sameScope = previous?.owner === owner && previous.hubId === snapshot.hub.hubId;
  const retained = sameScope ? previous.observations : [];
  const current = snapshot.nodes.filter(n => n.receiptHash && n.lastReceivedAt && n.lastIssuedAt && n.lastVerifiedAt)
    .map(({ nodeId, keyId, role, receiptHash, lastIssuedAt, lastReceivedAt, lastVerifiedAt }) =>
      ({ nodeId, keyId, role, receiptHash, lastIssuedAt, lastReceivedAt, lastVerifiedAt }));
  const unique = new Map<string, LocalReceiptObservation>();
  for (const item of [...current, ...retained])
    unique.set(JSON.stringify([item.nodeId, item.keyId, item.receiptHash]), item);
  return {
    owner, hubId: snapshot.hub.hubId,
    observations: [...unique.values()].sort((a, b) => Date.parse(b.lastReceivedAt!) - Date.parse(a.lastReceivedAt!)).slice(0, 50),
  };
}
