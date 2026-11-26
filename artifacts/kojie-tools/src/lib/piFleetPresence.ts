export type FleetScope = "mine" | "global";
export type PiFleetSession = {
  identity: string;
  ready: boolean;
  getToken: () => Promise<string | null>;
};
export type SignedPiNode = {
  nodeId: string;
  keyId: string | null;
  role: "pentest" | null;
  ownership: "scoped" | "legacy-unscoped" | "account-scoped";
  status: "online" | "stale" | "enrolled";
  lastReceivedAt: string | null;
  lastVerifiedAt: string | null;
  lastIssuedAt: string | null;
  receiptHash: string | null;
};
export type SignedFleetSnapshot = {
  nodes: SignedPiNode[];
  capturedAt: string;
  freshnessMs: number;
};
export const PI_FRESHNESS_MS = 150_000;

export function parseSignedFleetSnapshot(value: unknown, now: number, scope: FleetScope): SignedFleetSnapshot {
  const invalid = () => new Error("invalid_signed_fleet_snapshot");
  if (!value || typeof value !== "object" || Array.isArray(value)) throw invalid();
  const snapshot = value as Record<string, unknown>;
  const { freshnessSeconds, capturedAt } = snapshot;
  if (!Array.isArray(snapshot.nodes) || snapshot.nodes.length > 1000 ||
    typeof freshnessSeconds !== "number" || !Number.isInteger(freshnessSeconds) ||
    freshnessSeconds <= 0 || freshnessSeconds > 150 || typeof capturedAt !== "string") throw invalid();
  const captured = Date.parse(capturedAt);
  if (!Number.isFinite(captured) || new Date(captured).toISOString() !== capturedAt ||
    captured > now || now - captured > PI_FRESHNESS_MS) throw invalid();
  const timestamp = (raw: unknown): string | null => {
    if (raw === null) return null;
    if (typeof raw !== "string") throw invalid();
    const parsed = Date.parse(raw);
    if (!Number.isFinite(parsed) || new Date(parsed).toISOString() !== raw || parsed > captured) throw invalid();
    return raw;
  };
  const nodes: SignedPiNode[] = [];
  const seen = new Set<string>();
  for (const entry of snapshot.nodes) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) throw invalid();
    const row = entry as Record<string, unknown>;
    if (typeof row.nodeId !== "string" || !row.nodeId.trim() || row.nodeId.length > 256 ||
      (typeof row.role !== "string" && row.role !== null) ||
      !["online", "stale", "enrolled", "revoked"].includes(String(row.status))) throw invalid();
    if (row.status === "revoked") continue;
    // Admit actual signed pentest roles, not a hard-coded installation alias.
    // Enrollments without any role evidence remain explicitly unclassified.
    if (row.role !== "pentest" && !(row.role === null && row.status === "enrolled")) continue;
    const keyId = row.keyId === undefined || row.keyId === null ? null : row.keyId;
    if (keyId !== null && (typeof keyId !== "string" || !keyId || keyId.length > 256)) throw invalid();
    const ownerId = row.ownerId === undefined ? null : row.ownerId;
    if (ownerId !== null && (typeof ownerId !== "string" || !ownerId)) throw invalid();
    if (scope === "global" && (!Object.prototype.hasOwnProperty.call(row, "ownerId") || typeof keyId !== "string" ||
      !["scoped", "legacy-unscoped"].includes(String(row.ownership)) ||
      (row.ownership === "legacy-unscoped" ? ownerId !== null : ownerId === null))) throw invalid();
    // Separate cross-owner records even when public aliases happen to match.
    const identity = JSON.stringify([row.nodeId, keyId, scope === "global" ? ownerId : null]);
    if (seen.has(identity)) throw invalid();
    seen.add(identity);
    const received = timestamp(row.lastReceivedAt), verified = timestamp(row.lastVerifiedAt);
    const issued = row.lastIssuedAt === undefined ? null : timestamp(row.lastIssuedAt);
    if (row.status === "enrolled") {
      if (received !== null || verified !== null || issued !== null || row.receiptHash !== null) throw invalid();
    } else if (received === null || verified === null ||
      typeof row.receiptHash !== "string" || !/^[a-f0-9]{64}$/i.test(row.receiptHash) ||
      (scope === "global" && issued === null)) throw invalid();
    nodes.push({
      nodeId: row.nodeId, keyId: keyId as string | null, role: row.role as "pentest" | null,
      ownership: scope === "global" ? row.ownership as "scoped" | "legacy-unscoped" : "account-scoped",
      status: row.status as SignedPiNode["status"], lastReceivedAt: received, lastVerifiedAt: verified,
      lastIssuedAt: issued, receiptHash: row.receiptHash as string | null,
    });
  }
  return { nodes, capturedAt, freshnessMs: freshnessSeconds * 1000 };
}

export function isFreshPiReport(node: SignedPiNode, snapshot: SignedFleetSnapshot, now: number) {
  const times = [snapshot.capturedAt, node.lastReceivedAt, node.lastVerifiedAt,
    ...(node.lastIssuedAt ? [node.lastIssuedAt] : [])];
  return node.role === "pentest" && node.status === "online" && !!node.receiptHash &&
    times.every(time => time !== null && now - Date.parse(time) >= 0 && now - Date.parse(time) <= snapshot.freshnessMs);
}
