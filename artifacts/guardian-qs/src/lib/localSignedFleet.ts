export type LocalSignedNode = {
  nodeId: string; keyId: string; role: string | null;
  status: "online" | "stale" | "enrolled";
  lastIssuedAt: string | null; lastReceivedAt: string | null; lastVerifiedAt: string | null;
  receiptHash: string | null; payload: Record<string, unknown>;
};
export type LocalSignedFleet = {
  nodes: LocalSignedNode[]; capturedAt: string; freshnessSeconds: number;
  hub: { hubId: string; observedAt: string; source: string };
};
const validTime = (value: unknown) => typeof value === "string" && Number.isFinite(Date.parse(value));
export function parseLocalSignedFleet(value: unknown): LocalSignedFleet {
  const data = value as Partial<LocalSignedFleet> | null;
  if (!data || !Array.isArray(data.nodes) || data.freshnessSeconds !== 150 ||
      !validTime(data.capturedAt) || !validTime(data.hub?.observedAt) ||
      data.hub?.source !== "local_hub_verified_receipt_database" ||
      typeof data.hub.hubId !== "string" || !/^[A-Za-z0-9._:-]{2,128}$/.test(data.hub.hubId) ||
      !data.nodes.every(node => node && typeof node.nodeId === "string" && typeof node.keyId === "string" &&
        ["online", "stale", "enrolled"].includes(node.status) &&
        (node.role === null || typeof node.role === "string") &&
        [node.lastIssuedAt, node.lastReceivedAt, node.lastVerifiedAt].every(time => time === null || validTime(time)) &&
        (node.receiptHash === null || /^[a-f0-9]{64}$/i.test(node.receiptHash)) &&
        node.payload && typeof node.payload === "object" && !Array.isArray(node.payload))) {
    throw new Error("The API did not return a valid local Hub signed-fleet snapshot.");
  }
  return data as LocalSignedFleet;
}
export function localReceiptStatus(node: LocalSignedNode, snapshot: LocalSignedFleet, now: number) {
  const fresh = (time: string | null) => time !== null && now >= Date.parse(time) && now - Date.parse(time) <= snapshot.freshnessSeconds * 1000;
  if (!fresh(snapshot.capturedAt) || !fresh(snapshot.hub.observedAt)) return "unknown";
  if (!node.lastReceivedAt || !node.lastIssuedAt || !node.lastVerifiedAt || !node.receiptHash) return "enrolled / no verified receipt";
  return node.status === "online" && fresh(node.lastIssuedAt) && fresh(node.lastReceivedAt) && fresh(node.lastVerifiedAt)
    ? "reporting" : "stale signed receipt";
}