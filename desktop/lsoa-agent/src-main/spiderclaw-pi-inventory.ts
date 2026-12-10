import { createHash } from "node:crypto";

const hex = /^[a-f0-9]{64}$/;
const safeId = /^[A-Za-z0-9._:-]{1,128}$/;
const targets = [
  ["pi1-sovereign", "Pi 1 Sovereign", "sovereign"],
  ["pi2-pentesting", "Pi 2 Pen Testing", "pentest"],
] as const;
const fields = (value: unknown, keys: string[]) => value !== null && typeof value === "object" &&
  Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const timestamp = (value: string) => typeof value === "string" && Number.isFinite(Date.parse(value)) ? Date.parse(value) : NaN;

/** The independently copied digest commits to scope, recipient and every row. */
export function checkInventoryOffer(offered: any, handoffId: string, approvedDigest: string, recipient: string, now: number) {
  const p = offered?.payload;
  if (offered?.status !== "offered-not-acknowledged" || !p || offered.payloadDigest !== approvedDigest ||
      createHash("sha256").update(JSON.stringify(p)).digest("hex") !== approvedDigest ||
      !fields(p, ["schema", "handoffId", "workspaceScope", "recipientFingerprint", "approvalId", "expiresAt", "authority", "inventory"]) ||
      p.schema !== "spiderclaw-jacob-pi-inventory/1" || p.handoffId !== handoffId ||
      !hex.test(p.workspaceScope) || p.recipientFingerprint !== recipient || p.authority !== "advisory-only" ||
      !/^[0-9a-f-]{36}$/.test(p.approvalId) || !(timestamp(p.expiresAt) > now)) {
    throw new Error("Inventory approval, recipient, scope or freshness could not be verified.");
  }
  const i = p.inventory;
  const captured = timestamp(i?.capturedAt);
  if (!fields(i, ["source", "hubId", "capturedAt", "observations"]) || i.source !== "local-hub-verified-pi-telemetry" ||
      !safeId.test(i.hubId) || !(captured <= now) || timestamp(p.expiresAt) - captured > 120_000 ||
      !Array.isArray(i.observations) || i.observations.length !== targets.length) {
    throw new Error("Unexpected inventory source or scope.");
  }
  for (const [[nodeId, label, role], row] of targets.map((target, index) => [target, i.observations[index]] as const)) {
    if (!fields(row, ["nodeId", "label", "role", "identity", "observation"]) ||
        row.nodeId !== nodeId || row.label !== label || row.role !== role) throw new Error("Unexpected inventory device.");
    const o = row.observation;
    if (row.identity === "not-verified" || row.identity === "enrolled-no-verified-receipt") {
      if (o !== null) throw new Error("Unexpected unverified observation.");
      continue;
    }
    if (row.identity !== "verified-enrolled" || !fields(o, ["keyId", "receiptHash", "issuedAt", "receivedAt", "verifiedAt", "freshUntil"]) ||
        !safeId.test(o.keyId) || !hex.test(o.receiptHash) ||
        ![o.issuedAt, o.receivedAt, o.verifiedAt].every(t => timestamp(t) <= captured) ||
        timestamp(o.freshUntil) !== Math.min(timestamp(o.issuedAt), timestamp(o.receivedAt)) + 150_000) {
      throw new Error("Unexpected verified observation.");
    }
  }
  return p;
}
